import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ExecCallback = (error: Error | null, stdout: string, stderr: string) => void;
const execFile = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:child_process")>()),
	execFile,
}));

import {
	completeZellijMove,
	isSupportedZellij,
	moveIntoZellij,
	sessionNameFor,
} from "../extensions/starline/zellij-move";
import { zellijPillLabel } from "../extensions/starline/zellij-pill";

const nothingTaken = new Set<string>();
let dir: string;
let sessionFile: string;

function fakeContext(overrides: Record<string, unknown> = {}) {
	const notify = vi.fn();
	const shutdown = vi.fn();
	const ctx = {
		cwd: "/work/my project",
		isIdle: () => true,
		hasPendingMessages: () => false,
		shutdown,
		sessionManager: {
			getSessionFile: () => sessionFile,
			getEntries: () => [{ type: "message" }],
		},
		ui: { notify, getEditorText: () => "" },
		...overrides,
	};
	return { ctx: ctx as unknown as Parameters<typeof moveIntoZellij>[0], notify, shutdown };
}

/** Quit as Pi does, and return what the process would have been replaced with. */
function handoffOnExit(code = 0) {
	const execve = vi.fn();
	vi.spyOn(process as { execve: (...args: unknown[]) => unknown }, "execve").mockImplementation(
		execve,
	);
	const once = vi.spyOn(process, "once").mockImplementation(() => process);
	once.mockClear();
	completeZellijMove();
	const onExit = once.mock.calls.find(([event]) => event === "exit")?.[1];
	(onExit as ((code: number) => void) | undefined)?.(code);
	return execve.mock.calls[0] as [string, string[], NodeJS.ProcessEnv] | undefined;
}

describe("moving into zellij", () => {
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "starline-zellij-"));
		sessionFile = join(dir, "session.jsonl");
		writeFileSync(sessionFile, "{}\n");
		execFile.mockReset();
		execFile.mockImplementation((_file: string, args: string[], ...rest: unknown[]) => {
			const done = rest.at(-1) as ExecCallback;
			done(null, args[0] === "--version" ? "zellij 0.46.1\n" : "my-project\n", "");
		});
	});
	afterEach(() => {
		// A move left over from one test must not reach the next.
		handoffOnExit(1);
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
		rmSync(dir, { recursive: true, force: true });
	});

	it("shows the bare icon outside zellij when zellij is installed", () => {
		vi.stubEnv("ZELLIJ_SESSION_NAME", undefined);
		vi.stubEnv("PATH", dir);
		expect(zellijPillLabel("Z")).toBe("");
		writeFileSync(join(dir, "zellij"), "");
		chmodSync(join(dir, "zellij"), 0o755);
		vi.stubEnv("PATH", `${dir}:/nowhere`);
		expect(zellijPillLabel("Z")).toBe("Z");
		expect(zellijPillLabel("")).toBe("zellij");
	});

	it("names the session after the project, avoiding names in use", () => {
		expect(sessionNameFor("/work/pi-starline", nothingTaken)).toBe("pi-starline");
		expect(sessionNameFor("/work/app", new Set(["app", "app-2"]))).toBe("app-3");
		expect(sessionNameFor("/", nothingTaken)).toBe("pi");
		expect(sessionNameFor("/work/项目", nothingTaken)).toBe("pi");
		expect(sessionNameFor("/work/--create", nothingTaken)).toBe("create");
		expect(sessionNameFor(`/work/${"a".repeat(80)}`, nothingTaken)).toHaveLength(24);
	});

	it("knows which zellij is new enough", () => {
		expect(isSupportedZellij("zellij 0.46.0")).toBe(true);
		expect(isSupportedZellij("zellij 1.0.0")).toBe(true);
		expect(isSupportedZellij("zellij 0.45.1")).toBe(false);
		expect(isSupportedZellij("")).toBe(false);
	});

	it("quits and reopens the same session file in a new zellij session", async () => {
		vi.stubEnv("AI_AGENT", "pi");
		const { ctx, shutdown, notify } = fakeContext();
		await moveIntoZellij(ctx);
		expect(notify).not.toHaveBeenCalled();
		expect(shutdown).toHaveBeenCalledOnce();
		const [file, args, env] = handoffOnExit() ?? ["", [], {}];
		expect(file).toBe("/bin/sh");
		expect(args.slice(4, 9)).toEqual([
			"/work/my project",
			"zellij",
			"attach",
			"--create",
			"my-project-2",
		]);
		expect(args.slice(-2)).toEqual(["--session", sessionFile]);
		expect(env.AI_AGENT).toBeUndefined();
	});

	it("does not start zellij when Pi exits with an error, or without a move", async () => {
		const { ctx } = fakeContext();
		await moveIntoZellij(ctx);
		expect(handoffOnExit(1)).toBeUndefined();
		expect(handoffOnExit(0)).toBeUndefined();
	});

	it.each([
		["Pi is working", { isIdle: () => false }, "wait for Pi to finish first"],
		["messages are queued", { hasPendingMessages: () => true }, "wait for Pi to finish first"],
		[
			"the prompt holds a draft",
			{ ui: { getEditorText: () => "half a thought" } },
			"send or clear the prompt first",
		],
		[
			"the session is not on disk",
			{
				sessionManager: {
					getSessionFile: () => undefined,
					getEntries: () => [{ type: "message" }],
				},
			},
			"this session is not saved to a file",
		],
	])("stays put while %s", async (_when, overrides, reason) => {
		const { ctx, notify, shutdown } = fakeContext(overrides);
		(ctx.ui as unknown as { notify: unknown }).notify = notify;
		await moveIntoZellij(ctx);
		expect(shutdown).not.toHaveBeenCalled();
		expect(notify).toHaveBeenCalledWith(`Not moved into zellij: ${reason}`, "warning");
	});

	it("stays put with a zellij that is too old", async () => {
		execFile.mockImplementation((...args: unknown[]) =>
			(args.at(-1) as ExecCallback)(null, "zellij 0.45.1\n", ""),
		);
		const { ctx, notify, shutdown } = fakeContext();
		await moveIntoZellij(ctx);
		expect(shutdown).not.toHaveBeenCalled();
		expect(notify).toHaveBeenCalledWith(
			"Not moved into zellij: zellij 0.46 or later is needed",
			"warning",
		);
	});
});
