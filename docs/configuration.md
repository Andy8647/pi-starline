# Starline configuration

Every option Starline has.

## All options

| Key                        | Type    | Default                                                         | What it does                                                                                                    |
| -------------------------- | ------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `projectRefreshIntervalMs` | number  | `30000`                                                         | How often git and runtime state are re-read. Minimum 5000.                                                      |
| `pill`                     | object  | see [Pill footer](#pill-footer)                                 | Segment order, separator glyph, boldness, and cap style for the pill footer.                                    |
| `contextStyle`             | string  | `"text"`                                                        | Whether the context segment shows text, a gauge, or both.                                                       |
| `segmentOptions`           | object  | see [Segment display options](#segment-display-options)         | Formatting details for the context pill, the numbers in its bubble, and the subagents pill.                     |
| `editorModelLabel`         | string  | `"id"`                                                          | Whether the model pill shows the model id or its display name.                                                  |
| `editorCursor`             | string  | `"block"`                                                       | Cursor style in the editor, see [Editor cursor](#editor-cursor).                                                |
| `editorClickCursor`        | boolean | `true`                                                          | Clicking in the editor text moves the caret there, see [Mouse](#mouse).                                         |
| `pasteCollapseLines`       | number  | `11`                                                            | Line count at which a paste collapses into a marker, see [Paste collapse threshold](#paste-collapse-threshold). |
| `editorPaddingY`           | number  | `1`                                                             | Blank rows inside the editor box, see [Box height](#box-height).                                                |
| `editorMinRows`            | number  | `1`                                                             | Height floor for the editor's text area, see [Box height](#box-height).                                         |
| `contextThresholds`        | object  | `{ "warning": 70, "error": 90 }`                                | Percentages that select the context segment's normal/warning/error colours.                                     |
| `pathDisplay`              | object  | `{ "mode": "basename", "depth": 0 }`                            | Whether the cwd segment shows the basename or a full path, and how many trailing directories to keep.           |
| `git`                      | object  | see [Git](#git)                                                 | Branch length, forge logo, commit and line-metric options.                                                      |
| `icons`                    | object  | see the JSON block below                                        | Per-icon glyph overrides and the icon mode (`auto`, `nerd`, `ascii`).                                           |
| `colors`                   | object  | see [Colors](#colors)                                           | Style string for every themeable segment and editor element.                                                    |
| `colorSources`             | object  | `{ "starship": "theme", "editor": "theme" }`                    | Whether each area's colours come from the Pi theme or the terminal palette.                                     |
| `features`                 | object  | `{ "editor": true, "statusLine": true, "copyFriendly": false }` | Toggles the custom editor, the custom footer, and copy-friendly mode.                                           |
| `extensionStatuses`        | object  | see [Pill footer](#pill-footer)                                 | Placement, colour, and icon for third-party extension statuses.                                                 |
| `mouse`                    | object  | see [Mouse features](#mouse-features)                           | Wheel routing, click-to-expand tool boxes, path-aware word selection, and Starline's own copy behaviour.        |
| `zellij`                   | object  | see [Zellij](#zellij)                                           | Hide zellij's bottom bar while Pi runs                                                                          |

User config lives at `~/.pi/agent/starline.json`. The file is optional: missing or invalid known values fall back to Starline defaults, unknown keys are ignored at runtime, and `/starline` can patch color-source settings, UI feature toggles, and active third-party status placements.

The interactive `/starline` menu is split into five sections. Use `Tab` and `Shift+Tab` to switch between `Coloring`, `Features`, `Layout`, `Pills`, and `Extension segments`.

Useful slash-command shortcuts:

```text
/starline editor enable
/starline editor disable
/starline statusline enable
/starline statusline disable
/starline editor toggle
/starline statusline toggle
/starline copy-friendly enable
/starline copy-friendly disable
/starline copy-friendly toggle
```

Default config values — copy this and change any value you want:

```json
{
	"projectRefreshIntervalMs": 30000,
	"pill": {
		"segments": ["model", "thinking", "cwd", "git", "context", "cost", "extensionStatus"],
		"separator": "powerline",
		"bold": true,
		"caps": "round"
	},
	"contextStyle": "text",
	"segmentOptions": {
		"context": {
			"format": "full"
		},
		"tokens": {
			"cache": "percent"
		}
	},
	"editorModelLabel": "id",
	"editorCursor": "block",
	"editorPaddingY": 1,
	"editorMinRows": 1,
	"contextThresholds": {
		"warning": 70,
		"error": 90
	},
	"pathDisplay": {
		"mode": "basename",
		"depth": 0
	},
	"git": {
		"counts": false,
		"hostIcon": false,
		"branch": {
			"maxLength": "full"
		},
		"commit": {
			"hashLength": 7,
			"onlyDetached": true,
			"showTag": true
		},
		"metrics": {
			"onlyNonzero": true,
			"ignoreSubmodules": false
		},
		"issues": false
	},
	"icons": {
		"mode": "auto",
		"cwd": "",
		"git": "",
		"ahead": "↑",
		"behind": "↓",
		"diverged": "⇕",
		"conflicted": "=",
		"untracked": "?",
		"stashed": "$",
		"modified": "!",
		"staged": "+",
		"renamed": "»",
		"deleted": "✘",
		"typechanged": "T",
		"cacheHit": "󰆼",
		"editorPrompt": "",
		"rail": "│",
		"username": "",
		"time": "",
		"os": "",
		"package": "",
		"thinking": "",
		"context": "",
		"cost": "",
		"balance": "\uf0d6",
		"tokens": "",
		"tps": "",
		"queue": "\uf01c",
		"subagents": "\uf0c0",
		"mcp": "\uf1e6",
		"zellij": "\uf0db",
		"gitHostGithub": "",
		"gitHostGitlab": "",
		"gitHostBitbucket": "",
		"gitHostGeneric": "",
		"gitPrOpen": "",
		"gitPrDraft": "",
		"gitPrMerged": "",
		"gitPrClosed": "",
		"gitPrList": ""
	},
	"colors": {
		"model": "bold blue",
		"mcp": "bold green",
		"zellij": "bold cyan",
		"cwd": "bold cyan",
		"sessionName": "bold green",
		"gitBranch": "bold purple",
		"contextNormal": "bright-black",
		"contextWarning": "bold yellow",
		"contextError": "bold red",
		"tokens": "bright-black",
		"cacheHit": "bright-black",
		"cost": "bold green",
		"balance": "bold yellow",
		"tps": "bright-black",
		"tpsSlow": "yellow",
		"tpsFast": "bold green",
		"runtimePrefix": "",
		"extensionStatus": "bright-black",
		"sessionDuration": "yellow",
		"packageVersion": "208",
		"gitCommit": "bold green",
		"gitMetricsAdded": "bold green",
		"gitPrOpen": "bold green",
		"gitPrDraft": "bold lavender",
		"gitPrMerged": "bold purple",
		"gitPrClosed": "bold red",
		"gitPrCount": "bold purple",
		"username": "bold yellow",
		"time": "bold yellow",
		"os": "bold white"
	},
	"colorSources": {
		"starship": "theme",
		"editor": "theme"
	},
	"features": {
		"editor": true,
		"statusLine": true,
		"copyFriendly": false
	},
	"extensionStatuses": {
		"defaultPlacement": "right",
		"placements": {},
		"colorModes": {},
		"colors": {},
		"icons": {},
		"commands": {}
	},
	"zellij": {
		"hideStatusBar": false
	},
	"mouse": {
		"enabled": true,
		"wheelRouting": true,
		"copyNotice": true
	}
}
```

- Style values can be Starship/terminal strings (`bold purple`, `fg:202`, `#89b` / `#89b4fa`, `bg:blue fg:bright-green`) or Pi theme tokens (`accent`, `borderMuted`, `thinkingHigh`). Short `#rgb` hex values expand to `#rrggbb`.
- `projectRefreshIntervalMs`: project status polling interval; `0` disables polling. Values `1..4999` clamp up to `5000` (minimum 5s); invalid/non-finite values fall back to `30000`.
- `contextStyle`: `text` (default), `gauge`, or `text+gauge` for the context segment. Context usage refreshes during assistant streaming; token and cost totals remain canonical and finalize at turn boundaries.
- `editorModelLabel`: controls the model shown in the model pill. `id` (default) shows the model id; `name` shows the model's display name (including custom `name` values set in `models.json`), falling back to the id when no name is set. (The name is from when the model was also shown inside the editor frame, which it no longer is.)
- `contextThresholds`: `{ warning, error }` percentages (default `70` / `90`) that select contextNormal / contextWarning / contextError colors.
- `pathDisplay`: controls how the cwd/`$cwd` path is shown. `mode` is `basename` (default, last segment only) or `full` (path with home contracted to `~`). In `full` mode, `depth` keeps only the last N trailing directories (`0` = entire path after `~`, max `5`); when parents are dropped the path is prefixed with `…/` (Starship-style). The `/starline` **Layout** tab cycles path mode and path depth (`0`–`5`; depth is ignored for basename). Example: `~/Projects/foo/bar` with `depth: 2` → `…/foo/bar`.
- `icons`: every shown icon key is configurable; omit any key to use the Starline default. `icons.mode` is `auto` | `nerd` | `ascii` (default `auto`, same glyphs as nerd). ASCII mode swaps in plain fallbacks for statusline icons and runtime symbols — useful without a Nerd Font. Custom per-icon strings always win over mode defaults. `model` is not in the example because leaving it out means something: the model pill then shows the provider's icon (see [The model pill](#the-model-pill)). Custom `icons.os` always wins; when left at the mode default, Starline maps the OS icon by platform. `rail` sets the vertical glyph drawn as the left rail of the editor frame when `copyFriendly` is disabled (default `│`; any single Unicode vertical or block glyph). `editorPrompt` controls an optional copy-friendly editor prompt glyph; the default is `""` so copy-friendly mode stays rail-free.
- `colorSources`: `theme` maps styles through Pi theme tokens; `terminal` emits terminal colors. `/starline` switches these sources; manual JSON controls specific style values.
- `features`: `editor` enables Starline's custom editor and selector borders. `statusLine` enables Starline's custom footer/status line. `copyFriendly` hides the editor's rail glyphs so native terminal selection copies less chrome. All three can be changed from `/starline` or direct slash-command arguments.
- `git`: everything the git segments read, see [Git](#git). Also drives which optional probes run: a tag lookup only happens when `gitCommit` or `gitTag` is in `pill.segments`, `git diff --numstat` only for `gitMetrics`, and the forge read only for `gitPr`, and the remote lookup only for the `git` pill with `hostIcon` on. With none of `git`, `gitCommit`, `gitTag`, `gitMetrics` or `gitPr` on the bar, the refresh does not read the repository at all.
- `extensionStatuses`: controls third-party statuses published by other Pi extensions through `ctx.ui.setStatus()`. `defaultPlacement` and each `placements` value can be `off`, `left`, `middle`, or `right`. The `Extension segments` tab in `/starline` lists only statuses that are currently active. `editor`, which placed a status on the editor's metadata row until 0.9, is read as `right`. Publishing extensions can also make their pill clickable and open a bubble with their own detail through the pill API — see [Clickable pills for other extensions](pill-api.md).
- The shown `editor*` values match the default `theme` source. Omit those keys to keep Starline's source-aware defaults when switching between `theme` and `terminal`.
- `editorAccent` styles the editor rail when `features.copyFriendly` is disabled.
- `editorPrompt` styles the copy-friendly editor prompt glyph. Omit it to use `editorAccent`, then the default accent fallback.
- `editorBorder` styles the editor's top/bottom border color only; the border glyph stays `─`. Omit it and the box takes Pi's `bashMode` colour while the draft is a bash command (`!`), keeping Starline's own border the rest of the time; set it to pin one colour and give the mode hint up. The thinking level never recolours the border.
- User messages in the transcript are styled by [pi-tidy](https://github.com/Andy8647/pi-tidy) since 0.9: its `userMessageStyle`, `userMessagePaddingY` and `userMessageColors`. Starline's former `userMessagePaddingY`, `colors.userMessageBorder`, `colors.userMessageText` and `colorSources.userMessages` are ignored, with a one-time warning.
- `model` styles the `model` footer segment; `thinking` styles the `thinking` segment. Omit `thinking` to colour it by level from the theme's `thinkingOff`/`thinkingMinimal`/`thinkingLow`/`thinkingMedium`/`thinkingHigh`/`thinkingXhigh` keys.

Tip: when using copy-friendly mode, setting Pi's `editorPaddingX` to `1` in `~/.pi/agent/settings.json` keeps a small left gutter without copying a rail glyph.

## Colors

Every `colors.*` value is a space-separated style string. Four kinds of colour are accepted, and they have a defined precedence.

| Written as           | Example                       | Resolves to                                                                                  |
| -------------------- | ----------------------------- | -------------------------------------------------------------------------------------------- |
| Theme colour key     | `"accent"`, `"syntaxKeyword"` | Whatever your Pi theme maps that key to                                                      |
| Terminal colour name | `"bold cyan"`                 | The theme key the name maps to, or the raw terminal colour when `colorSources` is `terminal` |
| 256-colour index     | `"208"`                       | That palette entry                                                                           |
| Hex literal          | `"#cba6f7"`                   | Exactly that colour                                                                          |

**A hex literal or 256 index always wins over the theme, regardless of `colorSources`.** That is what lets you override one segment without leaving theme-driven colours everywhere else. Attributes `bold`, `italic`, `underline` and `dim` can be combined with any of them.

Backgrounds use a `bg:` prefix, and `fg:` sets the foreground explicitly:

```json
{
	"colors": {
		"gitBranch": "bold bg:#cba6f7 fg:#1e1e2e",
		"cwd": "bold syntaxFunction"
	}
}
```

### Palette

Declare a scheme once and reference it, so switching schemes means editing one block rather than every segment. Both `$name` and `${name}` work, and palette entries may reference each other.

```json
{
	"palette": {
		"bg": "#24283b",
		"fg": "#c0caf5",
		"blue": "#7aa2f7",
		"purple": "#bb9af7",
		"green": "#9ece6a",
		"gray": "#414868"
	},
	"colors": {
		"cwd": "bold bg:$blue fg:$bg",
		"gitBranch": "bold bg:$purple fg:$bg",
		"context": "bold bg:$gray fg:$fg",
		"cost": "bold bg:$green fg:$bg"
	}
}
```

A reference that does not resolve is left as written, so the segment renders unstyled and the typo is visible rather than silently becoming empty. Palette expansion applies to colour values only.

**Known limitation:** hex literals are always emitted as truecolor. On a terminal without truecolor support they may render incorrectly, where theme colour keys degrade correctly because Pi picks the encoding. Use theme keys if you need 256-colour terminals to look right.

## Pill footer

The footer is a bar of coloured pills joined by seamless powerline arrows. `pill.segments` decides what is on it and in which order; there is no second layout.

```json
{
	"pill": {
		"segments": [
			"model",
			"thinking",
			"previousPrompt",
			"latest",
			"queue",
			"cwd",
			"git",
			"extensionStatus:balance",
			"context",
			"cost",
			"extensionStatus"
		],
		"separator": "powerline",
		"bold": true,
		"caps": "round"
	}
}
```

| Key               | Values                                                                                                                                                                            | Meaning                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `segments`        | segment names (`cwd`, `git`, `context`, `cost`, …), plus `queue`, `subagents`, `mcp`, `zellij`, `previousPrompt`, `latest`, `balance`, `extensionStatus`, `extensionStatus:<key>` | Order, left to right, and the order it drops pills in                                                                                  |
| `separator`       | `powerline` (default), `powerline-thin`, `none`                                                                                                                                   | Glyph between pills                                                                                                                    |
| `bold`            | `true` (default), `false`                                                                                                                                                         | Bold segment text                                                                                                                      |
| `caps`            | `round` (default), `right`, `none`                                                                                                                                                | How the bar's ends are closed                                                                                                          |
| `overflow`        | `collapse` (default), `wrap`                                                                                                                                                      | What happens when pills exceed the terminal width: compress and fold extras into `+N`, or wrap onto up to three rows                   |
| `bubbleAnimation` | `true` (default), `false`                                                                                                                                                         | Unfold a clicked pill's bubble upward from the pill (60 ms) instead of showing it at once. Applies from the next session or `/reload`. |

Order and visibility of the bar live in `pill.segments`. The **Pills** tab in
`/starline` edits the same list: one row per segment, and its value is the
position it holds (`1` is leftmost, `off` is not drawn). Space cycles `off → 1
→ 2 → …`, picking a number inserts the segment there and shifts the rest along.
The tab also lists every status an extension published this session, one row per
key, so a single `extensionStatus:<key>` can be placed without editing this file;
the `Other extensions` row (`extensionStatus`) keeps carrying all the rest.

Notes:

- **The `queue` pill is clickable.** It exists only while messages are waiting for the current turn to end, so it costs no space the rest of the time. Clicking it, or running `/starline queue`, opens a bubble on the pill that says how many messages are queued and shows their first lines. The pill shows an inbox icon and the count (`icons.queue`); when Pi does not let the count be read it says `queued` instead, and with icons off it reads `3 queued`. Clicking the pill again closes the bubble. While the queue pill is enabled, Pi's own `Steering: …` rows above the editor are hidden, so the queue is shown once rather than twice; remove `queue` from `pill.segments` (or switch the status line off) and Pi's rows come back. `colors.queue` (default `bold yellow`) colours the pill and the bubble
- **The `model` pill is clickable.** A click lists the session's scoped models — the ones ctrl+p cycles, from `enabledModels` or `--models` — with the current one marked; click another to switch. A scoped model that pins a thinking level (`provider/model:high`) brings it along, as ctrl+p does. Without a scope it lists up to eight available models and points at `/model` for the rest. `/starline model` steps to the next one from the keyboard. While the agent works its icon slot becomes a spinner and the run's elapsed time joins the name; see [The model pill](#the-model-pill).
- **The `gitPr` pill is clickable.** It shows the number with the forge's marker (`#123` on GitHub, `!123` on GitLab), coloured by state (open, draft, merged, closed) and followed by the checks mark (`✓` passing, `✗` failing, `⋯` running). With no pull on the branch it shows how many pulls the repository has open instead (`12` in the branch pill's purple, `0` included). Clicking it lists the current user's open pulls in three groups (yours, waiting on your review, the rest you are involved in); clicking a row opens it in the browser. The list is read when the bubble opens, not on the refresh timer. See [Pull requests](#pull-requests).
- **The `subagents` pill is clickable.** With [`pi-subagents`](https://github.com/nicobailon/pi-subagents) installed, it appears while subagents are running and says how many (`2 agents`); it disappears when they finish, and without pi-subagents it never appears. Clicking it, or running `/starline subagents`, opens the bubble with one line per run: agent (and step label), model, time running and tokens so far. `/subagents-fleet` still opens pi-subagents' own inspector for steering and stopping. The numbers come from pi-subagents' public in-process RPC, refreshed when a run starts or ends rather than on a timer. If the pill replaces pi-subagents' FleetView and async widget for you, turn those off in `~/.pi/agent/extensions/subagent/config.json` with `"fleetView": false` and `"asyncWidget": false`. `colors.subagents` (default `bold green`) colours the pill and the bubble
- **The `mcp` pill is clickable.** It appears when one or more MCP servers are connected in the session and shows the server count (`icons.mcp`, default `\uf1e6`; hidden when none are connected). Clicking it, or running `/starline mcp`, opens a bubble listing every connected MCP server, its tool count, and how many times each tool has been called on the active session branch (counting both direct calls and nested calls made from `codemode`, plus live in-flight calls). Called tools sort to the top of each server. When multiple servers are connected, clicking a server row folds or unfolds its tool list in place. `colors.mcp` (default `bold green`) colours the pill and the bubble.
- **The `zellij` pill is clickable.** It is off by default; add `zellij` to `pill.segments` to use it. Inside [zellij](https://zellij.dev) it shows the name of the session (`icons.zellij`, default `\uf0db`). Outside zellij it is the icon alone, and its bubble offers to move the session into zellij; where zellij is not installed it is not drawn. See [Zellij](#zellij). Clicking it, or running `/starline zellij`, opens a bubble of zellij actions: detach, new tab, split right or down, toggle floating panes, toggle fullscreen, and toggle zellij's key hints bar (zellij 0.46 or later). New tabs and panes open in Pi's working directory. The name is read from the environment, so a session renamed while Pi runs keeps its old name on the pill until Pi restarts. `colors.zellij` (default `bold cyan`) colours the pill and the bubble.
- **The `thinking` pill is clickable.** A click opens the same bubble with every thinking level the model supports, the current one marked; click another level to switch. Opening it changes nothing. `off` is not offered, so the pill stays on screen. `/starline thinking` steps to the next level from the keyboard and reports the step (`medium → high`).
- **`previousPrompt` and `latest` scroll the transcript, and they draw nothing but an arrow each** (`⇡` and `⇣`). `previousPrompt` jumps up to the previous prompt's first row, aligned to the top of the viewport; `latest` returns to the end and resumes following new output. Both are clickable, both stay on the bar all the time, and pressing one when it has nowhere to go does nothing: `latest` at the end of the transcript, `previousPrompt` when no prompt starts above the viewport. Pi's own `↓ Jump to latest message` block is not drawn while Starline is installed, so the transcript keeps its last row; Pi's keys still work (`tui.altScreen.previousPrompt`, `tui.altScreen.bottom`).
- **Colours need no extra configuration.** A segment's existing `colors.*` entry becomes the pill background. Text colour is picked automatically for legibility unless you set `fg:` yourself.
- `extensionStatus` is not one segment but however many other extensions have registered (balance, automode, mcp, …). Listing it expands to all of them; `extensionStatus:<key>` places one specific status, and it is not repeated by a later `extensionStatus`.
- A status configured with `colorMode: "themed"` (the default) recolours the extension's status segment to match the rest of the bar. `colorMode: "original"` keeps the colours its own extension chose, on a neutral background.
- Unknown segment names are dropped rather than drawn as empty pills.
- **A bar that does not fit compresses the wide pills first.** Under the default
  `pill.overflow: "collapse"`, a pill wider than its share is shortened in the
  middle (`feature/…-add-a-thing`) and the pills behind it stay on the bar; the
  branch pill keeps its dirty counts and operation whatever it loses. Only when
  every pill is down to its minimum (24 columns, or its own width) does the bar
  drop whole pills from the right and put a `+N` counter in their place. That
  still makes `pill.segments` its own priority list — the leftmost pill survives
  longest — so put what you want kept on the left. Clicking the counter opens a
  bubble listing what is not on screen, with the text each of those pills would
  have shown.
- **Wrapping on narrow terminals (`pill.overflow: "wrap"`).** When set to
  `"wrap"` (also available under the **Layout** tab in `/starline`), pills that
  do not fit on one row break onto additional rows, up to three rows tall. Any
  single pill wider than the terminal is still middle-truncated on its own row,
  and if pills still overflow past the third row the last row falls back to the
  same compression and `+N` counter. Clickable pills work on every row, with
  each pill's bubble anchored directly above the row that pill sits on.
- Where two neighbouring pills resolve to the same background, the solid arrow would be invisible (it is the left colour drawn on the right colour), so a thin divider is drawn in the text colour instead. Several segments share a default colour, so this comes up more often than it sounds.
- In `icons.mode: "ascii"` the arrows and caps disappear; the background transitions still separate the segments.

Give each status its own icon with `extensionStatuses.icons`, keyed by status key (statuses set to `colorMode: "original"` are left alone, since their text arrives pre-styled — `colorMode: "themed"` statuses take the icon). Give each its own colour with `extensionStatuses.colors`, keyed the same way — otherwise they all take `colors.extensionStatus` and read as one block:

```json
{
	"extensionStatuses": {
		"icons": {
			"provider-balance": "",
			"mcp-status": ""
		},
		"colors": {
			"provider-balance": "bg:$yellow",
			"pi-automode": "bg:$lavender",
			"mcp-status": "bg:$sky"
		},
		"formats": {
			"mcp-status": "value"
		}
	}
}
```

`extensionStatuses.formats` keeps a status to its number, so an icon plus that
number reads as one compact pill instead of `MCP: 3 servers`:

| Format           | `Tavily: 41.1%` | `1 proc` | `ready` |
| ---------------- | --------------- | -------- | ------- |
| `full` (default) | `Tavily: 41.1%` | `1 proc` | `ready` |
| `value`          | `41.1%`         | `1`      | `ready` |

A status with no number keeps its text under `value`: blanking `ready` would leave
an icon that says nothing. The format changes only what the bar draws, not what
the publishing extension sent (its own `setStatus` text stays as it was).

### Point a third-party pill at its panel

Some extensions have a panel of their own and a command that opens it. Map the
status key to that command and a click opens it, without a bridge extension:

```json
{
	"extensionStatuses": {
		"commands": { "procs": "/ps" }
	}
}
```

- The key is the status key as published, without the `extensionStatus:` prefix.
- **Only an extension command runs.** Pi sends an unmatched `/foo` down the prompt
  path as ordinary text, so a mistyped command would start a model turn. Starline
  reads the live command list first and notifies instead; prompt templates and
  skills are refused for the same reason.
- **A bridge wins.** If an extension registers a pill action for the same key
  through the [pill API](pill-api.md), that action answers the click and this
  setting is not reached. The `Extension segments` tab in `/starline` says which
  one is in charge (`Click: /ps` or `Click: the bridge registered for this pill`).
- **Built-in segments cannot be remapped.** They answer for themselves, and a
  status taking one over would break the rule that a status cannot hijack `queue`.
- **Only while nothing else has the editor.** A command that opens a panel
  replaces the editor; clicking the pill again while that panel is up does
  nothing rather than opening a second one.

## Segment display options

```json
{
	"segmentOptions": {
		"context": { "format": "full" },
		"tokens": { "cache": "percent" },
		"subagents": { "format": "agents" }
	}
}
```

- `context.format` — `full` (default, `6%/200k`) or `percent` (`6%`). Orthogonal to `contextStyle`: the gauge is unaffected.
- `tokens.cache` — `percent` (default, cache hit rate), `tokens` (raw cache-read count), or `off`. The pill shows the percentage only; this shapes the session line in its bubble.
- `subagents.format` — `agents` (default, `2 agents`) or `count` (`2`). Use `count` when `icons.subagents` already says what the number counts.

### The context pill

One pill carries all the token accounting, and normally shows only the context
percentage:

|        |                                                                               |
| ------ | ----------------------------------------------------------------------------- |
| Pill   | `41%` — or the gauge, per `contextStyle`, and `percent` drops the window size |
| Bubble | `41% of 200k · 83k used`, the session's `↑250k ↓193k`, and the cache rate     |

Clicking it opens that bubble, which follows the numbers while a turn streams.
`tokens` and `cacheHit` in `pill.segments` are rewritten to `context`, so an
existing bar keeps the numbers instead of dropping them. The rate disappears
from the bubble when nothing has been read from cache, or when the latest turn
has no known rate, rather than claiming a miss.

Once the conversation has been compacted, the bubble also says how many times and
how many tokens it held before the last one (`compacted 2× · last at 246k`). Only
the branch you are on counts.

The copy icon at the right end of the bubble's top edge puts the path of the
session's JSONL file on the clipboard, ready to hand to another agent or a
script. It turns into a check mark for a moment and the bubble stays open. From
the keyboard, `/starline context`, then an arrow key and Enter. It is the path and
not the text, because a long session runs to megabytes. The icon is missing while
there is no file: before the first message, and with `--no-session`.

### The model pill

The icon is the current model's provider: OpenAI, Anthropic, Google and DeepSeek
have their own, and every other provider gets a robot. They are the icons
[pi-tidy](https://github.com/Andy8647/pi-tidy) puts on replies. Set `icons.model`
to use one icon for every provider, or to `""` for none. In `icons.mode: "ascii"`
there is no icon unless you set one.

The model pill also carries the working indicator: while the agent runs, the
spinner takes the icon's slot at the icon's own display width, so the pill never
resizes, and the run's elapsed time sits after the model name (`⣾ claude 12s`).
Seconds under a minute, `2m 13s` under an hour, then `1h 5m`.

When the run ends the number stays and the slot goes back to the model's own
icon, so the last turn's total is still there to compare against (` claude 12s`).
A spinning glyph means the number is live; the model icon means it is the total
the last run reached. The next turn clears it and starts counting again.

Nothing here is a timer: the spinner already makes Pi redraw the footer while a
run is going, and no redraw happens when it is not. Retry, compaction and branch
summary are not plain spinners and keep Pi's own row above the editor, since
those need to spell a sentence and carry an interrupt hint.

### The tps pill

Decode throughput of the **latest** assistant message (`42 t/s`). The window
opens on that message's first streamed delta and closes when it ends, so
queueing, time-to-first-token and every tool call in the turn fall outside it:
the number says how fast the model writes, not how long the turn took. Rates
under 10 keep one decimal (`4.3 t/s`) so slow models do not all read `1 t/s`.

The pill is blank until a message has been measured. While a message streams
the number is an estimate from the text that has arrived so far (CJK about one
token per glyph, Latin about four characters per token), refreshed at most twice
a second. Providers report usage only in their final chunk, so the real count
does not exist until the message ends, and that is when the estimate is replaced
with it: expect the number to settle by a few tens of percent at the end of a
message. The window is the whole message so far rather than a sliding one, so a
stall does not make the rate collapse.

Messages that arrive in a single chunk (no stream to measure) are skipped instead
of reporting a fabricated rate. With several messages in one turn the pill
follows the most recent one, so it settles on the last thing the model wrote. Not
clickable: there is nothing behind it beyond the number.

**The colour is relative to this session.** The rate is read against the median of
the session's finished messages: 30% or more above it is `colors.tpsFast`, 30% or
more below is `colors.tpsSlow`, and everything in between keeps `colors.tps`.
A fixed threshold would not travel across models, where the same number is fast
on one and slow on another. Two details follow from that:

- The band is entered at 30% and left at 15%, so a number hovering on a threshold
  does not blink between two colours while a message streams.
- Fewer than four measured messages is not a median: the pill stays on
  `colors.tps` until the session has a "usual" rate of its own.

### The balance pill

`balance` shows what is left on the account the current model bills to: money
for pay-as-you-go accounts, the share of each usage window left for
subscriptions. Click it for the breakdown and the time each window resets.

| Provider         | Recognised by             | Shows                                       |
| ---------------- | ------------------------- | ------------------------------------------- |
| DeepSeek         | `api.deepseek.com`        | Balance per currency, granted and topped up |
| Moonshot         | `api.moonshot.cn`, `.ai`  | Balance, voucher and cash                   |
| OpenRouter       | `openrouter.ai`           | What is left of the key's credit limit      |
| Kimi coding plan | `api.kimi.com/coding`     | The 5-hour and weekly windows               |
| OpenAI Codex     | `chatgpt.com/backend-api` | The 5-hour and weekly windows, and the plan |

The provider is recognised from the model's base URL, so a custom provider
pointed at one of these hosts counts too, and a proxy in front of one does not.
Anything else hides the pill, as does an answer it does not recognise: it never
shows a `0` it did not read. An OpenRouter key without a credit limit has nothing left to
count down, so it shows nothing either; account-wide credits need a management
key, which Pi does not use.

**It is not in the bar by default.** Reading a balance sends the model's API key
(or sign-in token) to that provider's own account endpoint, the host the model
already talks to. Add `balance` to `pill.segments`, or turn it on in the **Pills**
tab, and it asks when it first appears, when you switch models, and after each
turn, at most once a minute for the same account. **Check again** in the bubble
asks right away. A failed check keeps the last number.

Codex also sends its windows in the headers of model responses that go over
HTTP; those update the pill without a request of their own. The Kimi coding plan
and Codex have no published account API: their endpoints are the ones the Kimi
and Codex command-line tools read, and could change without notice.

## Git

```json
{
	"git": {
		"counts": false,
		"hostIcon": false,
		"branch": { "maxLength": "full" },
		"commit": { "hashLength": 7, "onlyDetached": true, "showTag": true },
		"metrics": { "onlyNonzero": true, "ignoreSubmodules": false },
		"issues": false
	}
}
```

| Key                        | Default  | What it does                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `counts`                   | `false`  | Show numbers beside the ahead/behind and stash glyphs (`!3`) instead of the glyph alone (`!`).                                                                                                                                                                                                                                                                                           |
| `hostIcon`                 | `false`  | Replace the branch icon with the `origin` remote's forge logo: GitHub, GitLab, Bitbucket, or a generic git mark for anything else, including self-hosted instances recognised by subdomain (`gitlab.acme.com`). Repos with no `origin` keep the plain branch icon. The remote is read once and cached for ten minutes, and only read when this is on. Disabled in `icons.mode: "ascii"`. |
| `branch.maxLength`         | `"full"` | Caps the visible width of the branch name. `full` keeps the whole name (a bar that runs out of room still compresses it); a positive integer cuts to that width including one `…`. The cut is in the middle, so both the shared `feature/` prefix and the part that tells two branches apart survive. The **Layout** tab cycles `full`, `10`, `20`, `30`, `40`, `50`.                    |
| `commit.hashLength`        | `7`      | Short-hash width for the `gitCommit` pill, clamped to `4`–`40`.                                                                                                                                                                                                                                                                                                                          |
| `commit.onlyDetached`      | `true`   | Show the hash mainly on a detached HEAD, where the branch name is gone.                                                                                                                                                                                                                                                                                                                  |
| `commit.showTag`           | `true`   | Append the exact-match tag (`git describe --tags --exact-match HEAD`). The lookup only runs while a tag can be shown.                                                                                                                                                                                                                                                                    |
| `metrics.onlyNonzero`      | `true`   | Omit each zero side of `+added −deleted` independently, and hide the pill entirely at `0/0`.                                                                                                                                                                                                                                                                                             |
| `metrics.ignoreSubmodules` | `false`  | Pass `--ignore-submodules=all` to the numstat diff.                                                                                                                                                                                                                                                                                                                                      |
| `issues`                   | `false`  | List the repository's open issues in the `gitPr` bubble. See [Issues in the same bubble](#issues-in-the-same-bubble).                                                                                                                                                                                                                                                                    |

The numstat diff is the Starship “total dirty” view: staged and unstaged combined. It piggybacks on the git refresh with a hard 2 s timeout; a metrics-only failure degrades silently without discarding fresh branch/status data. On very large monorepos the diff may lag or be omitted on timeout.

### Pull requests

`gitPr` is the one git segment that reads the forge instead of the repository. Add it
next to `git`:

```json
{
	"pill": {
		"segments": ["cwd", "git", "gitPr", "context"]
	}
}
```

It asks `gh` on GitHub and `glab` on GitLab, in the repository directory, so it uses
the login and the host configuration those CLIs already have. A pull is read for the
current branch; when the branch has none, the repository's open count takes its place
(`12` rather than `#12`, and `0` when nothing is open). The answer is kept for a minute
and a failed read keeps the last good one and backs off (two minutes, doubling to ten),
so a forge that is down or a laptop off the network costs one process occasionally
instead of two a minute. With no `gh`/`glab`, or a forge the CLIs do not cover, there
is nothing to show and no pill.

| Key                                                                                                      | What it does                                                                                                     |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `colors.gitPrOpen`                                                                                       | The pull is open (default `bold green`).                                                                         |
| `colors.gitPrDraft` (default `bold lavender`), `gitPrMerged` (`bold purple`), `gitPrClosed` (`bold red`) | Same, per state.                                                                                                 |
| `colors.gitPrCount`                                                                                      | The bare open count. Defaults to `bold purple`, the same as `gitBranch`, so the two git pills read as one group. |
| `icons.gitPrOpen` / `gitPrDraft` / `gitPrMerged` / `gitPrClosed`                                         | octicons for the four states.                                                                                    |
| `icons.gitPrList`                                                                                        | The glyph in front of the open count.                                                                            |

Review state is not on the pill: a second `✓`/`✗` next to the checks mark would be
ambiguous at one character each. The bubble lists each pull's state, and the checks
mark on the pill already turns red when a check fails.

#### Issues in the same bubble

`git.issues` adds the repository's open issues to that bubble. It is off by default:
the bubble gets longer and the forge gets one more read.

```json
{ "git": { "issues": true } }
```

- **Mine is always listed**: `Assigned to you` and `You opened`, so a large
  repository's backlog is never the thing you have to wade through.
- **The rest only while it is small**: above 20 open issues the section collapses to
  one row, `↗ All 8412 open issues`, which opens the issue list. Eight rows of a
  four-figure backlog would be a sample dressed up as a list.
- **A fork with issues turned off hides the section** instead of claiming there are
  none, and a failed issue read says `Issues unavailable` while the pulls stay.
- On GitHub the issue searches ride along with the pull searches in the same GraphQL
  request, so turning this on costs no extra round trip there; GitLab has no combined
  search, so it costs two or three `glab` calls.
- The pill itself does not change. A second number on the bar — the repository's open
  issues — would not be about the current branch, and there is nothing to do with it.

## Box height

The editor box is its two rules, a blank row above and below the text, and the
text. Set `editorPaddingY` to `0` to reclaim the blank rows:

```json
{
	"editorPaddingY": 1,
	"editorMinRows": 1
}
```

Only `0` and `1` are accepted for `editorPaddingY`. A frame from elsewhere is
parsed back by position, so the padding the renderer emits and the padding the
parser assumes have to agree — a second padding row has nowhere to be described.

`editorMinRows` keeps the text area at least that many rows tall: a shorter
draft is followed by blank rows, so the box does not grow when you type a
second line. `1` (the default) is the height of the text alone; up to `10`. A
click on one of those blank rows puts the caret at the end of the draft.

The box has no row of its own for the model or the hints: the model is in the
pill footer, and the hints ride the top rule (see below). It also sits directly
under the transcript: Pi keeps one blank row in its above-editor widget slot when
nothing fills it, and the box draws its own edges, so Starline drops that row. An
extension widget that really uses the slot (pi-subagents' fleet status,
pi-processes' dock) still gets Pi's separating row above it, and turning
`features.editor` off gives the blank row back.

## Paste collapse threshold

Pi collapses a pasted block into a `[paste #N +L lines]` marker at more than ten
lines. `pasteCollapseLines` lowers that:

```json
{ "pasteCollapseLines": 3 }
```

Accepts 2 through 10; `11` (the default) and anything else leaves Pi's own
threshold alone. Above Pi's threshold, and for pasted paths, Pi still handles it.

What gets stored is cleaned exactly the way Pi cleans it, so the marker expands
to the right text on submit and behaves the same when deleted. If the editor
does not expose what this needs, nothing is patched and Pi's threshold stands.

### Paste again to expand

While a collapsed paste is fresh, `paste again to expand` sits at the right end
of the editor's top rule, after the vim mode indicator when there is one (from a
wrapped modal editor). The selection hint (`N characters selected, ctrl+x to
copy`) and the `ctrl+g` external-editor hint share the same spot. Pasting the
same content again replaces the placeholder with the full text in place, rather
than adding a second one.

Pi's own status text (a retry, compaction) starts at the left of the same rule
and wins when the two do not fit; the hint is cut from its end. Until 0.9 the
hints sat on a row of their own under the text, which kept the box a row taller
than its text even when there was nothing to say.

This works for both kinds of collapse — the ones lowered by `pasteCollapseLines`
and the ones Pi does itself above its own threshold — and needs no configuration.
Any other keystroke puts the offer away, as does deleting the placeholder.

Expansion refuses if the text behind the placeholder is no longer what was
collapsed: Pi renumbers paste ids when a marker is deleted, so an id can come to
point somewhere else. The cost of refusing is a second placeholder; the cost of
guessing would be silently pasting the wrong thing.

## Zellij

Everything here needs zellij 0.46 or later, and none of it needs a change to zellij's own config.

**Hiding zellij's bottom bar.** With `zellij.hideStatusBar` on, Starline hides zellij's key hints bar when Pi starts and shows it again when Pi quits. It is off by default.

```json
{
	"zellij": { "hideStatusBar": true }
}
```

- It applies to the zellij session Pi runs in, and to every tab of that session. Other sessions, such as one in another terminal tab, keep their bar.
- Quitting shows every bar that is hidden in the session. With two Pis in one session, the first to quit brings the bar back for both.
- If Pi is killed, the bar stays hidden. `zellij action show-bars` brings it back, as does **Toggle key hints bar** in the pill's bubble.
- If `config.kdl` sets `bars_hidden_on_start "status-bar"`, remove it, or the bar is also hidden before Pi starts.

**Moving into zellij.** In a plain terminal, click the `zellij` pill (or run `/starline zellij`) and choose **Move into zellij**. Pi quits and reopens the same session inside a new zellij session named after the project directory. Quitting that Pi closes its pane; when no other pane is left, you are back in the shell you started from.

- Pi has to be idle, with an empty prompt, and a session that has messages must be saved to a file. Otherwise it stays where it is and says why.
- Command-line flags Pi was started with are not carried over, except `--agent-dir`.
- Not available on Windows outside WSL.

**API keys in saved sessions.** On macOS, zellij 0.46.1 can mistake the environment of a running Pi for its command line, and it saves command lines to its cache directory so that a closed session can be restored. API keys in the environment then end up in that file as plain text. This happens with any Pi running in zellij, with or without Starline. `session_serialization false` in `config.kdl` stops the saving, and with it zellij's session restore.

## Mouse features

```json
{
	"mouse": {
		"enabled": true,
		"wheelRouting": true,
		"copyNotice": true
	}
}
```

`mouse` replaces the old `fixedEditor` namespace: what it named stopped being either fixed or only about the editor once Starline moved to patching Pi 0.84's own renderer instead of running its own compositor. A `fixedEditor` block from an older config is migrated automatically the first time Starline loads it — every old key is carried over under its new name, the old block is removed, and the change is written back once with a warning. An explicit `mouse` key already present in the config always wins over whatever the migration would have written for it. (`fixedEditor.copyOnSelect` is dropped, not migrated: Pi 0.84.4 owns select-without-copy as `fullscreenCopyOnSelect`. `fixedEditor.clickToExpandTools` is dropped the same way: Pi 0.86.0 toggles a single tool box on click natively. Starline no longer has keys for either.)

- `enabled` — master switch for every mouse feature below. On by default.
- `wheelRouting` — routes the mouse wheel to scroll the transcript instead of leaving it to the terminal.
- `copyNotice` — shows a "Copied to clipboard" flash for a copy **Starline** performs, which is a selection in the draft. Pi confirms its own copy-on-release with its own flash regardless of this setting.
  Single-box click-to-toggle is **Pi's own** since 0.86.0 — a click anywhere in a tool box's result region toggles just that box (the renderer only synthesizes a click when press and release land on the same cell, so drag-selection is unaffected), and thinking blocks, branch/compaction summaries and skill invocations toggle the same way. Starline's hint-row patch and its `clickToExpandTools` key are retired; a `mouse.clickToExpandTools` key in an old config is ignored at runtime.

## Editor cursor

```json
{ "editorCursor": "block" }
```

- `block` (default) — Pi's reverse-video block
- `underline` — an underline instead of the block
- `terminal` — hide the software cursor and let the real terminal cursor show through, so its shape and blink follow your terminal's own configuration

**`terminal` requires Pi's own hardware cursor to be on.** Pi defaults it off (`showHardwareCursor`, or `PI_HARDWARE_CURSOR=1`) and re-applies that setting at several points, so an extension cannot turn it on reliably. Set it in `~/.pi/agent/settings.json`:

```json
{ "showHardwareCursor": true }
```
