import { createReadStream, promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import { CONFIG } from "@/lib/server/config";
import { run, withJobSlot } from "@/lib/server/process";
import { Readable } from "node:stream";
import { HttpError, handle } from "@/lib/server/api";
import { getProject, projectFile } from "@/lib/server/storage";

type Ctx = { params: Promise<{ id: string; kind: string }> };

const KINDS: Record<string, { file: string; type: string }> = {
  speech: { file: "speech.s16", type: "application/octet-stream" },
  preview: { file: "preview.mp4", type: "video/mp4" },
  poster: { file: "poster.jpg", type: "image/jpeg" },
  waveform: { file: "waveform.json", type: "application/json" },
};

/** Serve project media with HTTP Range support (required for video seeking). */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const { id, kind } = await params;
  const spec = KINDS[kind];
  if (!spec) throw new HttpError(404, "Not found.");
  await getProject(id); // validates id / existence
  const file = projectFile(id, spec.file);
  if (kind === "speech") {
    try {
      await fs.access(file);
    } catch {
      await withJobSlot(CONFIG.maxConcurrentJobs, async () => {
        const temp = file + "." + randomUUID();
        try {
          const result = await run(CONFIG.ffmpeg, ["-nostdin", "-v", "error", "-i", projectFile(id, "preview.mp4"),
            "-vn", "-t", "91", "-ac", "1", "-ar", "16000", "-f", "s16le", temp]);
          if (result.code !== 0) throw new HttpError(422, "Could not read the voice track.");
          await fs.rename(temp, file);
        } finally {
          await fs.rm(temp, { force: true });
        }
      });
    }
  }
  let size: number;
  try {
    size = (await fs.stat(file)).size;
  } catch {
    throw new HttpError(404, "Not ready yet.");
  }
  const headers: Record<string, string> = {
    "Content-Type": spec.type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  const range = req.headers.get("range");
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(stream, { status: 200, headers: { ...headers, "Content-Length": String(size) } });
});
