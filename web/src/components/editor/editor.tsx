"use client";
import { AlertCircle, Check, ChevronDown, Download, FileCode2, FileJson, FileText, Film, Keyboard, Loader2, Redo2, RefreshCw, Subtitles, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { formatClock } from "@/lib/captions";
import type { Project } from "@/lib/types";
import { Button, IconButton, Menu, MenuItem, MenuLabel, MenuSeparator } from "../ui/controls";
import { toast } from "../ui/toast";
import { WorkspaceHeader } from "../workspace/workspace-header";
import { CaptionList } from "./caption-list";
import { ResyncDialog, ShortcutsDialog } from "./dialogs";
import { ExportVideoDialog } from "./export-dialog";
import { Player } from "./player";
import { player, useEditor } from "./store";
import { StylePanel } from "./style-panel";
import { Timeline } from "./timeline";
import { WordInspector } from "./word-inspector";

export function Editor({ initial: initialProp, live, onReload }: { initial: Project; live: Project; onReload: () => Promise<Project | null> }) {
  // The editor owns its state after mount; parent re-renders (polling) must not reset it.
  // A fresh alignment remounts the editor via its `key`.
  const [initial] = useState(() => {
    useEditor.getState().init(initialProp); // idempotent: safe if React runs it twice
    return initialProp;
  });
  const [panel, setPanel] = useState<"Preview" | "Captions" | "Style">("Preview");
  const [resyncOpen, setResyncOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);

  const { flush, markClean } = useAutosave(initial.id);
  useShortcuts(() => setKeysOpen(true));

  const resyncing = live.status === "aligning";

  // Surface a failed re-sync (the previous captions are kept).
  useEffect(() => {
    if (live.status !== "ready" || !live.error) return;
    toast.error("Re-sync failed. Your previous captions were kept.", live.error);
    void api.patch(initial.id, { dismissError: true }).then(onReload).catch(() => undefined);
  }, [live.status, live.error, initial.id, onReload]);

  return (
    <div className="studio-editor flex h-dvh flex-col overflow-hidden">
      <TopBar
        project={initial}
        onResync={() => setResyncOpen(true)}
        onExportVideo={() => setExportOpen(true)}
        onShortcuts={() => setKeysOpen(true)}
        flush={flush}
      />
      <nav aria-label="Studio panels" className="flex shrink-0 gap-1 px-2 pt-2 lg:hidden">
        {(["Preview", "Captions", "Style"] as const).map(name => (
          <button key={name} aria-pressed={panel === name} onClick={() => setPanel(name)}
            className="studio-tab focus-ring flex-1 rounded-lg px-3 py-2 text-sm font-medium">{name}</button>
        ))}
      </nav>
      <div className="studio-panels" data-panel={panel}>
        <aside className="studio-pane studio-captions"><CaptionList width={initial.media.width} height={initial.media.height} /></aside>
        <main className="studio-pane studio-stage studio-preview">
          <div className="hidden shrink-0 items-center justify-between border-b border-line bg-surface px-4 py-3 lg:flex">
            <h2 className="text-[13px] font-semibold">Preview</h2>
            <span className="tabular font-mono text-[11px] text-fg-2">{initial.media.width} × {initial.media.height}</span>
          </div>
          <Player media={initial.media} />
        </main>
        <aside className="studio-pane studio-style"><StylePanel ratio={initial.media.width / initial.media.height} /></aside>
      </div>
      <WordInspector />
      <Timeline />

      {resyncing && (
        <div className="fixed inset-0 z-[70] flex animate-fade-in items-center justify-center bg-black/60 backdrop-blur-[2px]">
          <div className="w-80 rounded-2xl border border-line-2 bg-surface p-6 text-center shadow-[var(--shadow-pop)]">
            <Loader2 className="mx-auto size-6 animate-spin text-accent" />
            <p className="mt-3 text-[14px] font-semibold">Re-syncing captions</p>
            <p className="mt-1 text-[12.5px] text-fg-2">{live.job?.stage ?? "Starting"} · {live.job?.progress ?? 0}%</p>
          </div>
        </div>
      )}

      {resyncOpen && <ResyncDialog open onClose={() => setResyncOpen(false)} projectId={initial.id} script={live.script}
        duration={initial.media.duration} beforeStart={flush} onStarted={() => { markClean(); void onReload(); }} />}
      {exportOpen && <ExportVideoDialog open onClose={() => setExportOpen(false)} project={live} flush={flush} />}
      <ShortcutsDialog open={keysOpen} onClose={() => setKeysOpen(false)} />
    </div>
  );
}

// ---------------------------------------------------------------- top bar
function TopBar({ project, onResync, onExportVideo, onShortcuts, flush }: {
  project: Project; onResync: () => void; onExportVideo: () => void; onShortcuts: () => void; flush: () => Promise<boolean>;
}) {
  const name = useEditor((s) => s.name);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);

  const download = async (format: string) => {
    if (!(await flush())) return toast.error("Couldn't save your latest changes", "Please try again.");
    const a = document.createElement("a");
    a.href = `/api/projects/${project.id}/export/${format}`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <WorkspaceHeader
      title={<NameField id={project.id} name={name} />}
      subtitle={<span className="flex items-center gap-2">{formatClock(project.media.duration)} · {project.media.width}×{project.media.height} <SaveIndicator /></span>}
      right={
        <div className="studio-actions flex items-center gap-1">
          <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => useEditor.getState().undo()}><Undo2 /></IconButton>
          <IconButton label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => useEditor.getState().redo()}><Redo2 /></IconButton>
          <IconButton label="Keyboard shortcuts (?)" onClick={onShortcuts}><Keyboard /></IconButton>
          <div className="mx-1.5 h-5 w-px bg-line-2" />
          <Button variant="ghost" size="sm" onClick={onResync} icon={<RefreshCw className="size-3.5" />}>Script</Button>
          <Menu width={268} trigger={(open, toggle) => (
            <Button variant="primary" size="sm" onClick={toggle} className="ml-1" icon={<Download className="size-3.5" />}>
              Export <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </Button>
          )}>
            {(close) => (<>
              <MenuLabel>Video</MenuLabel>
              <MenuItem icon={<Film />} label="MP4 with captions" hint="H.264" onClick={() => { close(); onExportVideo(); }} />
              <MenuSeparator />
              <MenuLabel>Caption files</MenuLabel>
              <MenuItem icon={<Subtitles />} label="SubRip" hint=".srt" onClick={() => { close(); void download("srt"); }} />
              <MenuItem icon={<FileCode2 />} label="WebVTT (word timing)" hint=".vtt" onClick={() => { close(); void download("vtt"); }} />
              <MenuItem icon={<FileJson />} label="JSON (every word)" hint=".json" onClick={() => { close(); void download("json"); }} />
              <MenuItem icon={<FileText />} label="Plain text" hint=".txt" onClick={() => { close(); void download("txt"); }} />
            </>)}
          </Menu>
        </div>
      }
    />
  );
}

