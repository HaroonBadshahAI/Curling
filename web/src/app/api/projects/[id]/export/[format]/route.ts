import { buildPages, toJSON, toPlainText, toSRT, toVTT } from "@/lib/captions";
import { HttpError, handle } from "@/lib/server/api";
import { getProject } from "@/lib/server/storage";

type Ctx = { params: Promise<{ id: string; format: string }> };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "captions";

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { id, format } = await params;
  const p = await getProject(id);
  if (!p.words.length) throw new HttpError(409, "There are no captions yet.");
  const pages = buildPages(p.words, p.breaks);
  let body: string;
  let type: string;
  switch (format) {
    case "srt": body = toSRT(pages, p.style); type = "application/x-subrip"; break;
    case "vtt": body = toVTT(pages, p.style); type = "text/vtt"; break;
    case "txt": body = toPlainText(pages); type = "text/plain"; break;
    case "json": body = JSON.stringify(toJSON(pages, p.words), null, 2); type = "application/json"; break;
    default: throw new HttpError(404, "Unknown format.");
  }
  return new Response(body, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${slug(p.name)}.${format}"`,
    },
  });
});
