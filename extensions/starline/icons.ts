/**
 * Icon mode defaults and resolvers.
 *
 * Nerd defaults must stay byte-identical to historical `defaultConfig.icons`,
 * except where intentionally changed to match the Starship Nerd Font preset.
 * User string overrides always win over mode defaults.
 */

export type IconMode = "auto" | "nerd" | "ascii";

export type IconGlyphs = {
	cwd: string;
	git: string;
	ahead: string;
	behind: string;
	diverged: string;
	conflicted: string;
	untracked: string;
	stashed: string;
	modified: string;
	staged: string;
	renamed: string;
	deleted: string;
	typechanged: string;
	cacheHit: string;
	editorPrompt: string;
	rail: string;
	username: string;
	time: string;
	os: string;
	package: string;
	/**
	 * Segments upstream draws without an icon. Default to empty in every mode so
	 * the text footer is unchanged; set one to opt in (most useful in pill mode).
	 * `model` is the exception: left unset it follows the provider, see
	 * `resolveModelIcon`.
	 */
	model: string;
	thinking: string;
	context: string;
	cost: string;
	/** The balance pill: money or quota left on the current model's account. */
	balance: string;
	tokens: string;
	/** Decode throughput, shown only after a message has been measured. */
	tps: string;
	/** The queued-messages pill, shown in front of the count. */
	queue: string;
	/** The running-subagents pill. Same glyph pi-tidy uses for subagent tool rows. */
	subagents: string;
	/** The connected MCP servers pill. */
	mcp: string;
	/** The zellij session pill, shown only inside zellij. */
	zellij: string;
	/** The session-tree pill: the branch coordinate, shown only when branches exist. */
	tree: string;
	/** Forge logos for the branch segment, used only when gitHostIcon is on. */
	gitHostGithub: string;
	gitHostGitlab: string;
	gitHostBitbucket: string;
	gitHostGeneric: string;
	/** The pull pill: one glyph per pull state, plus the repository open count. */
	gitPrOpen: string;
	gitPrDraft: string;
	gitPrMerged: string;
	gitPrClosed: string;
	gitPrList: string;
};

export type ResolvedIcons = IconGlyphs & {
	mode: IconMode;
	/** `icons.model` came from the config, `""` included: it replaces the provider's glyph. */
	modelConfigured?: boolean;
};

export const ICON_GLYPH_KEYS = [
	"cwd",
	"git",
	"ahead",
	"behind",
	"diverged",
	"conflicted",
	"untracked",
	"stashed",
	"modified",
	"staged",
	"renamed",
	"deleted",
	"typechanged",
	"cacheHit",
	"editorPrompt",
	"rail",
	"username",
	"time",
	"os",
	"package",
	"model",
	"thinking",
	"context",
	"cost",
	"balance",
	"tokens",
	"tps",
	"queue",
	"subagents",
	"mcp",
	"zellij",
	"tree",
	"gitHostGithub",
	"gitHostGitlab",
	"gitHostBitbucket",
	"gitHostGeneric",
	"gitPrOpen",
	"gitPrDraft",
	"gitPrMerged",
	"gitPrClosed",
	"gitPrList",
] as const satisfies readonly (keyof IconGlyphs)[];

/**
 * Nerd Font defaults.
 *
 * The `cwd` icon is intentionally empty — Starship's `directory` module
 * has no default symbol. Other defaults match historical values; new
 * additions (e.g. `package`) come from the Starship Nerd Font preset
 * (https://starship.rs/presets/nerd-font).
 */
