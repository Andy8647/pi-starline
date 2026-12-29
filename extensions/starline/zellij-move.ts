/**
 * Moving a Pi that runs in a plain terminal into a new zellij session.
 *
 * Pi cannot change terminals while it runs, so it quits and a new one opens the
 * same session file inside zellij. The old process becomes zellij's client
 * through `execve`, so nothing stays behind waiting for it.
 *
 * Everything that can fail is checked before Pi quits: after that there is no
 * screen left to say it on.
 */

import { execFile } from "node:child_process";
import { accessSync, constants, existsSync } from "node:fs";
import { basename, delimiter, join } from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { sanitizeExtensionStatusText } from "./extension-status";

/** Session names end up in the pill and in zellij's tab bar. */
const MAX_SESSION_NAME = 24;

/** The first zellij with every command Starline uses. */
const MIN_ZELLIJ: readonly [number, number] = [0, 46];

/**
 * zellij needs `/dev/tty` opened anew: on the descriptors Node leaves behind it
 * detaches at once.
 */
const HANDOFF_SCRIPT = 'cd "$1" && shift && exec "$@" </dev/tty >/dev/tty 2>&1';

type Handoff = { cwd: string; command: string[] };

let pendingHandoff: Handoff | undefined;
let zellijOnPath: { path: string | undefined; found: boolean } | undefined;

function hasZellij(): boolean {
	const path = process.env.PATH;
	if (zellijOnPath && zellijOnPath.path === path) return zellijOnPath.found;
	const found = (path ?? "").split(delimiter).some((dir) => {
		if (!dir) return false;
		try {
			accessSync(join(dir, "zellij"), constants.X_OK);
			return true;
		} catch {
			return false;
		}
	});
	zellijOnPath = { path, found };
	return found;
}

/** Whether this Pi could be moved at all: zellij is installed and the runtime can hand over. */
export function canMoveIntoZellij(): boolean {
	return typeof process.execve === "function" && process.platform !== "win32" && hasZellij();
}

function runZellij(args: string[]): Promise<{ ok: boolean; stdout: string; reason: string }> {
	return new Promise((resolve) => {
		execFile("zellij", args, { timeout: 5000 }, (error, stdout, stderr) => {
			resolve({
				ok: !error,
				stdout,
				reason: error ? sanitizeExtensionStatusText(stderr) || error.message : "",
			});
		});
	});
}

export function isSupportedZellij(versionOutput: string): boolean {
	const match = /(\d+)\.(\d+)/.exec(versionOutput);
	if (!match) return false;
	const major = Number(match[1]);
	const minor = Number(match[2]);
	return major > MIN_ZELLIJ[0] || (major === MIN_ZELLIJ[0] && minor >= MIN_ZELLIJ[1]);
}

/** A session name from the project directory that no other session has. */
export function sessionNameFor(cwd: string, taken: ReadonlySet<string>): string {
	const base =
		basename(cwd)
			.replace(/[^A-Za-z0-9._-]+/g, "-")
			.slice(0, MAX_SESSION_NAME)
			.replace(/^[-.]+|[-.]+$/g, "") || "pi";
	if (!taken.has(base)) return base;
	let suffix = 2;
	while (taken.has(`${base}-${suffix}`)) suffix += 1;
	return `${base}-${suffix}`;
}

/** Why the session cannot move right now, or undefined when it can. */
function blockedReason(ctx: ExtensionContext, file: string | undefined): string | undefined {
	if (!ctx.isIdle() || ctx.hasPendingMessages()) return "wait for Pi to finish first";
	if (ctx.ui.getEditorText().trim()) return "send or clear the prompt first";
	const hasMessages = ctx.sessionManager.getEntries().some((entry) => entry.type === "message");
	if (hasMessages && !file) return "this session is not saved to a file";
	return undefined;
}

function writtenSessionFile(ctx: ExtensionContext): string | undefined {
	const file = ctx.sessionManager.getSessionFile();
	return file && existsSync(file) ? file : undefined;
}

export async function moveIntoZellij(ctx: ExtensionContext): Promise<void> {
	const refuse = (reason: string) => ctx.ui.notify(`Not moved into zellij: ${reason}`, "warning");
	const blocked = blockedReason(ctx, writtenSessionFile(ctx));
	if (blocked) return refuse(blocked);

	const [version, sessions] = await Promise.all([
		runZellij(["--version"]),
		runZellij(["list-sessions", "--short"]),
	]);
	if (!version.ok) return refuse(version.reason);
	if (!isSupportedZellij(version.stdout)) {
		return refuse(`zellij ${MIN_ZELLIJ.join(".")} or later is needed`);
	}
	// A turn may have started, or a draft been typed, while zellij answered.
	const file = writtenSessionFile(ctx);
	const nowBlocked = blockedReason(ctx, file);
	if (nowBlocked) return refuse(nowBlocked);

	// `list-sessions` fails when there are none, which leaves every name free.
	const taken = new Set(sessions.stdout.split("\n").map((line) => line.trim()));
	pendingHandoff = {
		cwd: ctx.cwd,
		command: [
			"zellij",
			"attach",
			"--create",
			sessionNameFor(ctx.cwd, taken),
			// Quitting Pi then ends the session and returns to the original shell.
			"--close-on-exit",
			"--",
			process.execPath,
			...process.execArgv,
			process.argv[1] as string,
			...(file ? ["--session", file] : []),
		],
	};
	ctx.shutdown();
}

/**
 * Called when Pi quits. The switch waits for the `exit` event, after every other
 * extension has cleaned up and Pi has given the terminal back.
 */
export function completeZellijMove(): void {
	const handoff = pendingHandoff;
	if (!handoff) return;
	pendingHandoff = undefined;
	process.once("exit", (code) => {
		if (code !== 0) return;
		const env = { ...process.env };
		// Pi marks its own process with these; zellij would pass them to every pane.
		delete env.AI_AGENT;
		delete env.PI_CODING_AGENT;
		try {
			process.execve?.(
				"/bin/sh",
				["sh", "-c", HANDOFF_SCRIPT, "sh", handoff.cwd, ...handoff.command],
				env,
			);
		} catch (error) {
			process.stderr.write(`Could not start zellij: ${String(error)}\n`);
		}
	});
}
