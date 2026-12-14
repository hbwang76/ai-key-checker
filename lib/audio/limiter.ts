// Applies the gain that carries a file to its loudness target, with a
// look-ahead peak limiter when the gain would push samples past the ceiling.
// The limiter works on a linked (all-channel) envelope at 5 ms resolution:
// per-window required reduction, 5 ms of look-ahead, then a one-pole release,
// so a boosted quiet file comes out loud but never clipped. The envelope is
// interpolated between windows, so the release never stair-steps.

import type { AudioData } from "./types";
import { dbToLin, linToDb, yieldToUi } from "./util";

export type GainReport = {
  gainDb: number;
  limited: boolean;
  maxReductionDb: number;
  peakInDb: number;
  peakOutDb: number;
};

const DEFAULT_CEILING_DB = -1;
const LOOKAHEAD_SECONDS = 0.005;
const RELEASE_SECONDS = 0.25;

export async function applyGainWithLimiter(
  data: AudioData,
  gainDb: number,
  onProgress?: (fraction: number) => void,
  ceilingDb: number = DEFAULT_CEILING_DB,
): Promise<{ channels: Float32Array[]; report: GainReport }> {
  const channels = data.channels;
  const sampleRate = data.sampleRate > 0 ? data.sampleRate : 48000;
  const length = channels.length ? channels[0].length : 0;
  const gain = dbToLin(gainDb);
  // A hair of margin so interpolated envelope edges cannot kiss 0 dBFS.
  const ceiling = dbToLin(ceilingDb - 0.1);

  let peak = 0;
  for (const x of channels) {
    for (let i = 0; i < x.length; i++) {
      const a = x[i] < 0 ? -x[i] : x[i];
      if (a > peak) peak = a;
    }
  }
  const peakInDb = peak > 0 ? linToDb(peak) : Number.NEGATIVE_INFINITY;

  const out: Float32Array[] = channels.map((x) => new Float32Array(x.length));

  const finish = (limited: boolean, maxReductionDb: number, peakOutLin: number): GainReport => ({
    gainDb,
    limited,
    maxReductionDb,
    peakInDb,
    peakOutDb: peakOutLin > 0 ? linToDb(peakOutLin) : Number.NEGATIVE_INFINITY,
  });

  if (length === 0) {
    onProgress?.(1);
    return { channels: out, report: finish(false, 0, 0) };
  }

  if (!Number.isFinite(gain) || gain === 1 || peak * gain <= ceiling) {
    // Plain gain: nothing would clip, so the samples just scale.
    let peakOut = 0;
    for (let c = 0; c < channels.length; c++) {
      const x = channels[c];
      const y = out[c];
      for (let i = 0; i < x.length; i++) {
        const v = x[i] * gain;
        y[i] = v;
        const a = v < 0 ? -v : v;
        if (a > peakOut) peakOut = a;
      }
      onProgress?.((c + 1) / Math.max(1, channels.length));
      await yieldToUi();
    }
    onProgress?.(1);
    return { channels: out, report: finish(false, 0, peakOut) };
  }

  // Look-ahead limiter: one linked envelope for every channel.
  const win = Math.max(1, Math.round(LOOKAHEAD_SECONDS * sampleRate));
  const numWin = Math.ceil(length / win);
  const profile = new Float32Array(numWin);
  for (const x of channels) {
    for (let w = 0; w < numWin; w++) {
      const start = w * win;
      const end = Math.min(start + win, length);
      let m = profile[w];
      for (let i = start; i < end; i++) {
        const a = x[i] < 0 ? -x[i] : x[i];
        if (a > m) m = a;
      }
      profile[w] = m;
    }
  }
  const env = new Float32Array(numWin);
  const alpha = 1 - Math.exp(-LOOKAHEAD_SECONDS / RELEASE_SECONDS);
  let prev = 1;
  for (let w = 0; w < numWin; w++) {
    const required = profile[w] > 0 ? Math.min(1, ceiling / (profile[w] * gain)) : 1;
    const ahead = w + 1 < numWin ? Math.min(required, ceiling / (profile[w + 1] * gain || 1)) : required;
    const la = Math.min(required, ahead);
    const next = la < prev ? la : prev + (la - prev) * alpha;
    env[w] = next;
    prev = next;
  }
  let minEnv = 1;
  for (let w = 0; w < numWin; w++) if (env[w] < minEnv) minEnv = env[w];

  let peakOut = 0;
  const invWin = 1 / win;
  for (let c = 0; c < channels.length; c++) {
    const x = channels[c];
    const y = out[c];
    for (let i = 0; i < length; i++) {
      const pos = i * invWin;
      const w = Math.min(numWin - 1, Math.floor(pos));
      const frac = pos - w;
      const e0 = env[w];
      const e1 = w + 1 < numWin ? env[w + 1] : e0;
      const e = e0 + (e1 - e0) * frac;
      const v = x[i] * gain * e;
      y[i] = v;
      const a = v < 0 ? -v : v;
      if (a > peakOut) peakOut = a;
    }
    onProgress?.((c + 1) / Math.max(1, channels.length));
    await yieldToUi();
  }
  onProgress?.(1);
  return { channels: out, report: finish(true, -linToDb(minEnv), peakOut) };
}