export const NERD_DEFAULT_ICONS: IconGlyphs = {
	cwd: "",
	git: "",
	ahead: "↑",
	behind: "↓",
	diverged: "⇕",
	conflicted: "=",
	untracked: "?",
	stashed: "$",
	modified: "!",
	staged: "+",
	renamed: "»",
	deleted: "✘",
	typechanged: "T",
	cacheHit: "󰆼",
	editorPrompt: "",
	rail: "│",
	username: "",
	time: "",
	os: "",
	// Starship Nerd Font preset — `package` module glyph.
	package: "",
	model: "",
	thinking: "",
	context: "",
	cost: "",
	// fa-money: what is left on the account.
	balance: "\uf0d6",
	tokens: "",
	tps: "",
	// fa-inbox: messages waiting their turn.
	queue: "\uf01c",
	// fa-users, the glyph pi-tidy draws for a subagent tool row.
	subagents: "\uf0c0",
	// fa-plug: connected MCP servers.
	mcp: "\uf1e6",
	// fa-columns: the multiplexer Pi runs in.
	zellij: "\uf0db",
	// fa-code-fork: the branch the session is on.
	tree: "\uf126",
	gitHostGithub: "",
	gitHostGitlab: "",
	gitHostBitbucket: "",
	gitHostGeneric: "",
	// oct-git_pull_request, oct-git_pull_request_draft, oct-git_merge,
	// oct-git_pull_request_closed, oct-list_unordered.
	gitPrOpen: "",
	gitPrDraft: "",
	gitPrMerged: "",
	gitPrClosed: "",
	gitPrList: "",
};

export const ASCII_DEFAULT_ICONS: IconGlyphs = {
	cwd: "",
	git: "*",
	ahead: "^",
	behind: "v",
	diverged: "^v",
	conflicted: "=",
	untracked: "?",
	stashed: "$",
	modified: "!",
	staged: "+",
	renamed: ">",
	deleted: "x",
	typechanged: "T",
	cacheHit: "c",
	editorPrompt: "",
	rail: "|",
	username: "@",
	time: "t",
	os: "o",
	package: "pkg",
	model: "",
	thinking: "",
	context: "",
	cost: "",
	balance: "$",
	tokens: "",
	tps: "",
	queue: "",
	subagents: "",
	mcp: "mcp",
	zellij: "zj",
	tree: "Y",
	// gitHostIcon is a Nerd Font feature; it disables itself in ascii mode.
	gitHostGithub: "",
	gitHostGitlab: "",
	gitHostBitbucket: "",
	gitHostGeneric: "",
	// The pull pill's own marker (#123 / !123) carries the meaning here.
	gitPrOpen: "",
	gitPrDraft: "",
	gitPrMerged: "",
	gitPrClosed: "",
	gitPrList: "",
};

export const OS_PLATFORM_ICONS_NERD: Record<string, string> = {
	darwin: "\uf179",
	linux: "\uf17c",
	win32: "\uf17a",
};

export const OS_PLATFORM_ICONS_ASCII: Record<string, string> = {
	darwin: "mac",
	linux: "linux",
	win32: "win",
};

/** Short ASCII labels keyed by runtime `name`. */
export const RUNTIME_ASCII_SYMBOLS: Record<string, string> = {
	xmake: "xm",
	maven: "mvn",
	gradle: "grd",
	bun: "bun",
	deno: "deno",
	lua: "lua",
	nodejs: "node",
	python: "py",
	golang: "go",
	rust: "rs",
	java: "java",
	ruby: "rb",
	php: "php",
	buf: "buf",
	cmake: "cmake",
	cpp: "c++",
	c: "c",
	cobol: "cob",
	conda: "conda",
	crystal: "cr",
	dart: "dart",
	dotnet: ".net",
	elixir: "ex",
	elm: "elm",
	erlang: "erl",
	fennel: "fnl",
	fortran: "f90",
	gleam: "glm",
	guix_shell: "guix",
	haskell: "hs",
	haxe: "hx",
	helm: "helm",
	julia: "jl",
	kotlin: "kt",
	meson: "meson",
	mojo: "mojo",
	nim: "nim",
	nix_shell: "nix",
	ocaml: "ml",
	odin: "odin",
	opa: "opa",
	perl: "pl",
	pixi: "pixi",
	pulumi: "pul",
	purescript: "purs",
	raku: "raku",
	red: "red",
	rlang: "R",
	scala: "scala",
	solidity: "sol",
	spack: "spack",
	swift: "swift",
	terraform: "tf",
	typst: "typ",
	vagrant: "vag",
	vlang: "v",
	zig: "zig",
};

