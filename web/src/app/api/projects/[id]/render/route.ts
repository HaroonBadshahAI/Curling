import { createReadStream, promises as fs } from "node:fs";
import { Readable } from "node:stream";
import { HttpError, handle } from "@/lib/server/api";
import { startRender, type RenderQuality } from "@/lib/server/render";
import { getProject, projectFile, updateProject } from "@/lib/server/storage";

type Ctx = { params: Promise<{ id: string }> };

/** Start an MP4 export with burned-in captions. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { quality?: string };
  const quality: RenderQuality = body.quality === "original" ? "original" : "1080p";
  const project = await updateProject(id, (p) => {
    if (!p.words.length) throw new HttpError(409, "There are no captions to export yet.");
    if (p.status === "aligning" || p.status === "preparing") throw new HttpError(409, "Please wait for the current task to finish.");
    if (p.renderJob && !p.renderJob.error) throw new HttpError(409, "An export is already running.");
    p.renderJob = { type: "render", stage: "Queued", progress: 0, startedAt: Date.now() };
    p.render = null;
  });
  startRender(id, quality);
  return Response.json({ project }, { status: 202 });
});

/** Download the last export. */
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  const p = await getProject(id);
  if (!p.render) throw new HttpError(404, "No export available.");
  const file = projectFile(id, p.render.file);
  const { size } = await fs.stat(file);
  const name = (p.name.replace(/[^\w\- ]+/g, "").trim() || "video") + " - captioned.mp4";
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
});
