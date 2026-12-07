"use client";
import { Captions, CaptionsOff, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildPages, formatClock, pageAt } from "@/lib/captions";
import { mediaUrl } from "@/lib/client/api";
import { captionFace } from "@/lib/caption-fonts";
import { motionState } from "@/lib/caption-motion";
import { drawCaption, type Ctx2D } from "@/lib/render-caption";
import type { MediaInfo } from "@/lib/types";
import { IconButton, Menu, MenuItem } from "../ui/controls";
import { player, useEditor } from "./store";

export function Player({ media }: { media: MediaInfo }) {
  const id = useEditor((s) => s.id);
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [showCaptions, setShowCaptions] = useState(true);
  const aspect = media.width / media.height;

  // Fit the video inside the available area.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
          if (!width || !height) return;
      const w = Math.min(width, height * aspect);
      setBox({ w: Math.floor(w), h: Math.floor(w / aspect) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);

  // Bridge <video> ↔ store, with a rAF clock while playing for smooth highlighting.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    player.video = v;
    let raf = 0;
    const { setTime, setPlaying } = useEditor.getState();
    const loop = () => { setTime(v.currentTime); raf = requestAnimationFrame(loop); };
    const onPlay = () => { setPlaying(true); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
    const onPause = () => { setPlaying(false); cancelAnimationFrame(raf); setTime(v.currentTime); };
    const onSeek = () => { if (v.paused) setTime(v.currentTime); };
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("ended", onPause);
    v.addEventListener("seeked", onSeek);
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("ended", onPause);
      v.removeEventListener("seeked", onSeek);
      if (player.video === v) player.video = null;
    };
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={wrap} className="relative flex min-h-0 flex-1 items-center justify-center p-5">
        <div className="relative overflow-hidden rounded-lg bg-black shadow-[0_20px_60px_-20px_rgb(0_0_0/0.9)] ring-1 ring-white/5" style={{ width: box.w, height: box.h }}>
          <video
            ref={video}
            src={mediaUrl(id, "preview")}
            poster={mediaUrl(id, "poster")}
            playsInline
            preload="auto"
            onClick={() => player.toggle()}
            className="absolute inset-0 h-full w-full cursor-pointer"
          />
          {showCaptions && <CaptionOverlay width={box.w} height={box.h} />}
        </div>
      </div>
      <Transport showCaptions={showCaptions} setShowCaptions={setShowCaptions} />
    </div>
  );
}

function CaptionOverlay({ width, height }: { width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useEditor((s) => s.words);
  const breaks = useEditor((s) => s.breaks);
  const style = useEditor((s) => s.style);
  const time = useEditor((s) => s.time);
  const pages = useMemo(() => buildPages(words, breaks), [words, breaks]);
  const [loadedFace, setLoadedFace] = useState("");
  const face = captionFace(style.fontFamily, style.fontWeight).alias;
  useEffect(() => {
    let alive = true;
    void document.fonts.load(`40px "${face}"`).then(() => { if (alive) setLoadedFace(face); });
    return () => { alive = false; };
  }, [face]);
  const animated = (style.motion && style.motion !== "none") || style.highlightMode === "underline"
    ? motionState(pages, time, style.motion, style.highlightMode === "underline") : null;
  const page = animated ? animated.page : pageAt(pages, time);
  let active: string | null = null;
  if (page) for (const w of page.words) if (w.start <= time + 0.01) active = w.id;
  if (page && !active) active = page.words[0].id;

  if (animated) active = animated.active;
  const phase = animated?.phase;
  const underline = animated?.underline;

  useEffect(() => {
    const c = canvas.current;
    if (!c || !width || !height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(width * dpr);
    const H = Math.round(height * dpr);
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const ctx = c.getContext("2d") as unknown as Ctx2D;
    ctx.clearRect(0, 0, W, H);
    if (page) drawCaption(ctx, W, H, page, active, style, undefined, phase, underline);
  }, [page, active, style, width, height, loadedFace, phase, underline]);

  return <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />;
}

function Transport({ showCaptions, setShowCaptions }: { showCaptions: boolean; setShowCaptions: (v: boolean) => void }) {
  const time = useEditor((s) => s.time);
  const duration = useEditor((s) => s.duration);
  const playing = useEditor((s) => s.playing);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);

  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-t border-line px-3">
      <button
        onClick={() => player.toggle()}
        aria-label={playing ? "Pause" : "Play"}
        className="focus-ring flex size-9 items-center justify-center rounded-full bg-fg text-bg transition-transform hover:scale-105"
      >
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
      </button>
      <span className="tabular ml-1 text-[12.5px]">
        <span className="text-fg">{formatClock(time, true)}</span>
        <span className="text-fg-3"> / {formatClock(duration, true)}</span>
      </span>
      <div className="flex-1" />
      <Menu width={130} align="end" trigger={(open, toggle) => (
        <button onClick={toggle} className={`focus-ring tabular h-8 rounded-lg px-2.5 text-[12px] font-medium text-fg-2 hover:bg-surface-3 hover:text-fg ${open ? "bg-surface-3" : ""}`} aria-label="Playback speed">
          {rate}×
        </button>
      )}>
        {(close) => [0.5, 0.75, 1, 1.25, 1.5].map((r) => (
          <MenuItem key={r} label={`${r}×`} hint={r === rate ? "✓" : undefined} onClick={() => {
            setRate(r);
            if (player.video) player.video.playbackRate = r;
            close();
          }} />
        ))}
      </Menu>
      <IconButton label={muted ? "Unmute" : "Mute"} onClick={() => {
        if (player.video) player.video.muted = !muted;
        setMuted(!muted);
      }}>{muted ? <VolumeX /> : <Volume2 />}</IconButton>
      <IconButton label={showCaptions ? "Hide captions" : "Show captions"} active={!showCaptions} onClick={() => setShowCaptions(!showCaptions)}>
        {showCaptions ? <Captions /> : <CaptionsOff />}
      </IconButton>
    </div>
  );
}
