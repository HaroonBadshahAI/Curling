"use client";
import { ArrowUpToLine, Play } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { buildPages, formatClock, pageAt } from "@/lib/captions";
import type { CaptionPage, Word } from "@/lib/types";
import { Readability } from "./readability";
import { cn } from "../ui/cn";
import { player, useEditor } from "./store";

export function CaptionList({ width, height }: { width: number; height: number }) {
  const words = useEditor((s) => s.words);
  const breaks = useEditor((s) => s.breaks);
  const pages = useMemo(() => buildPages(words, breaks), [words, breaks]);
  const activeIndex = useEditor((s) => pageAt(pages, s.time)?.index ?? -1);
  const playing = useEditor((s) => s.playing);
  const list = useRef<HTMLDivElement>(null);
  const flagged = words.filter((w) => w.confidence < 0.6).length;

  useEffect(() => {
    if (!playing || activeIndex < 0) return;
    list.current?.querySelector(`[data-page="${activeIndex}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeIndex, playing]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line px-4">
        <h2 className="text-[13px] font-semibold">Captions</h2>
        <span className="text-[12px] text-fg-3">{pages.length} captions · {words.length} words</span>
      </div>
      <Readability pages={pages} width={width} height={height} />
      {flagged > 0 && (
        <p className="mx-3 mt-3 rounded-lg border border-warn/25 bg-warn/[0.07] px-3 py-2 text-[12px] leading-relaxed text-warn">
          {flagged} {flagged === 1 ? "word is" : "words are"} marked for a quick check. Listen and adjust if needed.
        </p>
      )}
      <div ref={list} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
        {pages.map((p) => <PageCard key={p.id} page={p} active={p.index === activeIndex} />)}
      </div>
    </div>
  );
}

const PageCard = memo(function PageCard({ page, active }: { page: CaptionPage; active: boolean }) {
  const last = page.words[page.words.length - 1];
  return (
    <div data-page={page.index}
      className={cn("group relative rounded-xl border px-3 pt-2 pb-2.5 transition-colors",
        active ? "border-accent/55 bg-accent/[0.08]" : "border-line bg-surface hover:border-line-2 hover:bg-surface-2")}>
      <div className="flex items-center gap-2 text-[11px]">
        <span className={cn("tabular font-semibold", active ? "text-accent" : "text-fg-3")}>{page.index + 1}</span>
        <span className="tabular text-fg-3">{formatClock(page.start, true)} – {formatClock(last.end, true)}</span>
        <div className="ml-auto flex gap-0.5 opacity-100 transition-opacity lg:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
          {page.index > 0 && (
            <button title="Join with previous caption" aria-label="Join with previous caption"
              onClick={() => useEditor.getState().mergeIntoPrevious(page.words[0].id)}
              className="focus-ring rounded p-1 text-fg-3 hover:bg-surface-3 hover:text-fg"><ArrowUpToLine className="size-3.5" /></button>
          )}
          <button title="Play caption" aria-label="Play caption" onClick={() => player.playRange(page.start, last.end)}
            className="focus-ring rounded p-1 text-fg-3 hover:bg-surface-3 hover:text-fg"><Play className="size-3.5" /></button>
        </div>
      </div>
      <p className="mt-1 text-[15px] leading-[1.65]">
        {page.words.map((w) => <WordChip key={w.id} w={w} />)}
      </p>
    </div>
  );
});

function WordChip({ w }: { w: Word }) {
  const selected = useEditor((s) => s.selectedId === w.id);
  const editing = useEditor((s) => s.editingId === w.id);
  const spoken = useEditor((s) => s.time >= w.start && s.time < w.end);
  const low = w.confidence < 0.6;

  if (editing) return <InlineEdit w={w} />;
  return (
    <>
      <span
        role="button"
        tabIndex={0}
        onClick={() => { useEditor.getState().select(w.id); player.seek(w.start); }}
        onDoubleClick={() => useEditor.getState().setEditing(w.id)}
        onKeyDown={(e) => e.key === "Enter" && useEditor.getState().setEditing(w.id)}
        title={low ? "Timing might need a check" : "Click to jump · double‑click to edit"}
        className={cn(
          "focus-ring -mx-[2px] cursor-pointer rounded-[5px] px-[3px] py-px transition-colors",
          selected ? "bg-accent text-white" : spoken ? "bg-white/12 text-fg" : "text-fg/90 hover:bg-white/8",
          low && !selected && "underline decoration-warn/70 decoration-dotted decoration-2 underline-offset-4",
        )}
      >{w.text}</span>{" "}
    </>
  );
}

function InlineEdit({ w }: { w: Word }) {
  const [v, setV] = useState(w.text);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.select(); }, []);
  const done = (save: boolean) => {
    const st = useEditor.getState();
    if (save && v.trim() && v.trim() !== w.text) st.setWordText(w.id, v);
    st.setEditing(null);
  };
  return (
    <>
      <input
        ref={ref}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => done(true)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") done(true);
          if (e.key === "Escape") done(false);
        }}
        aria-label="Edit word"
        style={{ width: `${Math.max(3, v.length + 1)}ch` }}
        className="rounded-[5px] border border-accent bg-bg px-1 py-px text-[14px] text-fg outline-none"
      />{" "}
    </>
  );
}
