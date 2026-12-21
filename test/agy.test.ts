import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { agyUsage, findExecutable, formatAgyUsage, runAgy } from "../src/agy";

const fake = [process.execPath, join(import.meta.dir, "fake-agy.ts")];
const base = { cwd: import.meta.dir, model: "gemini-4-neon-medium", timeoutSec: 30 };

test("runAgy_success_passesModelAndPlanModeAndReturnsOutput", async () => {
	const out = await runAgy({ ...base, prompt: "echo-args" }, fake);
	const args = JSON.parse(out) as string[];
	expect(args).toContain("--sandbox");
	expect(args.join(" ")).toContain("--mode plan");
	expect(args.join(" ")).toContain("--model gemini-4-neon-medium");
	expect(args).not.toContain("--dangerously-skip-permissions");
});

test("runAgy_quotaError_throwsWithResetText", async () => {
	await expect(runAgy({ ...base, prompt: "quota" }, fake)).rejects.toThrow("Resets in 68h19m54s");
});

test("runAgy_emptyOutputWithExitZero_throws", async () => {
	await expect(runAgy({ ...base, prompt: "empty" }, fake)).rejects.toThrow("empty output");
});

test("runAgy_nonGeminiModel_isRejected", async () => {
	await expect(runAgy({ ...base, model: "claude-sonnet", prompt: "x" }, fake)).rejects.toThrow("gemini-");
});

test("runAgy_tooLongPrompt_isRejected", async () => {
	await expect(runAgy({ ...base, prompt: "a".repeat(30_001) }, fake)).rejects.toThrow("too long");
});

test("findExecutable_binaryPlantedInWorkspaceOrRelativeEntry_isIgnored", () => {
	const root = mkdtempSync(join(tmpdir(), "oam-"));
	const workspace = join(root, "repo");
	const trusted = join(root, "bin");
	for (const dir of [workspace, trusted]) {
		mkdirSync(dir);
		writeFileSync(join(dir, "agy.exe"), "");
	}
	const path = [".", workspace, trusted].join(delimiter);
	expect(findExecutable("agy.exe", path, workspace)).toBe(join(trusted, "agy.exe"));
	expect(() => findExecutable("agy.exe", [".", workspace].join(delimiter), workspace)).toThrow("not found");
});

function repoWith(...binDirs: string[]) {
	const root = mkdtempSync(join(tmpdir(), "oam-"));
	const make = (name: string) => {
		const dir = join(root, name);
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, "agy.exe"), "");
		return dir;
	};
	mkdirSync(join(root, "repo", ".git"), { recursive: true });
	mkdirSync(join(root, "repo", "app"), { recursive: true });
	return { root, cwd: join(root, "repo", "app"), dirs: binDirs.map(make) };
}

test("findExecutable_binaryElsewhereInTheSameRepository_isIgnored", () => {
	const { cwd, dirs } = repoWith("repo/tools", "bin");
	expect(findExecutable("agy.exe", dirs.join(delimiter), cwd)).toBe(join(realpathSync(dirs[1]), "agy.exe"));
});

test("findExecutable_siblingNamedLikeParentReference_insideRepo_isIgnored", () => {
	const { cwd, dirs } = repoWith("repo/..bin");
	expect(() => findExecutable("agy.exe", dirs[0], cwd)).toThrow("not found");
});

test("findExecutable_linkPointingIntoRepo_isIgnored", () => {
	const { root, cwd, dirs } = repoWith("repo/tools");
	const link = join(root, "shortcut");
	symlinkSync(dirs[0], link, "junction");
	expect(() => findExecutable("agy.exe", link, cwd)).toThrow("not found");
});

test("findExecutable_linkInsideRepoPointingOutside_isIgnored", () => {
	const { cwd, dirs } = repoWith("bin");
	const link = join(cwd, "tools");
	symlinkSync(dirs[0], link, "junction");
	expect(() => findExecutable("agy.exe", link, cwd)).toThrow("not found");
});

test("findExecutable_binaryInTheOuterRepositoryOfANestedOne_isIgnored", () => {
	const { cwd, dirs } = repoWith("repo/tools");
	writeFileSync(join(cwd, ".git"), "gitdir: elsewhere");
	expect(() => findExecutable("agy.exe", dirs[0], cwd)).toThrow("not found");
});

const USAGE = [
	"Gemini Models\tWeekly Limit Remaining\t0%\t2026-12-23T06:00:00Z",
	"Gemini Models\tFive Hour Limit Remaining\tdisabled\t",
	"Claude and GPT models\tWeekly Limit Remaining\t40%\t2026-12-24T00:00:00Z",
].join("\n");

test("formatAgyUsage_rows_showRemainingAndResetAndSkipDisabled", () => {
	expect(formatAgyUsage(USAGE, Date.parse("2026-12-23T00:00:00Z"))).toEqual([
		"Gemini Models: Weekly Limit Remaining 0% (6h 0m)",
		"Claude and GPT models: Weekly Limit Remaining 40% (24h 0m)",
	]);
});

test("formatAgyUsage_unknownOutput_saysSo", () => {
	expect(formatAgyUsage("Please sign in", 0)).toEqual(["quota unknown"]);
});

test("agyUsage_runsTheUsageSubcommand", async () => {
	expect(await agyUsage(import.meta.dir, fake)).toBe("Gemini Models\tWeekly Limit Remaining\t5%");
});
