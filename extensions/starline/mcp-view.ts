/**
 * Pure data collection and bubble layout for the `mcp` pill.
 *
 * Pi's built-in MCP extension registers each connected server's tools under the
 * `mcp__<server>` namespace (`mcp__<server>__<tool>`), with the configured
 * server name as the namespace's first alias. Disabled servers and withdrawn
 * tools stay registered with `exposure: "hidden"`, so excluding hidden tools
 * leaves the servers and tools actually live in this session.
 *
 * Call counts read the active session branch: direct calls live on `toolResult`
 * messages, and calls made through `codemode` (or any other tool calling
 * `ctx.executeTool()`) live on `toolResult.nestedCalls.calls`. In-flight calls
 * from the running turn are merged by `toolCallId` so opening the bubble
 * mid-turn shows live progress without double-counting once persisted.
 */

import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { ThemeLike } from "./style";

const MCP_NAMESPACE_PREFIX = "mcp__";
const MCP_TOOL_NAME_PATTERN = /^mcp__(.+?)__(.+)$/;

/** Minimal slice of Pi's `ToolInfo` needed to group MCP servers and tools. */
export type McpToolInfo = {
	name: string;
	exposure?: string;
	namespace?: {
		name?: string;
		aliases?: readonly string[];
		description?: string;
	};
};

/** Minimal slice of Pi's `PendingNamespace` for servers still connecting. */
export type McpPendingNamespace = {
	namespace?: {
		name?: string;
		aliases?: readonly string[];
	};
	ready?: Promise<unknown>;
};

/** Minimal slice of a session branch entry for counting MCP tool calls. */
export type McpBranchEntry = {
	type?: string;
	message?: {
		role?: string;
		toolName?: string;
		toolCallId?: string;
		nestedCalls?: {
			calls?: ReadonlyArray<{ id?: string; name?: string }>;
		};
	};
};

export type McpToolSnapshot = {
	/** Short tool name within its server (e.g. `click`). */
	name: string;
	/** Full Pi tool name (e.g. `mcp__chrome_devtools__click`). */
	fullName: string;
	/** Number of times this tool was called on the active session branch. */
	calls: number;
};

export type McpServerSnapshot = {
	/** Canonical namespace id (e.g. `mcp__chrome_devtools`). */
	id: string;
	/** Display server name (e.g. `chrome-devtools`). */
	name: string;
	/** Available tools on this server, called tools first. */
	tools: McpToolSnapshot[];
	/** Total calls across all tools of this server on the active branch. */
	calls: number;
};

export type McpSnapshot = {
	servers: McpServerSnapshot[];
	/** Display names of MCP servers still connecting (not yet in `servers`). */
	pending: string[];
	totalTools: number;
	totalCalls: number;
};

type ResolvedMcpTool = {
	serverId: string;
	serverName: string;
	toolName: string;
	fullName: string;
};

function preferredAlias(aliases: readonly string[] | undefined): string | undefined {
	if (!Array.isArray(aliases)) return undefined;
	for (const alias of aliases) {
		if (typeof alias === "string" && alias.trim().length > 0) return alias.trim();
	}
	return undefined;
}

/** Resolve a registered tool to its MCP server and short tool name, or undefined if not an active MCP tool. */
function resolveMcpTool(tool: McpToolInfo): ResolvedMcpTool | undefined {
	if (!tool || typeof tool.name !== "string" || tool.name.length === 0) return undefined;
	if (tool.exposure === "hidden") return undefined;

	const nsName = tool.namespace?.name;
	if (
		typeof nsName === "string" &&
		nsName.startsWith(MCP_NAMESPACE_PREFIX) &&
		nsName.length > MCP_NAMESPACE_PREFIX.length
	) {
		const serverName =
			preferredAlias(tool.namespace?.aliases) ?? nsName.slice(MCP_NAMESPACE_PREFIX.length);
		const prefix = `${nsName}__`;
		const shortName = tool.name.startsWith(prefix)
			? tool.name.slice(prefix.length)
			: (MCP_TOOL_NAME_PATTERN.exec(tool.name)?.[2] ?? tool.name);
		return {
			serverId: nsName,
			serverName,
			toolName: shortName || tool.name,
			fullName: tool.name,
		};
	}

	const match = MCP_TOOL_NAME_PATTERN.exec(tool.name);
	if (!match) return undefined;
	const rawServer = match[1];
	const rawTool = match[2];
	if (!rawServer || !rawTool) return undefined;
	return {
		serverId: `${MCP_NAMESPACE_PREFIX}${rawServer}`,
		serverName: rawServer,
		toolName: rawTool,
		fullName: tool.name,
	};
}

/**
 * Count how many times each tool was called on `branch`, merging deduplicated
 * in-flight `liveCalls` (`toolCallId -> toolName`) from the current turn.
 */
