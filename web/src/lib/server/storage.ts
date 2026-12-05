import { promises as fs } from "node:fs";
import path from "node:path";
import { workspace } from "./worker";
import { CONFIG } from "./config";
import type { Project, ProjectSummary } from "../types";

const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;

export class NotFoundError extends Error {}

export function projectDir(id: string): string {
  if (!ID_RE.test(id)) throw new NotFoundError("Invalid project id");
  return path.join(CONFIG.dataDir, workspace.getStore() ?? "", "projects", id);
}

export const projectFile = (id: string, name: string) => {
  const safe = path.basename(name);
  return path.join(projectDir(id), safe);
};

// Per-project serialized read-modify-write so background jobs and editor
// saves never overwrite each other.
const g = globalThis as unknown as { __cuelineLocks?: Map<string, Promise<unknown>> };
const locks = (g.__cuelineLocks ??= new Map());

async function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(id) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(id, next.catch(() => undefined));
  return next;
}

async function readRaw(id: string): Promise<Project> {
  try {
    const txt = await fs.readFile(path.join(projectDir(id), "project.json"), "utf8");
    return JSON.parse(txt) as Project;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new NotFoundError("Project not found");
    throw e;
  }
}

async function writeRaw(p: Project): Promise<void> {
  const dir = projectDir(p.id);
  const tmp = path.join(dir, `project.json.${process.pid}.${Date.now()}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(p));
  await fs.rename(tmp, path.join(dir, "project.json"));
}

export async function getProject(id: string): Promise<Project> {
  return withLock(id, () => readRaw(id));
}

export async function createProject(p: Project): Promise<void> {
  await fs.mkdir(projectDir(p.id), { recursive: true });
  await withLock(p.id, () => writeRaw(p));
}

export async function updateProject(id: string, fn: (p: Project) => Project | void): Promise<Project> {
  return withLock(id, async () => {
    const cur = await readRaw(id);
    const next = (fn(cur) ?? cur) as Project;
    next.updatedAt = Date.now();
    await writeRaw(next);
    return next;
  });
}

export async function deleteProject(id: string): Promise<void> {
  const dir = projectDir(id);
  await withLock(id, () => fs.rm(dir, { recursive: true, force: true }));
  locks.delete(id);
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const base = path.join(CONFIG.dataDir, workspace.getStore() ?? "", "projects");
  let ids: string[] = [];
  try {
    ids = await fs.readdir(base);
  } catch {
    return [];
  }
  const out: ProjectSummary[] = [];
  for (const id of ids) {
    if (!ID_RE.test(id)) continue;
    try {
      const p = await readRaw(id);
      out.push(summarize(p));
    } catch {
      /* skip incomplete folders */
    }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function summarize(p: Project): ProjectSummary {
  return {
    id: p.id,
    name: p.name,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    status: p.status,
    duration: p.media.duration,
    width: p.media.width,
    height: p.media.height,
    wordCount: p.words.length,
    job: p.job ?? null,
  };
}
