"use client";
import { AlertTriangle, Clock, Loader2, MoreHorizontal, Pencil, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, mediaUrl, relativeTime } from "@/lib/client/api";
import { formatClock } from "@/lib/captions";
import { LIMITS, type ProjectSummary } from "@/lib/types";
import { Logo } from "../brand/logo";
import { Button, Dialog, Menu, MenuItem } from "../ui/controls";
import { toast } from "../ui/toast";
import { UploadDropzone } from "./upload-dropzone";

export function Dashboard() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [renaming, setRenaming] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);

  const load = useCallback(async () => {
    try {
      setProjects(await api.list());
    } catch (e) {
      toast.error("Couldn't load projects", (e as Error).message);
      setProjects([]);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    api.list().then((p) => alive && setProjects(p)).catch((e) => {
      if (!alive) return;
      toast.error("Couldn't load projects", (e as Error).message);
      setProjects([]);
    });
    return () => { alive = false; };
  }, []);
  // keep "preparing"/"syncing" cards fresh
  useEffect(() => {
    if (!projects?.some((p) => p.job)) return;
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [projects, load]);

  const empty = projects !== null && projects.length === 0;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Logo />
          <span className="hidden items-center gap-1.5 rounded-full border border-line-2 px-2.5 py-1 text-[11.5px] text-fg-2 sm:flex">
            <span className="size-1.5 rounded-full bg-ok" /> Runs locally · no AI models
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-24">
        <section className={empty ? "pt-16 pb-10" : "pt-10 pb-8"}>
          <div className="max-w-2xl">
            <h1 className="font-display text-[34px] leading-[1.1] font-extrabold tracking-[-0.025em] text-fg sm:text-[42px]">
              Captions that land on <span className="text-accent">every word.</span>
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-fg-2">
              Upload a video and paste the narration script. Cueline syncs each word to the voiceover, so you can fine-tune and export in minutes.
            </p>
          </div>
          <div className="mt-8">
            <UploadDropzone />
          </div>
          {empty && <HowItWorks />}
        </section>

        {projects === null ? (
          <SkeletonGrid />
        ) : projects.length > 0 ? (
          <section>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold text-fg">Projects</h2>
              <span className="text-[12.5px] text-fg-3">{projects.length} {projects.length === 1 ? "project" : "projects"}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {projects.map((p) => (
                <ProjectCard key={p.id} p={p} onRename={() => setRenaming(p)} onDelete={() => setDeleting(p)} />
              ))}
            </div>
          </section>
        ) : null}
      </main>

      {renaming && <RenameDialog key={renaming.id} project={renaming} onClose={() => setRenaming(null)} onDone={load} />}
      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete project?"
        description={<>“{deleting?.name}” and its captions will be permanently deleted. This can’t be undone.</>}
        footer={<>
          <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="danger" onClick={async () => {
            const p = deleting!;
            setDeleting(null);
            try { await api.remove(p.id); toast.success("Project deleted"); void load(); }
            catch (e) { toast.error("Couldn't delete project", (e as Error).message); }
          }}>Delete</Button>
        </>}
      />
    </div>
  );
}

