"use client";
import { AlertTriangle, CheckCircle2, FileText, Film, Info, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, mediaUrl } from "@/lib/client/api";
import { formatClock } from "@/lib/captions";
import { LIMITS, type Project } from "@/lib/types";
import { Button, Kbd } from "../ui/controls";
import { toast } from "../ui/toast";
import { ScriptGenerator } from "./script-generator";
import { Stepper, WorkspaceHeader } from "./workspace-header";

export function countWords(s: string) {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

/** How plausible is this script for this video length? (typical speech: 110–220 wpm) */
export function scriptFit(words: number, duration: number) {
  if (!words) return null;
  const wpm = (words / Math.max(1, duration)) * 60;
  if (wpm < 60) return { tone: "warn" as const, text: `Short for a ${Math.round(duration)}s video. Make sure the whole narration is included.` };
  if (wpm > 260) return { tone: "warn" as const, text: `Long for a ${Math.round(duration)}s video. Check that it only contains what is spoken.` };
  return { tone: "ok" as const, text: `About ${Math.round(wpm)} words per minute. Looks right for this video.` };
}

export function ScriptView({ project, onStarted }: { project: Project; onStarted: (p: Project) => void }) {
  const [script, setScript] = useState(project.script);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const words = countWords(script);
  const fit = scriptFit(words, project.media.duration);
  const preparing = project.status === "preparing";
  const portrait = project.media.height > project.media.width;

  useEffect(() => { area.current?.focus(); }, []);

  // Save drafts so nothing is lost on refresh.
  useEffect(() => {
    if (script === project.script) return;
    const t = setTimeout(() => void api.patch(project.id, { script }).catch(() => undefined), 800);
    return () => clearTimeout(t);
  }, [script, project.id, project.script]);

  const sync = async () => {
    if (!words || busy || preparing) return;
    setBusy(true);
    try {
      onStarted(await api.align(project.id, script));
    } catch (e) {
      toast.error("Couldn't start syncing", (e as Error).message);
      setBusy(false);
    }
  };

  const loadFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200_000) return toast.error("That file is too large for a script.");
    setScript((await f.text()).replace(/\r\n/g, "\n"));
  };

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <WorkspaceHeader title={project.name} subtitle={`${formatClock(project.media.duration)} · ${project.media.width}×${project.media.height}`} right={<Stepper step={2} />} />
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_minmax(460px,560px)]">
        <section className="studio-stage flex min-h-40 items-center justify-center rounded-2xl border border-line p-4 lg:min-h-0">
          {preparing ? <div role="status" className="text-center">
            <Film className="mx-auto mb-3 size-6 text-accent" />
            <p className="text-sm font-semibold">{project.job?.stage ?? "Preparing preview"}</p>
            <p className="mt-2 text-xs text-fg-2">You can add your script now.</p>
          </div> : <video
            src={mediaUrl(project.id, "preview")}
            poster={mediaUrl(project.id, "poster")}
            controls
            playsInline
            className={`rounded-xl border border-line bg-black shadow-2xl ${portrait ? "max-h-[28dvh] lg:max-h-full" : "max-h-[28dvh] w-full max-w-3xl lg:max-h-full"}`}
          />}
        </section>

        <section className="flex min-h-0 flex-col rounded-2xl border border-line bg-surface">
          <div className="border-b border-line px-6 py-5">
            <h1 className="text-[17px] font-semibold">Narration script</h1>
            <p className="mt-1 text-[13px] leading-relaxed text-fg-2">
              Use the exact words spoken in the video. Cueline keeps your spelling, punctuation and line breaks.
            </p>
            <ScriptGenerator id={project.id} disabled={busy || preparing} apply={setScript} />
          </div>

          {project.error && (
            <div role="alert" className="mx-6 mt-4 flex gap-2.5 rounded-lg border border-err/30 bg-err/10 px-3 py-2.5 text-[12.5px] text-err">
              <AlertTriangle className="mt-px size-4 shrink-0" />
              <span>{project.error}</span>
            </div>
          )}

          <div className="flex min-h-0 flex-1 flex-col px-6 pt-4">
            <textarea
              ref={area}
              value={script}
              maxLength={LIMITS.maxScriptChars}
              onChange={(e) => setScript(e.target.value)}
              onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void sync(); }}
              placeholder="Paste the words spoken in your video…"
              spellCheck
              className="focus-ring min-h-[220px] flex-1 resize-none rounded-xl border border-line-2 bg-bg p-4 text-[14.5px] leading-[1.7] text-fg placeholder:text-fg-3/70"
            />
            <div className="mt-2.5 flex items-center justify-between text-[12px]">
              <span className="tabular text-fg-3">{words} words · {script.length.toLocaleString()} / {LIMITS.maxScriptChars.toLocaleString()} characters</span>
              <button onClick={() => file.current?.click()} className="focus-ring flex items-center gap-1.5 rounded-md px-1.5 py-1 text-fg-2 hover:bg-surface-3 hover:text-fg">
                <FileText className="size-3.5" /> Import .txt
              </button>
              <input ref={file} type="file" accept=".txt,.md,text/plain" className="hidden" onChange={(e) => { void loadFile(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
            {fit && (
              <p className={`mt-3 flex items-start gap-2 text-[12.5px] ${fit.tone === "ok" ? "text-ok" : "text-warn"}`}>
                {fit.tone === "ok" ? <CheckCircle2 className="mt-px size-4 shrink-0" /> : <Info className="mt-px size-4 shrink-0" />}
                {fit.text}
              </p>
            )}
          </div>

          <div className="mt-4 border-t border-line px-6 py-4">
            <ul className="mb-4 space-y-1.5 text-[12.5px] text-fg-2">
              <li>• Each new line starts a new caption.</li>
              <li>• Write names the way you want them shown (e.g. “n8n”, “GPT‑5”, “98%”).</li>
              <li>• Leave out anything not spoken, like scene notes.</li>
            </ul>
            <div className="flex items-center justify-between">
              <span className="hidden items-center gap-1.5 text-[12px] text-fg-3 sm:flex"><Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> to sync</span>
              <Button variant="primary" size="lg" onClick={sync} loading={busy} disabled={!words || preparing} icon={<Sparkles className="size-4" />}>
                {preparing ? "Preparing preview…" : "Sync captions"}
              </Button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
