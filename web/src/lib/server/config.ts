import path from "node:path";

// Runtime locations (user data, external tools) – not bundled, so they are
// excluded from build-time file tracing.
const root = process.cwd();
const at = (envValue: string | undefined, ...fallback: string[]) =>
  path.resolve(/*turbopackIgnore: true*/ envValue ?? path.join(/*turbopackIgnore: true*/ root, ...fallback));

export const CONFIG = {
  dataDir: at(process.env.CUELINE_DATA_DIR, "..", "data"),
  alignerDir: at(process.env.CUELINE_ALIGNER_DIR, "..", "aligner"),
  fontsDir: at(process.env.CUELINE_FONTS_DIR, "public", "fonts"),
  python: process.env.CUELINE_PYTHON ?? "python3",
  ffmpeg: process.env.CUELINE_FFMPEG ?? "ffmpeg",
  ffprobe: process.env.CUELINE_FFPROBE ?? "ffprobe",
  maxConcurrentJobs: Number(process.env.CUELINE_MAX_JOBS ?? 2),
};
