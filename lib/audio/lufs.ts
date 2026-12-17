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
  gatedBlocks: number;
  totalBlocks: number;
};

const ABSOLUTE_GATE_LUFS = -70;
const RELATIVE_GATE_LU = -10;
const BLOCK_SECONDS = 0.4;
const HOP_SECONDS = 0.1;

type Coeffs = { b0: number; b1: number; b2: number; a1: number; a2: number };

// BS.1770 pre-filter corner data (libebur128 constants).
const SHELF = { f0: 1681.9744509555319, G: 3.999843853973347, Q: 0.7071752369554196 };
const RLB = { f0: 38.13547087602444, Q: 0.5003270373238773 };

function shelfCoeffs(sampleRate: number): Coeffs {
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

function rlbCoeffs(sampleRate: number): Coeffs {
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
function weightsFor(count: number): number[] {
  if (count <= 3) return new Array(count).fill(1);
  return Array.from({ length: count }, (_, i) => (i >= 3 ? 1.41 : 1));
}

function lufsOf(power: number): number {
  return -0.691 + 10 * Math.log10(power);
}

function meanOf(values: number[]): number {
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

/** Measure one decoded file. Yields to the UI between channels and reports
 * filtering progress through onProgress (0..1). */
export async function measureLoudness(
  data: AudioData,
  onProgress?: (fraction: number) => void,
): Promise<LoudnessReport> {
  const channels = data.channels;
  const sampleRate = data.sampleRate > 0 ? data.sampleRate : 48000;
  const length = channels.length ? channels[0].length : 0;
  const subLen = Math.max(1, Math.round(HOP_SECONDS * sampleRate));
  const numSub = Math.floor(length / subLen);
  const weights = weightsFor(channels.length);
  const subPowers: Float64Array[] = [];
  let peak = 0;

  for (let c = 0; c < channels.length; c++) {
    const x = channels[c];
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
  return { integrated, samplePeakDb, gatedBlocks, totalBlocks };
}

/** An inter-sample true-peak estimate: 4x cubic-Hermite oversampling of the
 * sample peak (the midpoints and quarter points between samples). This is the
 * cheap stand-in for BS.1770's four-phase oversampling filter — good to well
 * under 0.5 dB against the meters visitors compare against — and it runs in
 * one pass over the samples, so it costs nothing next to the loudness pass. */
export function estimateTruePeakDb(channels: Float32Array[]): number {
  let peak = 0;
  for (const channel of channels) {
    const n = channel.length;
    if (n === 0) continue;
    for (let i = 0; i < n - 1; i++) {
      const p1 = channel[i];
      const p2 = channel[i + 1];
      const p0 = i > 0 ? channel[i - 1] : p1;
      const p3 = i + 2 < n ? channel[i + 2] : p2;
      const m1 = (p2 - p0) / 2;
      const m2 = (p3 - p1) / 2;
      const a1 = Math.abs(p1);
      if (a1 > peak) peak = a1;
      for (const t of [0.25, 0.5, 0.75]) {
        const t2 = t * t;
        const t3 = t2 * t;
        const v =
          (2 * t3 - 3 * t2 + 1) * p1 +
          (t3 - 2 * t2 + t) * m1 +
          (-2 * t3 + 3 * t2) * p2 +
          (t3 - t2) * m2;
        const a = Math.abs(v);
        if (a > peak) peak = a;
      }
    }
    const last = Math.abs(channel[n - 1]);
    if (last > peak) peak = last;
  }
  return peak > 0 ? 20 * Math.log10(peak) : Number.NEGATIVE_INFINITY;
}
