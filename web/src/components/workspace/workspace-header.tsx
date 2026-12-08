import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "../brand/logo";

export function WorkspaceHeader({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
      <Link href="/studio" className="focus-ring flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-fg-2 hover:bg-surface-3 hover:text-fg" aria-label="Back to projects">
        <ArrowLeft className="size-4" />
        <LogoMark size={22} />
      </Link>
      <div className="h-5 w-px bg-line-2" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-medium text-fg">{title}</div>
        {subtitle && <div className="truncate text-[11.5px] text-fg-3">{subtitle}</div>}
      </div>
      {right}
    </header>
  );
}

export function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const items = ["Upload", "Captions", "Edit & export"];
  return (
    <ol className="hidden items-center gap-2 md:flex" aria-label="Progress">
      {items.map((label, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li key={label} className="flex items-center gap-2">
            <span className={`flex size-5 items-center justify-center rounded-full text-[11px] font-semibold ${
              state === "done" ? "bg-accent text-white" : state === "current" ? "border border-accent text-accent" : "border border-line-2 text-fg-3"}`}>
              {state === "done" ? "✓" : n}
            </span>
            <span className={`text-[12.5px] ${state === "todo" ? "text-fg-3" : "text-fg"}`}>{label}</span>
            {n < items.length && <span className="mx-1 h-px w-6 bg-line-2" />}
          </li>
        );
      })}
    </ol>
  );
}
