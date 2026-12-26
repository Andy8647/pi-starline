import { stripVTControlCharacters } from "node:util";
import { describe, expect, it } from "vitest";
import type { ExtensionStatusSegment } from "../extensions/starline/extension-status";
import {
	backgroundSgrToRgb,
	collectPillInputs,
	contrastTextSgr,
	MAX_PILL_WRAP_ROWS,
	type PillInput,
	type PillSpan,
	renderPillBar,
	renderPillRows,
} from "../extensions/starline/pill";
import {
	DEFAULT_PILL_CONFIG,
	isKnownPillSegment,
	normalizePillConfig,
	type PillConfig,
	parseFooterStyle,
} from "../extensions/starline/pill-config";
import type { ThemeLike } from "../extensions/starline/style";

const MAUVE_FG = "\x1b[38;2;203;166;247m";
const MAUVE_BG = "\x1b[48;2;203;166;247m";
const GREEN_BG = "\x1b[48;2;166;227;161m";
const SURFACE1_BG = "\x1b[48;2;69;71;90m";

const SOLID_ARROW = "";
const THIN_ARROW = "";

const theme: ThemeLike = {
	fg(color: string, text: string): string {
		const colors: Record<string, string> = {
			syntaxKeyword: MAUVE_FG,
			success: "\x1b[38;2;166;227;161m",
			borderMuted: "\x1b[38;2;69;71;90m",
			text: "\x1b[38;2;205;214;244m",
		};
		const ansi = colors[color];
		if (!ansi) throw new Error(`Unknown theme color: ${color}`);
		return `${ansi}${text}\x1b[39m`;
	},
	bold: (text: string) => `\x1b[1m${text}\x1b[22m`,
};

const config: PillConfig = { ...DEFAULT_PILL_CONFIG };

function bar(inputs: PillInput[], overrides: Partial<PillConfig> = {}, ascii = false): string {
	return renderPillBar(inputs, theme, "theme", { ...config, ...overrides }, 200, { ascii });
}

describe("parseFooterStyle", () => {
	it("defaults to text so upstream behaviour is the default", () => {
		for (const value of [undefined, null, "", "pillar", 1]) {
			expect(parseFooterStyle(value)).toBe("text");
		}
	});

	it("accepts pill", () => {
		expect(parseFooterStyle("pill")).toBe("pill");
	});
});

describe("normalizePillConfig", () => {
	it("falls back to defaults for a non-record", () => {
		expect(normalizePillConfig(undefined)).toEqual(DEFAULT_PILL_CONFIG);
		expect(normalizePillConfig("pill")).toEqual(DEFAULT_PILL_CONFIG);
	});

	it("keeps the given segment order", () => {
		expect(normalizePillConfig({ segments: ["cost", "cwd", "model"] }).segments).toEqual([
			"cost",
			"cwd",
			"model",
		]);
	});

	it("drops unknown segment names instead of rendering empty pills", () => {
		expect(normalizePillConfig({ segments: ["cwd", "nonsense", "cost"] }).segments).toEqual([
			"cwd",
			"cost",
		]);
	});

	it("drops duplicates and non-strings", () => {
		expect(normalizePillConfig({ segments: ["cwd", "cwd", 5, "cost"] }).segments).toEqual([
			"cwd",
			"cost",
		]);
	});

	it("accepts an addressed extension status", () => {
		expect(normalizePillConfig({ segments: ["extensionStatus:balance"] }).segments).toEqual([
			"extensionStatus:balance",
		]);
	});

	it("rejects a bare extensionStatus: with no key", () => {
		expect(normalizePillConfig({ segments: ["extensionStatus:"] }).segments).toEqual([]);
	});

	it("validates separator, caps, overflow and bold", () => {
		expect(normalizePillConfig({ separator: "powerline-thin" }).separator).toBe("powerline-thin");
		expect(normalizePillConfig({ separator: "swirl" }).separator).toBe("powerline");
		expect(normalizePillConfig({ caps: "right" }).caps).toBe("right");
		expect(normalizePillConfig({ caps: "sharp" }).caps).toBe("round");
		expect(normalizePillConfig({ overflow: "wrap" }).overflow).toBe("wrap");
		expect(normalizePillConfig({ overflow: "collapse" }).overflow).toBe("collapse");
		expect(normalizePillConfig({ overflow: "marquee" }).overflow).toBe("collapse");
		expect(normalizePillConfig({ bold: false }).bold).toBe(false);
		expect(normalizePillConfig({ bold: "yes" }).bold).toBe(true);
	});
});

