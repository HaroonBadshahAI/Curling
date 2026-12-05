"use client";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildPages, formatClock } from "@/lib/captions";
import { mediaUrl } from "@/lib/client/api";
import type { Word } from "@/lib/types";
import { IconButton } from "../ui/controls";
import { cn } from "../ui/cn";
import { player, useEditor } from "./store";

const PAD = 16;          // px of space before 0s / after the end
const RULER_H = 24;
const CAPS_H = 30;
const WORDS_H = 64;
const MAX_PPS = 800;
const DEFAULT_PPS = 110;   // readable word labels; clamps to "fit" for short videos

interface Waveform { perSecond: number; peaks: number[] }

export function Timeline() {
  const id = useEditor((s) => s.id);
  const duration = useEditor((s) => s.duration);
  const words = useEditor((s) => s.words);
  const breaks = useEditor((s) => s.breaks);
  const selectedId = useEditor((s) => s.selectedId);
  const playing = useEditor((s) => s.playing);
  const pages = useMemo(() => buildPages(words, breaks), [words, breaks]);

  const scroller = useRef<HTMLDivElement>(null);
  const [viewW, setViewW] = useState(800);
  const [scrollX, setScrollX] = useState(0);
  const [pps, setPps] = useState<number | null>(DEFAULT_PPS); // null = fit to width
  const [wave, setWave] = useState<Waveform | null>(null);

  const fitPps = Math.max(4, (viewW - PAD * 2) / Math.max(1, duration));
  const scale = Math.max(fitPps, pps ?? fitPps);
  const contentW = duration * scale + PAD * 2;
  const x = useCallback((t: number) => PAD + t * scale, [scale]);
  const tAt = useCallback((px: number) => (px - PAD) / scale, [scale]);

  useEffect(() => {
    fetch(mediaUrl(id, "waveform")).then((r) => (r.ok ? r.json() : null)).then(setWave).catch(() => undefined);
  }, [id]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth));
    ro.observe(el);
    setViewW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Zoom keeping a given time under the same screen position.
  const zoomTo = useCallback((next: number | null, anchorT?: number, anchorPx?: number) => {
    const el = scroller.current;
    if (!el) return;
    const target = next === null ? null : Math.min(MAX_PPS, Math.max(fitPps, next));
    const t = anchorT ?? useEditor.getState().time;
    const px = anchorPx ?? (PAD + t * scale - el.scrollLeft);
    setPps(target === null || target <= fitPps * 1.001 ? null : target);
    requestAnimationFrame(() => {
      const s = target ?? fitPps;
      el.scrollLeft = PAD + t * s - px;
    });
  }, [fitPps, scale]);

  // Ctrl/⌘ + wheel zooms; plain vertical wheel scrolls horizontally.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const t = tAt(px + el.scrollLeft);
        zoomTo(scale * Math.exp(-e.deltaY * 0.004), t, px);
      } else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [scale, tAt, zoomTo]);

  // Keep the playhead in view while playing.
  useEffect(() => {
    if (!playing) return;
    return useEditor.subscribe((s) => {
      const el = scroller.current;
      if (!el) return;
      const px = PAD + s.time * scale;
      if (px < el.scrollLeft + 40 || px > el.scrollLeft + el.clientWidth - 80) el.scrollLeft = px - el.clientWidth * 0.3;
    });
  }, [playing, scale]);

  // Bring the selected word into view (e.g. after keyboard navigation).
  useEffect(() => {
    const el = scroller.current;
    const w = words.find((ww) => ww.id === selectedId);
    if (!el || !w || playing) return;
    const a = x(w.start), b = x(w.end);
    if (a < el.scrollLeft + 20 || b > el.scrollLeft + el.clientWidth - 20) el.scrollTo({ left: a - el.clientWidth * 0.35, behavior: "smooth" });
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scrub on the ruler / empty areas.
  const scrub = (e: React.PointerEvent) => {
    const el = scroller.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const seek = (cx: number) => player.seek(tAt(cx - rect.left + el.scrollLeft));
    seek(e.clientX);
    const move = (ev: PointerEvent) => seek(ev.clientX);
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const step = tickStep(scale);
  const ticks: number[] = [];
  const t0 = Math.max(0, Math.floor(tAt(scrollX) / step) * step);
  const t1 = Math.min(duration, tAt(scrollX + viewW) + step);
  for (let t = t0; t <= t1; t += step) ticks.push(Math.round(t * 1000) / 1000);

  return (
    <div className="flex shrink-0 flex-col border-t border-line bg-surface">
      <div className="flex h-9 items-center gap-1 border-b border-line px-2">
        <span className="px-1.5 text-[12px] font-medium text-fg-2">Timeline</span>
        <span className="hidden truncate text-[11.5px] text-fg-3 md:inline">Drag a word’s edges to adjust timing · double‑click to hear it · Ctrl+scroll to zoom</span>
        <div className="flex-1" />
        <IconButton label="Zoom out" onClick={() => zoomTo(scale / 1.6)} disabled={scale <= fitPps * 1.001}><ZoomOut /></IconButton>
        <input
          type="range"
          className="range w-28"
          aria-label="Zoom"
          min={0}
          max={100}
          value={Math.round((Math.log(scale / fitPps) / Math.log(MAX_PPS / fitPps)) * 100) || 0}
          style={{ ["--pct" as string]: `${(Math.log(scale / fitPps) / Math.log(MAX_PPS / fitPps)) * 100}%` }}
          onChange={(e) => zoomTo(fitPps * Math.pow(MAX_PPS / fitPps, Number(e.target.value) / 100))}
        />
        <IconButton label="Zoom in" onClick={() => zoomTo(scale * 1.6)}><ZoomIn /></IconButton>
        <IconButton label="Fit to width" onClick={() => zoomTo(null)} disabled={scale <= fitPps * 1.001}><Maximize2 /></IconButton>
      </div>

      <div
        ref={scroller}
        onScroll={(e) => setScrollX(e.currentTarget.scrollLeft)}
        className="relative overflow-x-auto overflow-y-hidden"
        style={{ height: RULER_H + CAPS_H + WORDS_H + 14 }}
      >
        <div className="relative" style={{ width: contentW, height: "100%" }}>
          {/* Ruler */}
          <div className="absolute inset-x-0 top-0 cursor-col-resize border-b border-line bg-surface" style={{ height: RULER_H }} onPointerDown={scrub}>
            {ticks.map((t) => (
              <div key={t} className="absolute top-0 h-full" style={{ left: x(t) }}>
                <div className="h-2 w-px bg-line-2" />
                <span className="tabular absolute top-2 left-1 text-[10.5px] whitespace-nowrap text-fg-3">{formatTick(t, step)}</span>
              </div>
            ))}
          </div>

          {/* Captions row */}
          <div className="absolute inset-x-0" style={{ top: RULER_H + 4, height: CAPS_H }} onPointerDown={(e) => e.target === e.currentTarget && scrub(e)}>
            {pages.map((p) => {
              const last = p.words[p.words.length - 1];
              const sel = p.words.some((w) => w.id === selectedId);
              return (
                <button
                  key={p.id}
                  onClick={() => { useEditor.getState().select(p.words[0].id); player.seek(p.start); }}
                  onDoubleClick={() => player.playRange(p.start, last.end)}
                  className={cn(
                    "focus-ring absolute top-0 flex h-full items-center overflow-hidden rounded-md border px-2 text-left text-[11px] whitespace-nowrap transition-colors",
                    sel ? "border-accent/60 bg-accent/15 text-fg" : "border-line-2 bg-surface-3 text-fg-2 hover:border-[#45454f]",
                  )}
                  style={{ left: x(p.start), width: Math.max(4, (last.end - p.start) * scale - 2) }}
                  title={p.words.map((w) => w.text).join(" ")}
                >
                  <span className="mr-1.5 font-semibold text-fg-3">{p.index + 1}</span>
                  {p.words.map((w) => w.text).join(" ")}
                </button>
              );
            })}
          </div>

          {/* Waveform + words row */}
          <div className="absolute inset-x-0" style={{ top: RULER_H + CAPS_H + 8, height: WORDS_H }} onPointerDown={(e) => e.target === e.currentTarget && scrub(e)}>
            <WaveCanvas wave={wave} scale={scale} scrollX={scrollX} viewW={viewW} height={WORDS_H} />
            {words.map((w, i) => (
              <WordBlock key={w.id} w={w} left={x(w.start)} width={(w.end - w.start) * scale} scale={scale}
                selected={w.id === selectedId} startsCaption={i > 0 && breaks.includes(w.id)} />
            ))}
          </div>

          <Playhead scale={scale} height={RULER_H + CAPS_H + WORDS_H + 14} />
        </div>
      </div>
    </div>
  );
}

function Playhead({ scale, height }: { scale: number; height: number }) {
  const time = useEditor((s) => s.time);
  return (
    <div className="pointer-events-none absolute top-0 z-20" style={{ left: PAD + time * scale - 0.5, height }}>
      <div className="absolute -top-px -left-[5px] h-2.5 w-[11px] rounded-b-[3px] bg-accent" />
      <div className="h-full w-px bg-accent shadow-[0_0_8px_rgb(255_106_26/0.6)]" />
    </div>
  );
}

function WordBlock({ w, left, width, scale, selected, startsCaption }: {
  w: Word; left: number; width: number; scale: number; selected: boolean; startsCaption: boolean;
}) {
  const active = useEditor((s) => s.time >= w.start && s.time < w.end);
  const lowConf = w.confidence < 0.6;

  const drag = (mode: "move" | "start" | "end") => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const st = useEditor.getState();
    st.select(w.id);
    const x0 = e.clientX;
    const { start, end } = w;
    let moved = false;
    const key = `drag:${w.id}:${Date.now()}`;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      const dt = dx / scale;
      const s = useEditor.getState();
      if (mode === "move") s.setWordTiming(w.id, start + dt, end + dt, key);
      else if (mode === "start") s.setWordTiming(w.id, start + dt, end, key);
      else s.setWordTiming(w.id, start, end + dt, key);
      const cur = useEditor.getState().words.find((x) => x.id === w.id);
      if (cur) player.seek(mode === "end" ? cur.end : cur.start);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = "";
      if (!moved) player.seek(w.start);
    };
    document.body.style.cursor = mode === "move" ? "grabbing" : "ew-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      role="button"
      tabIndex={-1}
      aria-label={`${w.text} ${w.start.toFixed(2)} to ${w.end.toFixed(2)} seconds`}
      onPointerDown={drag("move")}
      onDoubleClick={() => player.playRange(w.start, w.end)}
      className={cn(
        "group absolute top-[14px] flex h-9 cursor-grab items-center justify-center rounded-md border text-[11.5px] font-medium select-none",
        selected ? "z-10 border-accent bg-accent text-white shadow-[0_4px_14px_-4px_rgb(255_106_26/0.7)]"
          : active ? "border-white/30 bg-[#3a3a44] text-fg"
          : lowConf ? "border-warn/60 bg-warn/10 text-fg" : "border-[#3a3a44] bg-[#26262d]/90 text-fg-2 hover:border-[#55555f] hover:text-fg",
      )}
      style={{ left, width: Math.max(3, width - 1) }}
      title={lowConf ? `${w.text} · check this word's timing` : w.text}
    >
      {startsCaption && <span className="absolute -top-2.5 -left-px h-2 w-0.5 rounded-full bg-fg-3" />}
      <span className="pointer-events-none truncate px-1.5">{width > 18 ? w.text : ""}</span>
      <span onPointerDown={drag("start")} className={cn("absolute inset-y-0 left-0 w-1.5 cursor-ew-resize rounded-l-md", selected ? "bg-white/40" : "group-hover:bg-white/20")} />
      <span onPointerDown={drag("end")} className={cn("absolute inset-y-0 right-0 w-1.5 cursor-ew-resize rounded-r-md", selected ? "bg-white/40" : "group-hover:bg-white/20")} />
    </div>
  );
}

