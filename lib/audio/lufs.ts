// BS.1770-4 integrated loudness, measured the way libebur128 does it:
// a K-weighting high-shelf plus RLB high-pass designed for the file's own
// sample rate (bilinear transform, pre-warped at the corner frequencies),
// mean-square energy over 400 ms blocks on a 100 ms hop, then the -70 LUFS
// absolute gate and the -10 LU relative gate.

import type { AudioData } from "./types";
import { yieldToUi } from "./util";

export type LoudnessReport = {
  /** Integrated loudness in LUFS, or null when nothing survives the gates
   * (digital silence, or a file too quiet to measure). */
  integrated: number | null;
  /** Highest sample, dBFS. */
  samplePeakDb: number;
  /** Highest sample of the 4x oversampled signal, dBTP — the BS.1770-4
   * "true peak" estimate. Computed only when asked; NEGATIVE_INFINITY
   * otherwise. */
  truePeakDb: number;
  gatedBlocks: number;
  totalBlocks: number;
};

export const ABSOLUTE_GATE_LUFS = -70;
export const RELATIVE_GATE_LU = -10;
const BLOCK_SECONDS = 0.4;
const HOP_SECONDS = 0.1;

export type Coeffs = { b0: number; b1: number; b2: number; a1: number; a2: number };

// BS.1770 pre-filter corner data (libebur128 constants).
const SHELF = { f0: 1681.9744509555319, G: 3.999843853973347, Q: 0.7071752369554196 };
const RLB = { f0: 38.13547087602444, Q: 0.5003270373238773 };

export function shelfCoeffs(sampleRate: number): Coeffs {
  const k = Math.tan((Math.PI * SHELF.f0) / sampleRate);
  const vh = Math.pow(10, SHELF.G / 20);
  const vb = Math.pow(vh, 0.4996667741545416);
  const a0 = 1 + k / SHELF.Q + k * k;
  return {
    b0: (vh + (vb * k) / SHELF.Q + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / SHELF.Q + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / SHELF.Q + k * k) / a0,
  };
}

export function rlbCoeffs(sampleRate: number): Coeffs {
  const k = Math.tan((Math.PI * RLB.f0) / sampleRate);
  const a0 = 1 + k * RLB.Q + k * k;
  return {
    b0: 1 / a0,
    b1: -2 / a0,
    b2: 1 / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k * RLB.Q + k * k) / a0,
  };
}

function biquad(input: Float32Array, c: Coeffs, out: Float32Array): void {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const xn = input[i];
    const yn = c.b0 * xn + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    out[i] = yn;
    x2 = x1;
    x1 = xn;
    y2 = y1;
    y1 = yn;
  }
}

/** BS.1770-4 channel weights: front and centre count 1.0, surrounds 1.41. */
export function weightsFor(count: number): number[] {
  if (count <= 3) return new Array(count).fill(1);
  return Array.from({ length: count }, (_, i) => (i >= 3 ? 1.41 : 1));
}

export function lufsOf(power: number): number {
  return -0.691 + 10 * Math.log10(power);
}

function meanOf(values: number[]): number {
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

// --- 4x oversampled true peak (the BS.1770-4 interpolator) -------------------
// The true peak is the highest sample of the signal after 4x oversampling, so
// inter-sample peaks count. The spec interpolates with a dedicated FIR; this
// measures the same grid with a Hann-windowed sinc polyphase kernel (16 taps
// per phase), within a fraction of a dB of the reference filters.

export const TP_TAPS = 16;

function tpKernel(phase: number): Float64Array {
  const k = new Float64Array(TP_TAPS);
  const centre = (TP_TAPS - 1) / 2;
  let dc = 0;
  for (let i = 0; i < TP_TAPS; i++) {
    const t = i - centre - phase / 4;
    const sinc = t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t);
    const w = 0.5 * (1 + Math.cos((Math.PI * (i - centre)) / (centre + 1)));
    k[i] = sinc * w;
    dc += k[i];
  }
  for (let i = 0; i < TP_TAPS; i++) k[i] /= dc;
  return k;
}

export const TP_KERNELS = [tpKernel(0), tpKernel(1), tpKernel(2), tpKernel(3)];

/** True-peak estimate of one channel: the largest |sample| on the 4x
 * oversampled grid, streamed through the polyphase kernels. */