describe("isKnownPillSegment", () => {
	it("accepts segment names, the status group, and addressed statuses", () => {
		expect(isKnownPillSegment("git")).toBe(true);
		expect(isKnownPillSegment("extensionStatus")).toBe(true);
		expect(isKnownPillSegment("extensionStatus:balance")).toBe(true);
		// The branch and the dirty block share one pill now; their old names are
		// rewritten by the parser instead of being known segments.
		expect(isKnownPillSegment("gitBranch")).toBe(false);
		expect(isKnownPillSegment("git_branch")).toBe(false);
		expect(isKnownPillSegment("nope")).toBe(false);
	});

	it("rewrites the split git names into one git pill", () => {
		expect(normalizePillConfig({ segments: ["gitBranch", "cwd", "gitStatus"] }).segments).toEqual([
			"git",
			"cwd",
		]);
	});
});

describe("collectPillInputs", () => {
	const statuses: ExtensionStatusSegment[] = [
		{ key: "automode", text: "AM", placement: "right", colorMode: "themed" },
		{ key: "balance", text: "5h 15%", placement: "right", colorMode: "themed" },
		{ key: "mcp", text: "mcp 3", placement: "right", colorMode: "original" },
	];
	const renderVariable = (name: string) => `<${name}>`;
	const specFor = (segment: string) => `spec:${segment}`;

	// Text comes from the footer variable, but the colour is looked up by segment
	// name — that is the key footer.ts's pillSpecFor switch dispatches on.
	it("maps segment names onto footer variables and looks colours up by segment", () => {
		const inputs = collectPillInputs(["cwd", "git"], [], renderVariable, specFor, () => "st");
		expect(inputs).toEqual([
			{ key: "cwd", text: "<cwd>", spec: "spec:cwd" },
			{ key: "git", text: "<git>", spec: "spec:git" },
		]);
	});

	it("expands extensionStatus into every registered status", () => {
		const inputs = collectPillInputs(
			["extensionStatus"],
			statuses,
			renderVariable,
			specFor,
			() => "st",
		);
		expect(inputs.map((input) => input.key)).toEqual(["automode", "balance", "mcp"]);
	});

	it("places an addressed status where it is listed", () => {
		const inputs = collectPillInputs(
			["extensionStatus:balance", "cwd"],
			statuses,
			renderVariable,
			specFor,
			() => "st",
		);
		expect(inputs.map((input) => input.key)).toEqual(["balance", "cwd"]);
	});

	it("does not repeat a status that was already placed explicitly", () => {
		const inputs = collectPillInputs(
			["extensionStatus:balance", "cwd", "extensionStatus"],
			statuses,
			renderVariable,
			specFor,
			() => "st",
		);
		expect(inputs.map((input) => input.key)).toEqual(["balance", "cwd", "automode", "mcp"]);
	});

	it("skips an addressed status that no extension registered", () => {
		const inputs = collectPillInputs(
			["extensionStatus:tavily"],
			statuses,
			renderVariable,
			specFor,
			() => "st",
		);
		expect(inputs).toEqual([]);
	});

	it("marks colorMode original statuses to keep their own styling", () => {
		const inputs = collectPillInputs(
			["extensionStatus"],
			statuses,
			renderVariable,
			specFor,
			() => "st",
		);
		const mcp = inputs.find((input) => input.key === "mcp");
		expect(mcp).toEqual({ key: "mcp", text: "mcp 3", spec: "", keepStyling: true });
		expect(inputs.find((input) => input.key === "balance")?.spec).toBe("st");
	});
});

