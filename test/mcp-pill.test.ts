import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultConfig, mergeConfig } from "../extensions/starline/config";
import { ASCII_DEFAULT_ICONS, NERD_DEFAULT_ICONS } from "../extensions/starline/icons";
import {
	clearLiveMcpCalls,
	mcpFingerprint,
	mcpPillLabel,
	observeMcpToolCallStart,
	resetMcpState,
	setMcpApi,
	showMcpBubble,
	watchPendingMcpNamespaces,
} from "../extensions/starline/mcp-pill";
import {
	collectMcpCallCounts,
	collectMcpSnapshot,
	type McpBranchEntry,
	type McpToolInfo,
	mcpBubbleTitle,
	mcpPillText,
	mcpRowWidth,
	renderMcpBubbleRows,
} from "../extensions/starline/mcp-view";
import { pillActionFor } from "../extensions/starline/pill-actions";
import { closePillBubble } from "../extensions/starline/pill-bubble";
import { DEFAULT_PILL_CONFIG, PILL_SEGMENT_NAMES } from "../extensions/starline/pill-config";

const strip = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, "");

const ENTER = "\r";
const DOWN = "\x1b[B";

function mcpTool(
	server: string,
	tool: string,
	options: { exposure?: string; namespace?: boolean } = {},
): McpToolInfo {
	const nsName = `mcp__${server.replace(/-/g, "_")}`;
	const fullName = `${nsName}__${tool}`;
	return {
		name: fullName,
		exposure: options.exposure ?? "direct",
		...(options.namespace === false ? {} : { namespace: { name: nsName, aliases: [server] } }),
	};
}

function toolResultEntry(
	toolName: string,
	toolCallId: string,
	nestedCalls?: Array<{ id?: string; name?: string }>,
): McpBranchEntry {
	return {
		type: "message",
		message: {
			role: "toolResult",
			toolName,
			toolCallId,
			...(nestedCalls ? { nestedCalls: { calls: nestedCalls } } : {}),
		},
	};
}

function fakeContext(branch: readonly McpBranchEntry[] = []) {
	const custom = vi.fn(async () => undefined);
	const theme = {
		fg: (_color: string, text: string) => text,
		bold: (text: string) => text,
	};
	const ctx = {
		hasUI: true,
		ui: { custom, theme, notify: vi.fn() },
		sessionManager: { getBranch: () => branch },
	} as never;
	return { ctx, custom };
}

function openBubble(custom: ReturnType<typeof vi.fn>) {
	const factory = custom.mock.calls.at(-1)?.[0] as (
		tui: { requestRender: () => void; terminal: { rows: number } },
		theme: { fg: (_color: string, text: string) => string },
		keybindings: unknown,
		done: () => void,
	) => {
		render(width: number): string[];
		handleInput(data: string): void;
		handleMouse?(event: {
			type: string;
			x: number;
			y: number;
			wheelDelta?: number;
		}): { handled?: boolean } | undefined;
	};
	const options = custom.mock.calls.at(-1)?.[1] as {
		overlayOptions: { width: number };
	};
	const requestRender = vi.fn();
	const done = vi.fn();
	const component = factory(
		{ requestRender, terminal: { rows: 40 } },
		{ fg: (_color, text) => text },
		{},
		done,
	);
	return { component, width: options.overlayOptions.width, requestRender, done };
}

afterEach(() => {
	closePillBubble();
	setMcpApi(undefined);
	resetMcpState();
});

