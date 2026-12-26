import { AgentSession } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	type ContextProbe,
	collectContextBreakdown,
	contextBreakdownBody,
	contextBreakdownNote,
	contextBubbleContent,
	probeFor,
	setContextApi,
} from "../extensions/starline/context-breakdown";
import { forgetLiveSession, installLiveSessionCapture } from "../extensions/starline/live-session";

afterEach(() => {
	setContextApi(undefined);
	forgetLiveSession();
});

/** A probe with nothing to report; each test replaces the reads it cares about. */
function probe(overrides: Partial<ContextProbe> = {}): ContextProbe {
	return {
		systemPrompt: () => "",
		allTools: () => [],
		activeTools: () => [],
		usage: () => undefined,
		modelContextWindow: () => undefined,
		reserveTokens: () => undefined,
		...overrides,
	};
}

/** A rendered prompt shaped the way pi 1.4 builds it. */
function prompt(preamble: string, sections: Record<string, string>): string {
	const body = Object.entries(sections)
		.map(([name, text]) => `<${name}>\n${text}\n</${name}>`)
		.join("\n\n");
	return body ? `${preamble}\n\n${body}` : preamble;
}

function tokens(breakdown: ReturnType<typeof collectContextBreakdown>, id: string): number {
	return breakdown.parts.find((part) => part.id === id)?.tokens ?? 0;
}

