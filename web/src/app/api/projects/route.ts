import { createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { nanoid } from "nanoid";
import { HttpError, handle } from "@/lib/server/api";
import { startPrepare } from "@/lib/server/jobs";
import { MediaError, probe } from "@/lib/server/media";
import { createProject, deleteProject, listProjects, projectDir, summarize } from "@/lib/server/storage";
import { DEFAULT_STYLE, LIMITS, type Project } from "@/lib/types";

export const GET = handle(async (_request: Request) => Response.json({ projects: await listProjects() }));

/**
 * Upload a video. The raw file is the request body (streamed to disk, never
 * buffered in memory); the original file name is sent in `x-file-name`.
 */
export const POST = handle(async (request: Request) => {
  const rawName = decodeURIComponent(request.headers.get("x-file-name") ?? "video.mp4").slice(0, 200);
  const ext = path.extname(rawName).toLowerCase();
  if (!LIMITS.acceptedExtensions.includes(ext)) {
    throw new HttpError(415, `Unsupported file type. Use ${LIMITS.acceptedExtensions.join(", ")}.`);
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > LIMITS.maxUploadBytes) throw new HttpError(413, "File is too large (max 2 GB).");
  if (!request.body) throw new HttpError(400, "No file received.");

  const id = nanoid(12).replace(/[^A-Za-z0-9_-]/g, "x");
  const dir = projectDir(id);
  await fs.mkdir(dir, { recursive: true });
  const originalFile = `original${ext}`;
  const target = path.join(dir, originalFile);

  let received = 0;
  const limiter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      received += chunk.length;
      if (received > LIMITS.maxUploadBytes) cb(new HttpError(413, "File is too large (max 2 GB)."));
      else cb(null, chunk);
    },
  });

  try {
    await pipeline(Readable.fromWeb(request.body as unknown as WebReadableStream), limiter, createWriteStream(target));
    const media = await probe(target, rawName, received);
    if (media.duration > LIMITS.maxDurationSec + 0.5) {
      throw new HttpError(422, `This video is ${Math.round(media.duration)}s long. The maximum is ${LIMITS.maxDurationSec}s.`);
    }
    if (!media.hasAudio) throw new HttpError(422, "This video has no audio track, so there is no voice to sync captions to.");
    media.originalFile = originalFile;

    const now = Date.now();
    const project: Project = {
      id,
      name: rawName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 80) || "Untitled project",
      createdAt: now,
      updatedAt: now,
      status: "preparing",
      media,
      script: "",
      words: [],
      breaks: [],
      style: { ...DEFAULT_STYLE },
      job: { type: "prepare", stage: "Queued", progress: 0, startedAt: now },
    };
    await createProject(project);
    startPrepare(id, media.duration);
    return Response.json({ project: summarize(project) }, { status: 201 });
  } catch (e) {
    await deleteProject(id).catch(() => undefined);
    if (e instanceof MediaError) throw new HttpError(422, e.message);
    throw e;
  }
});

export function OPTIONS() {
  return new Response(null, { status: 204, headers: {
    "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST",
    "Access-Control-Allow-Headers": "content-type,x-file-name", "Access-Control-Max-Age": "600"
  } });
}
