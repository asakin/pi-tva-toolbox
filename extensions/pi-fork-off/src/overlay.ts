import { getSelectListTheme, SessionManager, type ExtensionCommandContext, type Theme } from "@earendil-works/pi-coding-agent";
import { Editor, matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { askAll, history, MAX_QUESTIONS, recordBatch, type Row } from "./batch.ts";
import { firstTurn } from "./worker.ts";

function display(text: string): string {
	// Questions and streamed model output are data, including any terminal control characters.
	return text.replace(/[\x00-\x1f\x7f-\x9f]/g, " ").replace(/\s+/g, " ").trim();
}

type Outcome = { notice: string } | { destination: string } | undefined;

export async function openOverlay(ctx: ExtensionCommandContext, shutdown: AbortSignal): Promise<void> {
	const sm = ctx.sessionManager;
	const origin = sm.getLeafId();
	if (!ctx.model || !origin || !ctx.isIdle() || ctx.hasPendingMessages()) {
		ctx.ui.notify("pi-fork-off: open a non-empty, idle session with a model selected.", "warning");
		return;
	}
	if (!(sm instanceof SessionManager)) {
		ctx.ui.notify("pi-fork-off: this host does not expose the session writer.", "error");
		return;
	}
	const fork = { writer: sm, origin, branch: sm.getBranch(origin) };
	const saved = history(ctx);
	const outcome = await ctx.ui.custom<Outcome>((tui, theme, _keys, done) => {
		const editor = new Editor(tui, { borderColor: s => theme.fg("borderMuted", s), selectList: getSelectListTheme() });
		const controller = new AbortController();
		let page: "compose" | "history" | "running" | "recording" = saved.length ? "history" : "compose";
		let selected = 0;
		let frame = 0;
		let hint = "";
		let rows: Row[] = [];
		let disposed = false;
		let timer: ReturnType<typeof setInterval> | undefined;
		const redraw = () => { if (!disposed) tui.requestRender(); };
		const close = (value?: Outcome) => { if (!disposed) done(value); };
		const stop = () => controller.abort();
		const onShutdown = () => { stop(); close(); };
		shutdown.addEventListener("abort", onShutdown, { once: true });
		const spinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧"];
		const accent = (s: string) => theme.fg("accent", s);
		const muted = (s: string) => theme.fg("muted", s);

		async function run() {
			const questions = editor.getExpandedText().split(/\r?\n/).map(q => q.trim()).filter(Boolean);
			if (!questions.length || questions.length > MAX_QUESTIONS) {
				hint = `Enter 1–${MAX_QUESTIONS} questions, one per line.`; redraw(); return;
			}
			const startedAt = new Date();
			page = "running";
			rows = questions.map(question => ({ question, detail: "", status: "waiting" }));
			timer = setInterval(() => { frame++; redraw(); }, 100);
			redraw();
			try {
				await askAll(rows, (q, update) => firstTurn(ctx, fork.branch, q, update, controller.signal), redraw);
				if (disposed || shutdown.aborted) return;
				if (controller.signal.aborted) { close({ notice: "Batch cancelled." }); return; }
				page = "recording"; redraw();
				// Give Pi a frame to display the transition before the synchronous tree writes.
				await new Promise<void>(resolve => setTimeout(resolve, 32));
				if (disposed || controller.signal.aborted) return;
				if (!ctx.isIdle() || ctx.hasPendingMessages()) throw new Error("Parent session became busy.");
				recordBatch(fork.writer, fork.origin, rows, startedAt);
				const count = rows.filter(row => row.turn).length;
				close({ notice: `Created ${count} of ${rows.length} branches. ${count < rows.length ? "See failed questions in /fork-off." : "Open /fork-off or /tree to continue."}` });
			} catch (error) {
				close({ notice: `Batch failed: ${error instanceof Error ? error.message : String(error)}` });
			} finally { clearInterval(timer); }
		}

		function render(width: number): string[] {
			const w = Math.max(1, width - 6);
			const lines: string[] = [];
			let footer: string;
			if (page === "compose") {
				lines.push(accent("Fork off") + muted("   New questions"), "", "One question per line", ...editor.render(w));
				if (hint) lines.push(theme.fg("warning", hint));
				footer = "enter  new line     ctrl+r  run     esc  back";
			} else if (page === "history") {
				lines.push(accent("Fork off") + muted("   Previous explorations"), "");
				const size = Math.min(4, saved.length);
				const start = Math.min(Math.max(0, selected - size + 1), saved.length - size);
				const current = saved[selected]!;
				const list: string[] = [];
				for (let i = start; i < start + size; i++) {
					const item = saved[i]!;
					if (i === start || saved[i - 1]?.receipt !== item.receipt) {
						list.push(muted(new Date(item.timestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })));
					}
					const label = (item.tip ? "" : "Failed · ") + display(item.question);
					list.push(i === selected ? accent("› " + label) : "  " + label);
				}
				const title = muted(current.tip ? "Latest answer" : "Worker error");
				if (w >= 78) {
					const left = Math.floor(w * 0.43);
					const preview = [title, ...wrapTextWithAnsi(display(current.preview), w - left - 3).slice(0, 7)];
					for (let i = 0; i < Math.max(list.length, preview.length); i++) {
						const item = truncateToWidth(list[i] ?? "", left);
						lines.push(item + " ".repeat(left - visibleWidth(item)) + muted(" │ ") + (preview[i] ?? ""));
					}
				} else {
					lines.push(...list, "", title, ...wrapTextWithAnsi(display(current.preview), w).slice(0, 4));
				}
				footer = `↑↓  enter ${current.tip ? "resume" : "reuse"}  o origin  n new  esc close`;
			} else {
				const answered = rows.filter(r => r.status === "answered" || r.status === "failed").length;
				const heading = page === "running"
					? accent("Answering questions") + muted(`   ${answered}/${rows.length}`)
					: accent("Generating branches…");
				lines.push(heading, "");
				for (const row of rows) {
					const [symbol, color]: [string, Parameters<Theme["fg"]>[0]] = row.status === "failed"
						? ["×", "error"] : row.status === "answered" ? ["✓", "success"] : [spinner[frame % spinner.length]!, "accent"];
					lines.push(theme.fg(color, symbol) + " " + display(row.question));
					if (row.detail) lines.push("  " + muted(display(row.detail)));
				}
				footer = page === "running" ? (controller.signal.aborted ? "Cancelling…" : "esc  cancel batch") : "Returning to your conversation";
			}
			const edge = (text: string) => theme.fg("borderMuted", text);
			const framed = [...lines, "", muted(footer)].map(line => {
				const content = truncateToWidth(line, w);
				return edge("│") + "  " + content + " ".repeat(w - visibleWidth(content) + 2) + edge("│");
			});
			return [edge("╭" + "─".repeat(w + 4) + "╮"), ...framed, edge("╰" + "─".repeat(w + 4) + "╯")];
		}
		editor.disableSubmit = true;
		return {
			get focused() { return editor.focused; },
			set focused(value: boolean) { editor.focused = value; },
			render, invalidate() { editor.invalidate(); },
			handleInput(data: string) {
				if (page === "running") { if (matchesKey(data, "escape")) { stop(); redraw(); } return; }
				if (page === "recording") return;
				if (matchesKey(data, "escape")) {
					if (page === "compose" && saved.length) { page = "history"; redraw(); }
					else close();
				} else if (page === "compose") {
					if (matchesKey(data, "ctrl+r")) void run();
					else if (matchesKey(data, "enter")) editor.insertTextAtCursor("\n");
					else editor.handleInput(data);
				} else if (data === "n") { page = "compose"; hint = ""; redraw(); }
				else if (data === "o") close({ destination: saved[selected]!.receipt });
				else if (matchesKey(data, "up")) { selected = Math.max(0, selected - 1); redraw(); }
				else if (matchesKey(data, "down")) { selected = Math.min(saved.length - 1, selected + 1); redraw(); }
				else if (matchesKey(data, "enter")) {
					const item = saved[selected]!;
					if (item.tip) close({ destination: item.tip });
					else { editor.setText(item.question); page = "compose"; redraw(); }
				}
			},
			dispose() { disposed = true; stop(); shutdown.removeEventListener("abort", onShutdown); clearInterval(timer); },
		};
	}, { overlay: true, overlayOptions: { width: "88%", maxHeight: "92%", margin: 1 } });
	if (outcome && "destination" in outcome) await ctx.navigateTree(outcome.destination, { summarize: false });
	else if (outcome) ctx.ui.notify(`pi-fork-off: ${outcome.notice}`, "info");
}
