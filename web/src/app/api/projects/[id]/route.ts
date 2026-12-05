import { HttpError, handle, sanitizeBreaks, sanitizeStyle, sanitizeWords } from "@/lib/server/api";
import { deleteProject, getProject, updateProject } from "@/lib/server/storage";
import { LIMITS } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  return Response.json({ project: await getProject(id) });
});

/** Save editor changes. Accepts any subset of: name, script, words, breaks, style. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Invalid request.");
  }
  const project = await updateProject(id, (p) => {
    if (typeof body.name === "string") p.name = body.name.trim().slice(0, 80) || p.name;
    if (typeof body.script === "string") {
      if (body.script.length > LIMITS.maxScriptChars) throw new HttpError(413, "The script is too long.");
      p.script = body.script;
    }
    if (body.style !== undefined) p.style = sanitizeStyle(body.style, p.style);
    if (body.words !== undefined) {
      if (p.status === "aligning") throw new HttpError(409, "Please wait until syncing finishes.");
      p.words = sanitizeWords(body.words, p.media.duration);
    }
    if (body.breaks !== undefined || body.words !== undefined) {
      p.breaks = sanitizeBreaks(body.breaks ?? p.breaks, p.words);
    }
    if (body.dismissError === true) p.error = undefined;
  });
  return Response.json({ project });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  const p = await getProject(id);
  if (p.job && p.status !== "error") throw new HttpError(409, "This project is busy. Try again in a moment.");
  await deleteProject(id);
  return new Response(null, { status: 204 });
});
