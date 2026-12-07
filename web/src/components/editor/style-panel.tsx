"use client";
import { AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DEFAULT_STYLE, type CaptionStyle } from "@/lib/types";
import { ColorField, Segmented, Slider, Toggle } from "../ui/controls";
import { MotionSwatch } from "./motion-swatch";
import { cn } from "../ui/cn";
import { useEditor } from "./store";

// Presets change the look only. Caption length settings are left alone.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { maxWordsPerCaption: _w, maxCharsPerLine: _c, ...DEFAULT_LOOK } = DEFAULT_STYLE;

const PRESETS: { name: string; desc: string; style: Partial<CaptionStyle> }[] = [
  { name: "Spotlight", desc: "Dark box, highlighted word", style: DEFAULT_LOOK },
  { name: "Clean", desc: "No box, colored active word", style: { motion: "none", background: false, shadow: true, highlightMode: "color", highlightColor: "#FFD23F", textColor: "#FFFFFF", fontWeight: 900, uppercase: true, fontSize: 4.6 } },
  { name: "Subtitle", desc: "Classic, no highlight", style: { motion: "none", background: true, backgroundOpacity: 0.6, highlightMode: "none", fontWeight: 600, uppercase: false, fontSize: 3.4, offsetY: 10 } },
  { name: "Pop", desc: "Each caption springs into place", style: { ...DEFAULT_LOOK, motion: "pop", background: false, highlightMode: "color", highlightColor: "#AEFF63", uppercase: true, fontWeight: 900, fontSize: 5.2 } },
  { name: "Rise", desc: "Caption lines rise and fade in", style: { ...DEFAULT_LOOK, motion: "rise", backgroundColor: "#192747", highlightMode: "none", fontWeight: 700, textColor: "#F3F5FF" } },
  { name: "Reveal", desc: "Words appear as they are spoken", style: { ...DEFAULT_LOOK, motion: "reveal", background: false, highlightMode: "color", highlightColor: "#67DFF8", fontWeight: 800 } },
];

