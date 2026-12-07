// One caption renderer for both the browser preview (<canvas>) and the server
// export (@napi-rs/canvas). Keeping this single source of truth guarantees the
// exported video looks exactly like the editor preview.
import { entranceTransform, ENTRANCE_FRAMES } from "./caption-motion";
import { captionFace } from "./caption-fonts";
import { displayText, layoutLines } from "./captions";
import type { CaptionPage, CaptionStyle } from "./types";

// Minimal subset of CanvasRenderingContext2D used here (satisfied by both
// the DOM and @napi-rs/canvas).
export interface Ctx2D {
  font: string;
  fillStyle: unknown;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  globalAlpha: number;
  measureText(text: string): { width: number };
  fillText(text: string, x: number, y: number): void;
  beginPath(): void;
  roundRect(x: number, y: number, w: number, h: number, r: number): void;
  fill(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  save(): void;
  restore(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
}

export const CAPTION_FONT_STACK = (style: CaptionStyle) => `"${style.fontFamily}", Inter, system-ui, sans-serif`;

function hexToRgba(hex: string, a: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export interface CaptionBox { x: number; y: number; w: number; h: number }

/** Builds a CSS font string. The server passes its own (per-weight font families). */
export type FontResolver = (style: CaptionStyle, px: number) => string;
const defaultFont: FontResolver = (style, px) => `${px}px "${captionFace(style.fontFamily, style.fontWeight).alias}"`;

/**
 * Draw one caption page.
 * @param activeWordId the word currently being spoken (for highlighting), or null
 * @returns the bounding box of the drawn caption (useful for hit-testing)
 */
export function drawCaption(
  ctx: Ctx2D,
  W: number,
  H: number,
  page: CaptionPage,
  activeWordId: string | null,
  style: CaptionStyle,
  resolveFont: FontResolver = defaultFont,
  phase = ENTRANCE_FRAMES,
  underline = 1,
): CaptionBox | null {
  if (!page.words.length) return null;
  const shown = style.motion === "cut" ? page.words.filter(w => w.id === activeWordId) : page.words;
  if (!shown.length) return null;
  const lines = layoutLines(shown, style.maxCharsPerLine);

  let fontPx = (style.fontSize / 100) * H;
  const fontFor = (px: number) => resolveFont(style, px);

  // Measure; shrink if any line would exceed 90% of the width.
  const measure = (px: number) => {
    ctx.font = fontFor(px);
    const space = ctx.measureText(" ").width * 1.15;
    const pad = style.highlightMode === "box" ? px * 0.2 : 0;
    const metrics = lines.map((line) => {
      const widths = line.map((w) => ctx.measureText(displayText(w.text, style)).width);
      const total = widths.reduce((a, b) => a + b, 0) + space * (line.length - 1) + pad * 2 * line.length;
      return { widths, total };
    });
    return { space, pad, metrics, maxW: Math.max(...metrics.map((m) => m.total)) };
  };
  let m = measure(fontPx);
  if (m.maxW > W * 0.9) {
    fontPx *= (W * 0.9) / m.maxW;
    m = measure(fontPx);
  }

  const lineH = fontPx * 1.32;
  const blockH = lineH * lines.length;
  const bgPadX = fontPx * 0.5;
  const bgPadY = fontPx * 0.32;

  let top: number;
  if (style.position === "top") top = (style.offsetY / 100) * H + bgPadY;
  else if (style.position === "middle") top = H / 2 - blockH / 2;
  else top = H - (style.offsetY / 100) * H - blockH - bgPadY;

  const boxW = m.maxW + bgPadX * 2;
  const box: CaptionBox = { x: W / 2 - boxW / 2, y: top - bgPadY, w: boxW, h: blockH + bgPadY * 2 };

  ctx.save();
  const motion = entranceTransform(style.motion, phase);
  if (style.motion === "pop" || style.motion === "rise" || style.motion === "dissolve") {
    const centerY = top + blockH / 2;
    ctx.translate(W / 2, centerY + motion.rise * fontPx);
    ctx.scale(motion.scale, motion.scale);
    ctx.translate(-W / 2, -centerY);
    ctx.globalAlpha *= motion.opacity;
  }
  const activeIndex = page.words.findIndex(word => word.id === activeWordId);
  let wordIndex = 0;
  if (style.background) {
    ctx.fillStyle = hexToRgba(style.backgroundColor, style.backgroundOpacity);
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, fontPx * 0.36);
    ctx.fill();
  }

  ctx.font = fontFor(fontPx);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  lines.forEach((line, li) => {
    const lm = m.metrics[li];
    let x = W / 2 - lm.total / 2;
    const cy = top + lineH * li + lineH / 2;
    line.forEach((w, wi) => {
      const ww = lm.widths[wi];
      const isActive = w.id === activeWordId;
      const index = wordIndex++;
      if (style.motion === "reveal" && index > activeIndex) {
        x += ww + m.pad * 2 + m.space;
        return;
      }
      ctx.save();
      if (style.motion === "reveal" && isActive) {
        ctx.translate(0, motion.rise * fontPx);
        ctx.globalAlpha *= motion.opacity;
      }
      if (isActive && style.highlightMode === "box") {
        ctx.fillStyle = style.highlightColor;
        ctx.beginPath();
        ctx.roundRect(x, cy - fontPx * 0.62, ww + m.pad * 2, fontPx * 1.24, fontPx * 0.22);
        ctx.fill();
      }
      if (style.shadow && !style.background) {
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = fontPx * 0.25;
        ctx.shadowOffsetY = fontPx * 0.06;
      }
      if (isActive && style.highlightMode === "underline" && underline > 0) {
        ctx.fillStyle = style.highlightColor;
        ctx.beginPath();
        ctx.roundRect(x, cy + fontPx * 0.53, ww * underline, fontPx * 0.085, fontPx * 0.04);
        ctx.fill();
      }
      ctx.fillStyle = w.accentColor ?? (isActive && style.highlightMode === "color" ? style.highlightColor : style.textColor);
      // optical vertical centering for caps-heavy fonts
      ctx.fillText(displayText(w.text, style), x + m.pad, cy + fontPx * 0.04);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.shadowColor = "transparent";
      ctx.restore();
      x += ww + m.pad * 2 + m.space;
    });
  });
  ctx.restore();
  return box;
}
