import { promises as fs } from "node:fs";
import path from "node:path";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { motionState, MOTION_FPS } from "../caption-motion";
import { faces, captionFace } from "../caption-fonts";
import { buildPages } from "../captions";
import { drawCaption, type Ctx2D, type FontResolver } from "../render-caption";
import type { CaptionPage, Project } from "../types";
import { CONFIG } from "./config";
import { MediaError, tail } from "./media";
import { run, withJobSlot } from "./process";
import { progressWriter } from "./jobs";
import { projectFile, updateProject, getProject } from "./storage";

export type RenderQuality = "1080p" | "original";

// @napi-rs/canvas does not pick weights reliably when several files share one
// family name, so each caption weight gets its own family on the server.
let fontsReady = false;
function ensureFonts() {
  if (fontsReady) return;
  for (const face of faces) {
    if (!GlobalFonts.registerFromPath(path.join(CONFIG.fontsDir, face.file), face.alias)) throw new Error("Missing caption font " + face.file);
  }
  fontsReady = true;
}
export const serverFont: FontResolver = (style, px) => `${px}px "${captionFace(style.fontFamily, style.fontWeight).alias}"`;

interface State { underline?: number; phase?: number; t0: number; t1: number; page: CaptionPage | null; active: string | null }

/** Every distinct on-screen caption state, in time order, covering [0, duration]. */
export function captionStates(p: Project): State[] {
  const pages = buildPages(p.words, p.breaks);
  const states: State[] = [];
  if ((p.style.motion && p.style.motion !== "none") || p.style.highlightMode === "underline") {
    const frames = Math.ceil(p.media.duration * MOTION_FPS);
    for (let frame = 0; frame < frames; frame++) {
      const t0 = frame / MOTION_FPS;
      const sample = motionState(pages, t0, p.style.motion, p.style.highlightMode === "underline");
      const t1 = Math.min((frame + 1) / MOTION_FPS, p.media.duration);
      const last = states.at(-1);
      if (last && last.page === sample.page && last.active === sample.active && (!sample.page || (last.phase === sample.phase && last.underline === sample.underline))) last.t1 = t1;
      else states.push({ ...sample, t0, t1 });
    }
    return states;
  }
  let t = 0;
  for (const page of pages) {
    if (page.start > t + 1e-3) states.push({ t0: t, t1: page.start, page: null, active: null });
    const start = Math.max(t, page.start);
    if (p.style.highlightMode === "none") {
      states.push({ t0: start, t1: page.end, page, active: null });
    } else {
      page.words.forEach((w, i) => {
        const a = i === 0 ? start : Math.max(start, w.start);
        const b = i === page.words.length - 1 ? page.end : Math.max(a, page.words[i + 1].start);
        if (b - a > 1e-3) states.push({ t0: a, t1: b, page, active: w.id });
      });
    }
    t = Math.max(t, page.end);
  }
  if (t < p.media.duration) states.push({ t0: t, t1: p.media.duration + 1, page: null, active: null });
  return states;
}

function outputSize(p: Project, quality: RenderQuality) {
  let { width: w, height: h } = p.media;
  if (quality === "1080p") {
    const short = Math.min(w, h);
    if (short > 1080) {
      const k = 1080 / short;
      w = Math.round(w * k);
      h = Math.round(h * k);
    }
  }
  return { w: w - (w % 2), h: h - (h % 2) };
}

export function startRender(id: string, quality: RenderQuality) {
  void withJobSlot(CONFIG.maxConcurrentJobs, async () => {
    const report = progressWriter(id, "render", "renderJob");
    const work = projectFile(id, "render-work");
    try {
      await report("Drawing captions", 1, true);
      ensureFonts();
      const p = await getProject(id);
      const { w, h } = outputSize(p, quality);
      const states = captionStates(p);

      await fs.rm(work, { recursive: true, force: true });
      await fs.mkdir(work, { recursive: true });
      const canvas = createCanvas(w, h);
      const ctx = canvas.getContext("2d") as unknown as Ctx2D;
      const cache = new Map<string, string>();
      const lines: string[] = [];
      let lastFile = "";
      for (let i = 0; i < states.length; i++) {
        const s = states[i];
        const key = s.page ? `${s.page.id}:${s.active}:${s.phase ?? 0}:${s.underline ?? 1}` : "empty";
        let file = cache.get(key);
        if (!file) {
          ctx.clearRect(0, 0, w, h);
          if (s.page) drawCaption(ctx, w, h, s.page, s.active, p.style, serverFont, s.phase, s.underline);
          file = path.join(work, `s${cache.size}.png`);
          await fs.writeFile(file, await canvas.encode("png"));
          cache.set(key, file);
        }
        lines.push(`file '${file}'`, `duration ${(s.t1 - s.t0).toFixed(4)}`);
        lastFile = file;
        if (i % 20 === 0) await report("Drawing captions", 2 + (i / states.length) * 13);
      }
      lines.push(`file '${lastFile}'`); // concat demuxer: repeat last entry so its duration is honoured
      const list = path.join(work, "states.txt");
      await fs.writeFile(list, lines.join("\n"));

      const out = projectFile(id, "render.tmp.mp4");
      const final = projectFile(id, "render.mp4");
      const r = await run(
        CONFIG.ffmpeg,
        ["-v", "error", "-nostdin", "-y", "-i", projectFile(id, p.media.originalFile), "-f", "concat", "-safe", "0", "-i", list,
         "-filter_complex", `[0:v]scale=${w}:${h}:flags=lanczos,setsar=1[v];[1:v]format=rgba[o];[v][o]overlay=0:0:eof_action=pass,format=yuv420p[out]`,
         "-map", "[out]", "-map", "0:a:0?", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", String(p.media.fps || 30),
         "-c:a", "aac", "-b:a", "192k", "-t", p.media.duration.toFixed(3), "-movflags", "+faststart", "-progress", "pipe:1", out],
        {
          onStdoutLine: (l) => {
            const m = /^out_time_us=(\d+)/.exec(l);
            if (m) void report("Encoding video", 15 + Math.min(1, Number(m[1]) / 1e6 / p.media.duration) * 84);
          },
        },
      );
      if (r.code !== 0) throw new MediaError("Encoding failed. " + tail(r.stderr));
      await fs.rename(out, final);
      const st = await fs.stat(final);
      await updateProject(id, (pp) => {
        pp.renderJob = null;
        pp.render = { file: "render.mp4", createdAt: Date.now(), size: st.size };
      });
    } catch (e) {
      console.error("[render]", id, e);
      const msg = e instanceof MediaError ? e.message : "Export failed unexpectedly.";
      await updateProject(id, (pp) => {
        pp.renderJob = { type: "render", stage: "Failed", progress: 0, error: msg, startedAt: Date.now() };
      }).catch(() => undefined);
    } finally {
      await fs.rm(work, { recursive: true, force: true }).catch(() => undefined);
    }
  });
}
