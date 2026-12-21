// Streaming look-ahead peak limiter for pipelines that feed chunks (the video
// tool): the same 5 ms look-ahead, linked (all-channel) envelope and 0.25 s
// one-pole release as lib/audio/limiter.ts. Frames come out delayed by the
// look-ahead so the reduction anticipates a peak; process() returns the
// frames that are ready together with their absolute offset in the stream.

import { dbToLin, linToDb } from "./util";

const LOOKAHEAD_SECONDS = 0.005;
const RELEASE_SECONDS = 0.25;

export type LimiterBatch = {
  /** The frames that are ready: one plane per channel, all the same length. */
  planes: Float32Array[];
  /** Absolute frame index of planes[0] in the stream. */
  offset: number;
};

export class StreamingLimiter {
  private readonly lookahead: number;
  private readonly gain: number;
  private readonly ceiling: number;
  private readonly releaseCoef: number;
  private rings: Float32Array[] = [];
  private readonly dequeVal: number[] = [];
  private readonly dequeIdx: number[] = [];
  private env = 1;
  private pushed = 0;
  private emitted = 0;
  private outPeak = 0;
  private reduced = false;
  private channels = 0;

  constructor(sampleRate: number, gainDb: number, ceilingDb = -1) {
    this.lookahead = Math.max(1, Math.round(LOOKAHEAD_SECONDS * sampleRate));
    this.gain = dbToLin(gainDb);
    this.ceiling = dbToLin(ceilingDb - 0.1);
    this.releaseCoef = 1 - Math.exp(-1 / (RELEASE_SECONDS * sampleRate));
  }

  process(planes: Float32Array[]): LimiterBatch {
    const n = planes.length ? planes[0].length : 0;
    if (planes.length !== this.channels) {
      this.channels = planes.length;
      this.rings = Array.from({ length: this.channels }, () => new Float32Array(this.lookahead));
    }
    const out: Float32Array[] = planes.map(() => new Float32Array(n));
    let written = 0;
    for (let i = 0; i < n; i++) {
      // Arrive one frame: store the gained planes and the linked |y| max.
      let linked = 0;
      for (let c = 0; c < this.channels; c++) {
        const y = planes[c][i] * this.gain;
        this.rings[c][this.pushed % this.lookahead] = y;
        const a = y < 0 ? -y : y;
        if (a > linked) linked = a;
      }
      while (this.dequeVal.length && this.dequeVal[this.dequeVal.length - 1] <= linked) {
        this.dequeVal.pop();
        this.dequeIdx.pop();
      }
      this.dequeVal.push(linked);
      this.dequeIdx.push(this.pushed);
      this.pushed++;

      // The frame whose look-ahead window just completed can leave.
      if (this.emitted + this.lookahead <= this.pushed) {
        const winStart = this.emitted;
        while (this.dequeIdx.length && this.dequeIdx[0] < winStart) {
          this.dequeVal.shift();
          this.dequeIdx.shift();
        }
        const winMax = this.dequeVal.length ? this.dequeVal[0] : 0;
        const target = winMax > 0 ? Math.min(1, this.ceiling / winMax) : 1;
        if (target < this.env) {
          this.env = target;
          this.reduced = true;
        } else {
          this.env += (1 - this.env) * this.releaseCoef;
        }
        const slot = winStart % this.lookahead;
        for (let c = 0; c < this.channels; c++) {
          const v = this.rings[c][slot] * this.env;
          out[c][written] = v;
          const a = v < 0 ? -v : v;
          if (a > this.outPeak) this.outPeak = a;
        }
        written++;
        this.emitted++;
      }
    }
    const result: Float32Array[] = [];
    for (let c = 0; c < this.channels; c++) result.push(out[c].subarray(0, written));
    return { planes: result, offset: this.emitted - written };
  }

  /** True once the envelope dipped below unity (a peak was limited). */
  get limited(): boolean {
    return this.reduced;
  }

  /** Highest output sample, dBFS. */
  get peakOutDb(): number {
    return this.outPeak > 0 ? linToDb(this.outPeak) : Number.NEGATIVE_INFINITY;
  }
}
