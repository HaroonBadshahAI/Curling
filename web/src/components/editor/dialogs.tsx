"use client";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { LIMITS } from "@/lib/types";
import { Button, Dialog, Kbd } from "../ui/controls";
import { toast } from "../ui/toast";
import { countWords, scriptFit } from "../workspace/script-view";

export function ResyncDialog({ open, onClose, projectId, script, duration, beforeStart, onStarted }: {
  open: boolean; onClose: () => void; projectId: string; script: string; duration: number;
  beforeStart: () => Promise<boolean>; onStarted: () => void;
}) {
  const [text, setText] = useState(script); // mounted fresh each time it opens
  const [busy, setBusy] = useState(false);
  const words = countWords(text);
  const fit = scriptFit(words, duration);

  const go = async () => {
    setBusy(true);
    try {
      await beforeStart(); // persist pending edits so nothing races the new alignment
      await api.align(projectId, text);
      onClose();
      onStarted();
    } catch (e) {
      toast.error("Couldn't start syncing", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} width={620}
      title="Edit script & re-sync"
      description="Fix the narration text, then sync again. Re-syncing replaces current word timings and manual caption edits."
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={go} loading={busy} disabled={!words} icon={<RefreshCw className="size-4" />}>Re-sync captions</Button>
      </>}>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.maxScriptChars} spellCheck
        className="focus-ring h-72 w-full resize-none rounded-xl border border-line-2 bg-bg p-4 text-[14px] leading-[1.7] text-fg" />
      <div className="mt-2 flex justify-between text-[12px]">
        <span className="tabular text-fg-3">{words} words</span>
        {fit && <span className={fit.tone === "ok" ? "text-ok" : "text-warn"}>{fit.text}</span>}
      </div>
    </Dialog>
  );
}

const SHORTCUTS: [string[], string][] = [
  [["Space"], "Play / pause"],
  [["←", "→"], "Previous / next word"],
  [[",", "."], "Move selected word −/+ 20 ms (hold Shift for 100 ms)"],
  [["S"], "Start a new caption at the selected word"],
  [["M"], "Join the selected word’s caption with the previous one"],
  [["Enter"], "Edit selected word’s text"],
  [["Delete"], "Remove selected word"],
  [["P"], "Play selected word"],
  [["Ctrl", "Z"], "Undo"],
  [["Ctrl", "Shift", "Z"], "Redo"],
  [["Ctrl", "Scroll"], "Zoom the timeline"],
  [["Esc"], "Clear selection"],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} width={480} title="Keyboard shortcuts" footer={<Button onClick={onClose}>Done</Button>}>
      <ul className="divide-y divide-line">
        {SHORTCUTS.map(([keys, desc]) => (
          <li key={desc} className="flex items-center justify-between gap-4 py-2 text-[13px]">
            <span className="text-fg-2">{desc}</span>
            <span className="flex shrink-0 gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
