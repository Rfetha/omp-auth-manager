import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, isAbsolute, join, relative, resolve as absolute } from "node:path";

export interface AgyTask {
	prompt: string;
	model: string;
	cwd: string;
	timeoutSec: number;
	signal?: AbortSignal;
}

// Why: Windows caps a command line at 32767 characters.
const MAX_PROMPT = 30_000;

/** Why: Windows looks in the working directory first, so a repo could plant its own `agy.exe`. */
export function findExecutable(name: string, pathEnv: string, workspace: string): string {
	const outside = (dir: string) => {
		const from = relative(absolute(workspace), absolute(dir));
		return from.startsWith("..") || isAbsolute(from);
	};
	const hit = pathEnv
		.split(delimiter)
		.filter(dir => isAbsolute(dir) && outside(dir))
		.map(dir => join(dir, name))
		.find(existsSync);
	if (!hit) throw new Error(`${name} not found on PATH outside the workspace`);
	return hit;
}

const agyPath = (workspace: string) =>
	findExecutable(process.platform === "win32" ? "agy.exe" : "agy", process.env.PATH ?? "", workspace);

/** Runs `agy -p` read-only (plan mode, sandbox). agy keeps its own login; no credential passes through here. */
export async function runAgy(task: AgyTask, command?: string[]): Promise<string> {
	// Why: non-Gemini models draw from a separate, small third-party quota.
	if (!task.model.startsWith("gemini-")) throw new Error("agy model must start with gemini-");
	if (task.prompt.length > MAX_PROMPT) {
		throw new Error(`prompt too long (max ${MAX_PROMPT} characters); pass a file path instead`);
	}
	const [bin, ...prefix] = command ?? [agyPath(task.cwd)];
	const args = [
		...prefix,
		"-p",
		task.prompt,
		"--model",
		task.model,
		"--mode",
		"plan",
		"--sandbox",
		"--print-timeout",
		`${task.timeoutSec}s`,
	];
	return new Promise((resolve, reject) => {
		const child = spawn(bin, args, { cwd: task.cwd, signal: task.signal, stdio: ["ignore", "pipe", "pipe"] });
		let out = "";
		let err = "";
		child.stdout.setEncoding("utf8").on("data", chunk => (out += chunk));
		child.stderr.setEncoding("utf8").on("data", chunk => (err += chunk));
		child.on("error", reject);
		child.on("close", code => {
			if (code !== 0) reject(new Error(`agy exit code ${code}: ${err.trim().slice(-600)}`));
			else if (!out.trim()) reject(new Error(`agy returned empty output: ${err.trim().slice(-600)}`));
			else resolve(out.trim());
		});
	});
}
