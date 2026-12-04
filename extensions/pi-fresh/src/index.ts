/**
 * /fresh [label] (alias: /clear [label]) rewinds the active branch to before
 * its first user message and starts a new branch there. The old branch stays
 * in /tree, labeled "⌛ <label> HH:MM" (or "⌛ fresh HH:MM") on its first user
 * message. Prompts for branch summarization with the same options as /tree;
 * the editor is left empty.
 */

import type { ExtensionAPI, ExtensionCommandContext, SessionEntry, SessionMessageEntry } from "@earendil-works/pi-coding-agent";

type UserMsg = Extract<SessionMessageEntry["message"], { role: "user" }>;

const LABEL_ICON = "⌛";
const SUMMARY_OPTIONS = ["No summary", "Summarize", "Summarize with custom prompt"] as const;

export type FirstUser = { id: string; parentId: string | null; message: UserMsg };

// Walk leaf to root and keep the earliest user message; null when there is none.
export function findFirstUser(
	leafId: string,
	getEntry: (id: string) => SessionEntry | undefined
): FirstUser | null {
	let firstUser: FirstUser | null = null;
	let cursor: string | null = leafId;
	while (cursor) {
		const entry = getEntry(cursor);
		if (!entry) break;
		if (entry.type === "message" && entry.message.role === "user") {
			firstUser = { id: entry.id, parentId: entry.parentId, message: entry.message };
		}
		cursor = entry.parentId;
	}
	return firstUser;
}

export function buildLabel(rawArg: string, now: Date = new Date()): string {
	const name = rawArg.trim() || "fresh";
	return `${LABEL_ICON} ${name} ${now.toTimeString().slice(0, 5)}`;
}

async function promptSummary(
	ctx: ExtensionCommandContext
): Promise<{ summarize: boolean; customInstructions?: string } | null> {
	if (!ctx.hasUI) return { summarize: false };

	while (true) {
		const choice = await ctx.ui.select("Summarize branch?", [...SUMMARY_OPTIONS]);
		if (choice === undefined) return null;
		if (choice === "No summary") return { summarize: false };
		if (choice === "Summarize") return { summarize: true };

		const customInstructions = await ctx.ui.editor("Custom summarization instructions");
		if (customInstructions === undefined) continue;
		return { summarize: true, customInstructions };
	}
}

async function runFresh(args: string, ctx: ExtensionCommandContext): Promise<void> {
	if (!ctx.isIdle()) {
		ctx.ui.notify("fresh: wait for the agent to finish its turn.", "warning");
		return;
	}

	const leafId = ctx.sessionManager.getLeafId();
	if (!leafId) {
		ctx.ui.notify("fresh: this session has no entries yet.", "info");
		return;
	}

	const firstUser = findFirstUser(leafId, (id) => ctx.sessionManager.getEntry(id));
	if (!firstUser) {
		ctx.ui.notify("fresh: no user message on this branch, nothing to rewind to.", "warning");
		return;
	}

	if (firstUser.id === leafId) {
		ctx.ui.notify("fresh: already at the beginning of this branch.", "info");
		return;
	}

	const summary = await promptSummary(ctx);
	if (!summary) return;

	// Selecting a user message moves the leaf to its parent and labels the message.
	let result: { cancelled: boolean };
	try {
		result = await ctx.navigateTree(firstUser.id, {
			summarize: summary.summarize,
			...(summary.customInstructions !== undefined ? { customInstructions: summary.customInstructions } : {}),
			label: buildLabel(args),
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		ctx.ui.notify(`fresh failed: ${message}`, "error");
		return;
	}
	if (result.cancelled) return;

	// Native /tree selection would hand the prompt back to the editor; /fresh does not.
	ctx.ui.setEditorText("");

	ctx.ui.notify("Fresh branch started. The old branch is still in /tree.", "info");
}

export default function (pi: ExtensionAPI) {
	const description = "Start a fresh branch at the root of this session (the old branch stays in /tree)";
	pi.registerCommand("fresh", { description, handler: runFresh });
	pi.registerCommand("clear", { description: `${description} (alias for /fresh)`, handler: runFresh });
}
