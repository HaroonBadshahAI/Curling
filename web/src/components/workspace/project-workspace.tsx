"use client";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { Project } from "@/lib/types";
import { Editor } from "../editor/editor";
import { Button } from "../ui/controls";
import { PreparingView, SyncingView } from "./progress-views";
import { ScriptView } from "./script-view";

/** Loads a project and shows the right step for its status. */
export function ProjectWorkspace({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const p = await api.get(id);
      setProject(p);
      setError(null);
      return p;
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "This project doesn't exist or was deleted." : (e as Error).message);
      return null;
    }
  }, [id]);

  useEffect(() => {
    let alive = true;
    api.get(id).then((p) => alive && setProject(p)).catch((e) => {
      if (alive) setError(e instanceof ApiError && e.status === 404 ? "This project doesn't exist or was deleted." : (e as Error).message);
    });
    return () => { alive = false; };
  }, [id]);

  // Poll while a background job runs.
  const busy = project?.status === "preparing" || project?.status === "aligning";
  useEffect(() => {
    if (!busy) return;
    const tick = async () => {
      await load();
      timer.current = setTimeout(tick, 600);
    };
    timer.current = setTimeout(tick, 600);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [busy, load]);

  if (error) return <FullMessage title="Project unavailable" body={error} />;
  if (!project) return <div className="flex h-screen items-center justify-center"><div className="size-6 animate-spin rounded-full border-2 border-line-2 border-t-accent" /></div>;

  if (project.status === "preparing") return <PreparingView project={project} />;
  if (project.status === "error") return <FullMessage title="This video couldn't be prepared" body={project.error ?? "Unknown error."} />;
  // First sync shows the full progress screen; a re-sync keeps the editor open with an overlay.
  if (project.status === "aligning" && !project.words.length) return <SyncingView project={project} />;
  if (project.status === "needs_script" || (!project.words.length && project.status !== "aligning")) {
    return <ScriptView project={project} onStarted={setProject} />;
  }
  return <Editor key={project.alignment?.alignedAt ?? 0} initial={project} live={project} onReload={load} />;
}

function FullMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-err/30 bg-err/10 text-err">
          <AlertTriangle className="size-5" />
        </div>
        <h1 className="mt-4 text-[18px] font-semibold">{title}</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-fg-2">{body}</p>
        <Link href="/"><Button className="mt-6" icon={<ArrowLeft className="size-4" />}>Back to projects</Button></Link>
      </div>
    </div>
  );
}
