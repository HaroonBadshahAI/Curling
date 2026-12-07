"use client";
import { useEffect, useRef, useState } from "react";
import { mediaUrl } from "@/lib/client/api";
import { LIMITS } from "@/lib/types";

export function ScriptGenerator({ id, disabled, apply }: { id: string; disabled: boolean; apply: (text: string) => void }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  const generate = async () => {
    if (current.current) return;
    setError("");
    if (!window.crossOriginIsolated || !window.Worker || !window.caches) {
      setError("On-device transcription needs a browser with isolated WebAssembly support. You can paste or import your script.");
      return;
    }
    const task = new AbortController();
    current.current = task;
    let worker: Worker | undefined;
    try {
      setStatus("Reading audio…");
      const response = await fetch(mediaUrl(id, "speech"), { signal: task.signal });
      if (!response.ok) throw new Error("The audio preview is unavailable.");
      const audio = await response.arrayBuffer();
      const samples = Float32Array.from(new Int16Array(audio), sample => sample / 32768);
      task.signal.throwIfAborted();
      worker = new Worker("/speech/transcribe.js", { type: "module" });
      const text = await new Promise<string>((resolve, reject) => {
        task.signal.addEventListener("abort", () => reject(new Error("Cancelled")), { once: true });
        worker!.onerror = () => reject(new Error("The speech worker could not run on this device."));
        worker!.onmessage = ({ data }) => {
          if (data.error) reject(new Error(data.error));
          else if (typeof data.text === "string") resolve(data.text);
          else if (data.status) setStatus(data.status);
        };
        worker!.postMessage(samples, [samples.buffer]);
      });
      if (!text) throw new Error("No speech was recognized. You can enter the narration manually.");
      setDraft(text.slice(0, LIMITS.maxScriptChars));
    } catch (e) {
      if (!task.signal.aborted) setError((e as Error).message);
    } finally {
      worker?.terminate();
      current.current = null;
      if (!task.signal.aborted) setStatus("");
    }
  };
  return <div className="mt-3 text-xs text-fg-2">
    {draft ? <div className="rounded-lg border border-line-2 bg-bg p-3">
      <p className="mb-2 max-h-24 overflow-auto">{draft}</p>
      <button type="button" className="focus-ring font-semibold text-accent" disabled={disabled} onClick={() => { apply(draft); setDraft(""); }}>Use this script</button>
      <button type="button" className="ml-4" onClick={() => setDraft("")}>Discard</button>
    </div> : status ? <div role="status">{status} <button type="button" className="ml-2 underline" onClick={() => { current.current?.abort(); setStatus(""); }}>Cancel</button></div> :
    <><button type="button" className="focus-ring rounded-md border border-line-2 px-3 py-2 font-semibold text-fg disabled:opacity-50" disabled={disabled} onClick={generate}>Generate script</button>
      <span className="ml-2">English · on device · 31 MiB first download</span></>}
    {error && <p className="mt-2 text-warn" role="alert">{error}</p>}
  </div>;
}
