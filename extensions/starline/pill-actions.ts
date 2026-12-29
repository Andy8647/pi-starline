/**
 * What clicking a pill does.
 *
 * One table, keyed by segment. A segment with no entry stays a label:
 * `handleMouse` returns undefined for it and the click falls through to Pi, so an
 * inert pill swallows nothing. Every entry also answers to a `/starline`
 * subcommand of the same name, which is what makes the keyboard path real rather
 * than aspirational.
 *
 * An action receives the anchor of the pill it was called for, so anything it
 * shows can be placed against that pill. The bubble itself lives in
 * `pill-bubble.ts` and is shared: this file only decides what goes in it.
 */

import { existsSync } from "node:fs";
import {
	copyToClipboard,
	type ExtensionContext,
	type SlashCommandInfo,
} from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";
import { showBalanceBubble } from "./balance-pill";
import { statusCommandName } from "./config";
import { collectContextBreakdown, contextBubbleContent, probeFor } from "./context-breakdown";
import { activeContextSnapshot } from "./context-live";
import { activeGitStatus } from "./git-live";
import {
	cycleThinkingLevel,
	readPendingMessages,
	readThinkingLevels,
	setThinkingLevel,
} from "./live-session";
import { showMcpBubble } from "./mcp-pill";
import { activeEditor } from "./mouse/editor-mouse";
import { type PackageSummary, packageBubbleContent, readPackageSummary } from "./package-summary";
import { OVERFLOW_PILL_KEY } from "./pill";
import { externalPillAction } from "./pill-api";
import {
	closePillBubble,
	type PillAnchor,
	type PillBubbleContent,
	type PillBubbleHandle,
	type StarlineBubbleContent,
	showPillBubble,
} from "./pill-bubble";
import { PILL_SEGMENT_VARIABLES } from "./pill-config";
import { activePillOverflowRows } from "./pill-overflow";
import { showPulls } from "./pull-bubble";
import type { ThemeLike } from "./style";
import { type FleetSnapshot, getActiveSubagentFleet } from "./subagent-fleet";
import { activeTpsHistory, tpsBubbleContent } from "./tps-history";
import { jumpToLatestMessage, jumpToPreviousPrompt } from "./transcript-jump";
import { showTreeBubble } from "./tree-pill";
import { showZellijBubble } from "./zellij-pill";

/** What an action gets: the session, and where the pill is if a click found it. */
export type PillActionContext = {
	ctx: ExtensionContext;
	/**
	 * Geometry and colours of the pill this action belongs to. Absent when the
	 * command path runs while the pill is not on screen (text footer, or the
	 * segment removed from `pill.segments`); bubbles then fall back to centred.
	 */
	pill?: PillAnchor;
	/**
	 * How the action was reached. A click can offer a choice in the bubble; the
	 * `/starline` command has no pointer to make one with, so an action that
	 * offers choices does something direct instead.
	 */
	via: "click" | "command";
};

export type PillAction = (context: PillActionContext) => void | Promise<void>;

/**
 * Whether the session is holding messages for the running turn.
 *
 * The public surface is a boolean. Guarded rather than assumed: a build without
 * it, or a context that has gone stale after a session swap, must leave the pill
 * out instead of taking the footer's render down with it.
 */
export function hasQueuedMessages(ctx: ExtensionContext): boolean {
	try {
		const read = (ctx as ExtensionContext & { hasPendingMessages?: () => boolean })
			.hasPendingMessages;
		return typeof read === "function" && read.call(ctx) === true;
	} catch {
		return false;
	}
}

/**
 * The queue pill's text: the icon and how many messages wait (`<icon> 3`). The
 * count needs the live session; without it the pill still says `queued`. With no
 * icon (ascii mode) the number keeps its word, `3 queued`, so a bare digit never
 * stands in the bar unexplained.
 */
export function queuedSegmentText(ctx: ExtensionContext, icon = ""): string {
	if (!hasQueuedMessages(ctx)) return "";
	const pending = readPendingMessages();
	const count = pending ? pending.steering.length + pending.followUp.length : 0;
	if (count > 0) return icon ? `${icon} ${count}` : `${count} queued`;
	return icon ? `${icon} queued` : "queued";
}

/** How often an open bubble whose numbers move re-reads them. */
const LIVE_BUBBLE_INTERVAL_MS = 1_000;

