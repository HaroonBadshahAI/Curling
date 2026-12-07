"use client";
import { Player } from "@remotion/player";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCurrentFrame } from "remotion";
import { motionState, MOTION_FPS } from "@/lib/caption-motion";
import { captionFace } from "@/lib/caption-fonts";
import { drawCaption } from "@/lib/render-caption";
import type { CaptionStyle, CaptionPage } from "@/lib/types";

interface Sample { style: CaptionStyle; page: CaptionPage; width: number; height: number; closeup: boolean }

function SwatchFrame({ style, page, width, height, closeup }: Sample) {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState("");
  const face = captionFace(style.fontFamily, style.fontWeight).alias;
  useEffect(() => {
    let alive = true;
    void document.fonts.load(`32px "${face}"`).then(() => { if (alive) setLoaded(face); });
    return () => { alive = false; };
  }, [face]);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const sample = motionState([page], page.start + frame / MOTION_FPS, style.motion, style.highlightMode === "underline");
    if (sample.page) drawCaption(ctx, width, height, page, sample.active,
      closeup ? { ...style, fontSize: 18, position: "middle" } : style, undefined, sample.phase, sample.underline);
  }, [frame, style, page, width, height, closeup, loaded]);
  return <canvas ref={ref} width={width} height={height} />;
}

export function MotionSwatch({ style, animate, page, ratio }: { style: CaptionStyle; animate: boolean; page: CaptionPage; ratio?: number }) {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const play = animate && !reduced;
  const frames = Math.max(1, Math.ceil((page.end - page.start) * MOTION_FPS));
  const width = ratio ? 480 : 240;
  const height = ratio ? Math.round(width / ratio) : 120;
  return <div className={ratio ? "studio-stage flex h-36 justify-center" : "pointer-events-none flex h-14 justify-center bg-surface-2"} aria-hidden>
    <Player key={page.id + play} component={SwatchFrame} inputProps={{ style, page, width, height, closeup: !ratio }}
      compositionWidth={width} compositionHeight={height} durationInFrames={frames} fps={MOTION_FPS}
      initialFrame={play ? 0 : Math.min(frames - 1, Math.max(1, Math.floor(frames / 2)))}
      loop autoPlay={play} initiallyMuted controls={false} style={{ height: "100%", maxWidth: "100%", aspectRatio: width / height }} />
  </div>;
}
