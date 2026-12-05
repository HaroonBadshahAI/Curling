// Caption grouping, layout and subtitle formats. Pure functions, shared by
// the editor preview, subtitle exports and the video renderer.
import type { CaptionPage, CaptionStyle, Word } from "./types";

const SENTENCE_END = /[.!?…]["')\]]*$/;
const CLAUSE_END = /[,;:—–]["')\]]*$/;

// Words a caption should not end on (they lean on the next word).
const WEAK_END = new Set(
  ("a an the to of and or but so nor for with from into onto in on at by as if than that your my our their his her its " +
   "this these those is are was were be been am i you we they he she it it's i'm you're we're they're don't can't won't " +
   "not no very just will would can could should must has have had do does did").split(" "),
);
const bare = (t: string) => t.toLowerCase().replace(/^[^\w']+|[^\w']+$/g, "");

/**
 * Suggest caption breaks. Hard breaks at sentence ends, script line breaks and
 * long pauses; inside each phrase an optimal split (dynamic programming) that
 * balances caption lengths, prefers commas and pauses, and avoids ending a
 * caption on a function word ("a", "the", "of"…) or leaving orphans.
 */
export function autoBreaks(words: Word[], style: Pick<CaptionStyle, "maxWordsPerCaption" | "maxCharsPerLine">): string[] {
  if (!words.length) return [];
  const maxW = Math.max(1, style.maxWordsPerCaption);
  const maxC = style.maxCharsPerLine * 2;

  // 1) hard chunks
  const chunks: Word[][] = [];
  let cur: Word[] = [];
  words.forEach((w, i) => {
    const prev = words[i - 1];
    if (prev && (SENTENCE_END.test(prev.text) || prev.line !== w.line || w.start - prev.end > 0.6)) {
      chunks.push(cur);
      cur = [];
    }
    cur.push(w);
  });
  chunks.push(cur);

  // 2) optimal split inside each chunk
  const breaks: string[] = [];
  for (const chunk of chunks) {
    const n = chunk.length;
    const pages = Math.ceil(n / maxW);
    const target = n / pages;
    const best = new Array<number>(n + 1).fill(Infinity);
    const from = new Array<number>(n + 1).fill(0);
    best[0] = 0;
    for (let j = 1; j <= n; j++) {
      let chars = -1;
      for (let i = j - 1; i >= 0; i--) {
        chars += chunk[i].text.length + 1;
        const len = j - i;
        if (len > 1 && (len > maxW + (j === n && len === maxW + 1 ? 1 : 0) || chars > maxC)) break;
        if (best[i] === Infinity) continue;
        const last = chunk[j - 1];
        let cost = 1 + (len - target) ** 2 * 0.35;
        if (len === 1 && n > 1) cost += 3;                         // orphan
        if (j < n) {
          if (WEAK_END.has(bare(last.text))) cost += 4;            // dangling function word
          if (CLAUSE_END.test(last.text)) cost -= 1.5;             // comma is a natural break
          cost -= Math.min(1.5, Math.max(0, chunk[j].start - last.end) * 6); // pause
        }
        if (len > maxW) cost += 2.5;                               // allowed only to absorb an orphan
        if (best[i] + cost < best[j]) {
          best[j] = best[i] + cost;
          from[j] = i;
        }
      }
    }
    const starts: number[] = [];
    for (let j = n; j > 0; j = from[j]) starts.push(from[j]);
    starts.reverse().forEach((i) => breaks.push(chunk[i].id));
  }
  return breaks;
}

/** Group words into caption pages using the break list. */
export function buildPages(words: Word[], breaks: string[]): CaptionPage[] {
  const set = new Set(breaks);
  const pages: CaptionPage[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    pages.push({ id: cur[0].id, index: pages.length, words: cur, start: cur[0].start, end: cur[cur.length - 1].end });
    cur = [];
  };
  words.forEach((w, i) => {
    if (i > 0 && set.has(w.id)) flush();
    cur.push(w);
  });
  flush();
  // Hold each caption until the next begins (avoids flicker in short gaps),
  // but never longer than 0.6 s past its last word.
  for (let i = 0; i < pages.length; i++) {
    const next = pages[i + 1];
    const hold = next ? Math.min(next.start, pages[i].end + 0.6) : pages[i].end + 0.6;
    pages[i] = { ...pages[i], end: Math.max(pages[i].end, hold) };
  }
  return pages;
}

export function pageAt(pages: CaptionPage[], t: number): CaptionPage | null {
  let lo = 0, hi = pages.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const p = pages[mid];
    if (t < p.start) hi = mid - 1;
    else if (t >= p.end) lo = mid + 1;
    else return p;
  }
  return null;
}

export function wordIndexAt(words: Word[], t: number): number {
  let lo = 0, hi = words.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/** Split a page's words into balanced lines (max 2) by character budget. */
export function layoutLines(words: Word[], maxCharsPerLine: number): Word[][] {
  const total = words.reduce((n, w) => n + w.text.length, 0) + words.length - 1;
  if (total <= maxCharsPerLine || words.length < 2) return [words];
  // choose the split that best balances the two lines
  let best = 1, bestScore = Infinity;
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).reduce((n, w) => n + w.text.length + 1, -1);
    const b = words.slice(k).reduce((n, w) => n + w.text.length + 1, -1);
    const over = Math.max(0, a - maxCharsPerLine) + Math.max(0, b - maxCharsPerLine);
    const score = over * 10 + Math.abs(a - b);
    if (score < bestScore) { bestScore = score; best = k; }
  }
  return [words.slice(0, best), words.slice(best)];
}

