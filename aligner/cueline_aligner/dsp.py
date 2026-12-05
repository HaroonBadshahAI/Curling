"""Signal processing: MFCC features, energy-based voice activity, and banded DTW.

All classic DSP – deterministic, no trained models.
"""
from __future__ import annotations

import numpy as np
from numba import njit
from scipy.fft import dct

from .audio import SR

HOP = 160          # 10 ms
WIN = 400          # 25 ms
NFFT = 512
N_MELS = 40
N_MFCC = 13


def _mel_filterbank() -> np.ndarray:
    def hz2mel(f): return 2595 * np.log10(1 + f / 700)
    def mel2hz(m): return 700 * (10 ** (m / 2595) - 1)
    mels = np.linspace(hz2mel(60), hz2mel(7600), N_MELS + 2)
    bins = np.floor((NFFT + 1) * mel2hz(mels) / SR).astype(int)
    fb = np.zeros((N_MELS, NFFT // 2 + 1), dtype=np.float32)
    for m in range(1, N_MELS + 1):
        l, c, r = bins[m - 1], bins[m], bins[m + 1]
        fb[m - 1, l:c] = (np.arange(l, c) - l) / max(1, c - l)
        fb[m - 1, c:r] = (r - np.arange(c, r)) / max(1, r - c)
    return fb


_FB = _mel_filterbank()


def frames(x: np.ndarray) -> np.ndarray:
    n = 1 + max(0, (x.size - WIN)) // HOP
    pad = np.zeros(WIN + HOP * n, dtype=np.float32)
    pad[:x.size] = x
    idx = np.arange(WIN)[None, :] + HOP * np.arange(n)[:, None]
    return pad[idx]


def log_energy(x: np.ndarray) -> np.ndarray:
    f = frames(x)
    return 10 * np.log10(np.mean(f ** 2, axis=1) + 1e-10)


def features(x: np.ndarray) -> np.ndarray:
    """MFCC (c1..c12) + deltas + normalized energy, mean/variance normalized."""
    x = np.append(x[0], x[1:] - 0.97 * x[:-1]).astype(np.float32)
    f = frames(x) * np.hamming(WIN).astype(np.float32)
    spec = np.abs(np.fft.rfft(f, NFFT)) ** 2
    mel = np.log(spec @ _FB.T + 1e-8)
    mfcc = dct(mel, type=2, axis=1, norm="ortho")[:, 1:N_MFCC]
    delta = np.gradient(mfcc, axis=0)
    e = log_energy(x)
    e = np.clip(e - np.percentile(e, 98), -50, 0) / 10.0     # relative loudness
    feat = np.hstack([mfcc, 0.6 * delta, 1.5 * e[:, None]])
    mu = feat.mean(axis=0)
    sd = feat.std(axis=0) + 1e-6
    # Energy column keeps its absolute scale (silence must look like silence).
    out = (feat - mu) / sd
    out[:, -1] = 1.5 * e
    return out.astype(np.float32)


def voiced_mask(x: np.ndarray) -> np.ndarray:
    """Per-frame speech/non-speech decision from an adaptive energy threshold."""
    e = log_energy(x)
    floor = np.percentile(e, 10)
    peak = np.percentile(e, 97)
    thr = floor + 0.28 * (peak - floor)
    v = e > thr
    # close tiny gaps (<60 ms) and drop blips (<40 ms)
    v = _fill_runs(v, True, 6)
    v = ~_fill_runs(~v, True, 4)
    return v


def _fill_runs(v: np.ndarray, between_value: bool, max_len: int) -> np.ndarray:
    v = v.copy()
    n = v.size
    i = 0
    while i < n:
        if v[i] != between_value:
            j = i
            while j < n and v[j] != between_value:
                j += 1
            if 0 < i and j < n and (j - i) <= max_len:
                v[i:j] = between_value
            i = j
        else:
            i += 1
    return v


@njit(cache=True)
def _dtw_banded(a, b, band):
    n, m = a.shape[0], b.shape[0]
    d = a.shape[1]
    W = 2 * band + 1
    INF = 1e30
    cost = np.full((n, W), INF, dtype=np.float64)
    step = np.zeros((n, W), dtype=np.int8)
    slope = m / n
    for i in range(n):
        c = int(i * slope)
        for k in range(W):
            j = c - band + k
            if j < 0 or j >= m:
                continue
            dist = 0.0
            for t in range(d):
                diff = a[i, t] - b[j, t]
                dist += diff * diff
            dist = np.sqrt(dist)
            if i == 0 and j == 0:
                cost[i, k] = dist
                continue
            best = INF
            bs = 0
            if i > 0:
                cp = int((i - 1) * slope)
                kd = j - 1 - (cp - band)       # diagonal (i-1, j-1)
                if 0 <= kd < W and j > 0 and cost[i - 1, kd] < best:
                    best = cost[i - 1, kd]; bs = 0
                ku = j - (cp - band)           # vertical (i-1, j)
                if 0 <= ku < W and cost[i - 1, ku] + 0.1 * dist < best:
                    best = cost[i - 1, ku] + 0.1 * dist; bs = 1
            if k > 0 and j > 0 and cost[i, k - 1] + 0.1 * dist < best:   # horizontal (i, j-1)
                best = cost[i, k - 1] + 0.1 * dist; bs = 2
            cost[i, k] = best + dist
            step[i, k] = bs
    # backtrack from (n-1, m-1)
    path_j = np.zeros(n, dtype=np.int64)
    i = n - 1
    j = m - 1
    while i >= 0:
        path_j[i] = j          # keep the smallest j reached for this i
        c = int(i * slope)
        k = j - (c - band)
        if k < 0 or k >= W:
            break
        s = step[i, k]
        if i == 0 and j == 0:
            break
        if s == 0:
            i -= 1; j -= 1
        elif s == 1:
            i -= 1
        else:
            j -= 1
    return path_j, cost[n - 1, (m - 1) - (int((n - 1) * slope) - band)]


def dtw_map(real: np.ndarray, synth: np.ndarray, band_frames: int) -> np.ndarray:
    """Return, for each synthetic frame j, the matched real frame index."""
    path_j, _ = _dtw_banded(real, synth, band_frames)
    n, m = real.shape[0], synth.shape[0]
    synth_to_real = np.full(m, -1, dtype=np.int64)
    for i in range(n):          # first real frame that reaches each synthetic frame
        j = path_j[i]
        if synth_to_real[j] < 0:
            synth_to_real[j] = i
    # forward-fill gaps (horizontal moves)
    last = 0
    for j in range(m):
        if synth_to_real[j] < 0:
            synth_to_real[j] = last
        last = synth_to_real[j]
    return np.maximum.accumulate(synth_to_real)