export function collectMcpCallCounts(
	branch: readonly McpBranchEntry[],
	liveCalls?: ReadonlyMap<string, string>,
): Map<string, number> {
	const counts = new Map<string, number>();
	const seenIds = new Set<string>();

	const record = (toolName: string | undefined, callId: string | undefined) => {
		if (typeof toolName !== "string" || toolName.length === 0) return;
		if (typeof callId === "string" && callId.length > 0) {
			if (seenIds.has(callId)) return;
			seenIds.add(callId);
		}
		counts.set(toolName, (counts.get(toolName) ?? 0) + 1);
	};

	for (const entry of branch) {
		if (entry?.type !== "message") continue;
		const message = entry.message;
		if (message?.role !== "toolResult") continue;
		record(message.toolName, message.toolCallId);
		const nested = message.nestedCalls?.calls;
		if (Array.isArray(nested)) {
			for (const call of nested) {
				if (call) record(call.name, call.id);
			}
		}
	}

	if (liveCalls) {
		for (const [callId, toolName] of liveCalls) {
			record(toolName, callId);
		}
	}

	return counts;
}

/** Build the MCP snapshot for the current session: connected servers, tools and call counts. */
export function collectMcpSnapshot(input: {
	allTools: readonly McpToolInfo[];
	pendingNamespaces?: readonly McpPendingNamespace[];
	branch: readonly McpBranchEntry[];
	liveCalls?: ReadonlyMap<string, string>;
}): McpSnapshot {
	const callCounts = collectMcpCallCounts(input.branch, input.liveCalls);
	const grouped = new Map<
		string,
		{ id: string; name: string; tools: Map<string, McpToolSnapshot> }
	>();

	for (const tool of input.allTools) {
		const resolved = resolveMcpTool(tool);
		if (!resolved) continue;
		let server = grouped.get(resolved.serverId);
		if (!server) {
			server = { id: resolved.serverId, name: resolved.serverName, tools: new Map() };
			grouped.set(resolved.serverId, server);
		}
		if (!server.tools.has(resolved.fullName)) {
			server.tools.set(resolved.fullName, {
				name: resolved.toolName,
				fullName: resolved.fullName,
				calls: callCounts.get(resolved.fullName) ?? 0,
			});
		}
	}

	const servers: McpServerSnapshot[] = [];
	let totalTools = 0;
	let totalCalls = 0;

	for (const server of grouped.values()) {
		const tools = [...server.tools.values()].sort(
			(a, b) => b.calls - a.calls || a.name.localeCompare(b.name),
		);
		const calls = tools.reduce((sum, tool) => sum + tool.calls, 0);
		totalTools += tools.length;
		totalCalls += calls;
		servers.push({ id: server.id, name: server.name, tools, calls });
	}
	servers.sort((a, b) => a.name.localeCompare(b.name));

	const pendingSet = new Set<string>();
	for (const entry of input.pendingNamespaces ?? []) {
		const nsName = entry?.namespace?.name;
		if (
			typeof nsName !== "string" ||
			!nsName.startsWith(MCP_NAMESPACE_PREFIX) ||
			nsName.length <= MCP_NAMESPACE_PREFIX.length
		) {
			continue;
		}
		if (grouped.has(nsName)) continue;
		const displayName =
			preferredAlias(entry.namespace?.aliases) ?? nsName.slice(MCP_NAMESPACE_PREFIX.length);
		if (displayName) pendingSet.add(displayName);
	}
	const pending = [...pendingSet].sort((a, b) => a.localeCompare(b));

	return { servers, pending, totalTools, totalCalls };
}

/** Compact fingerprint of connected/pending MCP state for change detection without sorting. */
export function mcpStateFingerprint(
	allTools: readonly McpToolInfo[],
	pendingNamespaces?: readonly McpPendingNamespace[],
): string {
	const servers = new Set<string>();
	let toolCount = 0;
	for (const tool of allTools) {
		const resolved = resolveMcpTool(tool);
		if (!resolved) continue;
		servers.add(resolved.serverId);
		toolCount += 1;
	}
	let pendingCount = 0;
	for (const entry of pendingNamespaces ?? []) {
		const nsName = entry?.namespace?.name;
		if (
			typeof nsName === "string" &&
			nsName.startsWith(MCP_NAMESPACE_PREFIX) &&
			nsName.length > MCP_NAMESPACE_PREFIX.length &&
			!servers.has(nsName)
		) {
			pendingCount += 1;
		}
	}
	return `${servers.size}:${toolCount}:${pendingCount}`;
}

/** What the footer pill shows. Empty hides the pill when no MCP servers are connected. */
export function mcpPillText(snapshot: Pick<McpSnapshot, "servers">, icon: string): string {
	const count = snapshot.servers.length;
	if (count === 0) return "";
	return icon ? `${icon} ${count}` : `${count} mcp`;
}