describe("backgroundSgrToRgb", () => {
	it("reads truecolor backgrounds", () => {
		expect(backgroundSgrToRgb(MAUVE_BG)).toEqual([203, 166, 247]);
	});

	it("reads the 256 colour cube, greyscale ramp and base entries", () => {
		expect(backgroundSgrToRgb("\x1b[48;5;0m")).toEqual([0, 0, 0]);
		expect(backgroundSgrToRgb("\x1b[48;5;196m")).toEqual([255, 0, 0]);
		expect(backgroundSgrToRgb("\x1b[48;5;231m")).toEqual([255, 255, 255]);
		expect(backgroundSgrToRgb("\x1b[48;5;232m")).toEqual([8, 8, 8]);
		expect(backgroundSgrToRgb("\x1b[48;5;255m")).toEqual([238, 238, 238]);
	});

	it("reads the named background codes", () => {
		expect(backgroundSgrToRgb("\x1b[41m")).toEqual([128, 0, 0]);
		expect(backgroundSgrToRgb("\x1b[101m")).toEqual([255, 0, 0]);
	});

	it("gives up on the terminal default background", () => {
		expect(backgroundSgrToRgb("\x1b[49m")).toBeUndefined();
	});
});

describe("contrastTextSgr", () => {
	it("uses dark text on light backgrounds and light text on dark ones", () => {
		expect(contrastTextSgr(MAUVE_BG)).toBe("\x1b[30m");
		expect(contrastTextSgr(GREEN_BG)).toBe("\x1b[30m");
		expect(contrastTextSgr("\x1b[48;2;30;30;46m")).toBe("\x1b[97m");
	});

	it("emits basic colour codes, which every terminal renders", () => {
		expect(["\x1b[30m", "\x1b[97m"]).toContain(contrastTextSgr("\x1b[48;5;99m"));
	});
});

