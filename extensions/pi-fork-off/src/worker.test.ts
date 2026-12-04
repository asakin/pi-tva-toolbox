import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { firstTurn } from "./worker.ts";

test("worker awaits extension shutdown with a live context after a failed turn", async () => {
	const dir = mkdtempSync(join(tmpdir(), "fork-off-lifecycle-"));
	const extension = join(dir, "observer.mjs");
	const events = join(dir, "events");
	const originalArgs = process.argv;
	const originalAgentDir = process.env.PI_CODING_AGENT_DIR;
	try {
		writeFileSync(extension, `
			import { appendFileSync } from "node:fs";
			export default pi => {
				pi.on("session_start", () => appendFileSync(${JSON.stringify(events)}, "start\\n"));
				pi.on("session_shutdown", async (_event, ctx) => {
					await new Promise(resolve => setImmediate(resolve));
					appendFileSync(${JSON.stringify(events)}, ctx.cwd);
				});
			};
		`);
		process.env.PI_CODING_AGENT_DIR = dir;
		process.argv = [...process.argv.slice(0, 2), "-ne", "-nc", "--no-skills", "-e", extension];
		const ctx = {
			cwd: dir,
			getSystemPromptOptions: () => ({}),
			isProjectTrusted: () => false,
			model: { id: "unavailable", provider: "fork-off-test", api: "test", input: ["text"], contextWindow: 32000, maxTokens: 512 },
		} as unknown as ExtensionCommandContext;
		await assert.rejects(firstTurn(ctx, [], "test", () => {}, new AbortController().signal));
		assert.equal(readFileSync(events, "utf8"), "start\n" + dir);
	} finally {
		process.argv = originalArgs;
		if (originalAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = originalAgentDir;
		rmSync(dir, { recursive: true, force: true });
	}
});
