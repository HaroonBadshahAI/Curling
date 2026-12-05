"use client";
import { create } from "zustand";
import { autoBreaks } from "@/lib/captions";
import type { CaptionStyle, Project, Word } from "@/lib/types";

interface Snap { words: Word[]; breaks: string[]; style: CaptionStyle }
export type SaveState = "saved" | "dirty" | "saving" | "error";

export const MIN_WORD = 0.04; // seconds

interface EditorState extends Snap {
  id: string;
  name: string;
  duration: number;
  past: Snap[];
  future: Snap[];
  coalesce: { key: string; at: number } | null;
  revision: number;            // bumps on every content change (drives autosave)
  saveState: SaveState;
  time: number;
  playing: boolean;
  selectedId: string | null;
  editingId: string | null;    // word whose text is being edited inline

  init: (p: Project) => void;
  commit: (next: Partial<Snap>, key?: string) => void;
  undo: () => void;
  redo: () => void;
  setName: (n: string) => void;
  setSaveState: (s: SaveState) => void;
  setTime: (t: number) => void;
  setPlaying: (p: boolean) => void;
  select: (id: string | null) => void;
  setEditing: (id: string | null) => void;

  setWordText: (id: string, text: string) => void;
  setWordTiming: (id: string, start: number, end: number, key?: string) => void;
  nudgeWord: (id: string, dt: number) => void;
  splitBefore: (id: string) => void;
  mergeIntoPrevious: (id: string) => void;
  deleteWord: (id: string) => void;
  setStyle: (patch: Partial<CaptionStyle>, key?: string) => void;
  reflow: (patch?: Partial<CaptionStyle>) => void;
}

const snap = (s: Snap): Snap => ({ words: s.words, breaks: s.breaks, style: s.style });

export const useEditor = create<EditorState>((set, get) => ({
  id: "", name: "", duration: 0,
  words: [], breaks: [], style: {} as CaptionStyle,
  past: [], future: [], coalesce: null, revision: 0, saveState: "saved",
  time: 0, playing: false, selectedId: null, editingId: null,

  init: (p) => set({
    id: p.id, name: p.name, duration: p.media.duration,
    words: p.words, breaks: p.breaks, style: p.style,
    past: [], future: [], coalesce: null, revision: 0, saveState: "saved",
    time: 0, playing: false, selectedId: null, editingId: null,
  }),

  commit: (next, key) => {
    const s = get();
    const now = Date.now();
    const merge = key && s.coalesce && s.coalesce.key === key && now - s.coalesce.at < 800;
    set({
      ...next,
      past: merge ? s.past : [...s.past.slice(-199), snap(s)],
      future: [],
      coalesce: key ? { key, at: now } : null,
      revision: s.revision + 1,
      saveState: "dirty",
    });
  },
  undo: () => {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return;
    set({ ...prev, past: s.past.slice(0, -1), future: [snap(s), ...s.future], coalesce: null, revision: s.revision + 1, saveState: "dirty" });
  },
  redo: () => {
    const s = get();
    const next = s.future[0];
    if (!next) return;
    set({ ...next, past: [...s.past, snap(s)], future: s.future.slice(1), coalesce: null, revision: s.revision + 1, saveState: "dirty" });
  },
  setName: (name) => set({ name }),
  setSaveState: (saveState) => set({ saveState }),
  setTime: (time) => set({ time }),
  setPlaying: (playing) => set({ playing }),
  select: (selectedId) => set({ selectedId }),
  setEditing: (editingId) => set({ editingId }),

  setWordText: (id, text) => {
    const t = text.replace(/\s+/g, " ").trim();
    if (!t) return;
    const { words, commit } = get();
    commit({ words: words.map((w) => (w.id === id ? { ...w, text: t } : w)) });
  },

  setWordTiming: (id, start, end, key) => {
    const { words, duration, commit } = get();
    const i = words.findIndex((w) => w.id === id);
    if (i < 0) return;
    const lo = i > 0 ? words[i - 1].end : 0;
    const hi = i < words.length - 1 ? words[i + 1].start : duration;
    let s = Math.max(lo, Math.min(start, hi - MIN_WORD));
    let e = Math.min(hi, Math.max(end, s + MIN_WORD));
    if (e - s < MIN_WORD) { s = Math.max(lo, e - MIN_WORD); e = s + MIN_WORD; }
    const next = words.slice();
    next[i] = { ...words[i], start: r3(s), end: r3(e), confidence: 1 };
    commit({ words: next }, key);
  },

  nudgeWord: (id, dt) => {
    const w = get().words.find((x) => x.id === id);
    if (!w) return;
    const len = w.end - w.start;
    const { words, duration } = get();
    const i = words.indexOf(w);
    const lo = i > 0 ? words[i - 1].end : 0;
    const hi = i < words.length - 1 ? words[i + 1].start : duration;
    const s = Math.max(lo, Math.min(w.start + dt, hi - len));
    get().setWordTiming(id, s, s + len, `nudge:${id}`);
  },

  splitBefore: (id) => {
    const { breaks, words, commit } = get();
    if (breaks.includes(id) || words[0]?.id === id) return;
    commit({ breaks: [...breaks, id] });
  },

  mergeIntoPrevious: (id) => {
    const { breaks, words, commit } = get();
    // find the caption start at or before this word, then remove it
    const idx = words.findIndex((w) => w.id === id);
    const set_ = new Set(breaks);
    for (let i = idx; i > 0; i--) {
      if (set_.has(words[i].id)) {
        commit({ breaks: breaks.filter((b) => b !== words[i].id) });
        return;
      }
    }
  },

  deleteWord: (id) => {
    const { words, breaks, commit, selectedId } = get();
    const i = words.findIndex((w) => w.id === id);
    if (i < 0 || words.length <= 1) return;
    const nextWords = words.filter((w) => w.id !== id);
    let nextBreaks = breaks.filter((b) => b !== id);
    // keep a caption boundary if the deleted word started one
    if (breaks.includes(id) && words[i + 1] && !nextBreaks.includes(words[i + 1].id)) nextBreaks = [...nextBreaks, words[i + 1].id];
    commit({ words: nextWords, breaks: nextBreaks });
    if (selectedId === id) set({ selectedId: nextWords[Math.min(i, nextWords.length - 1)]?.id ?? null });
  },

  setStyle: (patch, key) => get().commit({ style: { ...get().style, ...patch } }, key),

  reflow: (patch) => {
    const style = { ...get().style, ...patch };
    get().commit({ style, breaks: autoBreaks(get().words, style) }, patch ? `reflow:${Object.keys(patch).join()}` : undefined);
  },
}));

const r3 = (n: number) => Math.round(n * 1000) / 1000;

// ---------- player bridge (one video element per editor) ----------
export const player = {
  video: null as HTMLVideoElement | null,
  seek(t: number) {
    const v = this.video;
    const d = useEditor.getState().duration;
    const clamped = Math.max(0, Math.min(d, t));
    if (v) v.currentTime = clamped;
    useEditor.getState().setTime(clamped);
  },
  toggle() {
    const v = this.video;
    if (!v) return;
    if (v.paused) void v.play(); else v.pause();
  },
  /** Play just one word/caption range, then stop. */
  playRange(a: number, b: number) {
    const v = this.video;
    if (!v) return;
    this.seek(a);
    void v.play();
    const stop = () => {
      if (v.currentTime >= b) { v.pause(); v.removeEventListener("timeupdate", stop); }
    };
    v.addEventListener("timeupdate", stop);
    v.addEventListener("pause", () => v.removeEventListener("timeupdate", stop), { once: true });
  },
};