describe("renderPillBar", () => {
	const cwd: PillInput = { key: "cwd", text: "pi-starline", spec: "syntaxKeyword" };
	const cost: PillInput = { key: "cost", text: "$0.42", spec: "success" };

	it("returns empty when nothing has content", () => {
		expect(bar([])).toBe("");
		expect(bar([{ key: "cwd", text: "   ", spec: "syntaxKeyword" }])).toBe("");
	});

	it("renders the text with its resolved background", () => {
		const out = bar([cwd]);
		expect(out).toContain(MAUVE_BG);
		expect(stripVTControlCharacters(out)).toContain("pi-starline");
	});

	it("joins two pills with an arrow carrying both colours", () => {
		const out = bar([cwd, cost]);
		// Arrow foreground is the left pill's background, its background the right's.
		expect(out).toContain(`${GREEN_BG}${MAUVE_FG}`);
	});

	it("caps both ends by default", () => {
		const plain = stripVTControlCharacters(bar([cwd]));
		expect(plain.startsWith("")).toBe(true);
		expect(plain.endsWith("")).toBe(true);
	});

	it("caps only the right end when asked", () => {
		const plain = stripVTControlCharacters(bar([cwd], { caps: "right" }));
		expect(plain.startsWith("")).toBe(false);
		expect(plain.endsWith("")).toBe(true);
	});

	it("omits caps entirely when asked", () => {
		const plain = stripVTControlCharacters(bar([cwd], { caps: "none" }));
		expect(plain).toBe(" pi-starline ");
	});

	it("uses the thin separator when configured", () => {
		expect(stripVTControlCharacters(bar([cwd, cost], { separator: "powerline-thin" }))).toContain(
			"",
		);
	});

	it("lets backgrounds abut when the separator is off", () => {
		const plain = stripVTControlCharacters(bar([cwd, cost], { separator: "none" }));
		expect(plain).not.toContain("");
		expect(plain).toContain("pi-starline");
		expect(plain).toContain("$0.42");
	});

	it("drops every Nerd Font glyph in ascii mode", () => {
		const plain = stripVTControlCharacters(bar([cwd, cost], {}, true));
		for (const glyph of ["", "", "", ""]) {
			expect(plain).not.toContain(glyph);
		}
		expect(plain).toContain("pi-starline");
	});

	it("falls back to a neutral background when the spec names no colour", () => {
		expect(bar([{ key: "runtime", text: "node", spec: "" }])).toContain(SURFACE1_BG);
	});

	it("strips styling the segment text arrived with", () => {
		const out = bar([{ key: "cwd", text: `${MAUVE_FG}pi-starline\x1b[39m`, spec: "success" }]);
		expect(out).not.toContain(MAUVE_FG);
		expect(out).toContain(GREEN_BG);
	});

	it("keeps an extension's own colours on the neutral background", () => {
		const out = bar([
			{ key: "mcp", text: `${MAUVE_FG}mcp 3\x1b[39m`, spec: "", keepStyling: true },
		]);
		expect(out).toContain(MAUVE_FG);
		expect(out).toContain(SURFACE1_BG);
	});

	it("honours an explicit fg: alongside bg:", () => {
		const out = bar([{ key: "cwd", text: "x", spec: "bg:#cba6f7 fg:#1e1e2e" }]);
		expect(out).toContain("\x1b[48;2;203;166;247m");
		expect(out).toContain("\x1b[38;2;30;30;46m");
	});

	it("bolds by default and stops when told to", () => {
		expect(bar([cwd])).toContain("\x1b[1m");
		expect(bar([cwd], { bold: false })).not.toContain("\x1b[1m");
	});

	// Several segments default to the same theme colour (extensionStatus, tokens
	// and contextNormal are all "bright-black"). A solid arrow is the left colour
	// on the right colour, so it was invisible there and the pills merged.
	it("keeps a visible divider between pills that share a background", () => {
		const same: PillInput[] = [
			{ key: "a", text: "aaa", spec: "success" },
			{ key: "b", text: "bbb", spec: "success" },
		];
		const plain = stripVTControlCharacters(bar(same));
		expect(plain).toContain(THIN_ARROW);
		expect(plain).not.toContain(SOLID_ARROW);
	});

	it("still uses the solid arrow between different backgrounds", () => {
		const plain = stripVTControlCharacters(bar([cwd, cost]));
		expect(plain).toContain(SOLID_ARROW);
		expect(plain).not.toContain(THIN_ARROW);
	});

	it("draws that divider in the text colour so it stays legible", () => {
		const same: PillInput[] = [
			{ key: "a", text: "aaa", spec: "syntaxKeyword" },
			{ key: "b", text: "bbb", spec: "syntaxKeyword" },
		];
		expect(bar(same)).toContain(`${MAUVE_BG}\x1b[30m`);
	});

	it("truncates to the given width", () => {
		const out = renderPillBar([cwd, cost], theme, "theme", config, 8);
		expect(stripVTControlCharacters(out).length).toBeLessThanOrEqual(8);
	});

	// A cut mid-pill must not leave the background set, or it bleeds to the end
	// of the line. truncateToWidth closes the sequence for us; pin that.
	it("closes styling when the cut lands mid-pill", () => {
		const out = renderPillBar([cwd, cost], theme, "theme", config, 8);
		expect(out.endsWith("\x1b[0m")).toBe(true);
	});

	describe("when the bar does not fit", () => {
		const inputs: PillInput[] = [
			{ key: "model", text: "deepseek", spec: "syntaxKeyword" },
			{ key: "cwd", text: "starline", spec: "syntaxKeyword" },
			{ key: "context", text: "3.9%", spec: "syntaxKeyword" },
			{ key: "tps", text: "188 t/s", spec: "syntaxKeyword" },
		];

		function render(width: number) {
			const spans: string[] = [];
			const dropped: { key: string; text: string }[] = [];
			const out = renderPillBar(inputs, theme, "theme", config, width, {
				onSpan: (span) => spans.push(span.key),
				onOverflow: (rows) => dropped.push(...rows),
			});
			return { line: stripVTControlCharacters(out), spans, dropped };
		}

		it("reports nothing when everything fits", () => {
			const { line, spans, dropped } = render(80);
			expect(dropped).toEqual([]);
			expect(spans).toEqual(["model", "cwd", "context", "tps"]);
			expect(line).toContain("188 t/s");
		});

		it("drops whole pills from the right and counts them", () => {
			// 24 cells: no room for "188 t/s" plus the counter, so it goes first.
			const { line, spans, dropped } = render(24);
			expect(spans).toEqual(["model", "overflow"]);
			expect(dropped.map((row) => row.key)).toEqual(["cwd", "context", "tps"]);
			expect(line).toContain("+3");
		});

		it("never draws part of a pill", () => {
			for (const width of [10, 14, 18, 22, 26, 30]) {
				const { line, dropped } = render(width);
				expect(line).not.toMatch(/[a-z0-9] t\/s/); // no cut "188 t"
				expect(line.length).toBeLessThanOrEqual(width);
				// Every pill that was kept is either a whole label or not there at all.
				for (const text of ["deepseek", "starline", "3.9%", "188 t/s"]) {
					const cut = text.slice(0, -2);
					expect(line.includes(cut) && !line.includes(text)).toBe(false);
				}
				expect(dropped.length).toBeGreaterThan(0);
			}
		});

		it("reports the text each dropped pill would have shown", () => {
			const { dropped } = render(24);
			expect(dropped).toContainEqual({ key: "tps", text: "188 t/s" });
		});
	});
});

