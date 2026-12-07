"use client";
import type { Project, ProjectSummary } from "../types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function json<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status}).`);
  return data as T;
}

let target: { url: string; until: number } | undefined;
let listing: Promise<ProjectSummary[]> | undefined;

function listProjects() {
  if (!listing) {
    const started = Date.now();
    listing = fetch("/api/projects", { cache: "no-store" }).then(async response => {
      const data = await json<{ projects: ProjectSummary[] }>(response);
      const url = response.headers.get("x-cueline-upload");
      if (url) target = { url, until: started + Number(response.headers.get("x-cueline-upload-ttl")) };
      return data.projects;
    }).finally(() => { listing = undefined; });
  }
  return listing;
}

async function uploadTarget(signal: AbortSignal) {
  if (listing) await listing.catch(() => undefined);
  signal.throwIfAborted();
  if (target && target.until > Date.now()) return target;
  const response = await fetch("/api/upload-target", { method: "POST", signal });
  return json<{ url: string }>(response);
}

export const api = {
  list: listProjects,
  get: (id: string) => fetch(`/api/projects/${id}`, { cache: "no-store" }).then((r) => json<{ project: Project }>(r)).then((d) => d.project),
  patch: (id: string, body: Record<string, unknown>) =>
    fetch(`/api/projects/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then((r) => json<{ project: Project }>(r)).then((d) => d.project),
  remove: (id: string) => fetch(`/api/projects/${id}`, { method: "DELETE" }).then((r) => json<void>(r)),
  align: (id: string, script: string) =>
    fetch(`/api/projects/${id}/align`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ script }) })
      .then((r) => json<{ project: Project }>(r)).then((d) => d.project),
  render: (id: string, quality: "1080p" | "original") =>
    fetch(`/api/projects/${id}/render`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quality }) })
      .then((r) => json<{ project: Project }>(r)).then((d) => d.project),
};

export const mediaUrl = (id: string, kind: "preview" | "poster" | "waveform" | "speech", v?: number) =>
  `/api/projects/${id}/media/${kind}${v ? `?v=${v}` : ""}`;

/** Upload with progress (fetch has no upload progress). */
export function uploadVideo(file: File, onProgress: (loaded: number, total: number) => void, onTransfer: () => void): { promise: Promise<ProjectSummary>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const controller = new AbortController();
  const promise = uploadTarget(controller.signal)
    .then(({ url }) => new Promise<ProjectSummary>((resolve, reject) => {
    if (controller.signal.aborted) return reject(new ApiError(0, "Upload cancelled."));
    xhr.open("POST", url);
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded, e.total);
    xhr.onload = () => {
      let data: { project?: ProjectSummary; error?: string } = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.project) resolve(data.project);
      else reject(new ApiError(xhr.status, data.error ?? "Upload failed. Please try again."));
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error during upload."));
    xhr.onabort = () => reject(new ApiError(0, "Upload cancelled."));
    onTransfer();
    xhr.send(file);
  }));
  return { promise, abort: () => { controller.abort(); xhr.abort(); } };
}

/** Read duration/size of a local video before uploading (fast, client-side). */
export function readVideoMeta(file: File): Promise<{ duration: number; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (r: { duration: number; width: number; height: number } | null) => { clearTimeout(timer); v.onloadedmetadata = v.onerror = null; URL.revokeObjectURL(url); resolve(r); };
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? { duration: v.duration, width: v.videoWidth, height: v.videoHeight } : null);
    v.onerror = () => done(null); // e.g. HEVC in some browsers – the server will validate
    const timer = setTimeout(() => done(null), 900);
    v.src = url;
  });
}

export function relativeTime(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const formatBytes = (n: number) =>
  n < 1024 ** 2 ? `${(n / 1024).toFixed(0)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(2)} GB`;
