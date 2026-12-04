import { test } from "node:test";
import assert from "node:assert/strict";
import type { ExtensionAPI, ExtensionCommandContext, SessionEntry } from "@earendil-works/pi-coding-agent";
import registerFresh, { buildLabel, findFirstUser } from "./index.ts";

function user(id: string, parentId: string | null, text: string): SessionEntry {
	return {
		id,
		parentId,
		type: "message",
		message: { role: "user", content: text },
	} as unknown as SessionEntry;
}
function assistant(id: string, parentId: string | null): SessionEntry {
	return {
		id,
		parentId,
		type: "message",
		message: { role: "assistant", content: [] },
	} as unknown as SessionEntry;
}
function lookup(entries: SessionEntry[]) {
	const map = new Map(entries.map((e) => [e.id, e]));
	return (id: string) => map.get(id);
}

test("findFirstUser: walks leaf → root and keeps the earliest user message", () => {
	const entries = [user("u1", null, "seed"), assistant("a1", "u1"), user("u2", "a1", "next"), assistant("a2", "u2")];
	const found = findFirstUser("a2", lookup(entries));
	assert.equal(found?.id, "u1");
	assert.equal(found?.parentId, null);
	assert.equal(found?.message.content, "seed");
});

test("findFirstUser: only the current branch counts, not a sibling", () => {
	const entries = [user("u1", null, "seed"), user("side", "u1", "other"), assistant("a1", "u1")];
	assert.equal(findFirstUser("a1", lookup(entries))?.id, "u1");
	assert.equal(findFirstUser("side", lookup(entries))?.id, "u1");
});

test("findFirstUser: null when the branch has no user message or the leaf is unknown", () => {
	assert.equal(findFirstUser("a1", lookup([assistant("a1", null)])), null);
	assert.equal(findFirstUser("ghost", lookup([])), null);
});

test("buildLabel: defaults to fresh and uses custom label when provided", () => {
	const fixed = new Date(2026, 11, 4, 9, 5);
	assert.equal(buildLabel("", fixed), "⌛ fresh 09:05");
	assert.equal(buildLabel("  auth-bug  ", fixed), "⌛ auth-bug 09:05");
});

type Handler = (args: string, ctx: ExtensionCommandContext) => Promise<void>;

function fakePi(): { pi: ExtensionAPI; handlers: Map<string, Handler> } {
	const handlers = new Map<string, Handler>();
	const pi = {
		registerCommand(name: string, spec: { handler: Handler }) {
			handlers.set(name, spec.handler);
		},
	} as unknown as ExtensionAPI;
	return { pi, handlers };
}

function fakeCtx(opts: {
	entries: SessionEntry[];
	leafId: string | null;
	idle?: boolean;
	hasUI?: boolean;
	select?: () => Promise<string | undefined>;
	editor?: () => Promise<string | undefined>;
	navigate?: () => Promise<{ cancelled: boolean }>;
}) {
	const notices: string[] = [];
	const navigations: Array<{ targetId: string; options: unknown }> = [];
	const selectPrompts: Array<{ title: string; items: string[] }> = [];
	let editorText: string | undefined;
	const get = lookup(opts.entries);
	const ctx = {
		hasUI: opts.hasUI ?? true,
		sessionManager: { getLeafId: () => opts.leafId, getEntry: get },
		isIdle: () => opts.idle ?? true,
		ui: {
			notify: (text: string) => notices.push(text),
			setEditorText: (text: string) => {
				editorText = text;
			},
			select: async (title: string, items: string[]) => {
				selectPrompts.push({ title, items });
				return opts.select ? opts.select() : "No summary";
			},
			editor: async () => (opts.editor ? opts.editor() : undefined),
		},
		navigateTree: async (targetId: string, options: unknown) => {
			navigations.push({ targetId, options });
			return opts.navigate ? opts.navigate() : { cancelled: false };
		},
	} as unknown as ExtensionCommandContext;
	return { ctx, notices, navigations, selectPrompts, editorText: () => editorText };
}

function handlers(): Map<string, Handler> {
	const { pi, handlers: map } = fakePi();
	registerFresh(pi);
	assert.ok(map.get("fresh"), "registers /fresh");
	assert.ok(map.get("clear"), "registers /clear alias");
	return map;
}

const branch = [user("u1", null, "seed"), assistant("a1", "u1"), user("u2", "a1", "next"), assistant("a2", "u2")];