describe("per-status icons in the bar", () => {
	const statuses: ExtensionStatusSegment[] = [
		{ key: "balance", text: "¥327", placement: "right", colorMode: "themed" },
		{ key: "mcp", text: "3", placement: "right", colorMode: "original" },
	];

	it("prefixes the status text", () => {
		const inputs = collectPillInputs(
			["extensionStatus"],
			statuses,
			() => "",
			() => "",
			() => "st",
			(key) => (key === "balance" ? "◈" : ""),
		);
		expect(inputs.find((input) => input.key === "balance")?.text).toBe("◈ ¥327");
	});

	// colorMode "original" text arrives pre-styled; splicing an icon into it would
	// land inside or outside its escapes unpredictably.
	it("leaves colorMode original text untouched", () => {
		const inputs = collectPillInputs(
			["extensionStatus"],
			statuses,
			() => "",
			() => "",
			() => "st",
			() => "◈",
		);
		expect(inputs.find((input) => input.key === "mcp")?.text).toBe("3");
	});

	it("adds nothing when no icon is configured", () => {
		const inputs = collectPillInputs(
			["extensionStatus"],
			statuses,
			() => "",
			() => "",
			() => "st",
		);
		expect(inputs.find((input) => input.key === "balance")?.text).toBe("¥327");
	});
});

/**
 * A pill wider than its share used to take the whole bar with it: the layout
 * dropped every pill behind it, and when nothing else fit it stretched that one
 * pill across the terminal. It is now compressed first and dropped only when
 * every pill has reached its floor.
 */
