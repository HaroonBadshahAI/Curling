"use client";
import { Minus, Play, Plus, Scissors, Trash2, ArrowUpToLine, MousePointerClick } from "lucide-react";
import { useState } from "react";
import { IconButton, Kbd } from "../ui/controls";
import { player, useEditor } from "./store";

/** Precise controls for the selected word (sits between player and timeline). */
export function WordInspector() {
  const selectedId = useEditor((s) => s.selectedId);
  const w = useEditor((s) => s.words.find((x) => x.id === s.selectedId));
  const isCaptionStart = useEditor((s) => s.breaks.includes(s.selectedId ?? "") && s.words[0]?.id !== s.selectedId);
  const isFirst = useEditor((s) => s.words[0]?.id === s.selectedId);

  if (!selectedId || !w) {
    return (
      <div className="flex h-12 shrink-0 items-center gap-2 border-t border-line bg-surface px-4 text-[12.5px] text-fg-3">
        <MousePointerClick className="size-4" />
        Select a word to fine‑tune it
        <span className="ml-auto hidden items-center gap-1.5 md:flex"><Kbd>Space</Kbd> play <Kbd>←</Kbd><Kbd>→</Kbd> words <Kbd>?</Kbd> all shortcuts</span>
      </div>
    );
  }
  const st = useEditor.getState();
  return (
    <div className="flex h-12 shrink-0 items-center gap-3 overflow-x-auto whitespace-nowrap border-t border-line bg-surface px-3">
      <span className="max-w-[180px] truncate rounded-md bg-accent px-2 py-1 text-[12.5px] font-semibold text-white" title={w.text}>{w.text}</span>
      <label className="flex shrink-0 items-center gap-1 text-xs text-fg-2">Word color
        <input type="color" className="size-6 cursor-pointer" aria-label="Selected word color" value={w.accentColor ?? st.style.highlightColor}
          onChange={e => st.commit({ words: st.words.map(word => word.id === w.id ? { ...word, accentColor: e.target.value } : word) }, "accent:" + w.id)} />
      </label>
      {w.accentColor && <button className="text-xs text-fg-2" onClick={() => st.commit({ words: st.words.map(word => word.id === w.id ? { ...word, accentColor: undefined } : word) })}>Reset color</button>}
      <TimeField label="Start" value={w.start} onChange={(v) => st.setWordTiming(w.id, v, w.end)} onNudge={(d) => st.setWordTiming(w.id, w.start + d, w.end, `ns:${w.id}`)} />
      <TimeField label="End" value={w.end} onChange={(v) => st.setWordTiming(w.id, w.start, v)} onNudge={(d) => st.setWordTiming(w.id, w.start, w.end + d, `ne:${w.id}`)} />
      <span className="tabular hidden text-[11.5px] text-fg-3 lg:inline">{Math.round((w.end - w.start) * 1000)} ms</span>
      <div className="mx-1 h-5 w-px bg-line-2" />
      <IconButton label="Play word" onClick={() => player.playRange(w.start, w.end)}><Play /></IconButton>
      {isCaptionStart ? (
        <IconButton label="Join with previous caption (M)" onClick={() => st.mergeIntoPrevious(w.id)}><ArrowUpToLine /></IconButton>
      ) : (
        <IconButton label="Start a new caption here (S)" disabled={isFirst} onClick={() => st.splitBefore(w.id)}><Scissors /></IconButton>
      )}
      <IconButton label="Remove word (Delete)" onClick={() => st.deleteWord(w.id)}><Trash2 /></IconButton>
    </div>
  );
}

function TimeField({ label, value, onChange, onNudge }: { label: string; value: number; onChange: (v: number) => void; onNudge: (d: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null); // non-null only while typing
  const text = draft ?? value.toFixed(2);
  const commit = () => {
    const n = Number(text.replace(",", "."));
    if (Number.isFinite(n) && Math.abs(n - value) > 1e-4) onChange(n);
    setDraft(null);
  };
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11.5px] text-fg-3">{label}</span>
      <div className="flex h-8 items-center rounded-lg border border-line-2 bg-bg focus-within:border-accent/70">
        <button aria-label={`${label} earlier`} title="−20 ms" onClick={() => onNudge(-0.02)} className="flex h-full w-6 items-center justify-center text-fg-3 hover:text-fg"><Minus className="size-3" /></button>
        <input
          value={text}
          aria-label={`${label} time in seconds`}
          onFocus={() => setDraft(value.toFixed(2))}
          onBlur={commit}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "ArrowUp") { e.preventDefault(); onNudge(e.shiftKey ? 0.1 : 0.01); }
            if (e.key === "ArrowDown") { e.preventDefault(); onNudge(e.shiftKey ? -0.1 : -0.01); }
          }}
          className="tabular w-[52px] bg-transparent text-center text-[12.5px] text-fg outline-none"
        />
        <button aria-label={`${label} later`} title="+20 ms" onClick={() => onNudge(0.02)} className="flex h-full w-6 items-center justify-center text-fg-3 hover:text-fg"><Plus className="size-3" /></button>
      </div>
    </div>
  );
}
