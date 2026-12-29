import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ExecCallback = (error: Error | null, stdout: string, stderr: string) => void;
const execFile = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:child_process")>()),
	execFile,
}));

import { defaultConfig, mergeConfig } from "../extensions/starline/config";
import { closePillBubble } from "../extensions/starline/pill-bubble";
import {
	hideZellijStatusBar,
	restoreZellijBars,
	showZellijBubble,
	zellijPillLabel,
} from "../extensions/starline/zellij-pill";

const strip = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, "");

type Bubble = {
	render(width: number): string[];
	handleMouse(event: { type: string; x: number; y: number; width: number }): unknown;
};

function fakeContext() {
	const custom = vi.fn(async () => undefined);
	const notify = vi.fn();
	const theme = { fg: (_: string, text: string) => text, bold: (text: string) => text };
	const ctx = { hasUI: true, cwd: "/work/project", ui: { custom, theme, notify } };
	return { ctx: ctx as unknown as Parameters<typeof showZellijBubble>[0], custom, notify };
}

function openBubble(
	custom: ReturnType<typeof vi.fn>,
	width = 40,
): { bubble: Bubble; rows: string[] } {
	const factory = custom.mock.calls.at(-1)?.[0] as (...args: unknown[]) => Bubble;
	const bubble = factory(
		{ requestRender: vi.fn(), terminal: { columns: 80, rows: 40 } },
		{},
		{},
		vi.fn(),
	);
	return { bubble, rows: bubble.render(width).map(strip) };
}

function click(label: string) {
	const { ctx, custom, notify } = fakeContext();
	showZellijBubble(ctx);
	const { bubble, rows } = openBubble(custom);
	const y = rows.findIndex((row) => row.includes(label));
	expect(y).toBeGreaterThan(0);
	bubble.handleMouse({ type: "click", x: 4, y, width: 40 });
	return { notify };
}

describe("zellij pill", () => {
	beforeEach(() => {
		execFile.mockReset();
		vi.stubEnv("ZELLIJ_SESSION_NAME", "calm-bee");
		vi.stubEnv("PATH", "/nowhere");
	});
	afterEach(() => {
		closePillBubble();
		vi.unstubAllEnvs();
	});

	it("shows the session name inside zellij and nothing where zellij is missing", () => {
		expect(zellijPillLabel("Z")).toBe("Z calm-bee");
		expect(zellijPillLabel("")).toBe("calm-bee");
		vi.stubEnv("ZELLIJ_SESSION_NAME", undefined);
		expect(zellijPillLabel("Z")).toBe("");
	});

	it("is not in the default bar", () => {
		expect(defaultConfig.pill.segments).not.toContain("zellij");
	});

	it("runs the clicked action through zellij, in Pi's directory", () => {
		click("Detach");
		expect(execFile).toHaveBeenCalledTimes(1);
		expect(execFile.mock.calls[0]?.slice(0, 3)).toEqual([
			"zellij",
			["action", "detach"],
			{ cwd: "/work/project" },
		]);
		click("Split right");
		expect(execFile.mock.calls[1]?.[1]).toEqual(["action", "new-pane", "--direction", "right"]);
	});

	it("reports what zellij said when an action fails", () => {
		const { notify } = click("New tab");
		const done = execFile.mock.calls[0]?.at(-1) as ExecCallback;
		done(null, "", "");
		expect(notify).not.toHaveBeenCalled();
		done(new Error("Command failed"), "", "no such session\n");
		expect(notify).toHaveBeenCalledWith("zellij: New tab failed: no such session", "warning");
	});

	it("says so instead of opening a bubble where zellij is missing", () => {
		vi.stubEnv("ZELLIJ_SESSION_NAME", undefined);
		const { ctx, custom, notify } = fakeContext();
		showZellijBubble(ctx);
		expect(custom).not.toHaveBeenCalled();
		expect(notify).toHaveBeenCalledWith("Pi is not running inside zellij", "info");
	});

	it("hides only the bottom bar, and only inside zellij", async () => {
		const { ctx } = fakeContext();
		hideZellijStatusBar(ctx);
		expect(execFile.mock.calls[0]?.[1]).toEqual(["action", "hide-bars", "status-bar"]);
		execFile.mockImplementation((...args: unknown[]) =>
			(args.at(-1) as ExecCallback)(null, "", ""),
		);
		await restoreZellijBars();
		expect(execFile.mock.calls[1]?.[1]).toEqual(["action", "show-bars"]);
		vi.stubEnv("ZELLIJ_SESSION_NAME", undefined);
		hideZellijStatusBar(ctx);
		await restoreZellijBars();
		expect(execFile).toHaveBeenCalledTimes(2);
	});

	it("leaves zellij's bar alone unless asked", () => {
		expect(mergeConfig({}).zellij.hideStatusBar).toBe(false);
		expect(mergeConfig({ zellij: { hideStatusBar: "yes" } }).zellij.hideStatusBar).toBe(false);
		expect(mergeConfig({ zellij: { hideStatusBar: true } }).zellij.hideStatusBar).toBe(true);
	});
});
