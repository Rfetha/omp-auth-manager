import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { apiKeys, findAccount, maskKey, formatLimits, identityKey, loadState, mappedSelector, saveState, unmatchedLimits } from "./src/accounts";
import { runAgy } from "./src/agy";
import { AccountLock, AUTO, type LockResult } from "./src/lock";

const STATE_FILE = join(homedir(), ".omp", "agent", "auth-manager.json");
const HELP = "/auth [list|usage] | use <number|alias|email> | use key <number> | auto | alias <selector> <name> | map <selector> | unmap. Add/remove accounts: /login, /logout";

export default function (pi: ExtensionAPI) {
	type Sessions = ExtensionContext["modelRegistry"]["authStorage"]["sessions"];
	let lock: AccountLock<ReturnType<Sessions["restrict"]>> | undefined;
	const lockFor = (ctx: ExtensionContext) => (lock ??= new AccountLock(ctx.modelRegistry.authStorage.sessions));

	/** Locks this session to one account, so OMP cannot rotate away from it. */
	function apply(ctx: ExtensionContext): LockResult {
		const provider = ctx.model?.provider;
		if (!provider) return { ok: true };
		const sessionId = ctx.sessionManager.getSessionId();
		let result: LockResult;
		try {
			const state = loadState(STATE_FILE);
			result = lockFor(ctx).apply({
				provider,
				sessionId,
				accounts: ctx.modelRegistry.authStorage.oauth.accounts(provider, sessionId),
				aliases: state.aliases[provider] ?? {},
				selector: mappedSelector(state.map[provider] ?? {}, ctx.cwd),
			});
		} catch (error) {
			// Why: an unreadable mapping must not silently fall back to another account.
			result = lockFor(ctx).block(provider, sessionId, String(error));
		}
		if (!result.ok) {
			ctx.ui.notify(`auth: ${result.reason}; requests are blocked until /auth use or /auth auto`, "error");
		}
		return result;
	}

	async function list(ctx: ExtensionContext): Promise<string> {
		const { credentials, oauth, usage } = ctx.modelRegistry.authStorage;
		await credentials.reload();
		const sessionId = ctx.sessionManager.getSessionId();
		const state = loadState(STATE_FILE);
		const reports = (await usage.reports()) ?? [];
		const stored = credentials.list();
		const lines: string[] = [];
		for (const provider of [...new Set(stored.map(c => c.provider))]) {
			lines.push(provider);
			const mine = reports.filter(r => r.provider === provider);
			const accounts = oauth.accounts(provider, sessionId);
			for (const account of accounts) {
				const key = identityKey(provider, account);
				const alias = Object.entries(state.aliases[provider] ?? {}).find(([, k]) => k === key)?.[0];
				const choice = lockFor(ctx).chosen(provider, sessionId);
				const mark = choice === key || (!choice && account.active) ? "*" : " ";
				const name = [alias, account.email, account.orgName].filter(Boolean).join(" · ");
				lines.push(` ${mark}${account.position + 1}. ${name}  ${formatLimits(account, mine, Date.now())}`);
			}
			apiKeys(stored, provider).forEach((key, i) => lines.push(`   key ${i + 1}. ${maskKey(key)}`));
			for (const limit of unmatchedLimits(accounts, mine, Date.now())) lines.push(`   ${limit}`);
		}
		return lines.length ? lines.join("\n") : "No stored accounts. Add one with /login.";
	}

	async function run(args: string, ctx: ExtensionContext): Promise<string> {
		const [verb = "list", selector, name] = args.trim().split(/\s+/).filter(Boolean);
		if (verb === "list" || verb === "usage") return list(ctx);
		const provider = ctx.model?.provider;
		if (!provider) return "Select a model first.";
		const sessionId = ctx.sessionManager.getSessionId();
		const accounts = ctx.modelRegistry.authStorage.oauth.accounts(provider, sessionId);
		const state = loadState(STATE_FILE);
		const { keys, credentials } = ctx.modelRegistry.authStorage;
		if (verb === "use" && selector === "key") {
			const key = apiKeys(credentials.list(), provider)[Number(name) - 1];
			if (!key) return `${provider}: no API key number ${name ?? "?"}.`;
			// Why: an account lock excludes API keys, so it is released first.
			lockFor(ctx).choose(provider, sessionId, AUTO);
			apply(ctx);
			// Why: a runtime override lives only in this process; the key is never written anywhere.
			keys.setRuntime(provider, key);
			return `${provider}: using API key ${maskKey(key)} (this OMP process).`;
		}
		if (verb === "auto") {
			keys.removeRuntime(provider);
			lockFor(ctx).choose(provider, sessionId, AUTO);
			apply(ctx);
			return `${provider}: automatic rotation on (this session).`;
		}
		if (verb === "unmap") {
			delete state.map[provider]?.[ctx.cwd];
			saveState(STATE_FILE, state);
			apply(ctx);
			return "Directory mapping removed.";
		}
		const account = selector ? findAccount(accounts, selector, state.aliases[provider] ?? {}, provider) : undefined;
		const key = account && identityKey(provider, account);
		if (!account || !key) return `No account, or more than one, matches. ${HELP}`;
		if (verb === "use") {
			keys.removeRuntime(provider);
			lockFor(ctx).choose(provider, sessionId, key);
			if (!apply(ctx).ok) return `${provider}: could not lock that account.`;
			return `${provider}: locked to ${account.email ?? account.position + 1}.`;
		}
		if (verb === "alias" && name) {
			state.aliases[provider] = { ...state.aliases[provider], [name]: key };
		} else if (verb === "map") {
			state.map[provider] = { ...state.map[provider], [ctx.cwd]: selector };
		} else {
			return HELP;
		}
		saveState(STATE_FILE, state);
		apply(ctx);
		return "Saved.";
	}

	pi.on("before_agent_start", async (_event, ctx) => {
		apply(ctx);
	});

	pi.registerCommand("auth", {
		description: "Accounts: list usage, select, alias, map to a directory",
		handler: async (args, ctx) => ctx.ui.notify(await run(args, ctx), "info"),
	});

	const type = pi.arktype;
	const parameters = type({
		prompt: type.string.describe("Self-contained task for the worker, including file paths it should read"),
		"model?": type.string.describe("Gemini model id from `agy models`, default gemini-4-neon-medium"),
	});
	pi.registerTool<typeof parameters>({
		name: "agy_worker",
		label: "agy worker",
		description:
			"Delegate analysis, planning or review to Google Antigravity (agy) running a Gemini model. Read-only: it does not edit files. It sees none of this conversation.",
		parameters,
		async execute(_id, params, signal, _onUpdate, ctx) {
			const model = params.model ?? "gemini-4-neon-medium";
			const text = await runAgy({ prompt: params.prompt, model, cwd: ctx.cwd, timeoutSec: 600, signal });
			return { content: [{ type: "text", text }], details: { model } };
		},
	});
}