function WaveCanvas({ wave, scale, scrollX, viewW, height }: { wave: Waveform | null; scale: number; scrollX: number; viewW: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !wave) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(viewW * dpr);
    c.height = Math.round(height * dpr);
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, viewW, height);
    ctx.fillStyle = "rgba(161,161,170,0.28)";
    const mid = height / 2;
    for (let px = 0; px < viewW; px++) {
      const t0 = (scrollX + px - PAD) / scale;
      const t1 = (scrollX + px + 1 - PAD) / scale;
      if (t1 < 0) continue;
      const a = Math.max(0, Math.floor(t0 * wave.perSecond));
      const b = Math.min(wave.peaks.length, Math.max(a + 1, Math.ceil(t1 * wave.perSecond)));
      if (a >= wave.peaks.length) break;
      let pk = 0;
      for (let i = a; i < b; i++) if (wave.peaks[i] > pk) pk = wave.peaks[i];
      const h = Math.max(1, (pk / 255) * (height - 6));
      ctx.fillRect(px, mid - h / 2, 1, h);
    }
  }, [wave, scale, scrollX, viewW, height]);
  return <canvas ref={ref} className="pointer-events-none absolute top-0" style={{ left: scrollX, width: viewW, height }} aria-hidden />;
}

function tickStep(pps: number) {
  const options = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30];
  return options.find((s) => s * pps >= 70) ?? 30;
}

function formatTick(t: number, step: number) {
  if (step >= 1) return formatClock(t);
  const s = t % 60;
  return `${Math.floor(t / 60)}:${s.toFixed(step < 0.1 ? 2 : 1).padStart(step < 0.1 ? 5 : 4, "0")}`;
}
