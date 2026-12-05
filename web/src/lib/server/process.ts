import { spawn } from "node:child_process";

export interface RunResult { code: number; stdout: string; stderr: string }

/** Run a program, optionally streaming stderr lines to a callback. */
export function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: NodeJS.ProcessEnv; onStderrLine?: (l: string) => void; onStdoutLine?: (l: string) => void; stdin?: NodeJS.ReadableStream } = {},
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env ?? process.env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let outBuf = "";
    let errBuf = "";
    child.stdout.on("data", (d: Buffer) => {
      const s = d.toString();
      stdout += s;
      if (opts.onStdoutLine) {
        outBuf += s;
        const parts = outBuf.split("\n");
        outBuf = parts.pop() ?? "";
        parts.forEach((l) => opts.onStdoutLine!(l));
      }
    });
    child.stderr.on("data", (d: Buffer) => {
      const s = d.toString();
      stderr += s;
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
      if (opts.onStderrLine) {
        errBuf += s;
        const parts = errBuf.split("\n");
        errBuf = parts.pop() ?? "";
        parts.forEach((l) => opts.onStderrLine!(l));
      }
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    if (opts.stdin) opts.stdin.pipe(child.stdin);
    else child.stdin.end();
  });
}

// Simple global concurrency limiter for heavy jobs (ffmpeg / aligner).
const g = globalThis as unknown as { __cuelineQueue?: { active: number; waiting: (() => void)[] } };
const q = (g.__cuelineQueue ??= { active: 0, waiting: [] });

export async function withJobSlot<T>(max: number, fn: () => Promise<T>): Promise<T> {
  if (q.active >= max) await new Promise<void>((r) => q.waiting.push(r));
  q.active++;
  try {
    return await fn();
  } finally {
    q.active--;
    q.waiting.shift()?.();
  }
}
