import { execFile, spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, relative, sep } from "node:path";
import { remaining } from "./accounts";

export interface AgyTask {
	prompt: string;
	model: string;
	cwd: string;
	timeoutSec: number;
	signal?: AbortSignal;
}

// Why: Windows caps a command line at 32767 characters.
const MAX_PROMPT = 30_000;

/** The outermost repository holding `dir`, or `dir` itself outside one. */
function projectRoot(dir: string): string {
	let root = dir;
	for (let at = dir; ; at = dirname(at)) {
		if (existsSync(join(at, ".git"))) root = at;
		if (at === dirname(at)) return root;
	}
}

/** Why: Windows looks in the working directory first, so a repo could plant its own `agy.exe`. */
export function findExecutable(name: string, pathEnv: string, workspace: string): string {
	const roots = [projectRoot(realpathSync(workspace)), projectRoot(workspace)];
	const outside = (file: string) =>
		roots.every(root => {
			const from = relative(root, file);
			return from === ".." || from.startsWith(`..${sep}`) || isAbsolute(from);
		});
	for (const dir of pathEnv.split(delimiter)) {
		const file = join(dir, name);
		if (!isAbsolute(dir) || !existsSync(file)) continue;
		// Why: check where the entry sits and where it leads; a repo controls both its files and its links.
		const real = realpathSync(file);
		if (outside(join(dir, name)) && outside(real)) return real;
	}
	throw new Error(`${name} not found on PATH outside the workspace`);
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

/** Raw `agy usage` table: model group, limit, remaining, reset time, tab separated. */
export async function agyUsage(cwd: string, command?: string[]): Promise<string> {
	const [bin, ...prefix] = command ?? [agyPath(cwd)];
	return new Promise((resolve, reject) => {
		const options = { cwd, timeout: 30_000 };
		execFile(bin, [...prefix, "usage"], options, (error, out) => (error ? reject(error) : resolve(out.trim())));
	});
}

export function formatAgyUsage(table: string, now: number): string[] {
	const lines = table.split(/\r?\n/).flatMap(row => {
		const [group, limit, left, reset] = row.split("\t");
		if (!left || left === "disabled") return [];
		const until = reset ? ` (${remaining(Date.parse(reset) - now)})` : "";
		return [`${group}: ${limit} ${left}${until}`];
	});
	return lines.length ? lines : ["quota unknown"];
}