describe("when a wide pill does not fit", () => {
	const wide = (text: string, extra: Partial<PillInput> = {}): PillInput => ({
		key: "git",
		text,
		spec: "syntaxKeyword",
		...extra,
	});

	/** No caps or separators keeps the arithmetic in these tests readable. */
	function render(inputs: PillInput[], width: number) {
		const spans: string[] = [];
		const dropped: { key: string; text: string }[] = [];
		const out = renderPillBar(
			inputs,
			theme,
			"theme",
			{ ...config, caps: "none", separator: "none" },
			width,
			{
				onSpan: (span) => spans.push(span.key),
				onOverflow: (rows) => dropped.push(...rows),
			},
		);
		return { line: stripVTControlCharacters(out), spans, dropped };
	}

	const branch = "feature/ABC-1234-a-really-long-descriptive-branch-name";
	const tail: PillInput[] = [
		{ key: "cwd", text: "starline", spec: "syntaxKeyword" },
		{ key: "context", text: "3.9%", spec: "syntaxKeyword" },
		{ key: "tps", text: "188 t/s", spec: "syntaxKeyword" },
	];

	it("shortens the wide pill instead of dropping the ones behind it", () => {
		const { line, spans, dropped } = render([wide(branch), ...tail], 60);

		expect(dropped).toEqual([]);
		expect(spans).toEqual(["git", "cwd", "context", "tps"]);
		expect(line).toContain("…");
		expect(line).toContain("188 t/s");
		expect(line.length).toBeLessThanOrEqual(60);
	});

	it("keeps both ends of the shortened label", () => {
		const { line } = render([wide(branch), ...tail], 60);

		// End truncation kept `feature/` and hid the part that names the branch.
		expect(line).toContain("feature/");
		expect(line).toContain("branch-name");
	});

	it("gives a wide first pill only its share of the bar", () => {
		// With the branch first, the old fallback stretched it over the whole width.
		const { line, spans } = render([wide(branch), ...tail], 70);

		expect(spans).toEqual(["git", "cwd", "context", "tps"]);
		expect(line.length).toBeLessThanOrEqual(70);
		expect(line).toContain("starline");
	});

	it("evens out two wide pills", () => {
		const inputs = [wide(branch), { key: "cwd", text: "x".repeat(40), spec: "syntaxKeyword" }];
		const { line } = render(inputs, 60);

		// Equal caps: neither keeps its full text, and both keep their own words.
		expect(line.match(/…/g)).toHaveLength(2);
		expect(line.length).toBeLessThanOrEqual(60);
	});

	it("drops from the right once every pill is at its floor", () => {
		const inputs = [wide(branch), wide("y".repeat(30)), ...tail];
		const { spans, dropped } = render(inputs, 40);

		expect(dropped.length).toBeGreaterThan(0);
		expect(spans.at(-1)).toBe("overflow");
	});

	it("reports dropped pills with the text they would have shown", () => {
		const inputs = [wide(branch), ...tail];
		const { dropped } = render(inputs, 20);

		expect(dropped.length).toBeGreaterThan(0);
		expect(dropped).toContainEqual({ key: "tps", text: "188 t/s" });
	});

	it("keeps the tail a pill asked to protect", () => {
		const inputs = [wide(`${branch} [+2] REBASING`, { keepTailColumns: 12 }), ...tail];
		const { line } = render(inputs, 60);

		// The dirty counts and the operation are what the branch name must not cost.
		expect(line).toContain("[+2] REBASING");
	});

	it("cuts the one pill it can keep in the middle, tail and all", () => {
		// No pill fits at its floor, so the only pill is cut — in the middle, like a
		// compressed one. End truncation would drop the part that names the branch
		// at its tail; here the budget simply reaches what it reaches.
		const git = wide(`feature/ABC-1234-a-thing [+2] REBASING`, { keepTailColumns: 13 });
		const { line, spans } = render([git], 20);

		expect(spans).toEqual(["git"]);
		expect(line).toContain("…");
		expect(line).toContain("feature/");
		expect(line.length).toBeLessThanOrEqual(20);
	});

	it("leaves a pill that carries its own styling whole", () => {
		// `colorMode: "original"` text arrives painted; this module cannot re-measure
		// a cut through ANSI it did not write, so the pill is all or nothing.
		const painted = wide("\x1b[31m" + "z".repeat(40) + "\x1b[39m", { keepStyling: true });
		const { line } = render([painted, ...tail], 60);

		expect(line).toContain("z".repeat(40));
	});
});