describe("collectMcpCallCounts", () => {
	it("counts direct tool results and nested codemode calls without double-counting live calls", () => {
		const branch: McpBranchEntry[] = [
			toolResultEntry("mcp__chrome_devtools__click", "call-1"),
			toolResultEntry("mcp__chrome_devtools__click", "call-2"),
			toolResultEntry("codemode", "cm-1", [
				{ id: "cm-1/1", name: "mcp__chrome_devtools__evaluate_script" },
				{ id: "cm-1/2", name: "mcp__chrome_devtools__click" },
				{ id: "cm-1/3", name: "read" },
			]),
			{ type: "message", message: { role: "assistant" } },
			{ type: "compaction" },
		];
		const live = new Map<string, string>([
			// Already persisted in branch: must not be counted twice.
			["call-2", "mcp__chrome_devtools__click"],
			["cm-1/1", "mcp__chrome_devtools__evaluate_script"],
			// In-flight call not persisted yet: must be included.
			["call-3", "mcp__chrome_devtools__take_snapshot"],
		]);

		const counts = collectMcpCallCounts(branch, live);
		expect(counts.get("mcp__chrome_devtools__click")).toBe(3);
		expect(counts.get("mcp__chrome_devtools__evaluate_script")).toBe(1);
		expect(counts.get("mcp__chrome_devtools__take_snapshot")).toBe(1);
	});
});

describe("collectMcpSnapshot", () => {
	it("groups connected MCP tools by server, excludes hidden and non-MCP tools, and sorts called tools first", () => {
		const allTools: McpToolInfo[] = [
			{ name: "read", exposure: "direct" },
			{ name: "list_mcp_resources", exposure: "direct" },
			// Non-MCP namespaced tools (e.g. pi-subagents) must not be treated as MCP servers.
			{ name: "subagents__run", exposure: "deferred", namespace: { name: "subagents" } },
			mcpTool("chrome-devtools", "click", { exposure: "direct" }),
			mcpTool("chrome-devtools", "fill", { exposure: "deferred" }),
			mcpTool("chrome-devtools", "evaluate_script", { exposure: "codemode" }),
			// Withdrawn/disabled tool stays registered as hidden: must be excluded.
			mcpTool("chrome-devtools", "removed_tool", { exposure: "hidden" }),
			// Disabled server whose tools are all hidden: server must not appear.
			mcpTool("disabled-srv", "ping", { exposure: "hidden" }),
			// Fallback without namespace metadata (older Pi or custom MCP extension).
			mcpTool("github", "list_prs", { namespace: false }),
			mcpTool("github", "get_issue", { namespace: false }),
			// Duplicate full name in registry is deduplicated.
			mcpTool("github", "list_prs", { namespace: false }),
		];

		const branch: McpBranchEntry[] = [
			toolResultEntry("mcp__chrome_devtools__evaluate_script", "c1"),
			toolResultEntry("mcp__chrome_devtools__evaluate_script", "c2"),
			toolResultEntry("mcp__chrome_devtools__click", "c3"),
			toolResultEntry("codemode", "cm1", [{ id: "cm1/1", name: "mcp__github__list_prs" }]),
		];

		const snapshot = collectMcpSnapshot({
			allTools,
			pendingNamespaces: [
				// Already connected: omitted from pending.
				{ namespace: { name: "mcp__chrome_devtools", aliases: ["chrome-devtools"] } },
				// Still connecting: listed in pending.
				{ namespace: { name: "mcp__linear_app", aliases: ["linear-app"] } },
				// Non-MCP pending namespace: ignored.
				{ namespace: { name: "subagents" } },
			],
			branch,
		});

		expect(snapshot.servers.map((server) => server.name)).toEqual(["chrome-devtools", "github"]);
		expect(snapshot.pending).toEqual(["linear-app"]);
		expect(snapshot.totalTools).toBe(5);
		expect(snapshot.totalCalls).toBe(4);

		const chrome = snapshot.servers[0];
		expect(chrome?.calls).toBe(3);
		expect(chrome?.tools.map((tool) => [tool.name, tool.calls])).toEqual([
			["evaluate_script", 2],
			["click", 1],
			["fill", 0],
		]);

		const github = snapshot.servers[1];
		expect(github?.calls).toBe(1);
		expect(github?.tools.map((tool) => [tool.name, tool.calls])).toEqual([
			["list_prs", 1],
			["get_issue", 0],
		]);
	});
});

