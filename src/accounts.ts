import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface Account {
	position: number;
	credentialId: number;
	accountId?: string;
	email?: string;
	orgId?: string;
	orgName?: string;
	active: boolean;
}

export interface Report {
	metadata?: { accountId?: string; email?: string; orgId?: string };
	limits: {
		label: string;
		scope: { accountId?: string; orgId?: string };
		amount: { usedFraction?: number };
		window?: { resetsAt?: number };
	}[];
}

export interface State {
	/** provider -> alias -> identity key */
	aliases: Record<string, Record<string, string>>;
	/** provider -> directory -> account selector */
	map: Record<string, Record<string, string>>;
}

// Why: OMP treats each org as its own account only for these providers.
const ORG_SCOPED = new Set(["anthropic", "openai-codex"]);

export function identityKey(provider: string, account: Account): string | null {
	const email = account.email?.trim().toLowerCase();
	if (ORG_SCOPED.has(provider)) {
		if (email) return account.orgId ? `email:${email}|org:${account.orgId}` : `email:${email}`;
	} else if (account.accountId) {
		return `account:${account.accountId}`;
	}
	return email ? `email:${email}` : null;
}

export function findAccount(
	accounts: Account[],
	selector: string,
	aliases: Record<string, string>,
	provider = "",
): Account | undefined {
	const aliased = aliases[selector];
	if (aliased) return accounts.find(a => identityKey(provider, a) === aliased);
	if (/^\d+$/.test(selector)) return accounts.find(a => a.position + 1 === Number(selector));
	const matches = accounts.filter(a => a.email?.toLowerCase() === selector.toLowerCase());
	return matches.length === 1 ? matches[0] : undefined;
}

const normalizeDir = (dir: string) => dir.replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();

export function mappedSelector(map: Record<string, string>, cwd: string): string | undefined {
	const here = `${normalizeDir(cwd)}/`;
	const hits = Object.keys(map).filter(dir => here.startsWith(`${normalizeDir(dir)}/`));
	hits.sort((a, b) => normalizeDir(b).length - normalizeDir(a).length);
	return hits.length ? map[hits[0]] : undefined;
}

export function remaining(ms: number): string {
	const minutes = Math.max(0, Math.round(ms / 60_000));
	const hours = Math.floor(minutes / 60);
	return `${hours}h ${minutes % 60}m`;
}

type Limit = Report["limits"][number];

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

// Why: OMP names a report's account in `metadata`; limit scopes often carry no ids at all.
function belongsTo(account: Account, report: Report, { scope }: Limit): boolean {
	const owner = report.metadata ?? {};
	const orgId = owner.orgId ?? scope.orgId;
	if (orgId && account.orgId && !same(orgId, account.orgId)) return false;
	return same(owner.accountId ?? scope.accountId, account.accountId) || same(owner.email, account.email);
}

function describeLimit(now: number) {
	return ({ label, amount, window }: Limit): string => {
		const used = amount.usedFraction === undefined ? "?" : Math.round(amount.usedFraction * 100);
		const reset = window?.resetsAt ? ` (${remaining(window.resetsAt - now)})` : "";
		return `${label} %${used}${reset}`;
	};
}

export function formatLimits(account: Account, reports: Report[], now: number): string {
	const lines = reports
		.flatMap(report => report.limits.filter(limit => belongsTo(account, report, limit)))
		.map(describeLimit(now));
	return lines.length ? lines.join(", ") : "limits unknown";
}

/** Limits no listed OAuth account owns, e.g. an API key's credit balance. */
export function unmatchedLimits(accounts: Account[], reports: Report[], now: number): string[] {
	return reports
		.flatMap(report => report.limits.filter(limit => !accounts.some(a => belongsTo(a, report, limit))))
		.map(describeLimit(now));
}

export function loadState(file: string): State {
	if (!existsSync(file)) return { aliases: {}, map: {} };
	return { aliases: {}, map: {}, ...JSON.parse(readFileSync(file, "utf8")) };
}

export function saveState(file: string, state: State): void {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify(state, null, 2));
}

export function apiKeys(stored: { provider: string; credential: { type: string; key?: string } }[], provider: string): string[] {
	return stored.flatMap(c => (c.provider === provider && c.credential.type === "api_key" && c.credential.key ? [c.credential.key] : []));
}

export function maskKey(key: string): string {
	return key.length > 8 ? `…${key.slice(-4)}` : "…";
}
