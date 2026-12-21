import { type Account, findAccount, identityKey } from "./accounts";

export const AUTO = "auto";

export interface Sessions<Lease> {
	restrict(provider: string, sessionId: string, identityKeys: readonly string[]): Lease;
	unrestrict(provider: string, sessionId: string, lease: Lease): void;
	pin(provider: string, sessionId: string, credentialId: number): boolean;
	permits(provider: string, sessionId: string, credentialId: number): boolean;
}

export interface LockRequest {
	provider: string;
	sessionId: string;
	accounts: Account[];
	aliases: Record<string, string>;
	/** account named by the directory mapping */
	selector?: string;
}

export type LockResult = { ok: true } | { ok: false; reason: string };

/** Keeps each session on one OAuth account. When the wanted account cannot serve, no account may. */
export class AccountLock<Lease> {
	#chosen = new Map<string, string>();
	#defaults = new Map<string, string>();
	#leases = new Map<string, Lease>();
	#locked = new Map<string, string>();

	constructor(private sessions: Sessions<Lease>) {}

	/** Records an explicit user choice (an identity key, or AUTO) for one session. */
	choose(provider: string, sessionId: string, key: string): void {
		this.#chosen.set(`${provider}:${sessionId}`, key);
	}

	chosen(provider: string, sessionId: string): string | undefined {
		return this.#chosen.get(`${provider}:${sessionId}`);
	}

	/** Identity key this session is currently locked to. */
	locked(provider: string, sessionId: string): string | undefined {
		return this.#locked.get(`${provider}:${sessionId}`);
	}

	block(provider: string, sessionId: string, reason: string): LockResult {
		this.#locked.delete(`${provider}:${sessionId}`);
		this.#leases.set(`${provider}:${sessionId}`, this.sessions.restrict(provider, sessionId, []));
		return { ok: false, reason };
	}

	apply({ provider, sessionId, accounts, aliases, selector }: LockRequest): LockResult {
		const slot = `${provider}:${sessionId}`;
		const choice = this.#chosen.get(slot);
		if (choice === AUTO) {
			const lease = this.#leases.get(slot);
			if (lease !== undefined) this.sessions.unrestrict(provider, sessionId, lease);
			this.#leases.delete(slot);
			this.#locked.delete(slot);
			return { ok: true };
		}
		if (!choice && !selector && accounts.length === 0) return { ok: true };

		const byKey = (key?: string) => accounts.find(a => identityKey(provider, a) === key);
		let target: Account | undefined;
		if (choice) target = byKey(choice);
		else if (selector) target = findAccount(accounts, selector, aliases, provider);
		else target = byKey(this.#defaults.get(slot)) ?? accounts.find(a => a.active) ?? accounts[0];

		const key = target && identityKey(provider, target);
		if (!target || !key) return this.block(provider, sessionId, "the wanted account is not available");
		this.#leases.set(slot, this.sessions.restrict(provider, sessionId, [key]));
		this.sessions.pin(provider, sessionId, target.credentialId);
		if (!this.sessions.permits(provider, sessionId, target.credentialId)) {
			return this.block(provider, sessionId, "OMP refused the account lock");
		}
		this.#locked.set(slot, key);
		if (!choice && !selector) this.#defaults.set(slot, key);
		return { ok: true };
	}
}