/**
 * Re-run `tick` every second while `handle` is open, then stop. The timer never
 * keeps Pi alive on its own, and stops itself if the bubble has already gone.
 */
function whileOpen(handle: PillBubbleHandle, tick: () => void): void {
	if (!handle.isOpen()) return;
	const timer = setInterval(() => {
		if (!handle.isOpen()) {
			clearInterval(timer);
			return;
		}
		tick();
	}, LIVE_BUBBLE_INTERVAL_MS);
	timer.unref?.();
	handle.onClose(() => clearInterval(timer));
}

/**
 * Cap on listed messages. More than a few turns a bubble into a wall, and the
 * count in the title already says how many there are.
 */
const MAX_LISTED_MESSAGES = 3;
/** Roughly what fits in the widest bubble, bullet included, before wrapping. */
const MAX_MESSAGE_COLUMNS = 58;

function oneLine(message: string): string {
	const collapsed = message.replace(/\s+/gu, " ").trim();
	return truncateToWidth(collapsed, MAX_MESSAGE_COLUMNS, "…");
}

/**
 * What the queue bubble says: the count and the messages when the live session
 * is readable, and the behaviour when it is not.
 */
export function queuedBubbleContent(): PillBubbleContent {
	const pending = readPendingMessages();
	if (!pending) {
		return {
			title: "Queued messages",
			body: [
				"Messages you send while the agent is working wait until the current turn ends, then get delivered.",
				"This build of Pi does not expose them to the extension, so the count and the text are unknown.",
			],
		};
	}

	const messages = [...pending.steering, ...pending.followUp];
	// The bubble stays open while the turn ends and the queue drains under it.
	if (messages.length === 0) {
		return { title: "Queued messages", body: ["Nothing is queued."] };
	}
	const listed = messages.slice(0, MAX_LISTED_MESSAGES).map((message) => `· ${oneLine(message)}`);
	if (messages.length > listed.length) {
		listed.push(`· +${messages.length - listed.length} more`);
	}
	return {
		title: `${messages.length} message${messages.length === 1 ? "" : "s"} queued`,
		body: listed,
	};
}

function showQueuedMessages({ ctx, pill }: PillActionContext): void {
	if (!hasQueuedMessages(ctx)) {
		// The pill only exists while something is queued; the command does not.
		if (ctx.hasUI) ctx.ui.notify("No messages are queued", "info");
		return;
	}
	// Live: the queue drains as the turn ends, and new messages join it.
	const handle = showPillBubble(ctx, queuedBubbleContent, pill);
	whileOpen(handle, () => handle.refresh());
}

function thinkingUnavailable(ctx: ExtensionContext): PillBubbleContent {
	const current = ctx.thinkingLevel ?? "";
	return {
		title: "Thinking",
		body: current
			? [`Current level: ${current}.`, "This session cannot change it from here."]
			: ["This model has no thinking level to change."],
	};
}

/**
 * What the thinking pill's bubble offers: every level the model supports, the
 * current one marked and the others clickable. Picking one closes the bubble;
 * the footer re-renders from `thinking_level_select`, so the pill itself is the
 * confirmation.
 */
export function thinkingPickerContent(ctx: ExtensionContext): PillBubbleContent {
	const read = readThinkingLevels();
	if (!read) return thinkingUnavailable(ctx);
	return {
		title: "Thinking",
		body: read.levels.map((level) =>
			// Every level is a target, the current one too: the bubble opens with it
			// selected, so ↑/↓ move from where you are. Choosing it changes nothing.
			level === read.current
				? { text: `● ${level}`, current: true, onSelect: () => {} }
				: {
						text: `○ ${level}`,
						onSelect: () => {
							if (!setThinkingLevel(level) && ctx.hasUI) {
								ctx.ui.notify(`Could not switch thinking to ${level}`, "error");
							}
						},
					},
		),
		hint: "↑↓ enter · click",
	};
}

/**
 * A click opens the level list; it changes nothing until a level is picked, so
 * looking is free. The command has no pointer to pick with, so it steps to the
 * next level and says where it landed.
 */
