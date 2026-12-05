"""Audio I/O and rule-based speech synthesis (espeak-ng). No machine learning."""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

SR = 16000


class AlignerError(RuntimeError):
    pass


def require(binary: str) -> str:
    path = shutil.which(binary)
    if not path:
        raise AlignerError(f"Required program '{binary}' is not installed.")
    return path


def load_media_audio(path: str) -> np.ndarray:
    """Decode any audio/video file to mono 16 kHz float32 using ffmpeg."""
    ffmpeg = require("ffmpeg")
    proc = subprocess.run(
        [ffmpeg, "-v", "error", "-nostdin", "-i", path, "-vn", "-ac", "1", "-ar", str(SR),
         "-f", "f32le", "-"], capture_output=True)
    if proc.returncode != 0:
        raise AlignerError("Could not read audio from the media file: "
                           + proc.stderr.decode(errors="ignore").strip()[-400:])
    audio = np.frombuffer(proc.stdout, dtype=np.float32)
    if audio.size < SR // 2:
        raise AlignerError("The media file has no usable audio track.")
    return audio


def _synth_one(text: str, voice: str, rate: int) -> np.ndarray:
    espeak = require("espeak-ng")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        out = tmp.name
    try:
        proc = subprocess.run([espeak, "-v", voice, "-s", str(rate), "-w", out, "--", text],
                              capture_output=True)
        if proc.returncode != 0:
            raise AlignerError(f"Speech synthesis failed for '{text}'.")
        data, sr = sf.read(out, dtype="float32")
    finally:
        os.unlink(out)
    if data.ndim > 1:
        data = data.mean(axis=1)
    if sr != SR:
        g = np.gcd(sr, SR)
        data = resample_poly(data, SR // g, sr // g).astype(np.float32)
    return _trim_silence(data)


def _trim_silence(x: np.ndarray, thresh: float = 0.01) -> np.ndarray:
    idx = np.flatnonzero(np.abs(x) > thresh)
    if idx.size == 0:
        return x[:SR // 20]
    pad = SR // 100  # keep 10 ms of context
    return x[max(0, idx[0] - pad): idx[-1] + pad]


def synthesize_words(spoken: list[str], pauses: list[float], voice: str = "en-us",
                     rate: int = 175) -> tuple[np.ndarray, list[tuple[int, int]]]:
    """Synthesize each word separately and concatenate.

    Returns the synthetic signal and the exact (start, end) sample of every word.
    """
    with ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as pool:
        clips = list(pool.map(lambda w: _synth_one(w, voice, rate), spoken))
    parts, bounds, pos = [], [], 0
    for clip, pause in zip(clips, pauses):
        bounds.append((pos, pos + clip.size))
        parts.append(clip)
        pos += clip.size
        gap = int((0.02 + pause) * SR)
        parts.append(np.zeros(gap, dtype=np.float32))
        pos += gap
    return np.concatenate(parts), bounds
