import { interpolate } from "remotion/no-react";
import { pageAt, wordIndexAt } from "./captions";
import type { CaptionPage, CaptionStyle } from "./types";

// FFmpeg's PNG concat input uses a 25 Hz time base. Preview at the same cadence.
export const MOTION_FPS = 25;
export const ENTRANCE_FRAMES = 7;

export function motionState(pages: CaptionPage[], time: number, effect: CaptionStyle["motion"], trackUnderline = false) {
  const frame = Math.floor(time * MOTION_FPS + 1e-7);
  const t = frame / MOTION_FPS;
  const page = pageAt(pages, t);
  const word = page?.words[wordIndexAt(page.words, t)];
  const anchor = effect === "reveal" ? word?.start : page?.start;
  const phase = Math.min(ENTRANCE_FRAMES, Math.max(0, frame - Math.ceil((anchor ?? 0) * MOTION_FPS)));
  const underline = trackUnderline && word ? Math.min(1, Math.max(0, (t - word.start) / Math.max(0.01, word.end - word.start))) : 1;
  return { page, active: word?.id ?? null, phase, underline };
}

export function entranceTransform(effect: CaptionStyle["motion"], phase: number) {
  const progress = interpolate(phase, [0, ENTRANCE_FRAMES], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ease = 1 - (1 - progress) ** 3;
  return {
    scale: effect === "pop" ? interpolate(progress, [0, 0.45, 1], [0.76, 1.06, 1]) : 1,
    rise: effect === "rise" || effect === "reveal" ? (1 - ease) * 0.65 : 0,
    opacity: interpolate(ease, [0, 1], [0.4, 1]),
  };
}