function NameField({ id, name }: { id: string; name: string }) {
  const [v, setV] = useState(name); // only this field changes the name
  const save = async () => {
    const t = v.trim();
    if (!t || t === name) return setV(name);
    useEditor.getState().setName(t);
    try { await api.patch(id, { name: t }); } catch { toast.error("Couldn't rename project"); }
  };
  return (
    <input value={v} onChange={(e) => setV(e.target.value)} onBlur={save} maxLength={80} aria-label="Project name"
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setV(name); (e.target as HTMLInputElement).blur(); } }}
      className="-ml-1 w-full max-w-[360px] truncate rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[13.5px] font-medium text-fg outline-none hover:border-line-2 focus:border-accent/70 focus:bg-bg" />
  );
}

function SaveIndicator() {
  const s = useEditor((st) => st.saveState);
  if (s === "saving" || s === "dirty") return <span className="flex items-center gap-1 text-fg-3"><Loader2 className="size-3 animate-spin" />Saving</span>;
  if (s === "error") return <span className="flex items-center gap-1 text-err"><AlertCircle className="size-3" />Not saved, retrying</span>;
  return <span className="flex items-center gap-1 text-fg-3"><Check className="size-3" />Saved</span>;
}

// ---------------------------------------------------------------- autosave
function useAutosave(id: string) {
  const inflight = useRef<Promise<boolean> | null>(null);
  const savedRev = useRef(0);

  const save = useCallback(async (): Promise<boolean> => {
    const st = useEditor.getState();
    if (st.revision === savedRev.current) return true;
    const rev = st.revision;
    st.setSaveState("saving");
    try {
      await api.patch(id, { words: st.words, breaks: st.breaks, style: st.style });
      savedRev.current = rev;
      if (useEditor.getState().revision === rev) useEditor.getState().setSaveState("saved");
      return true;
    } catch {
      useEditor.getState().setSaveState("error");
      return false;
    }
  }, [id]);

  const flush = useCallback(async () => {
    if (inflight.current) await inflight.current;
    inflight.current = save();
    const ok = await inflight.current;
    inflight.current = null;
    return ok;
  }, [save]);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const unsub = useEditor.subscribe((s, prev) => {
      if (s.revision === prev.revision) return;
      if (t) clearTimeout(t);
      t = setTimeout(() => void flush(), 700);
    });
    // retry failed saves
    const retry = setInterval(() => { if (useEditor.getState().saveState === "error") void flush(); }, 5000);
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (useEditor.getState().saveState !== "saved") { e.preventDefault(); void flush(); }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      unsub();
      clearInterval(retry);
      if (t) clearTimeout(t);
      window.removeEventListener("beforeunload", beforeUnload);
      void flush();
    };
  }, [flush]);

  /** Forget pending changes (used when a re-sync replaces all timings). */
  const markClean = useCallback(() => {
    savedRev.current = useEditor.getState().revision;
    useEditor.getState().setSaveState("saved");
  }, []);

  return { flush, markClean };
}

