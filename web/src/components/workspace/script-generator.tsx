"use client";
import { AudioLines } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mediaUrl } from "@/lib/client/api";
import { Button } from "../ui/controls";

export function ScriptGenerator({ id, preparing, onTranscript }: {
  id: string;
  preparing: boolean;
  onTranscript: (text: string) => Promise<void>;
}) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  const generate = async () => {
    if (current.current) return;
    setError("");
    if (!window.crossOriginIsolated || !window.Worker || typeof SharedArrayBuffer === "undefined") {
      setError("Open this page directly in a browser that supports isolated WebAssembly, or use your own script below.");
      return;
    }
    const task = new AbortController();
    current.current = task;
    let worker: Worker | undefined;
    try {
      setStatus("Reading the audio…");
      const response = await fetch(mediaUrl(id, "speech"), { signal: task.signal });
      if (!response.ok) throw new Error("The audio is unavailable. Try again when the preview is ready.");
      const audio = await response.arrayBuffer();
      const samples = Float32Array.from(new Int16Array(audio), sample => sample / 32768);
      task.signal.throwIfAborted();
      worker = new Worker("/speech/transcribe.js", { type: "module" });
      const text = await new Promise<string>((resolve, reject) => {
        task.signal.addEventListener("abort", () => reject(new Error("Cancelled")), { once: true });
        worker!.onerror = () => reject(new Error("The speech model could not run on this device. Try again or use your own script."));
        worker!.onmessage = ({ data }) => {
          if (task.signal.aborted) return;
          if (data.error) reject(new Error(data.error));
          else if (typeof data.text === "string") resolve(data.text.trim());
          else if (data.status) setStatus(data.status);
        };
        worker!.postMessage(samples, [samples.buffer]);
      });
      if (!text) throw new Error("No speech was recognized. Try a clip with clearer English speech or use your own script.");
      await onTranscript(text);
    } catch (e) {
      if (!task.signal.aborted) setError((e as Error).message);
    } finally {
      worker?.terminate();
      current.current = null;
      if (!task.signal.aborted) setStatus("");
    }
  };

  return <div className="mt-5">
    {status ? <div className="flex items-center gap-3">
      <p role="status" className="text-sm text-fg">{status}</p>
      <Button size="sm" variant="ghost" onClick={() => { current.current?.abort(); setStatus(""); }}>Cancel</Button>
    </div> : <Button variant="primary" size="lg" disabled={preparing} icon={<AudioLines className="size-4" />} onClick={generate}>
      {preparing ? "Preparing audio…" : "Generate captions from video"}
    </Button>}
    {error && <p className="mt-3 text-sm text-warn" role="alert">{error}</p>}
    <p className="mt-3 text-xs leading-relaxed text-fg-2">English speech recognition runs on your device. The first use downloads a 31 MiB model.</p>
  </div>;
}
