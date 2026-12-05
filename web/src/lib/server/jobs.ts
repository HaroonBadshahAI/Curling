import { promises as fs } from "node:fs";
import { nanoid } from "nanoid";
import { CONFIG } from "./config";
import { makePoster, makePreview, makeWaveform, MediaError } from "./media";
import { run, withJobSlot } from "./process";
import { projectFile, updateProject } from "./storage";
import { autoBreaks } from "../captions";
import type { JobState, Word } from "../types";

function job(type: JobState["type"], stage: string, progress: number): JobState {
  return { type, stage, progress: Math.round(progress), startedAt: Date.now() };
}

/** Throttled progress writer (max ~4 writes/s). */
function progressWriter(id: string, type: JobState["type"], key: "job" | "renderJob" = "job") {
  let last = 0;
  let started = Date.now();
  return async (stage: string, progress: number, force = false) => {
    const now = Date.now();
    if (!force && now - last < 250) return;
    last = now;
    await updateProject(id, (p) => {
      const prev = p[key];
      if (prev && prev.startedAt) started = prev.startedAt;
      p[key] = { ...job(type, stage, progress), startedAt: started };
    });
  };
}

// ---------------- prepare (after upload) ----------------
export function startPrepare(id: string, duration: number) {
  void withJobSlot(CONFIG.maxConcurrentJobs, async () => {
    const report = progressWriter(id, "prepare");
    try {
      const p0 = await updateProject(id, (p) => { p.job = job("prepare", "Preparing preview", 0); });
      const input = projectFile(id, p0.media.originalFile);
      await makePreview(input, projectFile(id, "preview.mp4"), duration, (f) => void report("Preparing preview", 5 + f * 80));
      await report("Creating thumbnail", 88, true);
      await makePoster(input, projectFile(id, "poster.jpg"), duration);
      await report("Reading audio", 93, true);
      if (p0.media.hasAudio) await makeWaveform(projectFile(id, "preview.mp4"), projectFile(id, "waveform.json"));
      await updateProject(id, (p) => {
        p.job = null;
        p.status = "needs_script";
      });
    } catch (e) {
      const msg = e instanceof MediaError ? e.message : "Something went wrong while preparing this video.";
      console.error("[prepare]", id, e);
      await updateProject(id, (p) => { p.job = null; p.status = "error"; p.error = msg; }).catch(() => undefined);
    }
  });
}

// ---------------- align (script → word timings) ----------------
interface AlignerOutput {
  engine: string;
  elapsed: number;
  speech: { wordsPerMinute: number };
  words: { index: number; text: string; line: number; start: number; end: number; confidence: number }[];
}

export function startAlign(id: string) {
  void withJobSlot(CONFIG.maxConcurrentJobs, async () => {
    const report = progressWriter(id, "align");
    try {
      const p0 = await updateProject(id, (p) => {
        p.status = "aligning";
        p.error = undefined;
        p.job = job("align", "Starting", 2);
      });
      const scriptPath = projectFile(id, "script.txt");
      const outPath = projectFile(id, "alignment.json");
      await fs.writeFile(scriptPath, p0.script, "utf8");
      let errorLine = "";
      const r = await run(
        CONFIG.python,
        ["-P", "-m", "cueline_aligner", projectFile(id, "preview.mp4"), scriptPath, "-o", outPath, "--progress"],
        {
          cwd: CONFIG.alignerDir,
          env: { ...process.env, PYTHONPATH: CONFIG.alignerDir },
          onStderrLine: (l) => {
            const m = /^PROGRESS (\d+) (.*)$/.exec(l);
            if (m) void report(m[2], Number(m[1]));
            else if (l.startsWith("ERROR ")) errorLine = l.slice(6);
          },
        },
      );
      if (r.code !== 0) {
        if (!errorLine) console.error("[align]", id, r.stderr.slice(-2000));
        throw new MediaError(errorLine || "Syncing failed because of a server problem. Please try again.");
      }
      const out = JSON.parse(await fs.readFile(outPath, "utf8")) as AlignerOutput;
      await updateProject(id, (p) => {
        const words: Word[] = out.words.map((w) => ({
          id: nanoid(8), text: w.text, start: w.start, end: w.end, line: w.line, confidence: w.confidence,
        }));
        p.words = words;
        p.breaks = autoBreaks(words, p.style);
        p.status = "ready";
        p.job = null;
        p.alignment = { engine: out.engine, elapsed: out.elapsed, wordsPerMinute: out.speech.wordsPerMinute, alignedAt: Date.now() };
      });
    } catch (e) {
      const msg = e instanceof MediaError ? e.message : "Syncing failed unexpectedly.";
      console.error("[align]", id, e);
      await updateProject(id, (p) => {
        p.job = null;
        p.status = p.words.length ? "ready" : "needs_script";
        p.error = msg;
      }).catch(() => undefined);
    }
  });
}

export { progressWriter };