export const displayText = (text: string, style: Pick<CaptionStyle, "uppercase">) =>
  style.uppercase ? text.toUpperCase() : text;

// ---------- time formatting ----------
export function formatClock(t: number, withMs = false): string {
  t = Math.max(0, t);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const base = `${m}:${String(s).padStart(2, "0")}`;
  if (!withMs) return base;
  const cs = Math.floor((t % 1) * 100);
  return `${base}.${String(cs).padStart(2, "0")}`;
}

function stamp(t: number, sep: "," | "."): string {
  const ms = Math.round(Math.max(0, t) * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(r).padStart(3, "0")}`;
}

// ---------- subtitle formats ----------
export function toSRT(pages: CaptionPage[], style: CaptionStyle): string {
  return pages
    .map((p, i) => {
      const lines = layoutLines(p.words, style.maxCharsPerLine).map((l) => l.map((w) => displayText(w.text, style)).join(" "));
      return `${i + 1}\n${stamp(p.start, ",")} --> ${stamp(p.end, ",")}\n${lines.join("\n")}\n`;
    })
    .join("\n");
}

export function toVTT(pages: CaptionPage[], style: CaptionStyle, wordLevel = true): string {
  const cues = pages.map((p) => {
    const first = p.words[0];
    const lines = layoutLines(p.words, style.maxCharsPerLine).map((l) =>
      l
        .map((w) => {
          const txt = escapeVtt(displayText(w.text, style));
          // WebVTT karaoke timestamps (word-level highlighting in supporting players)
          return wordLevel && w !== first ? `<${stamp(w.start, ".")}>${txt}` : txt;
        })
        .join(" "),
    );
    return `${stamp(p.start, ".")} --> ${stamp(p.end, ".")}\n${lines.join("\n")}`;
  });
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

const escapeVtt = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function toPlainText(pages: CaptionPage[]): string {
  return pages.map((p) => p.words.map((w) => w.text).join(" ")).join("\n");
}

export function toJSON(pages: CaptionPage[], words: Word[]) {
  return {
    format: "cueline.captions.v1",
    captions: pages.map((p) => ({
      start: round(p.start),
      end: round(p.end),
      text: p.words.map((w) => w.text).join(" "),
      words: p.words.map((w) => ({ text: w.text, start: round(w.start), end: round(w.end) })),
    })),
    words: words.map((w) => ({ text: w.text, start: round(w.start), end: round(w.end), confidence: round(w.confidence) })),
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000;
