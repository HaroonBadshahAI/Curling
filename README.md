# Cueline

**Word-perfect captions from your script.** Upload a talking video (up to 90 s), paste the narration script, and Cueline times every word to the voiceover. Fine-tune timing in an editor, then export an MP4 with burned-in captions or subtitle files.

No AI models, no cloud APIs: alignment uses rule-based speech synthesis plus classic signal processing, and everything runs on your own machine.

> **Status: Phase 1.** Upload → script → sync → edit → export, with clean word-highlight captions. Phase 2 adds the animated caption styles (keyword pop, text behind the speaker, callout cards, and more).

---

## Features

- **Upload**: MP4, MOV, M4V, WebM, MKV up to 90 s (HEVC/4K/iPhone supported). Streamed to disk, validated (length, audio track, readable), with a fast H.264 preview built automatically.
- **Script → sync**: paste or import `.txt`. Spelling, punctuation and line breaks are preserved. Syncing a 90 s video takes about 4 s.
- **Smart caption grouping**: phrase-aware splitting that balances caption lengths, prefers commas and pauses, and never ends a caption on words like “a / the / of”.
- **Editor**
  - live preview, identical to the export (one shared renderer)
  - caption list: click to jump, double-click to edit text, join/split captions
  - timeline with waveform: drag word edges or whole words; Ctrl+scroll to zoom; scrub the playhead
  - word inspector: exact start/end fields with ±20 ms nudges
  - words whose timing looks doubtful are flagged for a quick check
  - undo/redo, autosave, keyboard shortcuts (`?`)
  - style: 3 presets, size, weight, case, colors, active-word highlight (box or color), background, position, caption length
- **Export**: MP4 (1080p or original resolution, H.264 + AAC), SRT, WebVTT with word timing, JSON (every word), plain text.

## How alignment works (no AI)

`aligner/cueline_aligner`:

1. Decode audio with ffmpeg; detect speech regions from energy (adaptive threshold).
2. Estimate the speaker’s pace; synthesize the script **word by word** with **espeak-ng** (rule-based formant synthesis), so every word boundary in the synthetic track is known exactly.
3. Compute MFCC + delta + energy features for both tracks.
4. Align them with **banded Dynamic Time Warping** (numba-accelerated).
5. Project each synthetic word boundary through the warping path onto the real audio, then snap word edges to detected pauses.
6. Score each word’s confidence (voicing + duration plausibility) so the editor can flag places to double-check.

**Measured on the sample clip** (10 s, 39 words): median error 50 ms against an independent recognizer. Where pauses allow checking a word’s start directly from the waveform, the aligner is within ~20 ms; the recognizer used as reference is itself only good to about ±60 ms. **On a 92 s stress test**, the same sentence aligns within a median 40 ms across 9 repetitions, in 3.5 s.

**Known limits:** the script must match what is spoken. Extra or missing sentences only distort timing locally, and the affected words are flagged. Loud background music reduces accuracy. English voice by default (`--voice` accepts any espeak-ng language).

## Project layout

```
aligner/                 Python alignment engine (CLI: python -m cueline_aligner MEDIA SCRIPT -o out.json)
  cueline_aligner/       text parsing, synthesis, DSP/DTW, alignment
  tests/benchmark.py     accuracy benchmark against reference timings
web/                     Next.js app (UI + API)
  src/lib/               shared model, caption grouping/formats, caption renderer
  src/lib/server/        storage, media (ffmpeg), jobs, export renderer
  src/app/api/           REST endpoints
  src/components/        dashboard, workspace steps, editor
data/                    runtime data (created automatically, git-ignored)
```

## Setup

Requirements: **Node 20+**, **Python 3.10+**, **ffmpeg/ffprobe**, **espeak-ng**.

```bash
# system tools (Debian/Ubuntu; on macOS: brew install ffmpeg espeak-ng)
sudo apt-get install -y ffmpeg espeak-ng

# alignment engine
pip install -r aligner/requirements.txt

# web app
cd web
npm install
npm run dev            # http://localhost:3000
# production
npm run build && npm start
```

Optional settings are in `web/.env.example`.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/projects` | list projects |
| POST | `/api/projects` | upload (raw body, `x-file-name` header) |
| GET/PATCH/DELETE | `/api/projects/:id` | read / save edits (`name`, `script`, `words`, `breaks`, `style`) / delete |
| POST | `/api/projects/:id/align` | save script and start syncing |
| GET | `/api/projects/:id/media/:kind` | `preview` (range requests), `poster`, `waveform` |
| GET | `/api/projects/:id/export/:format` | `srt`, `vtt`, `json`, `txt` |
| POST/GET | `/api/projects/:id/render` | start MP4 export / download it |

## Before a public launch

- **Accounts and storage**: projects currently live on local disk with no authentication. Add auth, per-user storage (e.g. S3) and retention/cleanup.
- **Job queue**: jobs run in-process (max 2 at a time). Use a real queue/worker for multiple servers.
- **Rate limits and quotas** on uploads and exports.
- **Licenses**: espeak-ng is GPL-3.0 and is called as a separate program (not linked); Inter fonts are OFL. Review for your distribution model.
