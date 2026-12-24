/**
 * The `mcp` pill: live MCP server count in the footer, and a bubble listing
 * every connected server, its tool count, and each tool's session call count.
 *
 * Reads only Pi's in-memory tool registry (`pi.getAllTools()`), pending
 * namespaces (`pi.getPendingNamespaces()`), and the active session branch — no
 * network requests, no subprocesses, and no `mcp_servers_change` handler (which
 * Pi treats as claiming ownership of connecting extension-registered servers).
 */

import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	collectMcpSnapshot,
	type McpBranchEntry,
	type McpPendingNamespace,
	type McpSnapshot,
	type McpToolInfo,
	mcpBubbleTitle,
	mcpPillText,
	mcpRowWidth,
	mcpStateFingerprint,
	renderMcpBubbleRows,
} from "./mcp-view";
import {
	type PillAnchor,
	type PillBubbleHandle,
	type StarlineBubbleContent,
	type StarlineBubbleLine,
	showPillBubble,
} from "./pill-bubble";
import type { ThemeLike } from "./style";

/** Extension-level reads the MCP pill needs (`pi` lives in `index.ts`, not on `ExtensionContext`). */
export type McpApi = {
	allTools(): readonly McpToolInfo[];
	pendingNamespaces?(): readonly McpPendingNamespace[];
	requestRender?: () => void;
};

const BUBBLE_MAX_WIDTH = 64;
const LIVE_REFRESH_MS = 1_000;

let api: McpApi | undefined;
/** In-flight tool calls of the running turn (`toolCallId -> toolName`). */
const liveCalls = new Map<string, string>();
/** Pending-namespace readiness promises already hooked to trigger a footer repaint. */
const watchedReady = new WeakSet<Promise<unknown>>();
/** Incremented on session reset so late settlements from an old session do nothing. */
let generation = 0;

export function setMcpApi(next: McpApi | undefined): void {
	api = next;
}

/** Record a tool call as it starts so mid-turn reads see calls before persistence. */
export function observeMcpToolCallStart(
	toolCallId: string | undefined,
	toolName: string | undefined,
): void {
	if (!toolCallId || !toolName) return;
	liveCalls.set(toolCallId, toolName);
}

/** Drop in-flight calls once the turn ends and Pi has persisted the branch entries. */
export function clearLiveMcpCalls(): void {
	liveCalls.clear();
}

/** Reset session-scoped call tracking and retire pending watchers from the old session. */
export function resetMcpState(): void {
	liveCalls.clear();
	generation += 1;
}

function safeAllTools(): readonly McpToolInfo[] {
	try {
		return api?.allTools() ?? [];
	} catch {
		return [];
	}
}

function safePendingNamespaces(): readonly McpPendingNamespace[] {
	try {
		return api?.pendingNamespaces?.() ?? [];
	} catch {
		return [];
	}
}

function safeBranch(ctx: ExtensionContext): readonly McpBranchEntry[] {
	try {
		return (
			(
				ctx.sessionManager as { getBranch?: () => readonly McpBranchEntry[] } | undefined
			)?.getBranch?.() ?? []
		);
	} catch {
		return [];
	}
}

/**
 * Repaint the footer as soon as any connecting MCP server settles (connects or
 * fails), without polling or registering an `mcp_servers_change` handler.
 */
export function watchPendingMcpNamespaces(): void {
	const currentGeneration = generation;
	for (const pending of safePendingNamespaces()) {
		const nsName = pending?.namespace?.name;
		const ready = pending?.ready;
		if (
			typeof nsName !== "string" ||
			!nsName.startsWith("mcp__") ||
			!ready ||
			typeof ready.then !== "function" ||
			watchedReady.has(ready)
		) {
			continue;
		}
		watchedReady.add(ready);
		const onSettled = () => {
			if (generation !== currentGeneration) return;
			watchPendingMcpNamespaces();
			api?.requestRender?.();
		};
		// Use two-arg `.then(onSettled, onSettled)` rather than `.finally()` so a
		// failed server connection never produces an unhandled rejection.
		void ready.then(onSettled, onSettled);
	}
}

/** Lightweight fingerprint of connected/pending MCP state for change detection. */
export function mcpFingerprint(): string {
	return mcpStateFingerprint(safeAllTools(), safePendingNamespaces());
}

/** Build the current MCP snapshot for `ctx`. */
export function currentMcpSnapshot(ctx: ExtensionContext): McpSnapshot {
	return collectMcpSnapshot({
		allTools: safeAllTools(),
		pendingNamespaces: safePendingNamespaces(),
		branch: safeBranch(ctx),
		liveCalls,
	});
}

/** What the footer pill draws. Empty hides the pill when no MCP servers are connected. */
export function mcpPillLabel(icon: string): string {
	try {
		watchPendingMcpNamespaces();
		const snapshot = collectMcpSnapshot({
			allTools: safeAllTools(),
			branch: [],
		});
		return mcpPillText(snapshot, icon);
	} catch {
		return "";
	}
}

function innerWidthBudget(pill?: PillAnchor): number {
	const columns = pill?.terminalWidth ?? process.stdout.columns ?? 80;
	return Math.max(24, Math.min(BUBBLE_MAX_WIDTH - 4, columns - 8));
}

function themeOf(ctx: ExtensionContext): ThemeLike | undefined {
	try {
		return ctx.hasUI ? (ctx.ui.theme as ThemeLike | undefined) : undefined;
	} catch {
		return undefined;
	}
}

/** Open the bubble for the `mcp` pill. */
export function showMcpBubble(ctx: ExtensionContext, pill?: PillAnchor): void {
	watchPendingMcpNamespaces();
	const collapsed = new Set<string>();
	let handle: PillBubbleHandle | undefined;

	const buildContent = (): StarlineBubbleContent => {
		const snapshot = currentMcpSnapshot(ctx);
		const width = mcpRowWidth(snapshot, innerWidthBudget(pill));
		const rows = renderMcpBubbleRows(snapshot, {
			width,
			collapsed,
			theme: themeOf(ctx),
		});

		const body: StarlineBubbleLine[] = rows.map((row) => {
			if (!("serverId" in row)) return row.text;
			const serverId = row.serverId;
			return {
				text: row.text,
				keepOpen: true,
				onSelect: () => {
					if (collapsed.has(serverId)) collapsed.delete(serverId);
					else collapsed.add(serverId);
					handle?.refresh();
				},
			};
		});

		return {
			title: mcpBubbleTitle(snapshot),
			body,
			hint: snapshot.servers.length > 1 ? "click a server to fold" : undefined,
			maxWidth: BUBBLE_MAX_WIDTH,
			underlineTargets: false,
		};
	};

	handle = showPillBubble(ctx, buildContent, pill);
	if (!handle.isOpen()) return;
	const timer = setInterval(() => {
		if (!handle?.isOpen()) {
			clearInterval(timer);
			return;
		}
		handle.refresh();
	}, LIVE_REFRESH_MS);
	timer.unref?.();
	handle.onClose(() => clearInterval(timer));
}