describe("mcpPillText and mcpBubbleTitle", () => {
	it("hides when no MCP servers are connected and formats icon/ascii/empty-icon labels", () => {
		expect(mcpPillText({ servers: [] }, "\uf1e6")).toBe("");
		const one = { servers: [{ id: "mcp__a", name: "a", tools: [], calls: 0 }] };
		const two = {
			servers: [
				{ id: "mcp__a", name: "a", tools: [], calls: 0 },
				{ id: "mcp__b", name: "b", tools: [], calls: 0 },
			],
		};
		expect(mcpPillText(one, NERD_DEFAULT_ICONS.mcp)).toBe("\uf1e6 1");
		expect(mcpPillText(two, ASCII_DEFAULT_ICONS.mcp)).toBe("mcp 2");
		expect(mcpPillText(two, "")).toBe("2 mcp");
	});

	it("formats singular and plural titles with and without calls", () => {
		expect(mcpBubbleTitle({ servers: [], pending: [], totalTools: 0, totalCalls: 0 })).toBe("MCP");
		expect(mcpBubbleTitle({ servers: [], pending: ["docs"], totalTools: 0, totalCalls: 0 })).toBe(
			"MCP · connecting",
		);
		expect(
			mcpBubbleTitle({
				servers: [
					{
						id: "mcp__a",
						name: "a",
						tools: [{ name: "t", fullName: "mcp__a__t", calls: 0 }],
						calls: 0,
					},
				],
				pending: [],
				totalTools: 1,
				totalCalls: 0,
			}),
		).toBe("MCP · 1 server · 1 tool");
		expect(
			mcpBubbleTitle({
				servers: [
					{ id: "mcp__a", name: "a", tools: [], calls: 2 },
					{ id: "mcp__b", name: "b", tools: [], calls: 1 },
				],
				pending: [],
				totalTools: 5,
				totalCalls: 3,
			}),
		).toBe("MCP · 2 servers · 5 tools · 3 calls");
	});
});

describe("mcp bubble rendering and interaction", () => {
	it("renders a single server expanded without fold chevrons and lists every tool with its call count", () => {
		const snapshot = collectMcpSnapshot({
			allTools: [
				mcpTool("chrome-devtools", "click"),
				mcpTool("chrome-devtools", "evaluate_script"),
			],
			branch: [toolResultEntry("mcp__chrome_devtools__evaluate_script", "c1")],
		});
		const width = mcpRowWidth(snapshot, 60);
		const rows = renderMcpBubbleRows(snapshot, { width });

		expect(rows.every((row) => !("serverId" in row))).toBe(true);
		const text = rows.map((row) => row.text).join("\n");
		expect(text).toContain("chrome-devtools");
		expect(text).toContain("2 tools · 1×");
		expect(text).toContain("evaluate_script");
		expect(text).toContain("1×");
		expect(text).toContain("click");
		expect(text).toContain("0×");
	});

	it("folds and unfolds a server in place without closing the bubble when multiple servers are connected", () => {
		setMcpApi({
			allTools: () => [
				mcpTool("chrome-devtools", "click"),
				mcpTool("chrome-devtools", "take_snapshot"),
				mcpTool("github", "list_prs"),
			],
		});
		const branch: McpBranchEntry[] = [
			toolResultEntry("mcp__chrome_devtools__click", "c1"),
			toolResultEntry("mcp__chrome_devtools__click", "c2"),
		];
		const { ctx, custom } = fakeContext(branch);

		showMcpBubble(ctx);
		const { component, width, done } = openBubble(custom);

		const initial = component.render(width).map(strip).join("\n");
		expect(initial).toContain("MCP · 2 servers · 3 tools · 2 calls");
		expect(initial).toContain("▾ chrome-devtools");
		expect(initial).toContain("2 tools · 2×");
		expect(initial).toContain("click");
		expect(initial).toContain("take_snapshot");
		expect(initial).toContain("▾ github");
		expect(initial).toContain("list_prs");
		expect(initial).toContain("click a server to fold");
		expect(initial.toLowerCase()).not.toContain("esc");

		// Select the first server header and press Enter to fold it in place.
		component.handleInput(DOWN);
		component.handleInput(ENTER);
		expect(done).not.toHaveBeenCalled();

		const folded = component.render(width).map(strip).join("\n");
		expect(folded).toContain("▸ chrome-devtools");
		expect(folded).not.toContain("take_snapshot");
		expect(folded).toContain("▾ github");
		expect(folded).toContain("list_prs");

		// Press Enter again to unfold.
		component.handleInput(ENTER);
		const unfolded = component.render(width).map(strip).join("\n");
		expect(unfolded).toContain("▾ chrome-devtools");
		expect(unfolded).toContain("take_snapshot");
	});

	it("shows live in-flight calls and resets cleanly on clearLiveMcpCalls", () => {
		setMcpApi({
			allTools: () => [mcpTool("docs", "search")],
		});
		observeMcpToolCallStart("live-1", "mcp__docs__search");
		const { ctx, custom } = fakeContext([]);
		showMcpBubble(ctx);
		const { component, width } = openBubble(custom);
		expect(component.render(width).map(strip).join("\n")).toContain("1 call");

		clearLiveMcpCalls();
		closePillBubble();
		showMcpBubble(ctx);
		const reopened = openBubble(custom);
		expect(reopened.component.render(reopened.width).map(strip).join("\n")).not.toContain("1 call");
	});

	it("shows a clean empty state when opened with no connected MCP servers", () => {
		setMcpApi({ allTools: () => [] });
		const { ctx, custom } = fakeContext([]);
		showMcpBubble(ctx);
		const { component, width } = openBubble(custom);
		const text = component.render(width).map(strip).join("\n");
		expect(text).toContain("MCP");
		expect(text).toContain("No MCP servers connected.");
		expect(text.toLowerCase()).not.toContain("esc");
	});
});