describe("renderPillRows with overflow wrap", () => {
	const inputs: PillInput[] = [
		{ key: "model", text: "deepseek", spec: "syntaxKeyword" },
		{ key: "cwd", text: "starline", spec: "success" },
		{ key: "git", text: "main", spec: "syntaxKeyword" },
		{ key: "context", text: "3.9%", spec: "success" },
		{ key: "tps", text: "188 t/s", spec: "syntaxKeyword" },
		{ key: "cost", text: "$0.42", spec: "success" },
	];

	function renderWrapped(
		pills: PillInput[],
		width: number,
		overrides: Partial<PillConfig> = {},
		ascii = false,
	) {
		const spans: PillSpan[] = [];
		const dropped: { key: string; text: string }[] = [];
		const rows = renderPillRows(
			pills,
			theme,
			"theme",
			{ ...config, overflow: "wrap", ...overrides },
			width,
			{
				ascii,
				onSpan: (span) => spans.push(span),
				onOverflow: (items) => dropped.push(...items),
			},
		);
		return {
			rows,
			plain: rows.map((line) => stripVTControlCharacters(line)),
			spans,
			dropped,
		};
	}

	it("stays on one row and matches collapse byte-for-byte when everything fits", () => {
		const wrapped = renderWrapped(inputs, 120);
		const collapsed = renderPillBar(inputs, theme, "theme", config, 120);
		expect(wrapped.rows).toEqual([collapsed]);
		expect(wrapped.dropped).toEqual([]);
		expect(wrapped.spans.every((span) => span.row === 0)).toBe(true);
	});

	it("wraps overflowing pills onto additional rows with caps on every row and accurate row spans", () => {
		const { plain, spans, dropped } = renderWrapped(inputs, 32);
		expect(plain.length).toBe(2);
		expect(dropped).toEqual([]);
		for (const line of plain) {
			expect(line.length).toBeLessThanOrEqual(32);
			expect(line.startsWith("")).toBe(true);
			expect(line.endsWith("")).toBe(true);
		}
		expect(plain.join(" ")).toContain("deepseek");
		expect(plain.join(" ")).toContain("188 t/s");
		expect(plain.join(" ")).toContain("$0.42");
		expect(spans.map((span) => span.key)).toEqual([
			"model",
			"cwd",
			"git",
			"context",
			"tps",
			"cost",
		]);
		expect(spans.some((span) => span.row === 0)).toBe(true);
		expect(spans.some((span) => span.row === 1)).toBe(true);
	});

	it("caps wrapped bars at MAX_PILL_WRAP_ROWS and folds the remainder into +N on the last row", () => {
		const many: PillInput[] = Array.from({ length: 12 }, (_, index) => ({
			key: `p${index}`,
			text: `pill-${index}`,
			spec: "syntaxKeyword",
		}));
		const { plain, spans, dropped } = renderWrapped(many, 24, {
			caps: "none",
			separator: "none",
		});
		expect(plain).toHaveLength(MAX_PILL_WRAP_ROWS);
		for (const line of plain) expect(line.length).toBeLessThanOrEqual(24);
		expect(dropped.length).toBeGreaterThan(0);
		expect(spans.at(-1)?.key).toBe("overflow");
		expect(spans.at(-1)?.row).toBe(MAX_PILL_WRAP_ROWS - 1);
		expect(plain.at(-1)).toContain(`+${dropped.length}`);
	});

	it("compresses a single pill wider than the terminal while keeping its protected tail", () => {
		const branch = "feature/ABC-1234-very-long-branch-name [+2] REBASING";
		const pills: PillInput[] = [
			{ key: "git", text: branch, spec: "syntaxKeyword", keepTailColumns: 13 },
			{ key: "tps", text: "188 t/s", spec: "success" },
		];
		const { plain, spans, dropped } = renderWrapped(pills, 42, {
			caps: "none",
			separator: "none",
		});
		expect(plain).toHaveLength(2);
		expect(dropped).toEqual([]);
		expect(plain[0]?.length).toBeLessThanOrEqual(42);
		expect(plain[0]).toContain("…");
		expect(plain[0]).toContain("[+2] REBASING");
		expect(plain[1]).toContain("188 t/s");
		expect(spans.map((span) => ({ key: span.key, row: span.row }))).toEqual([
			{ key: "git", row: 0 },
			{ key: "tps", row: 1 },
		]);
	});

	it("handles tiny widths safely without empty rows or out-of-bounds spans", () => {
		for (const width of [1, 2, 3, 5, 8]) {
			const { plain, spans } = renderWrapped(inputs, width);
			expect(plain.length).toBeLessThanOrEqual(MAX_PILL_WRAP_ROWS);
			for (const line of plain) expect(line.length).toBeLessThanOrEqual(width);
			for (const span of spans) {
				expect(span.startColumn).toBeLessThan(span.endColumn);
				expect(span.endColumn).toBeLessThanOrEqual(plain[span.row]?.length ?? 0);
			}
		}
	});
});