export function StylePanel() {
  const [preview, setPreview] = useState<string | null>(null);
  const style = useEditor((s) => s.style);
  const set = (patch: Partial<CaptionStyle>, key?: string) => useEditor.getState().setStyle(patch, key);
  const reflow = (patch: Partial<CaptionStyle>) => useEditor.getState().reflow(patch);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center border-b border-line px-4">
        <h2 className="text-[13px] font-semibold">Style</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title="Presets">
          <div className="grid grid-cols-3 gap-2">
            {PRESETS.map((p) => (
              <button key={p.name} title={p.desc} aria-label={p.name} onPointerEnter={() => setPreview(p.name)} onPointerLeave={() => setPreview(null)} onFocus={() => setPreview(p.name)} onBlur={() => setPreview(null)} onClick={() => set(p.style)}
                className="focus-ring group overflow-hidden rounded-lg border border-line-2 bg-bg text-left transition-colors hover:border-[#4a4a54]">
                {p.style.motion && p.style.motion !== "none"
                  ? <MotionSwatch style={{ ...style, ...p.style }} animate={preview === p.name} />
                  : <PresetThumb s={{ ...style, ...p.style }} />}
                <span className="block px-2 py-1.5 text-[11.5px] font-medium text-fg-2 group-hover:text-fg">{p.name}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Text">
          <Row label="Size"><Slider label="Text size" value={style.fontSize} min={2.4} max={8} step={0.1} onChange={(v) => set({ fontSize: v }, "fontSize")} format={(v) => v.toFixed(1)} /></Row>
          <Row label="Weight">
            <Segmented size="sm" value={String(style.fontWeight)} onChange={(v) => set({ fontWeight: Number(v) })}
              options={[{ value: "600", label: "Semi" }, { value: "700", label: "Bold" }, { value: "800", label: "Extra" }, { value: "900", label: "Black" }]} />
          </Row>
          <Row label="Uppercase" inline><Toggle label="Uppercase" checked={style.uppercase} onChange={(v) => set({ uppercase: v })} /></Row>
          <Row label="Color"><ColorField label="Text color" value={style.textColor} onChange={(v) => set({ textColor: v }, "textColor")} /></Row>
          <Row label="Shadow" inline><Toggle label="Text shadow" checked={style.shadow} onChange={(v) => set({ shadow: v })} /></Row>
        </Section>

        <Section title="Active word">
          <Segmented value={style.highlightMode} onChange={(v) => set({ highlightMode: v })}
            options={[{ value: "none", label: "Off" }, { value: "color", label: "Color" }, { value: "box", label: "Box" }]} />
          {style.highlightMode !== "none" && (
            <Row label="Highlight"><ColorField label="Highlight color" value={style.highlightColor} onChange={(v) => set({ highlightColor: v }, "hl")} /></Row>
          )}
        </Section>

        <Section title="Background" action={<Toggle label="Background box" checked={style.background} onChange={(v) => set({ background: v })} />}>
          {style.background && (<>
            <Row label="Color"><ColorField label="Background color" value={style.backgroundColor} onChange={(v) => set({ backgroundColor: v }, "bg")} /></Row>
            <Row label="Opacity"><Slider label="Background opacity" value={style.backgroundOpacity} min={0.1} max={1} step={0.01} onChange={(v) => set({ backgroundOpacity: v }, "bgo")} format={(v) => `${Math.round(v * 100)}%`} /></Row>
          </>)}
        </Section>

        <Section title="Position">
          <Segmented value={style.position} onChange={(v) => set({ position: v })} options={[
            { value: "top", label: <AlignVerticalJustifyStart />, title: "Top" },
            { value: "middle", label: <AlignVerticalJustifyCenter />, title: "Middle" },
            { value: "bottom", label: <AlignVerticalJustifyEnd />, title: "Bottom" },
          ]} />
          {style.position !== "middle" && (
            <Row label="Distance from edge"><Slider label="Distance from edge" value={style.offsetY} min={2} max={40} step={0.5} onChange={(v) => set({ offsetY: v }, "offset")} format={(v) => `${Math.round(v)}%`} /></Row>
          )}
        </Section>

        <Section title="Caption length" hint="Changing these regroups all captions. Undo restores your manual edits.">
          <Row label="Max words per caption"><Slider label="Max words per caption" value={style.maxWordsPerCaption} min={1} max={10} step={1} onChange={(v) => reflow({ maxWordsPerCaption: v })} /></Row>
          <Row label="Characters per line"><Slider label="Characters per line" value={style.maxCharsPerLine} min={10} max={42} step={1} onChange={(v) => reflow({ maxCharsPerLine: v })} /></Row>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">{title}</h3>
        {action}
      </div>
      <div className="space-y-3.5">{children}</div>
      {hint && <p className="mt-3 text-[11.5px] leading-relaxed text-fg-3">{hint}</p>}
    </section>
  );
}

function Row({ label, inline, children }: { label: string; inline?: boolean; children: ReactNode }) {
  return (
    <div className={cn(inline ? "flex items-center justify-between" : "space-y-1.5")}>
      <span className="block text-[12.5px] text-fg-2">{label}</span>
      {children}
    </div>
  );
}

function PresetThumb({ s }: { s: CaptionStyle }) {
  return (
    <div className="flex h-14 items-center justify-center bg-[linear-gradient(135deg,#2a2a31,#17171b)]">
      <span className="rounded px-1.5 py-0.5 text-[10px] leading-none"
        style={{
          fontFamily: '"Inter Display", Inter, sans-serif', fontWeight: s.fontWeight, color: s.textColor,
          background: s.background ? `${s.backgroundColor}${Math.round(s.backgroundOpacity * 255).toString(16).padStart(2, "0")}` : "transparent",
          textShadow: !s.background && s.shadow ? "0 1px 3px rgba(0,0,0,.7)" : undefined,
          textTransform: s.uppercase ? "uppercase" : undefined,
        }}>
        so <span style={{
          color: s.highlightMode === "color" ? s.highlightColor : s.textColor,
          background: s.highlightMode === "box" ? s.highlightColor : "transparent",
          borderRadius: 2, padding: s.highlightMode === "box" ? "0 2px" : 0,
        }}>easy</span>
      </span>
    </div>
  );
}