function truePeakOfChannel(x: Float32Array): number {
  const ring = new Float64Array(TP_TAPS);
  let pos = 0;
  let max = 0;
  const lookahead = (TP_TAPS - 1) / 2;
  for (let m = 0; m < x.length + lookahead; m++) {
    if (m < x.length) {
      ring[pos] = x[m];
      pos = (pos + 1) % TP_TAPS;
    }
    const i = m - lookahead; // the input sample this grid point is centred on
    if (i < 0 || i >= x.length) continue;
    for (let p = 0; p < 4; p++) {
      const h = TP_KERNELS[p];
      let acc = 0;
      for (let t = 0; t < TP_TAPS; t++) {
        acc += h[t] * ring[(pos - 1 - t + 2 * TP_TAPS) % TP_TAPS];
      }
      const a = acc < 0 ? -acc : acc;
      if (a > max) max = a;
    }
  }
  return max;
}

/** Measure one decoded file. Yields to the UI between channels and reports
 * filtering progress through onProgress (0..1). */
export async function measureLoudness(
  data: AudioData,
  onProgress?: (fraction: number) => void,
  opts?: { truePeak?: boolean },
): Promise<LoudnessReport> {
  const channels = data.channels;
  const sampleRate = data.sampleRate > 0 ? data.sampleRate : 48000;
  const length = channels.length ? channels[0].length : 0;
  const subLen = Math.max(1, Math.round(HOP_SECONDS * sampleRate));
  const numSub = Math.floor(length / subLen);
  const weights = weightsFor(channels.length);
  const subPowers: Float64Array[] = [];
  let peak = 0;
  const tpPeaks = opts?.truePeak ? new Float64Array(channels.length) : null;

  for (let c = 0; c < channels.length; c++) {
    const x = channels[c];
    if (tpPeaks) tpPeaks[c] = truePeakOfChannel(x);
    for (let i = 0; i < x.length; i++) {
      const a = x[i] < 0 ? -x[i] : x[i];
      if (a > peak) peak = a;
    }
    if (numSub > 0) {
      const stage1 = new Float32Array(x.length);
      biquad(x, shelfCoeffs(sampleRate), stage1);
      const stage2 = new Float32Array(x.length);
      biquad(stage1, rlbCoeffs(sampleRate), stage2);
      const sub = new Float64Array(numSub);
      for (let b = 0; b < numSub; b++) {
        const start = b * subLen;
        const end = start + subLen;
        let sum = 0;
        for (let i = start; i < end; i++) sum += stage2[i] * stage2[i];
        sub[b] = sum / subLen;
      }
      subPowers.push(sub);
    } else {
      subPowers.push(new Float64Array(0));
    }
    onProgress?.((c + 1) / Math.max(1, channels.length));
    await yieldToUi();
  }

  // A 400 ms block is four consecutive 100 ms sub-blocks of equal length, so
  // its mean square is the average of the four sub-block mean squares.
  const totalBlocks = numSub >= 4 ? numSub - 3 : 0;
  const energies: number[] = [];
  for (let k = 0; k + 3 < numSub; k++) {
    let e = 0;
    for (let c = 0; c < channels.length; c++) {
      const mean =
        (subPowers[c][k] + subPowers[c][k + 1] + subPowers[c][k + 2] + subPowers[c][k + 3]) / 4;
      e += weights[c] * mean;
    }
    energies.push(e);
  }

  const samplePeakDb = peak > 0 ? 20 * Math.log10(peak) : Number.NEGATIVE_INFINITY;
  let tpPeak = 0;
  if (tpPeaks) {
    for (let c = 0; c < tpPeaks.length; c++) {
      if (tpPeaks[c] > tpPeak) tpPeak = tpPeaks[c];
    }
  }
  let integrated: number | null = null;
  let gatedBlocks = 0;
  if (energies.length) {
    const aboveAbs = energies.filter((e) => e > 0 && lufsOf(e) > ABSOLUTE_GATE_LUFS);
    if (aboveAbs.length) {
      const relGate = lufsOf(meanOf(aboveAbs)) + RELATIVE_GATE_LU;
      const kept = energies.filter((e) => e > 0 && lufsOf(e) > relGate);
      gatedBlocks = kept.length;
      integrated = lufsOf(meanOf(kept.length ? kept : aboveAbs));
    }
  }
  onProgress?.(1);
  return {
    integrated,
    samplePeakDb,
    truePeakDb: tpPeak > 0 ? 20 * Math.log10(tpPeak) : Number.NEGATIVE_INFINITY,
    gatedBlocks,
    totalBlocks,
  };
}