describe("context breakdown", () => {
	it("attributes pi's named sections instead of guessing from the text", () => {
		const breakdown = collectContextBreakdown(
			probe({
				systemPrompt: () =>
					prompt("You are an expert.", {
						tools: "- read: reads files",
						project_context: "the project rules",
						skills: "the skill list",
					}),
			}),
		);
		// project_context is memory, skills is skills, and the rest stays system prompt.
		expect(tokens(breakdown, "memory")).toBeGreaterThan(0);
		expect(tokens(breakdown, "skills")).toBeGreaterThan(0);
		expect(tokens(breakdown, "system")).toBeGreaterThan(tokens(breakdown, "skills"));
	});

	it("counts memory from the section names the extensions use", () => {
		for (const name of ["memory", "pi_memory", "memory-context", "local_memory"]) {
			const breakdown = collectContextBreakdown(
				probe({
					systemPrompt: () => prompt("You are an expert.", { [name]: "a remembered fact" }),
				}),
			);
			expect(tokens(breakdown, "memory"), name).toBeGreaterThan(0);
		}
	});

	it("counts a memory block that was appended instead of declared", () => {
		const body = Array(40).fill("remembered").join(" ");
		const breakdown = collectContextBreakdown(
			probe({
				systemPrompt: () =>
					`You are an expert.\n\n<local_memory path="~/.pi/memory">\n${body}\n</local_memory>`,
			}),
		);
		expect(tokens(breakdown, "memory")).toBeGreaterThan(0);
	});

	it("leaves an unknown section in the system prompt", () => {
		const breakdown = collectContextBreakdown(
			probe({ systemPrompt: () => prompt("You are an expert.", { something_else: "not memory" }) }),
		);
		expect(tokens(breakdown, "memory")).toBe(0);
		expect(tokens(breakdown, "system")).toBeGreaterThan(0);
	});

	it("counts the tool schemas the model receives, and MCP apart", () => {
		const tools = [
			{ name: "read", description: "Read a file", parameters: { type: "object" } },
			{
				name: "mcp__docs__search",
				description: "Search the docs",
				parameters: { type: "object" },
				namespace: { name: "mcp__docs" },
			},
		];
		const breakdown = collectContextBreakdown(
			probe({ allTools: () => tools, activeTools: () => tools.map((tool) => tool.name) }),
		);
		expect(tokens(breakdown, "tools")).toBeGreaterThan(0);
		expect(tokens(breakdown, "mcp")).toBeGreaterThan(0);
	});

	it("leaves inactive and hidden tools out of the schemas", () => {
		const tools = [
			{ name: "read", description: "Read a file" },
			{ name: "bash", description: "Run a command" },
			{ name: "hidden", description: "Never sent", exposure: "hidden" },
		];
		const breakdown = collectContextBreakdown(
			probe({ allTools: () => tools, activeTools: () => ["read"] }),
		);
		const all = collectContextBreakdown(
			probe({ allTools: () => tools, activeTools: () => tools.map((tool) => tool.name) }),
		);
		expect(tokens(breakdown, "tools")).toBeGreaterThan(0);
		expect(tokens(breakdown, "tools")).toBeLessThan(tokens(all, "tools"));
	});

	it("counts codemode tools as free, because the model never receives them", () => {
		const tools = [
			{ name: "read", description: "Read a file", exposure: "direct" },
			{ name: "bash", description: "Run a command", exposure: "codemode" },
		];
		const breakdown = collectContextBreakdown(
			probe({ allTools: () => tools, activeTools: () => tools.map((tool) => tool.name) }),
		);
		const onlyRead = collectContextBreakdown(
			probe({ allTools: () => tools.slice(0, 1), activeTools: () => ["read"] }),
		);
		expect(tokens(breakdown, "tools")).toBe(tokens(onlyRead, "tools"));
	});

	it("excludes active tools hidden by prepareLoadout().hiddenDeclarations", () => {
		const tools = [
			{ name: "goal", description: "Route goal operations", exposure: "direct" },
			{
				name: "create_goal",
				description: "Create a goal with a long schema ".repeat(20),
				exposure: "direct",
			},
			{
				name: "mcp__docs__search",
				description: "Search MCP docs ".repeat(20),
				exposure: "direct",
				namespace: { name: "mcp__docs" },
			},
		];
		const filtered = collectContextBreakdown(
			probe({
				allTools: () => tools,
				activeTools: () => tools.map((tool) => tool.name),
				hiddenTools: () => ["create_goal", "mcp__docs__search"],
			}),
		);
		const onlyGoal = collectContextBreakdown(
			probe({
				allTools: () => tools.slice(0, 1),
				activeTools: () => ["goal"],
			}),
		);
		expect(tokens(filtered, "tools")).toBe(tokens(onlyGoal, "tools"));
		expect(tokens(filtered, "mcp")).toBe(0);
	});

	it("uses resolved descriptions from prepareLoadout while preserving MCP classification", () => {
		const extra = "Codemode: tools.search(args) resolves to structured results. ".repeat(12);
		const baseTools = [
			{ name: "read", description: "Read a file", parameters: { type: "object" } },
			{
				name: "mcp__docs__search",
				description: "Search docs",
				parameters: { type: "object" },
				namespace: { name: "mcp__docs" },
			},
		];
		const base = collectContextBreakdown(
			probe({
				allTools: () => baseTools,
				activeTools: () => baseTools.map((tool) => tool.name),
			}),
		);
		const updated = collectContextBreakdown(
			probe({
				allTools: () => baseTools,
				activeTools: () => baseTools.map((tool) => tool.name),
				resolvedTools: () => [
					{ name: "read", description: `Read a file\n\n${extra}`, parameters: { type: "object" } },
					{
						name: "mcp__docs__search",
						description: `Search docs\n\n${extra}`,
						parameters: { type: "object" },
					},
				],
			}),
		);
		expect(tokens(updated, "tools")).toBeGreaterThan(tokens(base, "tools"));
		expect(tokens(updated, "mcp")).toBeGreaterThan(tokens(base, "mcp"));
	});

	it("reads hiddenTools from getSystemPromptOptions and resolved descriptions from the live session", () => {
		const tools = [
			{ name: "goal", description: "Router", parameters: { type: "object" }, exposure: "direct" },
			{
				name: "create_goal",
				description: "Hidden routed tool ".repeat(25),
				parameters: { type: "object" },
				exposure: "direct",
			},
		];
		setContextApi({
			allTools: () => tools,
			activeTools: () => ["goal", "create_goal"],
			reserveTokens: () => undefined,
		});

		const prototype = AgentSession.prototype as unknown as { getContextUsage: unknown };
		const original = prototype.getContextUsage;
		prototype.getContextUsage = vi.fn(() => undefined);
		const dispose = installLiveSessionCapture();
		try {
			const session = {
				agent: {
					state: {
						tools: [
							{
								name: "goal",
								description: `Router\n\n${"Codemode note ".repeat(20)}`,
								parameters: { type: "object" },
							},
							{
								name: "create_goal",
								description: "Hidden routed tool ".repeat(25),
								parameters: { type: "object" },
							},
						],
					},
				},
			};
			// Calling getContextUsage through the probe captures `session` before reading tools.
			const breakdown = collectContextBreakdown(
				probeFor({
					getContextUsage: () =>
						(prototype.getContextUsage as (this: unknown) => undefined).call(session),
					getSystemPromptOptions: () => ({ hiddenTools: ["create_goal"] }),
				}),
			);
			const expected = collectContextBreakdown(
				probe({
					allTools: () => [
						{
							name: "goal",
							description: `Router\n\n${"Codemode note ".repeat(20)}`,
							parameters: { type: "object" },
						},
					],
					activeTools: () => ["goal"],
				}),
			);
			expect(tokens(breakdown, "tools")).toBe(tokens(expected, "tools"));
		} finally {
			dispose();
			prototype.getContextUsage = original;
		}
	});

	it("gives the conversation whatever the measured total does not explain", () => {
		const breakdown = collectContextBreakdown(
			probe({
				systemPrompt: () => "You are an expert.",
				usage: () => ({ tokens: 50_000, contextWindow: 200_000 }),
			}),
		);
		expect(breakdown.measured).toBe(50_000);
		expect(breakdown.total).toBe(50_000);
		const parts = breakdown.parts.reduce((sum, part) => sum + part.tokens, 0);
		expect(parts).toBe(50_000);
	});

	it("estimates before the first turn instead of reporting zero", () => {
		const breakdown = collectContextBreakdown(
			probe({
				systemPrompt: () =>
					prompt("You are an expert.", { skills: "a skill list long enough to count" }),
				usage: () => ({ tokens: null, contextWindow: 200_000 }),
			}),
		);
		expect(breakdown.measured).toBeUndefined();
		expect(breakdown.total).toBeGreaterThan(0);
		expect(contextBreakdownNote(breakdown)).toContain("estimated");
	});

	it("reserves the autocompact buffer out of the free space", () => {
		const breakdown = collectContextBreakdown(
			probe({
				usage: () => ({ tokens: 100_000, contextWindow: 200_000 }),
				reserveTokens: () => 16_384,
			}),
		);
		const buffer = breakdown.spaces.find((space) => space.id === "buffer");
		const free = breakdown.spaces.find((space) => space.id === "free");
		expect(buffer?.tokens).toBe(16_384);
		expect(free?.tokens).toBe(200_000 - 100_000 - 16_384);
	});

	it("draws the grid at eight rows of ten two-column cells", () => {
		const breakdown = collectContextBreakdown(
			probe({
				systemPrompt: () => "You are an expert.",
				usage: () => ({ tokens: 40_000, contextWindow: 200_000 }),
			}),
		);
		const body = contextBreakdownBody(breakdown, { fg: (_color, text) => text });
		expect(body).toHaveLength(8);
		// Every row starts with the same ten two-column cells, whether or not it also
		// carries a legend entry.
		for (const line of body) expect(visibleWidth(line)).toBeGreaterThanOrEqual(20);
	});

	it("lists every category it drew, and nothing it did not", () => {
		const breakdown = collectContextBreakdown(
			probe({
				usage: () => ({ tokens: 100_000, contextWindow: 200_000 }),
			}),
		);
		const body = contextBreakdownBody(breakdown, { fg: (_color, text) => text }).join("\n");
		expect(body).toContain("messages");
		expect(body).toContain("free space");
		expect(body).not.toContain("autocompact buffer");
	});

	it("counts the branch's compactions and how full it was at the last one", () => {
		const compacted = (...entries: Array<{ type: string; tokensBefore?: number }>) =>
			contextBubbleContent(
				collectContextBreakdown(
					probe({
						usage: () => ({ tokens: 50_000, contextWindow: 272_000 }),
						branch: () => entries,
					}),
				),
			).body;
		const message = { type: "message" };

		const body = compacted(
			message,
			{ type: "compaction", tokensBefore: 198_000 },
			message,
			{ type: "compaction", tokensBefore: 246_434 },
			message,
		);
		expect(body.slice(-2)).toEqual(["50k of 272k · 18.4%", "compacted 2× · last at 246k"]);
		expect(compacted({ type: "compaction" }).at(-1)).toBe("compacted 1×");
		expect(compacted(message, message).join("\n")).not.toContain("compacted");
	});

	it("does not say no turn has run while a compaction waits for its first reply", () => {
		const breakdown = collectContextBreakdown(
			probe({
				systemPrompt: () => "You are an expert.",
				usage: () => ({ tokens: null, contextWindow: 200_000 }),
				branch: () => [{ type: "compaction", tokensBefore: 180_000 }],
			}),
		);
		expect(contextBreakdownNote(breakdown)).toContain("estimated until the next turn");
	});

	it("reads the branch the session is on, not every entry in the file", () => {
		const breakdown = collectContextBreakdown(
			probeFor({
				sessionManager: { getBranch: () => [{ type: "compaction", tokensBefore: 1_000 }] },
			}),
		);
		expect(breakdown.compactions).toEqual({ count: 1, lastTokens: 1_000 });
	});

	it("survives a Pi build without the reads", () => {
		const breakdown = collectContextBreakdown(probeFor({}));
		expect(breakdown.total).toBe(0);
		expect(breakdown.parts.every((part) => part.tokens === 0)).toBe(true);
	});
});
