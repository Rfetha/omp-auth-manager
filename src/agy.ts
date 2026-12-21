import { spawn } from "node:child_process";

export interface AgyTask {
	prompt: string;
	model: string;
	cwd: string;
	timeoutSec: number;
	signal?: AbortSignal;
}

// Why: Windows caps a command line at 32767 characters.
const MAX_PROMPT = 30_000;

/** Runs `agy -p` read-only (plan mode, sandbox). agy keeps its own login; no credential passes through here. */
export function runAgy(task: AgyTask, command: string[] = ["agy"]): Promise<string> {
	// Why: non-Gemini models draw from a separate, small third-party quota.
	if (!task.model.startsWith("gemini-")) return Promise.reject(new Error("agy model must start with gemini-"));
	if (task.prompt.length > MAX_PROMPT) {
		return Promise.reject(new Error(`prompt too long (max ${MAX_PROMPT} characters); pass a file path instead`));
	}
	const [bin, ...prefix] = command;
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