function showThinkingLevel({ ctx, pill, via }: PillActionContext): void {
	if (via === "click") {
		showPillBubble(ctx, thinkingPickerContent(ctx), pill);
		return;
	}
	const cycled = cycleThinkingLevel();
	showPillBubble(
		ctx,
		cycled
			? { title: "Thinking", body: [`${cycled.from} → ${cycled.to}`] }
			: thinkingUnavailable(ctx),
		pill,
	);
}

/** The parts of a Pi model the picker reads. */
export type PickableModel = { provider: string; id: string; name?: string };

/** A model offered by the picker, with the thinking level its scope pins, if any. */
export type ModelChoice = { model: PickableModel; thinkingLevel?: string };

/**
 * Switch the session's model. Registered by the extension entry, which holds `pi`;
 * an action only gets the context, and `setModel` is not on it.
 */
export type ModelSwitcher = (choice: ModelChoice) => Promise<boolean>;

let modelSwitcher: ModelSwitcher | undefined;

export function setModelSwitcher(switcher: ModelSwitcher | undefined): void {
	modelSwitcher = switcher;
}

/**
 * The slash-command surface a configured command needs, registered by the
 * extension entry, which holds `pi`: an action only gets the context, and
 * neither `getCommands` nor `sendUserMessage` is on it.
 */
export type PillCommandRunner = {
	/** The command a status key is configured with, read from the live config. */
	commandFor(key: string): string | undefined;
	/** Everything `/name` resolves to right now, for validation before sending. */
	list(): readonly Pick<SlashCommandInfo, "name" | "source">[];
	/** Send the command down Pi's own prompt path. */
	send(text: string): void;
};

let pillCommandRunner: PillCommandRunner | undefined;

export function setPillCommandRunner(runner: PillCommandRunner | undefined): void {
	pillCommandRunner = runner;
}

/** Without a model scope the picker falls back to the whole catalogue, capped. */
const MAX_UNSCOPED_MODELS = 8;

const sameModel = (a: PickableModel | undefined, b: PickableModel | undefined) =>
	a !== undefined && b !== undefined && a.provider === b.provider && a.id === b.id;

const modelLabel = (model: PickableModel) => `${model.id} · ${model.provider}`;

/**
 * What the model picker offers: the session's scoped models — the ones ctrl+p
 * cycles, from `enabledModels` or `--models` — or, with no scope, the available
 * models with auth, capped so the bubble stays a bubble. The current model is
 * always in the list.
 */
export function modelChoices(ctx: ExtensionContext): { choices: ModelChoice[]; more: number } {
	const current = ctx.model as PickableModel | undefined;
	const scoped = Array.isArray(ctx.scopedModels) ? ctx.scopedModels : [];
	if (scoped.length > 0) {
		return {
			choices: scoped.map((entry) => ({
				model: entry.model as PickableModel,
				thinkingLevel: entry.thinkingLevel,
			})),
			more: 0,
		};
	}
	let available: PickableModel[] = [];
	try {
		available = (ctx.modelRegistry?.getAvailable() ?? []) as PickableModel[];
	} catch {
		available = [];
	}
	const listed = available.slice(0, MAX_UNSCOPED_MODELS);
	// Counted before the current model is put in front: it may not be one of the
	// available ones at all, and it must not hide one that is.
	const more = Math.max(0, available.length - listed.length);
	if (current && !listed.some((model) => sameModel(model, current))) listed.unshift(current);
	return { choices: listed.map((model) => ({ model })), more };
}

async function switchModel(ctx: ExtensionContext, choice: ModelChoice): Promise<boolean> {
	let switched = false;
	try {
		switched = (await modelSwitcher?.(choice)) === true;
	} catch {
		switched = false;
	}
	if (!switched && ctx.hasUI) {
		ctx.ui.notify(`Could not switch to ${modelLabel(choice.model)}`, "error");
	}
	return switched;
}

/** The model pill's bubble: every choice, the current one marked. */
export function modelPickerContent(ctx: ExtensionContext): PillBubbleContent {
	const { choices, more } = modelChoices(ctx);
	const current = ctx.model as PickableModel | undefined;
	if (choices.length === 0 || !modelSwitcher) {
		return {
			title: "Model",
			body: [
				current ? `Current model: ${modelLabel(current)}.` : "No model is selected.",
				"Use /model to pick one.",
			],
		};
	}
	// The current model is a target too, opened selected, so ↑/↓ start from it.
	const body: PillBubbleContent["body"] = choices.map((choice) =>
		sameModel(choice.model, current)
			? { text: `● ${modelLabel(choice.model)}`, current: true, onSelect: () => {} }
			: {
					text: `○ ${modelLabel(choice.model)}`,
					onSelect: () => void switchModel(ctx, choice),
				},
	);
	if (more > 0) body.push(`+${more} more in /model`);
	return { title: "Model", body, hint: "↑↓ enter · click · /model for all" };
}

