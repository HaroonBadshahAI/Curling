import { HttpError, handle } from "@/lib/server/api";
import { startAlign } from "@/lib/server/jobs";
import { updateProject } from "@/lib/server/storage";
import { LIMITS } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

/** Save the narration script (optional) and start syncing it to the voiceover. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { script?: unknown };
  const project = await updateProject(id, (p) => {
    if (p.status === "preparing") throw new HttpError(409, "The video is still being prepared.");
    if (p.status === "aligning") throw new HttpError(409, "Syncing is already running.");
    if (p.renderJob && !p.renderJob.error) throw new HttpError(409, "Please wait until the export finishes.");
    if (typeof body.script === "string") p.script = body.script;
    const words = p.script.trim().split(/\s+/).filter(Boolean).length;
    if (!words) throw new HttpError(400, "Add the narration script first.");
    if (p.script.length > LIMITS.maxScriptChars) throw new HttpError(413, "The script is too long.");
    // Sanity check: a 90 s video cannot hold 1,000 words.
    const maxWords = Math.ceil(p.media.duration * 6) + 10;
    if (words > maxWords) {
      throw new HttpError(422, `The script has ${words} words, which is more than this ${Math.round(p.media.duration)}s video can contain. Please check it matches the voiceover.`);
    }
    p.status = "aligning";
    p.error = undefined;
    p.job = { type: "align", stage: "Queued", progress: 0, startedAt: Date.now() };
  });
  startAlign(id);
  return Response.json({ project }, { status: 202 });
});