export function isIconMode(value: unknown): value is IconMode {
	return value === "auto" || value === "nerd" || value === "ascii";
}

export function normalizeIconMode(value: unknown): IconMode {
	return isIconMode(value) ? value : "auto";
}

export function modeDefaultIcons(mode: IconMode): IconGlyphs {
	return mode === "ascii" ? { ...ASCII_DEFAULT_ICONS } : { ...NERD_DEFAULT_ICONS };
}

export function resolveConfiguredIcons(
	mode: IconMode,
	overrides: Partial<IconGlyphs> = {},
): ResolvedIcons {
	const base = modeDefaultIcons(mode);
	const rail =
		typeof overrides.rail === "string" && overrides.rail.trim().length > 0
			? overrides.rail
			: base.rail;
	return {
		mode,
		...base,
		...overrides,
		rail,
		modelConfigured: overrides.model !== undefined,
	};
}

/**
 * The provider of the current model, as one glyph: cod-openai, cod-claude,
 * md-google. DeepSeek has no brand glyph in Nerd Fonts, so it gets md-dolphin, the
 * nearest to its whale. The same table as pi-tidy's reply headers, so a provider
 * looks the same in the transcript and in the bar; change the two together.
 */
const PROVIDER_ICONS: Record<string, string> = {
	openai: "\uec81",
	"openai-codex": "\uec81",
	anthropic: "\uec82",
	deepseek: "\u{f18b4}",
	google: "\u{f02ad}",
	"google-ai-ultra": "\u{f02ad}",
	"google-gemini-cli": "\u{f02ad}",
	"google-vertex": "\u{f02ad}",
};
/** md-robot: every provider without a glyph of its own. */
const OTHER_PROVIDER_ICON = "\u{f06a9}";

/**
 * The model pill's icon: the configured `icons.model` when there is one (`""` turns
 * the icon off), otherwise the provider's glyph. Those are Nerd Font glyphs with no
 * plain equivalent, so ascii mode has no icon by default.
 */
export function resolveModelIcon(icons: ResolvedIcons, provider: string | undefined): string {
	if (icons.modelConfigured || icons.mode === "ascii") return icons.model;
	return PROVIDER_ICONS[provider ?? ""] ?? OTHER_PROVIDER_ICON;
}

/**
 * Honor a custom `icons.os` when it differs from the mode default.
 * Otherwise map by platform for the active mode.
 */
export function resolveOsIcon(
	configuredOsIcon: string,
	mode: IconMode = "auto",
	platform: string = process.platform,
): string {
	const modeDefault = modeDefaultIcons(mode).os;
	if (configuredOsIcon !== modeDefault) return configuredOsIcon;
	const platformMap = mode === "ascii" ? OS_PLATFORM_ICONS_ASCII : OS_PLATFORM_ICONS_NERD;
	return platformMap[platform] ?? configuredOsIcon;
}

export function resolveRuntimeSymbol(
	name: string,
	nerdSymbol: string,
	mode: IconMode = "auto",
): string {
	if (mode !== "ascii") return nerdSymbol;
	return RUNTIME_ASCII_SYMBOLS[name] ?? (name.slice(0, 3) || "*");
}

/**
 * Resolve the package-version segment icon for the active mode.
 *
 * Honors a configured `icons.package` override; otherwise falls back to the
 * mode default (Nerd Font preset / ASCII label).
 */
export function resolvePackageIcon(configuredPackageIcon: string, mode: IconMode = "auto"): string {
	const modeDefault = modeDefaultIcons(mode).package;
	if (typeof configuredPackageIcon === "string" && configuredPackageIcon.length > 0) {
		return configuredPackageIcon;
	}
	return modeDefault;
}
