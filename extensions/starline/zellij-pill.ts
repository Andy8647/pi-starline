/**
 * The `zellij` pill: the name of the zellij session Pi runs in, and a bubble
 * with the zellij actions worth having one click away.
 *
 * The name comes from the environment zellij gives every pane, so the pill costs
 * no process and no polling. The trade is that a session renamed while Pi runs
 * keeps its old name here until Pi restarts. The actions still reach it: zellij
 * resolves the old name.
 *
 * Outside zellij the pill is the icon alone, and its bubble offers to move this
 * session into zellij. Without zellij installed there is no pill.
 */

import { execFile } from "node:child_process";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { sanitizeExtensionStatusText } from "./extension-status";
import { type PillAnchor, showPillBubble } from "./pill-bubble";
import { canMoveIntoZellij, moveIntoZellij } from "./zellij-move";

/**
 * What the bubble offers, as `zellij action` arguments. Nothing here closes a
 * pane, a tab or the session: Pi lives in one of them, and a misplaced click
 * must not end it.
 */
export const ZELLIJ_ACTIONS: ReadonlyArray<{ label: string; args: readonly string[] }> = [
	{ label: "Detach", args: ["detach"] },
	{ label: "New tab", args: ["new-tab"] },
	{ label: "Split right", args: ["new-pane", "--direction", "right"] },
	{ label: "Split down", args: ["new-pane", "--direction", "down"] },
	{ label: "Toggle floating panes", args: ["toggle-floating-panes"] },
	{ label: "Toggle fullscreen", args: ["toggle-fullscreen"] },
	{ label: "Toggle key hints bar", args: ["toggle-bars", "status-bar"] },
];

function zellijSessionName(): string {
	return sanitizeExtensionStatusText(process.env.ZELLIJ_SESSION_NAME ?? "");
}

/** What the footer pill draws. Empty, which hides the pill, where zellij is not installed. */
export function zellijPillLabel(icon: string): string {
	const name = zellijSessionName();
	if (!name) return canMoveIntoZellij() ? icon || "zellij" : "";
	return icon ? `${icon} ${name}` : name;
}

function runZellijAction(ctx: ExtensionContext, label: string, args: readonly string[]): void {
	// New panes and tabs open in the directory `zellij action` is called from.
	execFile("zellij", ["action", ...args], { cwd: ctx.cwd }, (error, _stdout, stderr) => {
		if (!error) return;
		const reason = sanitizeExtensionStatusText(stderr) || error.message;
		ctx.ui.notify(`zellij: ${label} failed: ${reason}`, "warning");
	});
}

/**
 * Hide zellij's bottom bar while Pi is on screen. This is state of the running
 * zellij session, not of its config, and it covers every tab of that session:
 * zellij has no narrower scope.
 */
export function hideZellijStatusBar(ctx: ExtensionContext): void {
	if (zellijSessionName()) runZellijAction(ctx, "Hide key hints bar", ["hide-bars", "status-bar"]);
}

/** Bring the bar back. Awaited on quit, and capped so that zellij cannot hold Pi open. */
export function restoreZellijBars(): Promise<void> {
	if (!zellijSessionName()) return Promise.resolve();
	return new Promise((resolve) => {
		execFile("zellij", ["action", "show-bars"], { timeout: 1000 }, () => resolve());
	});
}

/** Open the bubble for the `zellij` pill. */
export function showZellijBubble(ctx: ExtensionContext, pill?: PillAnchor): void {
	const name = zellijSessionName();
	if (!name) {
		if (!canMoveIntoZellij()) {
			if (ctx.hasUI) ctx.ui.notify("Pi is not running inside zellij", "info");
			return;
		}
		showPillBubble(
			ctx,
			{
				title: "zellij",
				body: [{ text: "Move into zellij", onSelect: () => void moveIntoZellij(ctx) }],
				underlineTargets: false,
			},
			pill,
		);
		return;
	}
	showPillBubble(
		ctx,
		{
			title: name,
			body: ZELLIJ_ACTIONS.map(({ label, args }) => ({
				text: label,
				onSelect: () => runZellijAction(ctx, label, args),
			})),
			underlineTargets: false,
		},
		pill,
	);
}
