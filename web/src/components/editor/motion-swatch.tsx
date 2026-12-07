"use client";
import { Player } from "@remotion/player";
import type { Caption } from "@remotion/captions";
import { useLayoutEffect, useRef, useState } from "react";
import { useCurrentFrame } from "remotion";
import { motionState, MOTION_FPS } from "@/lib/caption-motion";
import { buildPages } from "@/lib/captions";
import { drawCaption } from "@/lib/render-caption";
import type { CaptionStyle } from "@/lib/types";

const sample: Caption[] = [
  { text: "On", startMs: 0, endMs: 400, timestampMs: null, confidence: 1 },
  { text: " cue", startMs: 400, endMs: 1100, timestampMs: null, confidence: 1 },
];
const pages = buildPages(sample.map((word, i) => ({
  id: String(i), text: word.text.trim(), line: 0, start: word.startMs / 1000,
  end: word.endMs / 1000, confidence: 1,
})), []);

function SwatchFrame({ style }: { style: CaptionStyle }) {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 240, 120);
    const { page, active, phase } = motionState(pages, frame / MOTION_FPS, style.motion);
    if (page) drawCaption(ctx, 240, 120, page, active, { ...style, fontSize: 23, position: "middle" }, undefined, phase);
  }, [frame, style]);
  return <canvas ref={ref} width={240} height={120} />;
}

export function MotionSwatch({ style, animate }: { style: CaptionStyle; animate: boolean }) {
  const [reduced, setReduced] = useState(true);
  useLayoutEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const play = animate && !reduced;
  return <div className="pointer-events-none flex h-14 items-center justify-center bg-surface-2" aria-hidden>
    <Player key={String(play)} component={SwatchFrame} inputProps={{ style }} compositionWidth={240}
      compositionHeight={120} durationInFrames={35} fps={MOTION_FPS} initialFrame={play ? 0 : 17}
      loop autoPlay={play} initiallyMuted controls={false} style={{ width: "100%", maxHeight: "100%" }} />
  </div>;
}
