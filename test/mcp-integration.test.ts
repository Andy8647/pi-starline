import type { Theme } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../extensions/starline/config", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../extensions/starline/config")>();
	return {
		...actual,
		ensureConfigExists: () => {},
		loadConfig: () => ({
			...actual.defaultConfig,
			projectRefreshIntervalMs: 0,
			features: { ...actual.defaultConfig.features, editor: false, statusLine: true },
			pill: {
				...actual.defaultConfig.pill,
				segments: ["mcp", "cwd"],
				bubbleAnimation: false,
			},
		}),
	};
});

vi.mock("../extensions/starline/git", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../extensions/starline/git")>();
	return { ...actual, readGitStatus: async () => actual.emptyGitStatus() };
});

vi.mock("../extensions/starline/runtime", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../extensions/starline/runtime")>();
	return { ...actual, readRuntimeInfo: async () => undefined };
});

vi.mock("../extensions/starline/package-version", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../extensions/starline/package-version")>();
	return { ...actual, readPackageVersionResult: async () => undefined };
});

import starline from "../extensions/starline/index";
import type {
	McpBranchEntry,
	McpPendingNamespace,
	McpToolInfo,
} from "../extensions/starline/mcp-view";
import { closePillBubble } from "../extensions/starline/pill-bubble";

const strip = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, "");

type Handler = (event: unknown, ctx: unknown) => unknown | Promise<unknown>;
type Footer = { render(width: number): string[]; dispose?: () => void };
type FooterFactory = (...args: unknown[]) => Footer;

function makeTheme(): Theme {
	return {
		fg(_color: string, text: string) {
			return text;
		},
		bold(text: string) {
			return text;
		},
		italic(text: string) {
			return text;
		},
		underline(text: string) {
			return text;
		},
		strikethrough(text: string) {
			return text;
		},
		getThinkingBorderColor() {
			return (text: string) => text;
		},
	} as unknown as Theme;
}

describe("mcp pill integration", () => {
	let shutdown: (() => Promise<void>) | undefined;

	afterEach(async () => {
		closePillBubble();
		if (shutdown) {
			const run = shutdown;
			shutdown = undefined;
			await run();
		}
	});

	it("renders the mcp pill as servers connect, tracks live calls, and opens the bubble from /starline mcp", async () => {
		const handlers = new Map<string, Handler[]>();
		let starlineCommand: ((args: string, ctx: unknown) => Promise<void>) | undefined;
		let allTools: McpToolInfo[] = [];
		let pendingNamespaces: McpPendingNamespace[] = [];
		const branch: McpBranchEntry[] = [];
		let resolvePending!: () => void;
		const ready = new Promise<void>((resolve) => {
			resolvePending = resolve;
		});

		const requestRender = vi.fn();
		let footer: Footer | undefined;
		const custom = vi.fn(async (..._args: unknown[]) => undefined);
		const ctx = {
			hasUI: true,
			mode: "tui",
			cwd: "/tmp/project",
			model: { id: "test-model", provider: "deepseek", contextWindow: 128_000 },
			getContextUsage: () => undefined,
			getSystemPrompt: () => "",
			sessionManager: {
				getHeader: () => undefined,
				getBranch: () => branch,
				getEntries: () => branch,
				getLeafId: () => undefined,
				getSessionName: () => undefined,
			},
			ui: {
				theme: makeTheme(),
				notify: vi.fn(),
				custom,
				getEditorComponent: () => undefined,
				setEditorComponent: vi.fn(),
				setFooter(factory: FooterFactory | undefined) {
					footer?.dispose?.();
					footer = factory
						? factory({ requestRender }, makeTheme(), {
								getExtensionStatuses: () => new Map(),
								onBranchChange: () => () => {},
							})
						: undefined;
				},
			},
		};

		const pi = {
			on(event: string, handler: Handler) {
				const list = handlers.get(event) ?? [];
				list.push(handler);
				handlers.set(event, list);
				return () => {};
			},
			registerCommand(
				name: string,
				options: { handler: (args: string, ctx: unknown) => Promise<void> },
			) {
				if (name === "starline") starlineCommand = options.handler;
			},
			getAllTools: () => allTools,
			getActiveTools: () => [],
			getPendingNamespaces: () => pendingNamespaces,
			getSettings: () => ({}),
			getCommands: () => [],
			getThinkingLevel: () => "off",
			appendEntry: vi.fn(),
			sendUserMessage: vi.fn(),
			setModel: vi.fn(async () => true),
			setThinkingLevel: vi.fn(),
		};

		const emit = async (type: string, event: unknown = {}) => {
			for (const handler of handlers.get(type) ?? []) {
				await handler(event, ctx);
			}
		};

		starline(pi as never);
		shutdown = () => emit("session_shutdown", {});

		pendingNamespaces = [
			{
				namespace: { name: "mcp__chrome_devtools", aliases: ["chrome-devtools"] },
				ready,
			},
		];
		await emit("session_start", { reason: "startup" });

		// Before the server connects, the mcp pill is hidden.
		const before = strip(footer?.render(120)[0] ?? "");
		expect(before).not.toContain("\uf1e6");

		// Server finishes connecting: pending ready promise settles and repaints footer.
		requestRender.mockClear();
		allTools = [
			{
				name: "mcp__chrome_devtools__click",
				exposure: "direct",
				namespace: { name: "mcp__chrome_devtools", aliases: ["chrome-devtools"] },
			},
			{
				name: "mcp__chrome_devtools__fill",
				exposure: "deferred",
				namespace: { name: "mcp__chrome_devtools", aliases: ["chrome-devtools"] },
			},
		];
		pendingNamespaces = [];
		resolvePending();
		await Promise.resolve();
		await Promise.resolve();

		expect(requestRender).toHaveBeenCalled();
		const afterConnect = strip(footer?.render(120)[0] ?? "");
		expect(afterConnect).toContain("\uf1e6 1");

		// Live tool call mid-turn shows up immediately in the bubble.
		await emit("tool_execution_start", {
			toolCallId: "live-call-1",
			toolName: "mcp__chrome_devtools__fill",
		});
		await starlineCommand?.("mcp", ctx);
		const factory = custom.mock.calls.at(-1)?.[0] as (
			tui: { requestRender: () => void; terminal: { rows: number } },
			theme: Theme,
			kb: unknown,
			done: () => void,
		) => { render(width: number): string[] };
		const overlayOpts = custom.mock.calls.at(-1)?.[1] as {
			overlayOptions: { width: number };
		};
		const bubble = factory(
			{ requestRender: vi.fn(), terminal: { rows: 30 } },
			makeTheme(),
			{},
			vi.fn(),
		);
		const rendered = bubble.render(overlayOpts.overlayOptions.width).map(strip).join("\n");
		expect(rendered).toContain("MCP · 1 server · 2 tools · 1 call");
		expect(rendered).toContain("chrome-devtools");
		expect(rendered).toContain("2 tools · 1×");
		expect(rendered).toContain("fill");
		expect(rendered).toContain("click");

		// Disabling the server in /mcp triggers ui_prompt_end and repaints the footer right away.
		requestRender.mockClear();
		allTools = allTools.map((tool) => ({ ...tool, exposure: "hidden" }));
		await emit("ui_prompt_end", {});
		expect(requestRender).toHaveBeenCalled();
		const afterDisable = strip(footer?.render(120)[0] ?? "");
		expect(afterDisable).not.toContain("\uf1e6");
	});
});
