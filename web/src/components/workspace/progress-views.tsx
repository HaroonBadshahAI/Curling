"use client";
import { Check, Loader2 } from "lucide-react";
import { formatClock } from "@/lib/captions";
import { formatBytes } from "@/lib/client/api";
import type { Project } from "@/lib/types";
import { ProgressBar } from "../ui/controls";
import { Stepper, WorkspaceHeader } from "./workspace-header";

interface Stage { label: string; from: number }

function StageList({ stages, progress }: { stages: Stage[]; progress: number }) {
  return (
    <ul className="mt-6 space-y-2.5">
      {stages.map((s, i) => {
        const next = stages[i + 1]?.from ?? 101;
        const state = progress >= next ? "done" : progress >= s.from ? "active" : "todo";
        return (
          <li key={s.label} className="flex items-center gap-3 text-[13px]">
            <span className={`flex size-5 items-center justify-center rounded-full ${
              state === "done" ? "bg-accent/15 text-accent" : state === "active" ? "text-accent" : "text-fg-3"}`}>
              {state === "done" ? <Check className="size-3.5" /> : state === "active" ? <Loader2 className="size-3.5 animate-spin" /> : <span className="size-1.5 rounded-full bg-line-2" />}
            </span>
            <span className={state === "todo" ? "text-fg-3" : "text-fg"}>{s.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Shell({ project, step, children }: { project: Project; step: 1 | 2 | 3; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <WorkspaceHeader title={project.name} subtitle={`${formatClock(project.media.duration)} · ${project.media.width}×${project.media.height}`} right={<Stepper step={step} />} />
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md animate-pop-in rounded-2xl border border-line bg-surface p-7">{children}</div>
      </main>
    </div>
  );
}

export function PreparingView({ project }: { project: Project }) {
  const progress = project.job?.progress ?? 0;
  return (
    <Shell project={project} step={1}>
      <p className="text-[12px] font-medium tracking-wide text-accent uppercase">Uploaded</p>
      <h1 className="mt-1.5 text-[19px] font-semibold">Getting your video ready</h1>
      <p className="mt-1.5 text-[13px] text-fg-2">{project.media.originalName} · {formatBytes(project.media.size)}</p>
      <ProgressBar value={progress} className="mt-6" />
      <StageList progress={progress} stages={[
        { label: "Creating a fast preview", from: 0 },
        { label: "Generating thumbnail", from: 88 },
        { label: "Reading the audio waveform", from: 93 },
      ]} />
    </Shell>
  );
}

export function SyncingView({ project }: { project: Project }) {
  const progress = project.job?.progress ?? 0;
  const words = project.script.trim().split(/\s+/).filter(Boolean).length;
  return (
    <Shell project={project} step={3}>
      <p className="text-[12px] font-medium tracking-wide text-accent uppercase">Syncing {words} words</p>
      <h1 className="mt-1.5 text-[19px] font-semibold">Matching your script to the voice</h1>
      <p className="mt-1.5 text-[13px] text-fg-2">This usually takes a few seconds.</p>
      <ProgressBar value={progress} className="mt-6" />
      <StageList progress={progress} stages={[
        { label: "Reading the voiceover", from: 0 },
        { label: "Building a reference from your script", from: 20 },
        { label: "Analyzing speech sounds", from: 45 },
        { label: "Aligning every word", from: 65 },
        { label: "Snapping to pauses", from: 85 },
      ]} />
    </Shell>
  );
}