function plural(count: number, singular: string, pluralWord: string): string {
	return count === 1 ? singular : pluralWord;
}

export function mcpBubbleTitle(snapshot: McpSnapshot): string {
	if (snapshot.servers.length === 0) {
		return snapshot.pending.length > 0 ? "MCP · connecting" : "MCP";
	}
	const parts = [
		"MCP",
		`${snapshot.servers.length} ${plural(snapshot.servers.length, "server", "servers")}`,
		`${snapshot.totalTools} ${plural(snapshot.totalTools, "tool", "tools")}`,
	];
	if (snapshot.totalCalls > 0) {
		parts.push(`${snapshot.totalCalls} ${plural(snapshot.totalCalls, "call", "calls")}`);
	}
	return parts.join(" · ");
}

function serverSummary(server: McpServerSnapshot): string {
	const tools = `${server.tools.length} ${plural(server.tools.length, "tool", "tools")}`;
	return server.calls > 0 ? `${tools} · ${server.calls}×` : tools;
}

function paint(theme: ThemeLike | undefined, color: string, text: string): string {
	if (!theme) return text;
	try {
		return theme.fg(color, text);
	} catch {
		return text;
	}
}

function paintBold(theme: ThemeLike | undefined, text: string): string {
	if (!theme?.bold) return text;
	try {
		return theme.bold(text);
	} catch {
		return text;
	}
}

function formatSplitRow(left: string, right: string, width: number, rightStyled = right): string {
	const rightCols = visibleWidth(right);
	const maxLeft = Math.max(1, width - rightCols - 2);
	const clipped = visibleWidth(left) > maxLeft ? truncateToWidth(left, maxLeft, "…") : left;
	const gap = Math.max(2, width - visibleWidth(clipped) - rightCols);
	return `${clipped}${" ".repeat(gap)}${rightStyled}`;
}

/** Inner row width that keeps server headers and tool counts cleanly aligned without wrapping. */
export function mcpRowWidth(snapshot: McpSnapshot, maxInnerWidth: number): number {
	const title = mcpBubbleTitle(snapshot);
	let widest = Math.max(28, visibleWidth(title) + 2);
	const collapsible = snapshot.servers.length > 1;

	for (const server of snapshot.servers) {
		const left = collapsible ? `▾ ${server.name}` : server.name;
		widest = Math.max(widest, visibleWidth(left) + 2 + visibleWidth(serverSummary(server)));
		for (const tool of server.tools) {
			widest = Math.max(widest, 2 + visibleWidth(tool.name) + 2 + visibleWidth(`${tool.calls}×`));
		}
	}
	for (const name of snapshot.pending) {
		widest = Math.max(widest, visibleWidth(`◌ ${name}`) + 2 + visibleWidth("connecting…"));
	}

	return Math.max(24, Math.min(maxInnerWidth, widest));
}

export type McpBubbleRow = { text: string } | { text: string; serverId: string };

/** Build the bubble's rows: each server with its tool count, followed by each tool and its call count. */
export function renderMcpBubbleRows(
	snapshot: McpSnapshot,
	options: {
		width: number;
		collapsed?: ReadonlySet<string>;
		theme?: ThemeLike;
	},
): McpBubbleRow[] {
	const { width, collapsed, theme } = options;
	if (snapshot.servers.length === 0 && snapshot.pending.length === 0) {
		return [{ text: "No MCP servers connected." }];
	}

	const rows: McpBubbleRow[] = [];
	const collapsible = snapshot.servers.length > 1;

	snapshot.servers.forEach((server, index) => {
		if (index > 0) rows.push({ text: "" });
		const summary = serverSummary(server);
		const isCollapsed = collapsible && collapsed?.has(server.id) === true;

		if (collapsible) {
			// Target rows stay free of embedded ANSI so the bubble's selected-row
			// highlight fills the entire row cleanly.
			const header = formatSplitRow(`${isCollapsed ? "▸" : "▾"} ${server.name}`, summary, width);
			rows.push({ text: header, serverId: server.id });
		} else {
			rows.push({ text: paintBold(theme, formatSplitRow(server.name, summary, width)) });
		}

		if (isCollapsed) return;

		for (const tool of server.tools) {
			const countLabel = `${tool.calls}×`;
			if (tool.calls > 0) {
				rows.push({
					text: formatSplitRow(
						`  ${tool.name}`,
						countLabel,
						width,
						paint(theme, "accent", countLabel),
					),
				});
			} else {
				rows.push({
					text: paint(theme, "dim", formatSplitRow(`  ${tool.name}`, countLabel, width)),
				});
			}
		}
	});

	if (snapshot.pending.length > 0) {
		if (rows.length > 0) rows.push({ text: "" });
		for (const name of snapshot.pending) {
			rows.push({
				text: paint(theme, "dim", formatSplitRow(`◌ ${name}`, "connecting…", width)),
			});
		}
	}

	return rows;
}
