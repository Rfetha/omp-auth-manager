import { expect, test } from "bun:test";
import { AccountLock, AUTO } from "../src/lock";

const one = { position: 0, credentialId: 1, accountId: "a1", email: "one@x.com", orgId: "o1", active: true };
const two = { position: 1, credentialId: 2, accountId: "a2", email: "two@x.com", orgId: "o2", active: false };
const KEY_ONE = "email:one@x.com|org:o1";
const KEY_TWO = "email:two@x.com|org:o2";

function setup() {
	const allowed = new Map<string, readonly string[]>();
	const sessions = {
		restrict: (_p: string, id: string, keys: readonly string[]) => (allowed.set(id, keys), { id }),
		unrestrict: (_p: string, id: string) => void allowed.delete(id),
		pin: () => true,
		permits: () => true,
	};
	return { allowed, lock: new AccountLock(sessions) };
}

const request = { provider: "anthropic", sessionId: "s1", accounts: [one, two], aliases: {} };

test("apply_noChoice_locksToTheActiveAccount", () => {
	const { allowed, lock } = setup();
	expect(lock.apply(request).ok).toBe(true);
	expect(allowed.get("s1")).toEqual([KEY_ONE]);
});

test("apply_mappedSelectorMatchesNothing_blocksEveryAccount", () => {
	const { allowed, lock } = setup();
	expect(lock.apply({ ...request, selector: "gone@x.com" }).ok).toBe(false);
	expect(allowed.get("s1")).toEqual([]);
});

test("apply_chosenAccountRemoved_blocksEveryAccount", () => {
	const { allowed, lock } = setup();
	lock.choose("anthropic", "s1", KEY_TWO);
	expect(lock.apply({ ...request, accounts: [one] }).ok).toBe(false);
	expect(allowed.get("s1")).toEqual([]);
});

test("apply_automaticLockOfOneSession_doesNotCarryOverToAnother", () => {
	const { allowed, lock } = setup();
	lock.apply(request);
	lock.apply({ ...request, sessionId: "s2", selector: "2" });
	expect(allowed.get("s2")).toEqual([KEY_TWO]);
});

test("apply_mappingAddedAfterAutomaticLock_takesEffect", () => {
	const { allowed, lock } = setup();
	lock.apply(request);
	lock.apply({ ...request, selector: "2" });
	expect(allowed.get("s1")).toEqual([KEY_TWO]);
});

test("apply_autoChosen_releasesTheLock", () => {
	const { allowed, lock } = setup();
	lock.apply(request);
	lock.choose("anthropic", "s1", AUTO);
	lock.apply(request);
	expect(allowed.has("s1")).toBe(false);
});

test("locked_afterApply_reportsTheAccountInUse", () => {
	const { lock } = setup();
	lock.apply(request);
	expect(lock.locked("anthropic", "s1")).toBe(KEY_ONE);
	lock.apply({ ...request, selector: "gone@x.com" });
	expect(lock.locked("anthropic", "s1")).toBeUndefined();
});