/**
 * A click opens the picker. The command steps to the next choice, the same way
 * ctrl+p cycles scoped models, and reports where it landed.
 */
async function showModels({ ctx, pill, via }: PillActionContext): Promise<void> {
	if (via === "click") {
		showPillBubble(ctx, modelPickerContent(ctx), pill);
		return;
	}
	const { choices } = modelChoices(ctx);
	const current = ctx.model as PickableModel | undefined;
	const index = choices.findIndex((choice) => sameModel(choice.model, current));
	const next = choices[(index + 1) % Math.max(1, choices.length)];
	if (!next || choices.length < 2 || !(await switchModel(ctx, next))) {
		showPillBubble(ctx, modelPickerContent(ctx), pill);
		return;
	}
	showPillBubble(
		ctx,
		{
			title: "Model",
			body: [`${current ? current.id : "none"} → ${next.model.id}`],
		},
		pill,
	);
}

/** `45s`, `3m 12s`, `1h 05m`: what a glance at a running agent needs. */
export function formatElapsed(milliseconds: number): string {
	const seconds = Math.max(0, Math.floor(milliseconds / 1000));
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
	return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function formatTokens(tokens: number): string {
	return tokens >= 1000 ? `${Math.round(tokens / 1000)}k tok` : `${tokens} tok`;
}

/**
 * One line per running agent: who, on what model, for how long, at what cost.
 * The model's provider prefix is dropped; the bubble is narrow and the name is
 * what tells two runs apart.
 */
export function subagentsBubbleContent(fleet: FleetSnapshot, now = Date.now()): PillBubbleContent {
	const listed = fleet.entries.map((entry) => {
		const name = entry.role ? `${entry.role} (${entry.agent})` : entry.agent;
		const parts = [name];
		if (entry.model) parts.push(entry.model.split("/").at(-1) ?? entry.model);
		parts.push(formatElapsed(now - entry.startedAt));
		if (entry.tokens > 0) parts.push(formatTokens(entry.tokens));
		return `· ${truncateToWidth(parts.join(" · "), MAX_MESSAGE_COLUMNS, "…")}`;
	});
	const unlisted = Math.max(fleet.omitted, fleet.totalActive - fleet.entries.length);
	if (unlisted > 0) listed.push(`· +${unlisted} more`);
	const total = fleet.totalActive;
	return {
		title: total > 0 ? `${total} subagent${total === 1 ? "" : "s"} running` : "Subagents",
		body: total > 0 ? listed : ["Nothing is running."],
		hint: "/subagents-fleet for details",
	};
}

/** How long a click waits for fresh numbers before showing the ones it has. */
const FLEET_FETCH_TIMEOUT_MS = 400;

/**
 * Ask pi-subagents for the current fleet, then show it. The pill's count may be
 * a moment old and the elapsed times always are, so the bubble asks again; a
 * slow answer falls back to the last one rather than keeping the click waiting.
 */
async function showSubagents({ ctx, pill }: PillActionContext): Promise<void> {
	const fleet = getActiveSubagentFleet();
	if (!fleet) return;
	const fresh = await fleet.fetch(FLEET_FETCH_TIMEOUT_MS);
	if (!fresh && !fleet.available()) {
		if (ctx.hasUI) ctx.ui.notify("pi-subagents is not installed or not answering", "info");
		return;
	}
	// Live: elapsed time and tokens move every second, and runs come and go. Each
	// tick asks pi-subagents again; the content reads whatever the last answer was.
	const handle = showPillBubble(ctx, () => subagentsBubbleContent(fleet.snapshot()), pill);
	let asking = false;
	whileOpen(handle, () => {
		// A slow answer skips a tick rather than stacking requests behind it.
		if (asking) return;
		asking = true;
		void fleet.fetch(LIVE_BUBBLE_INTERVAL_MS).then(() => {
			asking = false;
			handle.refresh();
		});
	});
}

/** md-content_copy and fa-check, the pair pi-tidy's copy chips use; words in ascii mode. */
const COPY_LABELS = { copy: "\u{f0192}", copied: "\uf00c" };
const COPY_LABELS_ASCII = { copy: "copy", copied: "copied" };
/** How long the control says the path was copied. */
const COPIED_MS = 1200;

/**
 * The session's JSONL file, once there is one: Pi names it up front but writes it
 * with the first message, and an in-memory session (`--no-session`) never has one.
 */
function writtenSessionFile(ctx: ExtensionContext): string | undefined {
	const file = ctx.sessionManager.getSessionFile();
	return file && existsSync(file) ? file : undefined;
}

function showContext({ ctx, pill }: PillActionContext): void {
	// The theme and the reads are taken on every render, so the bubble follows a
	// theme change and a model switch while it is open.
	const theme = ctx.ui.theme as unknown as ThemeLike;
	const read = () => collectContextBreakdown(probeFor(ctx));
	if (read().total <= 0 && !activeContextSnapshot()) {
		if (ctx.hasUI) ctx.ui.notify("No context usage in this session", "info");
		return;
	}
	// The top edge copies the session file's path, not its text: a path pastes into
	// anything that can read files, and a long session runs to tens of megabytes.
	let copied = false;
	const copyPath = async (file: string) => {
		try {
			await copyToClipboard(file);
		} catch (error) {
			notifyWarning(ctx, error instanceof Error ? error.message : String(error));
			return;
		}
		copied = true;
		handle.refresh();
		setTimeout(() => {
			copied = false;
			handle.refresh();
		}, COPIED_MS).unref?.();
	};
	const content = (): StarlineBubbleContent => {
		const breakdown = contextBubbleContent(read(), theme);
		const file = writtenSessionFile(ctx);
		if (!file) return breakdown;
		const labels = activeContextSnapshot()?.ascii ? COPY_LABELS_ASCII : COPY_LABELS;
		return {
			...breakdown,
			titleAction: {
				label: copied ? labels.copied : labels.copy,
				onSelect: () => void copyPath(file),
			},
		};
	};
	// Live: tokens grow while a turn streams, and the footer pushes a new
	// snapshot every render.
	const handle = showPillBubble(ctx, content, pill);
	whileOpen(handle, () => handle.refresh());
}

/**
 * The package bubble: what the version on the pill is measured against.
 *
 * The reads are async (two git processes) so the bubble opens on the last answer
 * and fills in, rather than delaying the click. Reopening in the same directory
 * starts from that answer instead of an empty bubble.
 */
let cachedSummary: { cwd: string; summary: PackageSummary } | undefined;

function showPackage({ ctx, pill }: PillActionContext): void {
	const theme = ctx.ui.theme as unknown as ThemeLike;
	let summary = cachedSummary?.cwd === ctx.cwd ? cachedSummary.summary : undefined;
	const handle = showPillBubble(
		ctx,
		() =>
			summary
				? packageBubbleContent(summary, theme)
				: { title: "Package", body: ["Reading the manifest…"] },
		pill,
	);
	void readPackageSummary(ctx.cwd).then((next) => {
		cachedSummary = { cwd: ctx.cwd, summary: next };
		summary = next;
		handle.refresh();
	});
}

function showTps({ ctx, pill }: PillActionContext): void {
	if ((activeTpsHistory()?.all().length ?? 0) === 0) {
		if (ctx.hasUI) ctx.ui.notify("No throughput measured yet", "info");
		return;
	}
	// Live: the last reply's rate lands while the bubble is open.
	const theme = ctx.ui.theme as unknown as ThemeLike;
	const handle = showPillBubble(ctx, () => tpsBubbleContent(theme), pill);
	whileOpen(handle, () => handle.refresh());
}

/** How many changed paths the bubble lists before summarising the rest. */
const MAX_LISTED_CHANGES = 12;
/** The order the bubble groups changes in: what is staged first, then the rest. */
const CHANGE_ORDER = ["M", "A", "R", "T", "D", "U", "?"];

function changeLabel(code: string): string {
	switch (code) {
		case "?":
			return "untracked";
		case "U":
			return "conflicted";
		case "A":
			return "added";
		case "R":
			return "renamed";
		case "D":
			return "deleted";
		case "T":
			return "type changed";
		default:
			return "modified";
	}
}

/**
 * What the git pill says when clicked: the branch, what is ahead/behind, and the
 * changed paths. Read-only on purpose — there is no branch switch here and no
 * staging, because an agent may be running in the same tree.
 */
export function gitBubbleContent(): PillBubbleContent {
	const status = activeGitStatus();
	if (!status) {
		return { title: "Git", body: ["No repository in this project."] };
	}

	const body: string[] = [];
	if (status.gitStateLabel) body.push(`Operation: ${status.gitStateLabel}`);
	if (status.ahead > 0 || status.behind > 0) {
		const parts: string[] = [];
		if (status.ahead > 0) parts.push(`${status.ahead} ahead`);
		if (status.behind > 0) parts.push(`${status.behind} behind`);
		body.push(parts.join(", "));
	}
	if (status.stashed > 0) body.push(`${status.stashed} stash${status.stashed === 1 ? "" : "es"}`);

	const changes = [...status.changes].sort(
		(a, b) => CHANGE_ORDER.indexOf(a.code) - CHANGE_ORDER.indexOf(b.code),
	);
	for (const change of changes.slice(0, MAX_LISTED_CHANGES)) {
		// The word rather than the porcelain letter: `?` alone is unreadable and
		// the bubble has room for one small label per line.
		body.push(
			`${changeLabel(change.code)} · ${truncateToWidth(change.path, MAX_MESSAGE_COLUMNS, "…")}`,
		);
	}
	if (changes.length > MAX_LISTED_CHANGES) {
		body.push(`+${changes.length - MAX_LISTED_CHANGES} more`);
	}
	if (changes.length === 0 && body.length === 0) {
		body.push("Working tree clean.");
	}

	// A detached HEAD has no branch to name it by, and the pill shows `HEAD` too.
	const name = status.branch ?? (status.commit?.oid ? "HEAD" : "Git");
	return {
		title: changes.length > 0 ? `${name} · ${changes.length} changed` : name,
		body,
	};
}

function showGitChanges({ ctx, pill }: PillActionContext): void {
	const status = activeGitStatus();
	if (!status) {
		if (ctx.hasUI) ctx.ui.notify("No git repository in this project", "info");
		return;
	}
	// Live while open: the agent may touch files, and the next refresh re-reads
	// them. Nothing here writes.
	const handle = showPillBubble(ctx, gitBubbleContent, pill);
	whileOpen(handle, () => handle.refresh());
}

/**
 * What the bar left out, when it had to drop pills to fit.
 *
 * The rows are the render's, so the bubble opens on the width that drew the
 * counter rather than on whatever was measured last. A row names the segment and
 * repeats the text it would have shown, which is the whole point of keeping this
 * reachable: the number is still there, one click away, instead of being clipped.
 */
function showOverflow({ ctx, pill }: PillActionContext): void {
	const rows = activePillOverflowRows();
	if (rows.length === 0) return;
	showPillBubble(
		ctx,
		() => ({
			title: `${rows.length} not on the bar`,
			body: rows.map((row) => `${overflowLabel(row.key)}  ${row.text}`),
			hint: "Widen the terminal to put them back",
		}),
		pill,
	);
}

/** `extensionStatus:procs` reads as `procs` on a row. */
function overflowLabel(key: string): string {
	const separator = key.indexOf(":");
	return separator === -1 ? key : key.slice(separator + 1);
}

function notifyWarning(ctx: ExtensionContext, message: string): void {
	if (ctx.hasUI) ctx.ui.notify(message, "warning");
}

/**
 * Run a `/command` from `extensionStatuses.commands` — the shortest way to open
 * a panel another extension already has (`procs` → `/ps`) without a bridge.
 *
 * Only an extension command is ever sent. Pi treats an unmatched `/foo` as
 * ordinary prompt text, so a typo or a stale entry would start a model turn
 * instead of reporting the mistake. The check reads the same registry Pi
 * dispatches through and runs immediately before the send, so the two cannot
 * disagree.
 */
function runConfiguredCommand(command: string, ctx: ExtensionContext): void {
	const runner = pillCommandRunner;
	if (!runner) return;
	// A bubble on screen would sit over the panel the command opens.
	closePillBubble();
	// A panel already swapped into the editor's place has focus away from the
	// draft. Sending again would clear it without disposing it; nothing to say,
	// since the user is looking at what the click asked for.
	const editor = activeEditor();
	if (editor && (editor.component as { focused?: boolean }).focused === false) return;

	const name = statusCommandName(command);
	const named = runner.list().filter((candidate) => candidate.name === name);
	// A prompt template and an extension command may share a name; the extension
	// one is what this setting is for, so the first of those wins.
	const extensionCommand = named.find((candidate) => candidate.source === "extension");
	if (!extensionCommand) {
		const other = named[0];
		notifyWarning(
			ctx,
			other
				? `/${name} is a ${other.source}, not an extension command: it would start a model turn.`
				: `No /${name} command in this session; check extensionStatuses.commands.`,
		);
		return;
	}
	runner.send(command);
}

/**
 * A pill whose click runs a configured command, or undefined when this status
 * key is not in `extensionStatuses.commands`.
 *
 * The action is built per lookup rather than cached, so a `/reload` of the config
 * is what the next click sees; the lookup itself is a keyed read.
 */
function commandPillAction(key: string): PillAction | undefined {
	const command = pillCommandRunner?.commandFor(key);
	if (!command) return undefined;
	return ({ ctx }) => runConfiguredCommand(command, ctx);
}

/**
 * Segment key → action. Segments with no entry are labels: a click on one is not
 * handled, so nothing is swallowed.
 */
export const PILL_ACTIONS: Readonly<Partial<Record<string, PillAction>>> = {
	context: showContext,
	git: showGitChanges,
	gitPr: ({ ctx, pill }) => {
		showPulls(ctx, pill);
	},
	latest: jumpToLatestMessage,
	model: showModels,
	[OVERFLOW_PILL_KEY]: showOverflow,
	packageVersion: showPackage,
	previousPrompt: jumpToPreviousPrompt,
	queue: showQueuedMessages,
	subagents: showSubagents,
	mcp: ({ ctx, pill }) => {
		showMcpBubble(ctx, pill);
	},
	thinking: showThinkingLevel,
	tps: showTps,
	balance: ({ ctx, pill }) => {
		showBalanceBubble(ctx, pill);
	},
	tree: ({ ctx, pill }) => {
		showTreeBubble(ctx, pill);
	},
	zellij: ({ ctx, pill }) => {
		showZellijBubble(ctx, pill);
	},
};

/**
 * The action for a pill span's key.
 *
 * A segment key Starline owns (a builtin segment) wins over a bridge, so a status
 * cannot hijack `queue`. The comparison ignores case because `/starline <name>`
 * lowercases its argument, and `gitPr` would otherwise only answer to the mouse.
 * The `+N` counter is not a segment and never appears in `pill.segments`, so it is
 * answered before the segment lookup. Everything else is looked up in the
 * published API, which is how `extensionStatus:<key>` pills become clickable. No
 * entry anywhere means the pill is a label and the click falls through.
 */
export function pillActionFor(key: string): PillAction | undefined {
	if (key === OVERFLOW_PILL_KEY) return PILL_ACTIONS[OVERFLOW_PILL_KEY];
	if (key in PILL_SEGMENT_VARIABLES) return PILL_ACTIONS[key];
	const lowered = key.toLowerCase();
	const segment = Object.keys(PILL_SEGMENT_VARIABLES).find(
		(name) => name.toLowerCase() === lowered,
	);
	if (segment) return PILL_ACTIONS[segment];
	// A bridge beats the configured command: code is more specific than a
	// declaration, and it is also what makes the config a default rather than a
	// rule. Layering them means a bridge that unregisters hands the click back to
	// the config instead of leaving the pill inert.
	return externalPillAction(key) ?? commandPillAction(key);
}

/**
 * Run an action from the mouse or from `/starline`, swallowing failure: a
 * throwing action must not take down the render loop that dispatched the click,
 * and the keyboard path is still available.
 */
export function runPillAction(
	action: PillAction,
	ctx: ExtensionContext,
	pill?: PillAnchor,
	via: PillActionContext["via"] = "click",
): void {
	try {
		const pending = action({ ctx, pill, via });
		if (pending) void pending.catch(() => {});
	} catch {
		// Nothing to report: the action's own guards are what keep this rare.
	}
}
