"""Forced alignment of a known script to a voiceover – no AI models.

Pipeline
  1. Decode the media's audio (ffmpeg) and find where speech starts/ends (energy VAD).
  2. Estimate the speaker's pace and synthesize the script word-by-word with
     espeak-ng (rule-based formant synthesis) at that pace, so every word
     boundary in the synthetic track is known exactly.
  3. Extract MFCC features from both tracks and align them with banded
     Dynamic Time Warping.
  4. Project each synthetic word boundary through the warping path onto the
     real audio, then snap edges to detected speech/pause boundaries.
"""
from __future__ import annotations

import time
from dataclasses import asdict, dataclass

import numpy as np

from .audio import SR, AlignerError, load_media_audio, synthesize_words
from .dsp import HOP, dtw_map, features, voiced_mask
from .text import parse_script

FPS = SR / HOP  # feature frames per second (100)
MAX_SECONDS = 15 * 60


@dataclass
class AlignedWord:
    index: int
    text: str
    line: int
    start: float
    end: float
    confidence: float


def align(media_path: str, script_text: str, voice: str = "en-us", progress=None) -> dict:
    t0 = time.time()
    report = progress or (lambda stage, pct: None)

    script = parse_script(script_text)
    if not script.words:
        raise AlignerError("The script is empty.")

    report("Reading audio", 5)
    audio = load_media_audio(media_path)
    duration = audio.size / SR
    if duration > MAX_SECONDS:
        raise AlignerError("Media is longer than the supported maximum.")

    voiced = voiced_mask(audio)
    vidx = np.flatnonzero(voiced)
    if vidx.size == 0:
        raise AlignerError("No speech was detected in the audio.")
    lead = max(0, vidx[0] - 10)                    # 100 ms before first speech
    tail = min(voiced.size, vidx[-1] + 10)
    speech_secs = max(1.0, vidx.size / FPS)

    # Speaking pace (words per minute of voiced time), used to pace the synthesizer.
    wpm = len(script.words) / speech_secs * 60
    rate = int(np.clip(wpm * 0.95, 110, 320))

    report("Synthesizing reference", 20)
    synth, bounds = synthesize_words([w.spoken for w in script.words],
                                     [w.pause_after for w in script.words], voice, rate)

    report("Analyzing speech", 45)
    real_seg = audio[lead * HOP: tail * HOP + 400]
    fr = features(real_seg)
    fs = features(np.concatenate([np.zeros(SR // 10, np.float32), synth,
                                  np.zeros(SR // 10, np.float32)]))
    offset_synth = 10                               # the 100 ms pad above, in frames

    report("Aligning", 65)
    band = int(max(250, 0.18 * max(fr.shape[0], fs.shape[0])))
    s2r = dtw_map(fr, fs, band)

    def to_real(sample: int) -> int:
        j = min(fs.shape[0] - 1, offset_synth + sample // HOP)
        return int(s2r[j]) + lead

    # Per-frame distance along the path → confidence.
    real_frames = []
    for (s, e) in bounds:
        a, b = to_real(s), to_real(e)
        real_frames.append((a, max(a + 1, b)))

    report("Refining", 85)
    vm = voiced
    words: list[AlignedWord] = []
    n = vm.size
    # Expected real duration of each word = its synthetic duration × global pace ratio.
    synth_total = sum(e - s for s, e in bounds) / SR
    real_total = sum(b - a for a, b in real_frames) / FPS
    pace = real_total / max(1e-6, synth_total)
    for k, (w, (a, b)) in enumerate(zip(script.words, real_frames)):
        a = min(a, n - 1); b = min(max(b, a + 1), n)
        # Start: skip forward over silence (speaker hadn't started yet).
        sa = a
        while sa < b - 1 and not vm[sa]:
            sa += 1
        # End: pull back out of trailing silence (pause after the word).
        eb = b
        while eb > sa + 1 and not vm[eb - 1]:
            eb -= 1
        voiced_ratio = float(vm[a:b].mean()) if b > a else 0.0
        conf = float(np.clip(0.35 + 0.65 * voiced_ratio, 0, 1))
        # Words squeezed far below (or stretched far above) their expected length
        # usually mean the script and the audio disagree around here.
        s, e = bounds[k]
        expected = max(0.06, (e - s) / SR * pace)
        ratio = ((b - a) / FPS) / expected
        plaus = float(np.clip(min(ratio, 1 / max(ratio, 1e-6)) / 0.4, 0, 1))  # 1.0 inside [0.4x, 2.5x]
        conf = min(conf, 0.25 + 0.75 * plaus)
        words.append(AlignedWord(w.index, w.text, w.line, sa / FPS, eb / FPS, conf))

    # Enforce monotonic, non-overlapping, minimum-length words.
    min_len = 0.06
    for k, w in enumerate(words):
        if k > 0 and w.start < words[k - 1].end:
            w.start = words[k - 1].end
        if w.end < w.start + min_len:
            w.end = w.start + min_len
    for w in words:
        w.start = round(min(w.start, duration), 3)
        w.end = round(min(w.end, duration), 3)

    report("Done", 100)
    return {
        "version": 1,
        "engine": "cueline-dtw-1",
        "duration": round(duration, 3),
        "speech": {"start": round(lead / FPS, 3), "end": round(tail / FPS, 3),
                   "wordsPerMinute": round(wpm, 1)},
        "lines": script.lines,
        "words": [asdict(w) for w in words],
        "elapsed": round(time.time() - t0, 2),
    }
