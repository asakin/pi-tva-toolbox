import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { askAll, BATCH_TYPE, history, recordBatch, type FirstTurn, type Row } from "./batch.ts";

function turn(question: string): FirstTurn {
	return {
		user: { role: "user", content: question, timestamp: 1 },
		answer: {
			role: "assistant", content: [{ type: "text", text: question + " answer" }],
			api: "anthropic-messages", provider: "test", model: "fixture", stopReason: "stop", timestamp: 2,
			usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
		},
	};
}

test("workers overlap, stream previews, and preserve other answers on failure", async () => {
	const rows: Row[] = ["first", "second", "failed"].map(question => ({ question, detail: "", status: "waiting" }));
	const started: string[] = [];
	let release!: () => void;
	const barrier = new Promise<void>(resolve => { release = resolve; });
	const finished = askAll(rows, async (q, preview) => {
		started.push(q);
		preview(q + " partial");
		await barrier;
		if (q === "failed") throw new Error("Provider unavailable");
		return turn(q);
	}, () => {});
	assert.deepEqual(started, ["first", "second", "failed"]);
	assert.ok(rows.every(r => r.status === "running" && r.detail.endsWith(" partial")));
	release();
	await finished;
	assert.deepEqual(rows.map(r => r.status), ["answered", "answered", "failed"]);
	assert.equal(rows[2]?.detail, "Provider unavailable");
});

test("persist sibling turns, retain parent on resume, and find the latest continuation across batches", () => {
	const dir = mkdtempSync(join(tmpdir(), "fork-off-roundtrip-"));
	try {
		const sm = SessionManager.create(dir, dir);
		// A user-message origin specifically exercises Pi's rewind-on-selection edge case.
		const origin = sm.appendMessage(turn("root").user);
		const rows: Row[] = ["first", "second"].map(question => ({ question, status: "answered", detail: "", turn: turn(question) }));
		rows.push({ question: "third", status: "failed", detail: "timeout" });
		const startedAt = new Date(2026, 11, 4, 14, 22, 7);
		const batch = recordBatch(sm, origin, rows, startedAt);
		assert.equal(sm.getLeafId(), origin);
		const reopened = SessionManager.open(sm.getSessionFile()!);
		const receipt = reopened.getLeafEntry();
		assert.ok(receipt?.type === "custom" && receipt.customType === BATCH_TYPE && receipt.parentId === origin);
		assert.deepEqual(reopened.buildSessionContext().messages, [turn("root").user]);
		for (const row of batch.rows.slice(0, 2)) {
			const path = reopened.getBranch(row.answerId);
			assert.deepEqual(path.slice(1).map(e => e.type === "message" && e.message), [turn(row.question).user, turn(row.question).answer]);
			assert.equal(reopened.getLabel(path[1]!.id), "🔀 forked off at 2026-12-04 14:22:07");
			assert.equal(reopened.getLabel(row.answerId!), undefined);
		}
		reopened.branch(batch.rows[0]!.answerId!);
		reopened.appendMessage(turn("follow-up").user);
		const tip = reopened.appendMessage(turn("follow-up").answer);
		recordBatch(reopened, tip, [rows[1]!], startedAt);
		const recent = history({ sessionManager: reopened });
		assert.equal(recent.length, 4);
		assert.equal(recent[1]?.tip, tip);
		assert.equal(recent[1]?.preview, "follow-up answer");
		assert.equal(recent[2]?.tip, batch.rows[1]?.answerId);
		assert.equal(recent[3]?.preview, "timeout");
		const before = reopened.getEntryCount();
		assert.throws(() => recordBatch(reopened, origin, rows, startedAt), /position changed/);
		assert.equal(reopened.getEntryCount(), before);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
