"use client";
import { Loader2 } from "lucide-react";
import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";

// ---------------- Button ----------------
type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode;
}>(function Button({ variant = "secondary", size = "md", loading, icon, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "focus-ring inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[background,color,border,opacity,transform] active:translate-y-px disabled:pointer-events-none disabled:opacity-45",
        size === "sm" && "h-8 px-3 text-[12.5px]",
        size === "md" && "h-9 px-3.5 text-[13px]",
        size === "lg" && "h-11 px-5 text-[14px]",
        variant === "primary" && "bg-accent text-white shadow-[0_1px_0_rgb(255_255_255/0.2)_inset,0_6px_20px_-6px_rgb(255_106_26/0.6)] hover:bg-accent-hover",
        variant === "secondary" && "border border-line-2 bg-surface-2 text-fg hover:border-[#3d3d46] hover:bg-surface-3",
        variant === "ghost" && "text-fg-2 hover:bg-surface-3 hover:text-fg",
        variant === "danger" && "bg-err/90 text-white hover:bg-err",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function IconButton({ label, className, active, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn(
        "focus-ring inline-flex size-8 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-[17px]",
        active && "bg-surface-3 text-fg",
        className,
      )}
      {...rest}
    />
  );
}

// ---------------- Segmented control ----------------
export function Segmented<T extends string>({ value, options, onChange, size = "md", className }: {
  value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; size?: "sm" | "md"; className?: string;
}) {
  return (
    <div role="radiogroup" className={cn("flex rounded-lg border border-line bg-bg p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "focus-ring flex flex-1 items-center justify-center gap-1.5 rounded-md font-medium transition-colors [&_svg]:size-4",
            size === "sm" ? "h-7 px-2 text-[12px]" : "h-8 px-2.5 text-[12.5px]",
            value === o.value ? "bg-surface-3 text-fg shadow-[0_1px_2px_rgb(0_0_0/0.4)]" : "text-fg-3 hover:text-fg-2",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------------- Toggle ----------------
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("focus-ring relative h-5 w-9 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-line-2")}
    >
      <span className={cn("absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform", checked && "translate-x-4")} />
    </button>
  );
}

// ---------------- Slider ----------------
export function Slider({ value, min, max, step, onChange, onCommit, format, label }: {
  value: number; min: number; max: number; step: number; label: string;
  onChange: (v: number) => void; onCommit?: () => void; format?: (v: number) => string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        className="range w-full"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--pct" as string]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
      />
      <span className="tabular w-11 shrink-0 text-right text-[12px] text-fg-2">{format ? format(value) : value}</span>
    </div>
  );
}

// ---------------- Color ----------------
const SWATCHES = ["#FFFFFF", "#FF6A1A", "#FFD23F", "#3DDC97", "#4DA3FF", "#B36BFF", "#FF4D6D", "#121214"];
export function ColorField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      {SWATCHES.map((c) => (
        <button
          key={c}
          aria-label={`${label} ${c}`}
          onClick={() => onChange(c)}
          className={cn("focus-ring size-5 rounded-full border transition-transform hover:scale-110",
            value.toUpperCase() === c ? "border-white ring-2 ring-accent/60" : "border-white/15")}
          style={{ background: c }}
        />
      ))}
      <label className="focus-within:ring-accent/60 relative ml-auto size-6 cursor-pointer overflow-hidden rounded-md border border-line-2 focus-within:ring-2" title="Custom color">
        <span className="absolute inset-0" style={{ background: value }} />
        <input type="color" aria-label={`Custom ${label}`} value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

// ---------------- Menu ----------------
export function Menu({ trigger, children, align = "end", width = 240 }: { trigger: (open: boolean, toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: "start" | "end"; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger(open, () => setOpen((o) => !o))}
      {open && (
        <div role="menu" style={{ width }} className={cn("absolute top-full z-50 mt-1.5 animate-pop-in rounded-xl border border-line-2 bg-surface-2 p-1.5 shadow-[var(--shadow-pop)]", align === "end" ? "right-0" : "left-0")}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon, label, hint, onClick, danger, disabled }: { icon?: ReactNode; label: ReactNode; hint?: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "focus-ring flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
        danger ? "text-err hover:bg-err/10" : "text-fg hover:bg-surface-3",
      )}
    >
      {icon && <span className={danger ? "text-err" : "text-fg-2"}>{icon}</span>}
      <span className="flex-1">{label}</span>
      {hint && <span className="text-[11.5px] text-fg-3">{hint}</span>}
    </button>
  );
}

export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">{children}</p>
);
export const MenuSeparator = () => <div className="my-1.5 h-px bg-line" />;

// ---------------- Dialog ----------------
export function Dialog({ open, onClose, title, description, children, footer, width = 520 }: {
  open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex animate-fade-in items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" style={{ maxWidth: width }} className="w-full animate-pop-in rounded-2xl border border-line-2 bg-surface shadow-[var(--shadow-pop)]">
        <div className="px-6 pt-5">
          <h2 className="text-[16px] font-semibold text-fg">{title}</h2>
          {description && <p className="mt-1.5 text-[13px] leading-relaxed text-fg-2">{description}</p>}
        </div>
        {children && <div className="px-6 pt-4">{children}</div>}
        <div className="mt-5 flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>
      </div>
    </div>
  );
}

// ---------------- Progress ----------------
export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-line", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line-2 bg-surface-3 px-1.5 font-sans text-[11px] font-medium text-fg-2">{children}</kbd>;
}
