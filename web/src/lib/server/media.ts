import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import { CONFIG } from "./config";
import { run } from "./process";
import type { MediaInfo } from "../types";

export class MediaError extends Error {}

interface ProbeStream {
  codec_type: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  r_frame_rate?: string;
  tags?: Record<string, string>;
  side_data_list?: { rotation?: number }[];
}

export async function probe(file: string, originalName: string, size: number): Promise<MediaInfo> {
  const r = await run(CONFIG.ffprobe, ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file]);
  if (r.code !== 0) throw new MediaError("This file could not be read as a video.");
  let data: { streams?: ProbeStream[]; format?: { duration?: string } };
  try {
    data = JSON.parse(r.stdout);
  } catch {
    throw new MediaError("This file could not be read as a video.");
  }
  const streams = data.streams ?? [];
  const v = streams.find((s) => s.codec_type === "video");
  const a = streams.find((s) => s.codec_type === "audio");
  if (!v || !v.width || !v.height) throw new MediaError("No video track was found in this file.");
  const duration = Number(data.format?.duration ?? 0);
  if (!Number.isFinite(duration) || duration <= 0) throw new MediaError("Could not determine the video length.");

  const rot = Math.abs(Number(v.tags?.rotate ?? v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0)) % 180;
  const [w, h] = rot === 90 ? [v.height, v.width] : [v.width, v.height];
  const fr = (v.avg_frame_rate && v.avg_frame_rate !== "0/0" ? v.avg_frame_rate : v.r_frame_rate) ?? "30/1";
  const [n, d] = fr.split("/").map(Number);
  const fps = d ? n / d : n || 30;

  return {
    originalName,
    originalFile: "",
    size,
    duration,
    width: w,
    height: h,
    fps: Math.round(fps * 1000) / 1000,
    hasAudio: Boolean(a),
  };
}

/** Browser-friendly H.264 proxy (long side ≤ 1280, 1 s keyframes for snappy seeking). */
export async function makePreview(input: string, output: string, duration: number, onProgress: (p: number) => void) {
  const scale = "scale='if(gte(iw,ih),min(1280,iw),-2)':'if(gte(iw,ih),-2,min(1280,ih))'";
  const r = await run(
    CONFIG.ffmpeg,
    ["-v", "error", "-nostdin", "-y", "-i", input, "-map", "0:v:0", "-map", "0:a:0?", "-vf", `${scale},format=yuv420p`,
     "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-g", "30", "-keyint_min", "15",
     "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", "-progress", "pipe:1", output],
    {
      onStdoutLine: (l) => {
        const m = /^out_time_us=(\d+)/.exec(l);
        if (m) onProgress(Math.min(1, Number(m[1]) / 1e6 / duration));
      },
    },
  );
  if (r.code !== 0) throw new MediaError("Could not prepare a preview of this video. " + tail(r.stderr));
}

export async function makePoster(input: string, output: string, duration: number) {
  const at = Math.min(0.5, duration / 2).toFixed(2);
  const r = await run(CONFIG.ffmpeg, ["-v", "error", "-nostdin", "-y", "-ss", at, "-i", input, "-frames:v", "1",
    "-vf", "scale='if(gte(iw,ih),640,-2)':'if(gte(iw,ih),-2,640)'", "-q:v", "4", output]);
  if (r.code !== 0) throw new MediaError("Could not create a thumbnail. " + tail(r.stderr));
}

/** Peak envelope at 100 points per second, scaled to 0..255. */
export async function makeWaveform(input: string, output: string) {
  const RATE = 8000;
  const PER_SEC = 100;
  const r = await new Promise<Buffer>((resolve, reject) => {
    const p = spawn(CONFIG.ffmpeg, ["-v", "error", "-nostdin", "-i", input, "-vn", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"]);
    const chunks: Buffer[] = [];
    p.stdout.on("data", (c: Buffer) => chunks.push(c));
    p.on("error", reject);
    p.on("close", (code: number) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new MediaError("Could not read the audio track."))));
  });
  const samples = new Float32Array(r.buffer, r.byteOffset, Math.floor(r.byteLength / 4));
  const step = RATE / PER_SEC;
  const n = Math.ceil(samples.length / step);
  const peaks = new Array<number>(n);
  let max = 1e-6;
  for (let i = 0; i < n; i++) {
    let pk = 0;
    const end = Math.min(samples.length, (i + 1) * step);
    for (let j = i * step; j < end; j++) {
      const v = Math.abs(samples[j]);
      if (v > pk) pk = v;
    }
    peaks[i] = pk;
    if (pk > max) max = pk;
  }
  // perceptual scaling (sqrt) so quiet speech stays visible
  const out = peaks.map((p) => Math.round(Math.sqrt(p / max) * 255));
  await fs.writeFile(output, JSON.stringify({ perSecond: PER_SEC, peaks: out }));
}

export const tail = (s: string) => s.trim().split("\n").slice(-3).join(" ").slice(-300);
