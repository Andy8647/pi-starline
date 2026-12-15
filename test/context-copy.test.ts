import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const copyToClipboard = vi.hoisted(() => vi.fn<(text: string) => Promise<void>>());
// Only the clipboard is replaced: a test must not write the real one.
vi.mock("@earendil-works/pi-coding-agent", async (importOriginal) => ({
	...(await importOriginal<typeof import("@earendil-works/pi-coding-agent")>()),
	copyToClipboard,
}));

import { setActiveContextSnapshot } from "../extensions/starline/context-live";
import { pillActionFor, runPillAction } from "../extensions/starline/pill-actions";
import { closePillBubble } from "../extensions/starline/pill-bubble";

const COPY = "\u{f0192}";
const COPIED = "\uf00c";
const strip = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, "");

type Bubble = {
	render(width: number): string[];
	handleMouse(event: { type: string; x: number; y: number }): unknown;
};

let dir: string;

beforeEach(() => {
	vi.useFakeTimers();
	dir = mkdtempSync(join(tmpdir(), "starline-copy-"));
	copyToClipboard.mockReset().mockResolvedValue(undefined);
	setActiveContextSnapshot({ percent: 12, contextWindow: 200_000, tokens: 24_000 });
});

afterEach(() => {
	closePillBubble();
	setActiveContextSnapshot(undefined);
	vi.useRealTimers();
	rmSync(dir, { recursive: true, force: true });
});

function openContext(sessionFile: string | undefined) {
	const custom = vi.fn().mockResolvedValue(undefined);
	const notify = vi.fn();
	const theme = { fg: (_color: string, text: string) => text };
	const ctx = {
		hasUI: true,
		model: { id: "m", provider: "anthropic", contextWindow: 200_000 },
		sessionManager: { getSessionFile: () => sessionFile, getBranch: () => [] },
		getContextUsage: () => undefined,
		getSystemPrompt: () => "",
		ui: { custom, notify, theme },
	};
	const action = pillActionFor("context");
	if (!action) throw new Error("the context pill has no action");
	runPillAction(action, ctx as never, {
		key: "context",
		centerColumn: 40,
		terminalWidth: 80,
		background: "\x1b[48;2;249;226;175m",
		foreground: "",
	});
	const [factory, options] = custom.mock.calls.at(-1) ?? [];
	const bubble = (factory as (...args: unknown[]) => Bubble)(
		{ requestRender: vi.fn() },
		theme,
		{},
		vi.fn(),
	);
	const width = (options as { overlayOptions: { width: number } }).overlayOptions.width;
	const top = () => strip(bubble.render(width)[0] ?? "");
	const click = () => {
		// Every glyph before the control is one cell wide.
		const x = [...top()].length - 4;
		return bubble.handleMouse({ type: "click", x, y: 0 });
	};
	return { top, click, notify };
}

describe("copying the session file from the context bubble", () => {
	it("copies the path and says so for a moment", async () => {
		const file = join(dir, "session.jsonl");
		writeFileSync(file, "{}\n");
		const { top, click, notify } = openContext(file);
		expect(top()).toContain(COPY);

		click();
		await vi.advanceTimersByTimeAsync(0);
		expect(copyToClipboard).toHaveBeenCalledExactlyOnceWith(file);
		expect(top()).toContain(COPIED);
		expect(top()).not.toContain(COPY);

		await vi.advanceTimersByTimeAsync(1200);
		expect(top()).toContain(COPY);
		expect(notify).not.toHaveBeenCalled();
	});

	it("reports a clipboard failure instead of a check mark", async () => {
		const file = join(dir, "session.jsonl");
		writeFileSync(file, "{}\n");
		copyToClipboard.mockRejectedValue(new Error("Clipboard unavailable"));
		const { top, click, notify } = openContext(file);
		click();
		await vi.advanceTimersByTimeAsync(0);
		expect(notify).toHaveBeenCalledWith("Clipboard unavailable", "warning");
		expect(top()).toContain(COPY);
	});

	it("offers nothing to copy until the file exists", async () => {
		const file = join(dir, "later.jsonl");
		const { top } = openContext(file);
		expect(top()).not.toContain(COPY);
		writeFileSync(file, "{}\n");
		// The open bubble reads again every second.
		await vi.advanceTimersByTimeAsync(1000);
		expect(top()).toContain(COPY);

		closePillBubble();
		expect(openContext(undefined).top()).not.toContain(COPY);
	});

	it("spells the control out in ascii mode", () => {
		const file = join(dir, "session.jsonl");
		writeFileSync(file, "{}\n");
		setActiveContextSnapshot({ percent: 12, contextWindow: 200_000, ascii: true });
		expect(openContext(file).top()).toContain(" copy ─╮");
	});
});
