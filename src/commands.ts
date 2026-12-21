import type { Account } from "./accounts";

const COMMANDS = [
	["list", "", "all accounts, their limits and which one is in use (alias: usage)"],
	["status", "", "the account serving the current model"],
	["swap", "[number|alias|email]", "switch account; without an argument, pick from a list (alias: use)"],
	["swap key", "<number>", "switch to a stored API key"],
	["auto", "", "let OMP pick and rotate accounts again"],
	["alias", "<selector> <name>", "name an account"],
	["map", "<selector>", "always use that account in this directory"],
	["unmap", "", "remove this directory's mapping"],
	["help", "", "show this help"],
] as const;

export type Verb = "list" | "status" | "swap" | "auto" | "alias" | "map" | "unmap" | "help";

export const HELP = [
	...COMMANDS.map(([verb, args, text]) => `/auth ${`${verb} ${args}`.trim()} - ${text}`),
	"Add or remove accounts with /login and /logout.",
].join("\n");

const ALIASES: Record<string, Verb> = { usage: "list", use: "swap", switch: "swap", current: "status" };
const VERBS = new Set<string>(COMMANDS.map(([verb]) => verb));

export function resolveVerb(word: string | undefined): Verb {
	if (!word) return "list";
	return ALIASES[word] ?? (VERBS.has(word) ? (word as Verb) : "help");
}

export function completions(prefix: string): { value: string; label: string; description: string }[] | null {
	const hits = COMMANDS.filter(([verb]) => !verb.includes(" ") && verb.startsWith(prefix));
	return hits.length ? hits.map(([verb, , text]) => ({ value: verb, label: verb, description: text })) : null;
}

export function pickLabel(account: Account, alias: string | undefined, inUse: boolean): string {
	const name = [alias, account.email, account.orgName].filter(Boolean).join(" · ");
	return `${account.position + 1}. ${name}${inUse ? "  (in use)" : ""}`;
}
