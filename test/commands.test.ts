import { expect, test } from "bun:test";
import { completions, HELP, pickLabel, resolveVerb } from "../src/commands";

test("resolveVerb_aliasesAndEmpty_mapToTheCommand", () => {
	expect(resolveVerb("swap")).toBe("swap");
	expect(resolveVerb("use")).toBe("swap");
	expect(resolveVerb("switch")).toBe("swap");
	expect(resolveVerb(undefined)).toBe("list");
	expect(resolveVerb("usage")).toBe("list");
	expect(resolveVerb("nonsense")).toBe("help");
});

test("help_namesEveryCommand", () => {
	for (const verb of ["list", "status", "swap", "auto", "alias", "map", "unmap", "help"]) {
		expect(HELP).toContain(`/auth ${verb}`);
	}
});

test("completions_prefix_offersMatchingSubcommands", () => {
	expect(completions("s")?.map(c => c.value)).toEqual(["status", "swap"]);
	expect(completions("swap 1")).toBeNull();
});

test("pickLabel_marksTheAccountInUse", () => {
	const account = { position: 1, credentialId: 2, email: "two@x.com", orgName: "Team", active: false };
	expect(pickLabel(account, "work", true)).toBe("2. work · two@x.com · Team  (in use)");
	expect(pickLabel(account, undefined, false)).toBe("2. two@x.com · Team");
});
