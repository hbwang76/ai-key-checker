// Streaming BS.1770-4 integrated loudness, for inputs too long to hold in
// memory (a video's audio track). Same K-weighting, 400 ms blocks on a 100 ms
// hop, -70 LUFS absolute gate and -10 LU relative gate as lufs.ts, fed chunk
// by chunk: the biquad states, the 100 ms hop carry and the true-peak ring
// carry across pushes, so the number matches the whole-file meter.

import {
  ABSOLUTE_GATE_LUFS,
  RELATIVE_GATE_LU,
  TP_KERNELS,
  TP_TAPS,
  lufsOf,
  rlbCoeffs,
  shelfCoeffs,
  weightsFor,
  type Coeffs,
  type LoudnessReport,
} from "./lufs";

const HOP_SECONDS = 0.1;
const LOOKAHEAD = (TP_TAPS - 1) / 2;

type BiquadState = { x1: number; x2: number; y1: number; y2: number };

function newBiquad(): BiquadState {
  return { x1: 0, x2: 0, y1: 0, y2: 0 };
}

function step(state: BiquadState, c: Coeffs, xn: number): number {
  const yn = c.b0 * xn + c.b1 * state.x1 + c.b2 * state.x2 - c.a1 * state.y1 - c.a2 * state.y2;
  state.x2 = state.x1;
  state.x1 = xn;
  state.y2 = state.y1;
  state.y1 = yn;
  return yn;
}

function meanOf(values: number[]): number {
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export class StreamingLufs {
  private readonly shelf: Coeffs;
  private readonly rlb: Coeffs;
  private readonly subLen: number;
  private readonly weights: number[];
  private readonly shelfState: BiquadState[];
  private readonly rlbState: BiquadState[];
  private readonly hop: Float32Array[];
  private readonly subs: number[][];
  private readonly rings: Float64Array[];
  private readonly truePeak: boolean;
  private ringPos = 0;
  private fed = 0;
  private fill = 0;
  private subCount = 0;
  private samplePeak = 0;
  private tpMax = 0;

  constructor(sampleRate: number, channels: number, opts?: { truePeak?: boolean }) {
    this.shelf = shelfCoeffs(sampleRate);
    this.rlb = rlbCoeffs(sampleRate);
    this.subLen = Math.max(1, Math.round(HOP_SECONDS * sampleRate));
    this.weights = weightsFor(channels);
    this.truePeak = opts?.truePeak ?? true;
    this.shelfState = [];
    this.rlbState = [];
    this.hop = [];
    this.subs = [];
    this.rings = [];
    for (let c = 0; c < channels; c++) {
      this.shelfState.push(newBiquad());
      this.rlbState.push(newBiquad());
      this.hop.push(new Float32Array(this.subLen));
      this.subs.push([]);
      this.rings.push(new Float64Array(TP_TAPS));
    }
  }

  /** Feed one chunk. Every plane has the same length. */
  push(planes: Float32Array[]): void {
    const channels = Math.min(planes.length, this.subs.length);
    if (!channels || !planes[0].length) return;
    const n = planes[0].length;

    // K-weighted mean squares over rolling 100 ms sub-blocks.
    let i = 0;
    while (i < n) {
      const room = this.subLen - this.fill;
      const take = Math.min(room, n - i);
      for (let c = 0; c < channels; c++) {
        const x = planes[c];
        const s1 = this.shelfState[c];
        const s2 = this.rlbState[c];
        const hop = this.hop[c];
        for (let k = 0; k < take; k++) {
          hop[this.fill + k] = step(s2, this.rlb, step(s1, this.shelf, x[i + k]));
        }
      }
      this.fill += take;
      i += take;
      if (this.fill === this.subLen) {
        for (let c = 0; c < channels; c++) {
          const hop = this.hop[c];
          let sum = 0;
          for (let k = 0; k < this.subLen; k++) sum += hop[k] * hop[k];
          this.subs[c].push(sum / this.subLen);
        }
        this.subCount++;
        this.fill = 0;
      }
    }

    // Sample peak now, true peak on the 4x grid once the kernel's context
    // (its centre taps) has streamed in.
    for (let j = 0; j < n; j++) {
      for (let c = 0; c < channels; c++) {
        const v = planes[c][j];
        const a = v < 0 ? -v : v;
        if (a > this.samplePeak) this.samplePeak = a;
        if (this.truePeak) this.rings[c][this.ringPos] = v;
      }
      this.ringPos = (this.ringPos + 1) % TP_TAPS;
      if (this.truePeak && this.fed - LOOKAHEAD >= 0) this.evalTruePeak();
      this.fed++;
    }
  }

  private evalTruePeak(): void {
    for (let p = 0; p < 4; p++) {
      const h = TP_KERNELS[p];
      for (let c = 0; c < this.subs.length; c++) {
        const ring = this.rings[c];
        let acc = 0;
        for (let t = 0; t < TP_TAPS; t++) {
          acc += h[t] * ring[(this.ringPos - 1 - t + 2 * TP_TAPS) % TP_TAPS];
        }
        const a = acc < 0 ? -acc : acc;
        if (a > this.tpMax) this.tpMax = a;
      }
    }
  }

  /** The gates run on complete 400 ms blocks only, like the whole-file meter. */
  finish(): LoudnessReport {
    if (this.truePeak) {
      for (let m = this.fed; m < this.fed + LOOKAHEAD; m++) {
        if (m - LOOKAHEAD >= 0) this.evalTruePeak();
      }
    }
    const energies: number[] = [];
    for (let k = 0; k + 3 < this.subCount; k++) {
      let e = 0;
      for (let c = 0; c < this.subs.length; c++) {
        const s = this.subs[c];
        const mean = (s[k] + s[k + 1] + s[k + 2] + s[k + 3]) / 4;
        e += this.weights[c] * mean;
      }
      energies.push(e);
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

    return {
      integrated,
      samplePeakDb:
        this.samplePeak > 0 ? 20 * Math.log10(this.samplePeak) : Number.NEGATIVE_INFINITY,
      truePeakDb: this.tpMax > 0 ? 20 * Math.log10(this.tpMax) : Number.NEGATIVE_INFINITY,
      gatedBlocks,
      totalBlocks: Math.max(0, this.subCount - 3),
    };
  }
}
