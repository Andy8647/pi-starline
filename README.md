# Starline

<p align="center">
  <img src="https://raw.githubusercontent.com/Andy8647/pi-starline/main/assets/cover.png" alt="pi-starline: a statusline you can click" width="840">
</p>

A Starship-inspired statusline, Opencode-style editor chrome, and fullscreen mouse control for [Pi](https://pi.dev).

Starline makes Pi's fullscreen mode feel like a finished terminal app:

- **See the state:** a pill footer with directory, git, runtime, model, context and cost; click one for the numbers behind it.
- **Act on it:** click a pill to switch model or thinking level, see what is queued, or list running subagents.
- **Type comfortably:** a bordered input box with the model inside the frame, paste collapse, and a `ctrl+g` hint for your `$EDITOR`.
- **Drive with the mouse:** select and copy anywhere, click to move the caret, wheel to scroll the draft.

## Features

**Footer**

- Starship-style segments: directory, git, runtime (57 runtimes), model, context, cost, plus optional session name, `user@host`, time, OS, session duration and project version.
- A colour palette with `$name` references; the bar is built from `pill.segments`, in your order.
- One `git` pill: branch, dirty markers and any operation in progress together. Click it for the changed files, ahead/behind and stashes. The list is read-only, because an agent may be running in the same tree.
- One `context` pill: the percentage, and nothing else. Click it for the window size, tokens used, session in/out totals and the cache rate.
- An optional `balance` pill: money or quota left on the account the current model bills to (DeepSeek, Moonshot, OpenRouter, the Kimi coding plan, OpenAI Codex). Click it for the breakdown and when each window resets. Off by default, since it sends your key to the provider's account endpoint.
- Other extensions' statuses from `ctx.ui.setStatus()` as pills, on either side or in the middle.
- The model pill's icon is the model's provider. It spins while the agent works, and the pill counts the run's elapsed time; when the run ends the number stays as the total it reached.
- No git pill on the bar means no `git status`: the refresh only reads the repository when something on the bar shows it.

**Clickable pills**

- **Model:** pick from your scoped models (the ones ctrl+p cycles).
- **Thinking:** pick a level from the ones the model supports.
- **Queue:** an inbox icon and a count while messages wait; click to read them.
- **Subagents:** with [pi-subagents](https://github.com/nicobailon/pi-subagents), a count of running subagents; click for agent, model, time and tokens, live.
- **MCP:** a count of connected MCP servers (hidden when none are connected); click to see each server, its tool count, and how many times each tool has been called in this session (including calls made through `codemode`). With multiple servers, click a server row to fold or unfold its tools. `/starline mcp` opens the same bubble from the keyboard.
- **Zellij:** inside zellij, the session name; click for actions such as detach, new tab and split. In a plain terminal, click it to move the session into zellij. Off by default: add `zellij` to `pill.segments`. Starline can also hide zellij's bottom bar while Pi runs ([Zellij](docs/configuration.md#zellij)). `/starline zellij` opens the same bubble from the keyboard.
- **Context:** click for the window split into what fills it — system prompt, tool schemas, MCP tools, memory, skills and the conversation — as a grid with a legend, plus the session's token totals and how many times it was compacted. The icon in its top edge copies the path of the session's JSONL file.
- **Tree:** the branch you are on, and how many others exist; click it for the session drawn as a tree of your messages, where clicking `⋮ N turns` expands folded stretches, tall trees scroll with the mouse wheel or arrow keys, and clicking a turn opens it in `/tree`. `/starline tree` does the same from the keyboard.
- **Throughput:** the last reply's tokens per second; click for a scatter of every reply's rate against how full the context was, coloured by how fast it ran.
- **Your extension's pill:** a small published API lets any extension open the same bubble with its own content. See [Clickable pills for other extensions](https://github.com/Andy8647/pi-starline/blob/main/docs/pill-api.md).
- **Your extension's hint:** the right end of the editor's top rule is another published slot, so an extension can say one thing there without spending a row. See [Hints on the editor's top rule](https://github.com/Andy8647/pi-starline/blob/main/docs/editor-hints.md).
- Clicking anywhere else on screen closes the bubble, and the click still does what it would have done: the caret moves, the line gets selected.
- Every action also runs from the keyboard as `/starline <name>`. In terminals that support OSC 22 (Ghostty, kitty, foot), the pointer turns into a hand over anything clickable; terminals without OSC 22 (such as Windows Terminal) keep their normal pointer while hover and click work as usual.

**Editor**

- Bordered input box with an accent rail, as tall as its text; paste, selection and `ctrl+g` hints ride its top rule. `editorMinRows` keeps it a fixed minimum height, and the blank row Pi keeps above the box is dropped.
- A `gitPr` segment for the current branch's pull or merge request, with the checks mark and the repository's open count when the branch has none. Clicking it lists your pulls, the ones waiting on your review, and the rest you are involved in — each pull once — plus a last row that opens the repository page; a row opens in the browser.
- User messages in the transcript are styled by [pi-tidy](https://github.com/Andy8647/pi-tidy), which draws them to match.
- Copy-friendly mode drops the rail glyphs so terminal selection copies less chrome.

**Mouse** (Pi's `tuiMode: "fullscreen"`)

- Drag to select in the transcript or the draft; double-click keeps paths and kebab-case whole; triple-click takes a line.
- A selection in the draft copies the text you wrote, without the rail, the padding or a newline where a row wrapped. In the transcript, [pi-tidy](https://github.com/Andy8647/pi-tidy) takes its frames out of what you copy.
- A selection hint says how many characters the copy key will copy.
- Click to move the caret; backspace/delete remove a selected range; the wheel scrolls the draft.

## Screenshots

<p align="center">
  <img src="https://raw.githubusercontent.com/Andy8647/pi-starline/main/assets/starline.png" alt="Starline in a pi session: transcript, editor frame and pill bar" width="840">
</p>

A session as a whole: the transcript above, the editor frame in the middle, the bar along the bottom.

## Install

Needs **Pi 1.5.1 or newer** and a [Nerd Font](https://www.nerdfonts.com/) (or set `icons.mode` to `"ascii"`).

```bash
pi install npm:pi-starline
# or from git
pi install git:github.com/Andy8647/pi-starline
```

Runs on macOS, Linux and Windows. On Windows, use Windows Terminal with a [Nerd Font](https://www.nerdfonts.com/) installed. A legacy console host, or a terminal left on its default font, makes the bar look nothing like the screenshots: empty boxes where the icons should be, and no mouse.

What changed in each version: **[Changelog](https://github.com/Andy8647/pi-starline/blob/main/CHANGELOG.md)**.

## Configure

`/starline` opens a menu for the everyday settings: colour sources, feature toggles, the order of the bar (`Pills`), and where other extensions' statuses go. The `Pills` tab is the bar itself: one row per segment, its value is the position it holds, and every status an extension published this session gets a row of its own, so one of them can be placed without editing JSON.

Everything else lives in `~/.pi/agent/starline.json`. The file is optional; missing keys fall back to defaults.

```json
{
	"pill": { "segments": ["model", "cwd", "git", "context", "cost"] },
	"colors": { "gitBranch": "bold purple" },
	"mouse": { "copyNotice": false }
}
```

## Docs

- [Configuration](https://github.com/Andy8647/pi-starline/blob/main/docs/configuration.md): every option and its default.
- [What the footer shows](https://github.com/Andy8647/pi-starline/blob/main/docs/segments.md): git status indicators and the detected runtimes.
- [Clickable pills for other extensions](https://github.com/Andy8647/pi-starline/blob/main/docs/pill-api.md): put your extension's content in a pill.
- [Hints on the editor's top rule](https://github.com/Andy8647/pi-starline/blob/main/docs/editor-hints.md): put one line of your extension's state on the editor.
- [Clickable pills: design](https://github.com/Andy8647/pi-starline/blob/main/docs/clickable-pills.md): how the pills, bubbles and bridges work.

## Development

```bash
npm install
npm run verify       # lint, typecheck, tests
npm run pi:dev       # run Pi with this checkout and no other extensions
```

`pi:dev` uses the globally installed Pi; set `PI_BIN=/path/to/pi` to use another.

## Credits

Started as a fork of [pi-zentui](https://github.com/lmilojevicc/pi-zentui) by Luka. Inspired by [Starship](https://starship.rs/) and [Opencode](https://github.com/opencode-ai/opencode).

## License

MIT
