import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { findExecutable, runAgy } from "../src/agy";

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
