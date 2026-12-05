"use client";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { create } from "zustand";
import { cn } from "./cn";

type Tone = "info" | "success" | "error";
interface Toast { id: number; tone: Tone; title: string; body?: string }

const useToasts = create<{ items: Toast[]; push: (t: Omit<Toast, "id">) => void; dismiss: (id: number) => void }>((set) => ({
  items: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items.slice(-3), { ...t, id }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((x) => x.id !== id) })), t.tone === "error" ? 7000 : 4000);
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
}));

export const toast = {
  info: (title: string, body?: string) => useToasts.getState().push({ tone: "info", title, body }),
  success: (title: string, body?: string) => useToasts.getState().push({ tone: "success", title, body }),
  error: (title: string, body?: string) => useToasts.getState().push({ tone: "error", title, body }),
};

const ICON = { info: Info, success: CheckCircle2, error: AlertTriangle };

export function Toaster() {
  const { items, dismiss } = useToasts();
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[360px] flex-col gap-2" role="status" aria-live="polite">
      {items.map((t) => {
        const Icon = ICON[t.tone];
        return (
          <div key={t.id} className="pointer-events-auto flex animate-pop-in gap-3 rounded-xl border border-line-2 bg-surface-2 p-3.5 shadow-[var(--shadow-pop)]">
            <Icon className={cn("mt-0.5 size-4 shrink-0", t.tone === "success" && "text-ok", t.tone === "error" && "text-err", t.tone === "info" && "text-fg-2")} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-fg">{t.title}</p>
              {t.body && <p className="mt-0.5 text-[12.5px] leading-relaxed text-fg-2">{t.body}</p>}
            </div>
            <button onClick={() => dismiss(t.id)} className="focus-ring -m-1 h-6 w-6 rounded-md p-1 text-fg-3 hover:bg-surface-3 hover:text-fg" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