test("/fresh and /clear: rewind with No summary, blank editor, and notify", async () => {
	const map = handlers();
	const { ctx, notices, navigations, selectPrompts, editorText } = fakeCtx({ entries: branch, leafId: "a2" });
	await map.get("fresh")!("", ctx);
	assert.deepEqual(selectPrompts, [
		{ title: "Summarize branch?", items: ["No summary", "Summarize", "Summarize with custom prompt"] },
	]);
	assert.equal(navigations.length, 1);
	assert.equal(navigations[0]?.targetId, "u1");
	const options = navigations[0]?.options as { summarize: boolean; label: string; customInstructions?: string };
	assert.equal(options.summarize, false);
	assert.equal(options.customInstructions, undefined);
	assert.match(options.label, /^⌛ fresh \d\d:\d\d$/);
	assert.equal(editorText(), "");
	assert.deepEqual(notices, ["Fresh branch started. The old branch is still in /tree."]);

	const alias = fakeCtx({ entries: branch, leafId: "a2" });
	await map.get("clear")!("auth-bug", alias.ctx);
	const aliasOptions = alias.navigations[0]?.options as { label: string };
	assert.match(aliasOptions.label, /^⌛ auth-bug \d\d:\d\d$/);
});

test("/fresh: Summarize and Summarize with custom prompt forward options to navigateTree", async () => {
	const map = handlers();
	const plain = fakeCtx({ entries: branch, leafId: "a2", select: async () => "Summarize" });
	await map.get("fresh")!("", plain.ctx);
	const plainOpts = plain.navigations[0]?.options as { summarize: boolean; customInstructions?: string };
	assert.equal(plainOpts.summarize, true);
	assert.equal(plainOpts.customInstructions, undefined);

	// Cancelling the custom prompt editor loops back to the selector; second pick succeeds.
	let selectCalls = 0;
	let editorCalls = 0;
	const custom = fakeCtx({
		entries: branch,
		leafId: "a2",
		select: async () => {
			selectCalls += 1;
			return "Summarize with custom prompt";
		},
		editor: async () => {
			editorCalls += 1;
			return editorCalls === 1 ? undefined : "Keep only the API decisions";
		},
	});
	await map.get("fresh")!("api", custom.ctx);
	assert.equal(selectCalls, 2);
	assert.equal(editorCalls, 2);
	const customOpts = custom.navigations[0]?.options as { summarize: boolean; customInstructions?: string; label: string };
	assert.equal(customOpts.summarize, true);
	assert.equal(customOpts.customInstructions, "Keep only the API decisions");
	assert.match(customOpts.label, /^⌛ api \d\d:\d\d$/);
});

test("/fresh: escaping the summary selector cancels without navigating", async () => {
	const map = handlers();
	const { ctx, notices, navigations, editorText } = fakeCtx({
		entries: branch,
		leafId: "a2",
		select: async () => undefined,
	});
	await map.get("fresh")!("", ctx);
	assert.equal(navigations.length, 0);
	assert.equal(editorText(), undefined);
	assert.deepEqual(notices, []);
});

test("/fresh: headless mode (hasUI: false) skips prompt and navigates with summarize: false", async () => {
	const map = handlers();
	const { ctx, navigations, selectPrompts } = fakeCtx({ entries: branch, leafId: "a2", hasUI: false });
	await map.get("fresh")!("", ctx);
	assert.equal(selectPrompts.length, 0);
	const options = navigations[0]?.options as { summarize: boolean };
	assert.equal(options.summarize, false);
});

test("/fresh: refuses while the agent is streaming", async () => {
	const map = handlers();
	const { ctx, notices, navigations } = fakeCtx({ entries: branch, leafId: "a2", idle: false });
	await map.get("fresh")!("", ctx);
	assert.equal(navigations.length, 0);
	assert.match(notices[0] ?? "", /finish its turn/);
});

test("/fresh: does nothing on an empty session or when already at the first user message", async () => {
	const map = handlers();
	const empty = fakeCtx({ entries: [], leafId: null });
	await map.get("fresh")!("", empty.ctx);
	assert.equal(empty.navigations.length, 0);
	assert.match(empty.notices[0] ?? "", /no entries/);

	const atHead = fakeCtx({ entries: branch, leafId: "u1" });
	await map.get("fresh")!("", atHead.ctx);
	assert.equal(atHead.navigations.length, 0);
	assert.match(atHead.notices[0] ?? "", /already at the beginning/);
});

test("/fresh: a cancelled navigation leaves the editor alone", async () => {
	const map = handlers();
	const { ctx, notices, editorText } = fakeCtx({
		entries: branch,
		leafId: "a2",
		navigate: async () => ({ cancelled: true }),
	});
	await map.get("fresh")!("", ctx);
	assert.equal(editorText(), undefined);
	assert.deepEqual(notices, []);
});

test("/fresh: a failed navigation is reported, not thrown", async () => {
	const map = handlers();
	const { ctx, notices, editorText } = fakeCtx({
		entries: branch,
		leafId: "a2",
		navigate: async () => {
			throw new Error("boom");
		},
	});
	await map.get("fresh")!("", ctx);
	assert.equal(editorText(), undefined);
	assert.deepEqual(notices, ["fresh failed: boom"]);
});
