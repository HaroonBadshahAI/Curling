import { fontFamilies } from "../caption-fonts";
import { authorizedWorkspace, forward, workspace } from "./worker";
import { NotFoundError } from "./storage";
import { DEFAULT_STYLE, type CaptionStyle, type Word } from "../types";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof NotFoundError) return Response.json({ error: "Project not found." }, { status: 404 });
  console.error("[api]", e);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      const req = args[0] as Request;
      const key = process.env.CUELINE_WORKER_KEY;
      if (key) {
        const owner = authorizedWorkspace(req, key);
        if (!owner) return Response.json({ error: "Invalid or expired link." }, { status: 403 });
        const res = await workspace.run(owner, () => fn(...args));
        res.headers.set("Access-Control-Allow-Origin", "*");
        res.headers.set("Cache-Control", "private, no-store");
        return res;
      }
      if (process.env.VERCEL) return await forward(req);
      return await fn(...args);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

// ---------- input sanitizers ----------
const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
};
const hex = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toUpperCase() : d);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);

export function sanitizeStyle(v: unknown, base: CaptionStyle = DEFAULT_STYLE): CaptionStyle {
  const s = (v ?? {}) as Partial<CaptionStyle>;
  return {
    motion: oneOf(s.motion, ["none", "pop", "rise", "reveal", "cut", "dissolve"] as const, base.motion ?? "none"),
    fontFamily: oneOf(s.fontFamily, fontFamilies, base.fontFamily as "Inter Display"),
    fontWeight: [600, 700, 800, 900].includes(Number(s.fontWeight)) ? Number(s.fontWeight) : base.fontWeight,
    fontSize: num(s.fontSize, 2, 10, base.fontSize),
    uppercase: typeof s.uppercase === "boolean" ? s.uppercase : base.uppercase,
    textColor: hex(s.textColor, base.textColor),
    highlightMode: oneOf(s.highlightMode, ["none", "color", "box", "underline"] as const, base.highlightMode),
    highlightColor: hex(s.highlightColor, base.highlightColor),
    background: typeof s.background === "boolean" ? s.background : base.background,
    backgroundColor: hex(s.backgroundColor, base.backgroundColor),
    backgroundOpacity: num(s.backgroundOpacity, 0, 1, base.backgroundOpacity),
    position: oneOf(s.position, ["top", "middle", "bottom"] as const, base.position),
    offsetY: num(s.offsetY, 0, 45, base.offsetY),
    maxWordsPerCaption: Math.round(num(s.maxWordsPerCaption, 1, 12, base.maxWordsPerCaption)),
    maxCharsPerLine: Math.round(num(s.maxCharsPerLine, 8, 60, base.maxCharsPerLine)),
    shadow: typeof s.shadow === "boolean" ? s.shadow : base.shadow,
  };
}

function saneAccent(value: unknown) {
  return typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value) ? { accentColor: value } : {};
}

export function sanitizeWords(v: unknown, duration: number): Word[] {
  if (!Array.isArray(v)) throw new HttpError(400, "Invalid words.");
  if (v.length > 5000) throw new HttpError(400, "Too many words.");
  const seen = new Set<string>();
  const out: Word[] = [];
  for (const raw of v as Partial<Word>[]) {
    const id = typeof raw.id === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(raw.id) ? raw.id : null;
    const text = typeof raw.text === "string" ? raw.text.replace(/\s+/g, " ").trim().slice(0, 80) : "";
    if (!id || seen.has(id) || !text) continue;
    seen.add(id);
    const start = num(raw.start, 0, duration, 0);
    const end = num(raw.end, start + 0.02, duration + 0.02, start + 0.2);
    out.push({ id, text, ...(saneAccent(raw.accentColor)), start, end, line: Math.round(num(raw.line, 0, 10000, 0)), confidence: num(raw.confidence, 0, 1, 1) });
  }
  return out.sort((a, b) => a.start - b.start);
}

export function sanitizeBreaks(v: unknown, words: Word[]): string[] {
  if (!Array.isArray(v)) throw new HttpError(400, "Invalid caption breaks.");
  const ids = new Set(words.map((w) => w.id));
  const out = (v as unknown[]).filter((x): x is string => typeof x === "string" && ids.has(x));
  if (words.length && !out.includes(words[0].id)) out.unshift(words[0].id);
  return Array.from(new Set(out));
}
