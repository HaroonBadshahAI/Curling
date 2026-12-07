"use client";
import { AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { DEFAULT_STYLE, type CaptionStyle } from "@/lib/types";
import { ColorField, Segmented, Slider, Toggle } from "../ui/controls";
import { captionFace, faces, fontFamilies } from "@/lib/caption-fonts";
import { buildPages } from "@/lib/captions";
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
  { name: "Karaoke", desc: "An underline follows each spoken word", style: { fontFamily: "Atkinson Hyperlegible Next", fontWeight: 700, highlightMode: "underline", highlightColor: "#78E2B5" } },
  { name: "Beat cut", desc: "One word on each beat", style: { fontFamily: "Barlow Condensed", fontWeight: 900, motion: "cut", fontSize: 7.5, uppercase: true, textColor: "#CAFF74", highlightMode: "none", background: false } },
  { name: "Dissolve", desc: "Serif phrases fade in", style: { fontFamily: "Spectral", fontWeight: 600, motion: "dissolve", fontSize: 4.8, textColor: "#FFF4ED", highlightMode: "none", background: false } },
  { name: "Marker", desc: "A typewriter face with a moving marker", style: { fontFamily: "IBM Plex Mono", fontWeight: 600, background: true, highlightMode: "box", highlightColor: "#254F82" } },
];

export function StylePanel({ ratio }: { ratio: number }) {
  const [preview, setPreview] = useState<string | null>(null);
  const style = useEditor((s) => s.style);
  const words = useEditor(s => s.words);
  const breaks = useEditor(s => s.breaks);
  const selected = useEditor(s => s.selectedId);
  const pages = useMemo(() => buildPages(words, breaks), [words, breaks]);
  const [sampleMode, setSampleMode] = useState("selected");
  const sample = useMemo(() => {
    if (sampleMode === "longest") return pages.reduce((a, b) => a.words.map(w => w.text).join(" ").length >= b.words.map(w => w.text).join(" ").length ? a : b, pages[0]);
    return pages.find(p => p.words.some(w => w.id === selected)) ?? pages[0];
  }, [pages, selected, sampleMode]);
  const [playSample, setPlaySample] = useState(false);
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
              <button key={p.name} title={p.desc} aria-label={p.name} onPointerEnter={() => setPreview(p.name)} onPointerLeave={() => setPreview(null)} onFocus={() => setPreview(p.name)} onBlur={() => setPreview(null)} onClick={() => set({ ...DEFAULT_LOOK, ...p.style })}
                className="focus-ring group overflow-hidden rounded-lg border border-line-2 bg-bg text-left transition-colors hover:border-[#4a4a54]">
                {sample && <MotionSwatch style={{ ...style, ...DEFAULT_LOOK, ...p.style }} page={sample} animate={preview === p.name} />}
                <span className="block px-2 py-1.5 text-[11.5px] font-medium text-fg-2 group-hover:text-fg">{p.name}</span>
              </button>
            ))}
          </div>
        </Section>

        {sample && <Section title="Caption preview">
          <div className="flex items-center justify-between">
            <select aria-label="Preview caption" className="rounded bg-surface-2 p-1 text-xs" value={sampleMode} onChange={e => setSampleMode(e.target.value)}>
              <option value="selected">Selected caption</option><option value="longest">Longest caption</option>
            </select>
            <button className="text-xs text-accent" onClick={() => setPlaySample(!playSample)}>{playSample ? "Pause" : "Play sample"}</button>
          </div>
          <MotionSwatch style={style} page={sample} ratio={ratio} animate={playSample} />
        </Section>}
        <Section title="Typography">
          <Row label="Font"><select aria-label="Caption font" className="w-full rounded-lg border border-line-2 bg-bg p-2 text-sm" value={style.fontFamily} onChange={e => set({ fontFamily: e.target.value, fontWeight: captionFace(e.target.value, style.fontWeight).weight })}>
            {fontFamilies.map(f => <option key={f}>{f}</option>)}
          </select></Row>
          <Row label="Motion"><select aria-label="Caption motion" className="w-full rounded-lg border border-line-2 bg-bg p-2 text-sm" value={style.motion ?? "none"} onChange={e => set({ motion: e.target.value as CaptionStyle["motion"] })}>
            {Object.entries({ none: "Still", pop: "Pop", rise: "Rise", reveal: "Word reveal", cut: "Beat cut", dissolve: "Phrase dissolve" }).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
          </select></Row>
          <Row label="Size"><Slider label="Text size" value={style.fontSize} min={2.4} max={8} step={0.1} onChange={(v) => set({ fontSize: v }, "fontSize")} format={(v) => v.toFixed(1)} /></Row>
          <Row label="Weight">
            <Segmented size="sm" value={String(captionFace(style.fontFamily, style.fontWeight).weight)} onChange={(v) => set({ fontWeight: Number(v) })}
              options={[{ value: "600", label: "Semi" }, { value: "700", label: "Bold" }, { value: "800", label: "Extra" }, { value: "900", label: "Black" }].filter(o => faces.some(f => f.family === style.fontFamily && f.weight === Number(o.value)))} />
          </Row>
          <Row label="Uppercase" inline><Toggle label="Uppercase" checked={style.uppercase} onChange={(v) => set({ uppercase: v })} /></Row>
          <Row label="Color"><ColorField label="Text color" value={style.textColor} onChange={(v) => set({ textColor: v }, "textColor")} /></Row>
          <Row label="Shadow" inline><Toggle label="Text shadow" checked={style.shadow} onChange={(v) => set({ shadow: v })} /></Row>
        </Section>

        <Section title="Active word">
          <Segmented value={style.highlightMode} onChange={(v) => set({ highlightMode: v })}
            options={[{ value: "none", label: "Off" }, { value: "color", label: "Color" }, { value: "box", label: "Box" }, { value: "underline", label: "Line" }]} />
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
