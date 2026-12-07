"use client";
import { useEffect, useState } from "react";
import { captionFace } from "@/lib/caption-fonts";
import { drawCaption } from "@/lib/render-caption";
import type { CaptionPage, CaptionStyle } from "@/lib/types";
import { player, useEditor } from "./store";

export function Readability({ pages, width, height }: { pages: CaptionPage[]; width: number; height: number }) {
  const style = useEditor(s => s.style);
  const [issues, setIssues] = useState<{ page: CaptionPage; label: string }[]>([]);
  useEffect(() => {
    let live = true;
    const face = captionFace(style.fontFamily, style.fontWeight);
    void document.fonts.load(`24px "${face.alias}"`).then(() => {
      if (!live) return;
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx) return;
      const results = pages.flatMap(page => {
        const labels: string[] = [];
        const chars = page.words.map(w => w.text).join(" ").length;
        if (chars / Math.max(0.04, page.end - page.start) > 22) labels.push("Fast reading pace");
        const boxes = (style.motion === "cut" ? page.words : page.words.slice(0, 1))
          .map(w => drawCaption(ctx, width, height, page, w.id, style as CaptionStyle)).filter(b => b !== null);
        if (boxes.some(b => b.x < 0 || b.y < 0 || b.x + b.w > width || b.y + b.h > height)) labels.push("Touches the frame edge");
        else if (boxes.some(b => b.y < height * .07 || b.y + b.h > height * .90)) labels.push("Near player controls");
        return labels.length ? [{ page, label: labels.join(" · ") }] : [];
      });
      setIssues(results);
    });
    return () => { live = false; };
  }, [pages, width, height, style]);
  return <details className="mx-3 mt-2 rounded-lg border border-line px-3 py-2 text-xs text-fg-2">
    <summary className="cursor-pointer">Readability check · {issues.length ? `${issues.length} to review` : "Clear"}</summary>
    <div className="mt-2 max-h-28 space-y-2 overflow-auto">
      {issues.length ? issues.map(({page,label}) => <button key={page.id} className="block text-left hover:text-accent" onClick={() => { useEditor.getState().select(page.id); player.seek(page.start); }}>Caption {page.index + 1} · {label}</button>) : <p>Reading pace and placement look good.</p>}
    </div>
  </details>;
}
