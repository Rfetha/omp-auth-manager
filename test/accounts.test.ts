import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unmatchedLimits, apiKeys, maskKey, findAccount, formatLimits, identityKey, loadState, mappedSelector, saveState } from "../src/accounts";

const personal = { position: 0, credentialId: 11, accountId: "acc-1", email: "A@x.com", orgId: "org-p", active: false };
const team = { position: 1, credentialId: 12, accountId: "acc-1", email: "a@x.com", orgId: "org-t", active: true };
const other = { position: 2, credentialId: 13, accountId: "acc-2", email: "b@x.com", orgId: "org-b", active: false };
const all = [personal, team, other];

test("identityKey_orgScopedProvider_usesEmailAndOrg", () => {
	expect(identityKey("anthropic", personal)).toBe("email:a@x.com|org:org-p");
});

test("identityKey_otherProvider_usesAccountId", () => {
	expect(identityKey("xai-oauth", other)).toBe("account:acc-2");
});

test("findAccount_positionAliasOrEmail_returnsAccount", () => {
	expect(findAccount(all, "3", {})).toBe(other);
	expect(findAccount(all, "is", { is: "email:a@x.com|org:org-t" }, "anthropic")).toBe(team);
	expect(findAccount(all, "B@x.com", {})).toBe(other);
});

test("findAccount_emailSharedByTwoOrgs_returnsUndefined", () => {
	expect(findAccount(all, "a@x.com", {})).toBeUndefined();
});

test("mappedSelector_nestedDirectories_longestPrefixWins", () => {
	const map = { "C:\\work": "1", "C:\\work\\secret": "2" };
	expect(mappedSelector(map, "c:/work/secret/app")).toBe("2");
	expect(mappedSelector(map, "C:\\workshop")).toBeUndefined();
});

test("formatLimits_matchingReport_showsUsedPercentAndReset", () => {
	const report = {
		limits: [
			{ label: "Claude 7 Day", scope: { accountId: "acc-2", orgId: "org-b" }, amount: { usedFraction: 0.95 }, window: { resetsAt: 7_200_000 } },
			{ label: "Claude 7 Day", scope: { accountId: "acc-1", orgId: "org-p" }, amount: { usedFraction: 0.1 } },
		],
	};
	expect(formatLimits(other, [report], 0)).toBe("Claude 7 Day %95 (2h 0m)");
});

test("formatLimits_noMatchingReport_saysLimitsUnknown", () => {
	expect(formatLimits(other, [], 0)).toBe("limits unknown");
});

test("loadState_missingFile_returnsEmpty_andRoundTrips", () => {
	const file = join(mkdtempSync(join(tmpdir(), "oam-")), "state.json");
	expect(loadState(file)).toEqual({ aliases: {}, map: {} });
	saveState(file, { aliases: { anthropic: { is: "k" } }, map: {} });
	expect(loadState(file).aliases.anthropic.is).toBe("k");
});

test("loadState_corruptFile_throws", () => {
	const file = join(mkdtempSync(join(tmpdir(), "oam-")), "state.json");
	writeFileSync(file, "{oops");
	expect(() => loadState(file)).toThrow();
});

const stored = [
	{ provider: "google", credential: { type: "oauth" } },
	{ provider: "google", credential: { type: "api_key", key: "AIza-first-1111" } },
	{ provider: "openai", credential: { type: "api_key", key: "sk-other-9999" } },
	{ provider: "google", credential: { type: "api_key", key: "AIza-second-2222" } },
];

test("apiKeys_provider_returnsOnlyItsKeysInOrder", () => {
	expect(apiKeys(stored, "google")).toEqual(["AIza-first-1111", "AIza-second-2222"]);
});

test("maskKey_neverShowsMoreThanLastFour", () => {
	expect(maskKey("AIza-first-1111")).toBe("…1111");
	expect(maskKey("abc")).toBe("…");
});

test("unmatchedLimits_reportWithoutMatchingAccount_isStillShown", () => {
	const reports = [
		{ limits: [{ label: "Credits", scope: {}, amount: { usedFraction: 0.4 } }] },
		{ limits: [{ label: "Claude 7 Day", scope: { accountId: "acc-2", orgId: "org-b" }, amount: { usedFraction: 0.5 } }] },
	];
	expect(unmatchedLimits([other], reports, 0)).toEqual(["Credits %40"]);
	expect(unmatchedLimits([], reports, 0)).toEqual(["Credits %40", "Claude 7 Day %50"]);
});

test("findAccount_number_isOneBased", () => {
	expect(findAccount(all, "1", {})).toBe(personal);
	expect(findAccount(all, "0", {})).toBeUndefined();
});

test("formatLimits_identityOnlyInReportMetadata_matchesTheAccount", () => {
	const reports = [
		{
			metadata: { email: "b@x.com", orgId: "org-b" },
			limits: [{ label: "Claude 5 Hour", scope: {}, amount: { usedFraction: 0.06 } }],
		},
	];
	expect(formatLimits(other, reports, 0)).toBe("Claude 5 Hour %6");
	expect(unmatchedLimits([other], reports, 0)).toEqual([]);
	expect(formatLimits(personal, reports, 0)).toBe("limits unknown");
});
