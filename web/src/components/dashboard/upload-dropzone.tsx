"use client";
import { FileVideo, UploadCloud, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { formatBytes, readVideoMeta, uploadVideo } from "@/lib/client/api";
import { LIMITS } from "@/lib/types";
import { Button, ProgressBar } from "../ui/controls";
import { cn } from "../ui/cn";

type State =
  | { kind: "idle" }
  | { kind: "checking"; file: File }
  | { kind: "uploading"; file: File; loaded: number; total: number; startedAt: number; connecting: boolean; speed: number; abort: () => void }
  | { kind: "error"; message: string };

export function UploadDropzone({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const attempt = useRef(0);
  const [drag, setDrag] = useState(false);
  const [state, setState] = useState<State>({ kind: "idle" });

  const start = useCallback(async (file: File) => {
    const current = ++attempt.current;
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!LIMITS.acceptedExtensions.includes(ext)) {
      setState({ kind: "error", message: `“${file.name}” isn't a supported video. Use MP4, MOV, M4V, WebM or MKV.` });
      return;
    }
    if (file.size > LIMITS.maxUploadBytes) {
      setState({ kind: "error", message: "That file is larger than 2 GB." });
      return;
    }
    setState({ kind: "checking", file });
    const meta = await readVideoMeta(file);
    if (attempt.current !== current) return;
    if (meta && meta.duration > LIMITS.maxDurationSec + 0.5) {
      setState({ kind: "error", message: `This video is ${Math.round(meta.duration)} seconds long. Cueline supports videos up to ${LIMITS.maxDurationSec} seconds.` });
      return;
    }
    const up = uploadVideo(file, (loaded, total) =>
      setState((s) => {
        if (s.kind !== "uploading") return s;
        const elapsed = (Date.now() - s.startedAt) / 1000;
        return { ...s, loaded, total, speed: elapsed > 0.5 ? loaded / elapsed : 0 };
      }), () => setState(s => s.kind === "uploading" ? { ...s, connecting: false, startedAt: Date.now() } : s));
    setState({ kind: "uploading", file, loaded: 0, total: file.size, connecting: true, startedAt: Date.now(), speed: 0, abort: up.abort });
    try {
      const project = await up.promise;
      if (attempt.current !== current) return;
      router.push(`/projects/${project.id}`);
    } catch (e) {
      if (attempt.current !== current) return;
      setState({ kind: "error", message: (e as Error).message });
    }
  }, [router]);

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void start(f);
  };

  const busy = state.kind === "checking" || state.kind === "uploading";

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); if (!busy) setDrag(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) onFiles(e.dataTransfer.files); }}
      className={cn(
        "studio-drop relative overflow-hidden rounded-2xl border border-dashed transition-colors",
        compact ? "p-6" : "px-5 py-8 sm:px-8 sm:py-10",
        drag ? "border-accent bg-accent-soft" : "border-line-2 bg-surface hover:border-[#41414b]",
      )}
    >
      <input ref={input} type="file" accept={LIMITS.acceptedExtensions.join(",") + ",video/*"} className="hidden"
        onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />

      {state.kind === "uploading" || state.kind === "checking" ? (
        <UploadProgress state={state} onCancel={() => { attempt.current++; if (state.kind === "uploading") state.abort(); setState({ kind: "idle" }); }} />
      ) : (
        <div className="flex flex-col items-center text-center">
          <div className={cn("flex size-12 items-center justify-center rounded-xl border transition-colors",
            drag ? "border-accent/50 bg-accent text-white" : "border-line-2 bg-surface-2 text-fg-2")}>
            <UploadCloud className="size-6" />
          </div>
          <p className="mt-4 text-[19px] font-semibold text-fg">{drag ? "Drop to upload" : "Drop your video here"}</p>
          <p className="mt-1 text-[13px] text-fg-2">Up to {LIMITS.maxDurationSec} seconds · include a voiceover</p>
          <Button variant="primary" className="mt-5" onClick={() => input.current?.click()} icon={<FileVideo className="size-4" />}>
            Choose video
          </Button>
          {state.kind === "error" && (
            <p role="alert" className="mt-4 max-w-md rounded-lg border border-err/30 bg-err/10 px-3 py-2 text-[12.5px] text-err">{state.message}</p>
          )}
        </div>
      )}
    </div>
  );
}

function UploadProgress({ state, onCancel }: { state: Extract<State, { kind: "uploading" | "checking" }>; onCancel: () => void }) {
  const pct = state.kind === "uploading" ? (state.loaded / Math.max(1, state.total)) * 100 : 0;
  const speed = state.kind === "uploading" ? state.speed : 0;
  const eta = speed > 0 && state.kind === "uploading" ? (state.total - state.loaded) / speed : 0;
  const finishing = state.kind === "uploading" && pct >= 99.9;
  return (
    <div className="mx-auto flex max-w-lg items-center gap-4">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line-2 bg-surface-2 text-accent">
        <FileVideo className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate text-[13.5px] font-medium text-fg">{state.file.name}</p>
          <p className="tabular shrink-0 text-[12px] text-fg-2">{state.kind === "checking" ? "Checking…" : state.connecting ? "Connecting…" : finishing ? "Validating…" : `${Math.floor(pct)}%`}</p>
        </div>
        <ProgressBar value={state.kind === "checking" ? 2 : pct} className="mt-2" />
        <p className="tabular mt-1.5 text-[12px] text-fg-3">
          {formatBytes(state.file.size)}
          {state.kind === "uploading" && !finishing && speed > 0 && ` · ${formatBytes(speed)}/s · ${Math.ceil(eta)}s left`}
          {state.kind === "uploading" && state.connecting && " · Connecting to the media worker"}
          {finishing && " · Checking duration and audio"}
        </p>
      </div>
      <button onClick={onCancel} className="focus-ring rounded-lg p-1.5 text-fg-3 hover:bg-surface-3 hover:text-fg" aria-label="Cancel upload">
        <X className="size-4" />
      </button>
    </div>
  );
}
