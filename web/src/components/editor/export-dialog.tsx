"use client";
import { CheckCircle2, Download, Film, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, formatBytes } from "@/lib/client/api";
import type { Project } from "@/lib/types";
import { Button, Dialog, ProgressBar, Segmented } from "../ui/controls";
import { toast } from "../ui/toast";

/** MP4 export with burned-in captions: choose quality → progress → download. */
export function ExportVideoDialog({ open, onClose, project, flush }: {
  open: boolean; onClose: () => void; project: Project; flush: () => Promise<boolean>;
}) {
  const [quality, setQuality] = useState<"1080p" | "original">("1080p");
  const [live, setLive] = useState<Project>(project); // mounted fresh each time it opens
  const [starting, setStarting] = useState(false);
  const job = live.renderJob;
  const running = !!job && !job.error;

  // Refresh once on open (an export may have finished while this was closed).
  useEffect(() => {
    let alive = true;
    api.get(project.id).then((p) => alive && setLive(p)).catch(() => undefined);
    return () => { alive = false; };
  }, [project.id]);

  useEffect(() => {
    if (!open || !running) return;
    const t = setInterval(async () => {
      try { setLive(await api.get(project.id)); } catch { /* keep polling */ }
    }, 700);
    return () => clearInterval(t);
  }, [open, running, project.id]);

  const start = async () => {
    setStarting(true);
    try {
      if (!(await flush())) throw new Error("Your latest changes couldn't be saved.");
      setLive(await api.render(project.id, quality));
    } catch (e) {
      toast.error("Export failed to start", (e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const longSide = Math.max(project.media.width, project.media.height);
  const shortSide = Math.min(project.media.width, project.media.height);
  const done = !running && live.render && !job;

  return (
    <Dialog open={open} onClose={onClose} width={460}
      title="Export video"
      description="Renders an MP4 with your captions burned in, exactly as shown in the preview."
      footer={done ? (<>
        <Button variant="ghost" onClick={() => setLive({ ...live, render: null })}>Export again</Button>
        <a href={`/api/projects/${project.id}/render`} download><Button variant="primary" icon={<Download className="size-4" />}>Download MP4</Button></a>
      </>) : (<>
        <Button variant="ghost" onClick={onClose}>{running ? "Hide" : "Cancel"}</Button>
        <Button variant="primary" onClick={start} loading={starting} disabled={running} icon={<Film className="size-4" />}>{running ? "Exporting…" : "Export MP4"}</Button>
      </>)}>
      {done ? (
        <div className="flex items-center gap-3 rounded-xl border border-ok/25 bg-ok/[0.07] p-3.5">
          <CheckCircle2 className="size-5 shrink-0 text-ok" />
          <div className="text-[13px]">
            <p className="font-medium text-fg">Your video is ready</p>
            <p className="text-fg-2">{formatBytes(live.render!.size)} · MP4 (H.264)</p>
          </div>
        </div>
      ) : running ? (
        <div>
          <div className="flex items-center justify-between text-[13px]">
            <span className="flex items-center gap-2 text-fg"><Loader2 className="size-4 animate-spin text-accent" />{job!.stage}</span>
            <span className="tabular text-fg-2">{job!.progress}%</span>
          </div>
          <ProgressBar value={job!.progress} className="mt-3" />
          <p className="mt-3 text-[12px] text-fg-3">You can keep editing. Changes made now won’t be in this export.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <span className="block text-[12.5px] text-fg-2">Resolution</span>
          <Segmented value={quality} onChange={setQuality} options={[
            { value: "1080p", label: shortSide > 1080 ? "1080p (faster)" : `${shortSide}p` },
            { value: "original", label: `Original ${project.media.width}×${project.media.height}`, title: `${longSide}px` },
          ]} />
          {job?.error && <p role="alert" className="rounded-lg border border-err/30 bg-err/10 px-3 py-2 text-[12.5px] text-err">{job.error}</p>}
        </div>
      )}
    </Dialog>
  );
}