describe("pending namespace watcher and pill wiring", () => {
	it("repaints once when a pending MCP namespace settles (resolve or reject)", async () => {
		const requestRender = vi.fn();
		let resolveReady!: () => void;
		let rejectOther!: (error: Error) => void;
		const readyOk = new Promise<void>((resolve) => {
			resolveReady = resolve;
		});
		const readyErr = new Promise<void>((_resolve, reject) => {
			rejectOther = reject;
		});

		setMcpApi({
			allTools: () => [],
			pendingNamespaces: () => [
				{ namespace: { name: "mcp__docs", aliases: ["docs"] }, ready: readyOk },
				{ namespace: { name: "mcp__broken", aliases: ["broken"] }, ready: readyErr },
			],
			requestRender,
		});

		watchPendingMcpNamespaces();
		// Second call must not attach duplicate handlers to the same promises.
		watchPendingMcpNamespaces();

		resolveReady();
		rejectOther(new Error("connect failed"));
		await Promise.resolve();
		await Promise.resolve();

		expect(requestRender).toHaveBeenCalledTimes(2);
	});

	it("updates label and fingerprint as MCP servers connect and disconnect", () => {
		let tools: McpToolInfo[] = [];
		setMcpApi({ allTools: () => tools });

		expect(mcpPillLabel(NERD_DEFAULT_ICONS.mcp)).toBe("");
		const emptyFp = mcpFingerprint();

		tools = [mcpTool("chrome-devtools", "click"), mcpTool("chrome-devtools", "fill")];
		expect(mcpPillLabel(NERD_DEFAULT_ICONS.mcp)).toBe("\uf1e6 1");
		expect(mcpFingerprint()).not.toBe(emptyFp);

		tools = [
			mcpTool("chrome-devtools", "click", { exposure: "hidden" }),
			mcpTool("chrome-devtools", "fill", { exposure: "hidden" }),
		];
		expect(mcpPillLabel(NERD_DEFAULT_ICONS.mcp)).toBe("");
	});

	it("registers mcp in pill segments, actions, icons and colors", () => {
		expect(PILL_SEGMENT_NAMES).toContain("mcp");
		expect(DEFAULT_PILL_CONFIG.segments).toContain("mcp");
		expect(pillActionFor("mcp")).toBeTypeOf("function");
		expect(defaultConfig.colors.mcp).toBe("bold green");
		expect(defaultConfig.icons.mcp).toBe(NERD_DEFAULT_ICONS.mcp);
		expect(mergeConfig({ colors: { mcp: "bg:#94e2d5" } }).colors.mcp).toBe("bg:#94e2d5");
	});
});
