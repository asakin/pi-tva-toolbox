import { localTimestamp } from "./clock-label.ts";
import type { ExtensionCommandContext, SessionEntry, SessionManager } from "@earendil-works/pi-coding-agent";

type MessageEntry = Extract<SessionEntry, { type: "message" }>;
export type Answer = Extract<MessageEntry["message"], { role: "assistant" }>;
export type FirstTurn = { user: Extract<MessageEntry["message"], { role: "user" }>; answer: Answer };
export type Row = { question: string; status: "waiting" | "running" | "answered" | "failed"; detail: string; turn?: FirstTurn };
export type SavedRow = { question: string; answerId?: string; error?: string };
export type Batch = { origin: string; rows: SavedRow[] };
export const BATCH_TYPE = "fork-off.batch.v1";
export const MAX_QUESTIONS = 6;

export function answerText(answer: Answer): string {
	return answer.content.flatMap(part => part.type === "text" ? [part.text] : []).join("\n");
}

export async function askAll(
	rows: Row[], ask: (question: string, preview: (text: string) => void) => Promise<FirstTurn>, redraw: () => void,
): Promise<void> {
	await Promise.all(rows.map(async row => {
		row.status = "running";
		try {
			const turn = await ask(row.question, text => { row.detail = text; redraw(); });
			const { answer } = turn;
			if (answer.stopReason !== "stop" && answer.stopReason !== "length") {
				throw new Error(answer.errorMessage || `Model stopped: ${answer.stopReason}`);
			}
			if (answer.content.some(block => block.type === "toolCall") || !answerText(answer).trim()) {
				throw new Error("The worker did not return a text answer.");
			}
			row.turn = turn;
			row.detail = answerText(answer);
			row.status = "answered";
		} catch (error) {
			row.status = "failed";
			row.detail = error instanceof Error ? error.message : String(error);
		}
		redraw();
	}));
}

/** No await while the live writer is off the parent branch. Pi's in-memory agent is never moved. */
export function recordBatch(sm: SessionManager, origin: string, rows: Row[], startedAt: Date): Batch {
	if (sm.getLeafId() !== origin) throw new Error("Session position changed while answering.");
	const batch: Batch = { origin, rows: [] };
	const label = `🔀 forked off at ${localTimestamp(startedAt)}`;
	try {
		for (const row of rows) {
			const saved: SavedRow = { question: row.question };
			batch.rows.push(saved);
			if (row.turn) {
				sm.branch(origin);
				const questionId = sm.appendMessage(row.turn.user);
				saved.answerId = sm.appendMessage(row.turn.answer);
				sm.appendLabelChange(questionId, label);
			} else {
				saved.error = row.detail || "No answer";
			}
		}
	} finally {
		sm.branch(origin);
		// On restart Pi uses the last persisted entry. Keep a context-neutral receipt on the parent.
		try { sm.appendCustomEntry(BATCH_TYPE, batch); } finally { sm.branch(origin); }
	}
	return batch;
}

export function history(ctx: Pick<ExtensionCommandContext, "sessionManager">) {
	const entries = ctx.sessionManager.getEntries();
	const batches: (Batch & { receipt: string; timestamp: string })[] = [];
	for (const entry of entries) {
		if (entry.type !== "custom" || entry.customType !== BATCH_TYPE) continue;
		const data = entry.data as Partial<Batch> | null;
		if (data && typeof data.origin === "string" && Array.isArray(data.rows) &&
			data.rows.every(row => row && typeof row.question === "string" &&
				(row.answerId === undefined || typeof row.answerId === "string") &&
				(row.error === undefined || typeof row.error === "string"))) batches.push({ ...data as Batch, receipt: entry.id, timestamp: entry.timestamp });
	}
	const latest = new Map<string, MessageEntry>();
	const owners = new Map<string, string>();
	for (const batch of batches) {
		for (const row of batch.rows) {
			if (row.answerId) owners.set(row.answerId, row.answerId);
		}
	}
	for (const entry of entries) {
		const owner = owners.get(entry.id) ?? (entry.parentId && owners.get(entry.parentId));
		if (!owner) continue;
		owners.set(entry.id, owner);
		if (entry.type === "message" && entry.message.role === "assistant") latest.set(owner, entry);
	}
	return batches.reverse().flatMap(batch => batch.rows.map(row => {
		const tip = row.answerId ? latest.get(row.answerId) : undefined;
		return { origin: batch.origin, receipt: batch.receipt, timestamp: batch.timestamp, question: row.question, tip: tip?.id,
			preview: tip?.message.role === "assistant" ? answerText(tip.message) : (row.error ?? "Answer unavailable") };
	}));
}
