import {
	createAgentSessionFromServices, createAgentSessionServices, parseArgs, SessionManager,
	type ExtensionCommandContext, type SessionEntry,
} from "@earendil-works/pi-coding-agent";
import type { FirstTurn } from "./batch.ts";

export async function firstTurn(ctx: ExtensionCommandContext, branch: SessionEntry[], question: string,
	preview: (text: string) => void, signal: AbortSignal): Promise<FirstTurn> {
	const cwd = ctx.cwd;
	const trusted = ctx.isProjectTrusted();
	const thinkingLevel = ctx.thinkingLevel;
	const model = ctx.model;
	if (!model) throw new Error("Select a model first.");
	const prompt = ctx.getSystemPromptOptions();
	const args = parseArgs(process.argv.slice(2));
	const services = await createAgentSessionServices({
		cwd, modelRuntimeSignal: signal, extensionFlagValues: args.unknownFlags,
		resourceLoaderReloadOptions: { resolveProjectTrust: async () => trusted },
		resourceLoaderOptions: {
			systemPrompt: prompt.customPrompt, appendSystemPrompt: prompt.appendSystemPrompt ? [prompt.appendSystemPrompt] : [],
			additionalExtensionPaths: args.extensions, noExtensions: args.noExtensions,
			noContextFiles: args.noContextFiles, noSkills: args.noSkills, additionalSkillPaths: args.skills,
			noThemes: true, noPromptTemplates: true, disabledBuiltinExtensions: ["mcp"],
		},
	});
	signal.throwIfAborted();
	const failure = services.diagnostics.find(d => d.type === "error");
	if (failure) throw new Error(failure.message);
	const worker = SessionManager.inMemory(cwd, undefined, structuredClone(branch));
	const { session, extensionsResult } = await createAgentSessionFromServices({
		services, sessionManager: worker, model, thinkingLevel, tools: [],
	});
	const abort = () => { void session.abort(); };
	signal.addEventListener("abort", abort, { once: true });
	try {
		if (extensionsResult.errors.length) throw new Error(extensionsResult.errors[0]!.error);
		await session.bindExtensions({ mode: "print" });
		session.subscribe(event => {
			if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
				const part = event.assistantMessageEvent.partial.content.find(p => p.type === "text");
				if (part?.type === "text") preview(part.text);
			}
		});
		signal.throwIfAborted();
		const before = worker.getEntryCount();
		await session.prompt(question, { expandPromptTemplates: false, source: "extension" });
		signal.throwIfAborted();
		const messages = worker.getEntries().slice(before).flatMap(e => e.type === "message" && e.message.role !== "system" ? [e.message] : []);
		const user = messages[0];
		const answer = messages.at(-1);
		if (messages.length !== 2 || user?.role !== "user" || answer?.role !== "assistant") {
			throw new Error("Worker did not complete a single question and answer.");
		}
		return { user, answer };
	} finally {
		signal.removeEventListener("abort", abort);
		// The worker hosts extensions. Let them release timers and subscriptions
		// while their context is still valid, including on cancellation or error.
		try {
			await session.extensionRunner.emit({ type: "session_shutdown", reason: "quit" });
		} finally {
			session.dispose();
		}
	}
}