function ProjectCard({ p, onRename, onDelete }: { p: ProjectSummary; onRename: () => void; onDelete: () => void }) {
  const portrait = p.height > p.width;
  const [posterOk, setPosterOk] = useState(true);
  return (
    <div className="group relative">
      <Link href={`/projects/${p.id}`} className="focus-ring block rounded-[var(--radius-card)]">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface transition-[border,transform] group-hover:border-line-2">
          {p.status !== "preparing" && posterOk ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl(p.id, "poster", p.createdAt)} alt="" onError={() => setPosterOk(false)}
              className={portrait ? "h-full w-full object-cover" : "absolute inset-x-0 top-1/2 w-full -translate-y-1/2"} />
          ) : (
            <div className="absolute inset-0 animate-shimmer bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.04),transparent)] bg-[length:200%_100%]" />
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
          <span className="tabular absolute right-2.5 bottom-2.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-medium text-white">
            {formatClock(p.duration)}
          </span>
          <StatusPill p={p} />
        </div>
        <div className="mt-2.5 px-0.5">
          <p className="truncate pr-8 text-[13.5px] font-medium text-fg">{p.name}</p>
          <p className="mt-0.5 text-[12px] text-fg-3">
            {p.wordCount ? `${p.wordCount} words · ` : ""}Edited {relativeTime(p.updatedAt)}
          </p>
        </div>
      </Link>
      <div className="absolute right-0 bottom-3.5">
        <Menu width={180} trigger={(open, toggle) => (
          <button onClick={toggle} aria-label="Project options"
            className={`focus-ring rounded-md p-1 text-fg-3 hover:bg-surface-3 hover:text-fg ${open ? "bg-surface-3 text-fg" : ""}`}>
            <MoreHorizontal className="size-4" />
          </button>
        )}>
          {(close) => (<>
            <MenuItem icon={<Pencil />} label="Rename" onClick={() => { close(); onRename(); }} />
            <MenuItem icon={<Trash2 />} label="Delete" danger onClick={() => { close(); onDelete(); }} />
          </>)}
        </Menu>
      </div>
    </div>
  );
}

function StatusPill({ p }: { p: ProjectSummary }) {
  const base = "absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium backdrop-blur";
  if (p.status === "preparing") return <span className={`${base} bg-black/60 text-white`}><Loader2 className="size-3 animate-spin" />Preparing {p.job ? `${p.job.progress}%` : ""}</span>;
  if (p.status === "aligning") return <span className={`${base} bg-black/60 text-white`}><Loader2 className="size-3 animate-spin" />Syncing</span>;
  if (p.status === "needs_script") return <span className={`${base} bg-black/60 text-fg-2`}><Clock className="size-3" />Needs script</span>;
  if (p.status === "error") return <span className={`${base} bg-err/80 text-white`}><AlertTriangle className="size-3" />Error</span>;
  return <span className={`${base} bg-black/60 text-white`}><Wand2 className="size-3 text-accent" />Captions ready</span>;
}

function RenameDialog({ project, onClose, onDone }: { project: ProjectSummary; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(project.name);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try { await api.patch(project.id, { name }); onDone(); onClose(); }
    catch (e) { toast.error("Couldn't rename", (e as Error).message); }
    finally { setSaving(false); }
  };
  return (
    <Dialog open onClose={onClose} title="Rename project" width={420}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={save}>Save</Button></>}>
      <input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()}
        className="focus-ring h-10 w-full rounded-lg border border-line-2 bg-bg px-3 text-[14px] text-fg" />
    </Dialog>
  );
}

function HowItWorks() {
  const steps = [
    { n: "1", t: "Upload your video", d: `Any talking video up to ${LIMITS.maxDurationSec} seconds. Vertical or horizontal.` },
    { n: "2", t: "Paste the script", d: "The exact narration. Line breaks become natural caption breaks." },
    { n: "3", t: "Sync, refine, export", d: "Every word is timed to the voice. Adjust anything, then export MP4 or subtitles." },
  ];
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-3">
      {steps.map((s) => (
        <div key={s.n} className="rounded-xl border border-line bg-surface/60 p-4">
          <span className="flex size-6 items-center justify-center rounded-md bg-accent-soft text-[12px] font-semibold text-accent">{s.n}</span>
          <p className="mt-3 text-[13.5px] font-medium text-fg">{s.t}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-fg-2">{s.d}</p>
        </div>
      ))}
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i}>
          <div className="aspect-[4/5] animate-shimmer rounded-[var(--radius-card)] border border-line bg-[linear-gradient(90deg,var(--color-surface),var(--color-surface-2),var(--color-surface))] bg-[length:200%_100%]" />
          <div className="mt-3 h-3 w-2/3 rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}