// ---------------------------------------------------------------- shortcuts
function useShortcuts(openHelp: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [contenteditable=true], [role=dialog]")) return;
      const st = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      const sel = st.selectedId;
      const idx = sel ? st.words.findIndex((w) => w.id === sel) : -1;

      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); st.redo(); return; }
      if (mod) return;

      switch (e.key) {
        case " ": e.preventDefault(); player.toggle(); break;
        case "ArrowRight":
        case "ArrowLeft": {
          e.preventDefault();
          let i = idx;
          if (i < 0) {
            const t = st.time;
            i = st.words.findIndex((w) => w.end > t);
            if (i < 0) i = st.words.length - 1;
          } else i += e.key === "ArrowRight" ? 1 : -1;
          const w = st.words[Math.max(0, Math.min(st.words.length - 1, i))];
          if (w) { st.select(w.id); player.seek(w.start); }
          break;
        }
        case ",": case "<": if (sel) { e.preventDefault(); st.nudgeWord(sel, e.shiftKey ? -0.1 : -0.02); } break;
        case ".": case ">": if (sel) { e.preventDefault(); st.nudgeWord(sel, e.shiftKey ? 0.1 : 0.02); } break;
        case "s": case "S": if (sel) st.splitBefore(sel); break;
        case "m": case "M": if (sel) st.mergeIntoPrevious(sel); break;
        case "p": case "P": { const w = st.words[idx]; if (w) player.playRange(w.start, w.end); break; }
        case "Enter": if (sel) { e.preventDefault(); st.setEditing(sel); } break;
        case "Delete": case "Backspace": if (sel) { e.preventDefault(); st.deleteWord(sel); } break;
        case "Escape": st.select(null); break;
        case "?": openHelp(); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openHelp]);
}
