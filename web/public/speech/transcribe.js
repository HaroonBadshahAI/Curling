// Dedicated module worker. The native runtime starts its own WASM pthreads.
import createModule from "./main.js";
const modelUrl = "/speech/ggml-tiny.en-q5_1.bin";
self.onmessage = async ({ data: samples }) => {
  const status = message => self.postMessage({ status: message });
  try {
    status("Loading English speech model…");
    const cache = await self.caches?.open("cueline-whisper-q5-v1").catch(() => undefined);
    const cached = await cache?.match(modelUrl).catch(() => undefined);
    const response = cached ?? await fetch(modelUrl);
    if (!response.ok) throw new Error("Could not download the speech model.");
    const bytes = await response.arrayBuffer();
    if (!cached) {
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const hex = Array.from(digest, n => n.toString(16).padStart(2, "0")).join("");
      if (hex !== "c77c5766f1cef09b6b7d47f21b546cbddd4157886b3b5d6d4f709e91e66c7c2b") throw new Error("Incomplete model download. Try again.");
      await cache?.put(modelUrl, new Response(bytes)).catch(() => undefined);
    }
    status("Transcribing on this device…");
    const print = line => {
      if (line.startsWith("remotion_final:")) {
        const result = JSON.parse(line.slice("remotion_final:".length));
        self.postMessage({ text: result.transcription.map(s => s.text.trim()).join(" ").trim() });
      }
    };
    const runtime = await createModule({ print, printErr: print, onAbort: () => self.postMessage({ error: "This device could not run the speech model." }) });
    runtime.FS_createDataFile("/", "tiny.en.bin", new Uint8Array(bytes), true, false);
    runtime.full_default("tiny.en.bin", samples, "tiny.en", "en", Math.min(4, navigator.hardwareConcurrency || 2), false);
  } catch (error) {
    self.postMessage({ error: error.message || "Transcription failed. Please try again." });
  }
};
