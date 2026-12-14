// MP3 export through the maintained lamejs fork (@breezystack/lamejs), loaded
// lazily so the first paint never waits on the encoder. LAME only defines
// bitrates up to 160 kbps for the MPEG-2/2.5 rate families, so the requested
// bitrate is clamped per sample rate. The encoder module is shared, so an
// already-loaded LAME is reused for every later export.

import type { AudioData } from "./types";
import { ToolError } from "./types";
import { yieldToUi } from "./util";

type LameEncoder = {
  encodeBuffer(left: Int16Array, right?: Int16Array): Int8Array;
  flush(): Int8Array;
};

type LameConstructor = new (channels: number, sampleRate: number, kbps: number) => LameEncoder;

type LameModule = {
  Mp3Encoder?: LameConstructor;
  default?: { Mp3Encoder?: LameConstructor } & Record<string, unknown>;
};

let lameCtor: LameConstructor | null = null;

async function loadLame(): Promise<LameConstructor> {
  if (lameCtor) return lameCtor;
  const mod = (await import("@breezystack/lamejs")) as unknown as LameModule;
  const ctor = mod.Mp3Encoder ?? mod.default?.Mp3Encoder;
  if (!ctor) throw new ToolError("mp3_encoder_missing", "The MP3 encoder failed to load");
  lameCtor = ctor;
  return ctor;
}

/** LAME's valid bitrate ceiling for a sample-rate family. */
function maxBitrateFor(sampleRate: number): number {
  if (sampleRate >= 32000) return 320;
  return 160;
}

const SUPPORTED_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

function resampleLinear(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to || x.length === 0) return x;
  const outLen = Math.max(1, Math.round((x.length * to) / from));
  const out = new Float32Array(outLen);
  const step = (x.length - 1) / (outLen - 1 || 1);
  for (let i = 0; i < outLen; i++) {
    const pos = i * step;
    const i0 = Math.floor(pos);
    const i1 = Math.min(x.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = x[i0] + (x[i1] - x[i0]) * frac;
  }
  return out;
}

function toInt16(x: Float32Array): Int16Array {
  const out = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) {
    let s = x[i];
    s = s > 1 ? 1 : s < -1 ? -1 : s;
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export async function encodeMp3(
  data: AudioData,
  options: { kbps?: number; onProgress?: (fraction: number) => void } = {},
): Promise<Blob> {
  const ctor = await loadLame();
  const kbps = options.kbps ?? 192;
  const numCh = Math.min(2, Math.max(1, data.channels.length));
  let sampleRate = data.sampleRate > 0 ? data.sampleRate : 44100;
  if (!SUPPORTED_RATES.includes(sampleRate)) {
    sampleRate = sampleRate < 16000 ? 8000 : sampleRate < 32000 ? 22050 : 44100;
  }

  let left = data.channels[0];
  const right = numCh > 1 ? data.channels[1] : undefined;
  if (data.sampleRate !== sampleRate) {
    left = resampleLinear(left, data.sampleRate, sampleRate);
    if (right) {
      data.channels[1] = resampleLinear(right, data.sampleRate, sampleRate);
    }
  }
  if (left.length === 0) {
    // LAME cannot encode zero frames; one silent frame keeps the container honest.
    left = new Float32Array(Math.round(0.026 * sampleRate));
  }

  const encoder = new ctor(numCh, sampleRate, Math.min(kbps, maxBitrateFor(sampleRate)));
  const leftI16 = toInt16(left);
  const rightI16 = right ? toInt16(data.channels[1]) : undefined;
  const chunk = 1152 * 16;
  const parts: Uint8Array[] = [];
  const total = Math.max(1, leftI16.length);
  let done = 0;
  for (let i = 0; i < leftI16.length; i += chunk) {
    const l = leftI16.subarray(i, Math.min(i + chunk, leftI16.length));
    const r = rightI16 ? rightI16.subarray(i, Math.min(i + chunk, rightI16.length)) : undefined;
    const buf = numCh > 1 && r ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l);
    if (buf.length) parts.push(new Uint8Array(buf));
    done = Math.min(total, i + chunk);
    options.onProgress?.(done / total);
    if ((i / chunk) % 8 === 7) await yieldToUi();
  }
  const end = encoder.flush();
  if (end.length) parts.push(new Uint8Array(end));
  options.onProgress?.(1);
  const bytes = parts.reduce((sum, p) => sum + p.length, 0);
  if (bytes === 0) throw new ToolError("mp3_encode_failed", "MP3 encoding produced no data");
  return new Blob(parts as BlobPart[], { type: "audio/mpeg" });
}
