// WAV handling: a hand parser (so PCM files keep their own sample rate and
// even odd containers decode, including ones Web Audio refuses) and a 16-bit
// PCM encoder for the export. Odd-size RIFF chunks and WAVE_FORMAT_EXTENSIBLE
// are both handled by the hand parser.

import type { AudioData } from "./types";
import { ToolError } from "./types";

function readAscii(view: DataView, offset: number, count: number): string {
  let s = "";
  for (let i = 0; i < count; i++) s += String.fromCharCode(view.getUint8(offset + i));
  return s;
}

function looksLikeWav(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  return readAscii(view, 0, 4) === "RIFF" && readAscii(view, 8, 4) === "WAVE";
}

/** Parse a RIFF/WAVE file into Float32 channels. Returns null when the bytes
 * are not a WAV; throws ToolError when it is a WAV the engine cannot read. */
export function parseWav(buffer: ArrayBuffer): AudioData | null {
  if (!looksLikeWav(buffer)) return null;
  const view = new DataView(buffer);
  let format = -1;
  let numCh = 0;
  let sampleRate = 0;
  let bits = 0;
  let blockAlign = 0;
  let dataStart = -1;
  let dataSize = 0;
  let pos = 12;
  while (pos + 8 <= view.byteLength) {
    const id = readAscii(view, pos, 4);
    const size = view.getUint32(pos + 4, true);
    const body = pos + 8;
    if (id === "fmt " && size >= 16) {
      format = view.getUint16(body, true);
      numCh = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      blockAlign = view.getUint16(body + 12, true);
      bits = view.getUint16(body + 14, true);
      if (format === 0xfffe && size >= 40) {
        // WAVE_FORMAT_EXTENSIBLE: the real format code leads the sub-format GUID.
        format = view.getUint16(body + 24, true);
      }
    } else if (id === "data") {
      dataStart = body;
      dataSize = Math.min(size, view.byteLength - body);
    }
    if (size === 0xffffffff) break;
    pos = body + size + (size % 2);
  }
  if (format === -1) return null;
  if (format !== 1 && format !== 3) {
    throw new ToolError("wav_format_unsupported", `WAV format tag ${format} is not PCM or IEEE float`);
  }
  const bytesPer = bits >> 3;
  if (bytesPer !== 1 && bytesPer !== 2 && bytesPer !== 3 && bytesPer !== 4) {
    throw new ToolError("wav_bits_unsupported", `WAV bit depth ${bits} is not supported`);
  }
  if (numCh < 1 || numCh > 8) {
    throw new ToolError("wav_channels_unsupported", `WAV channel count ${numCh} is not supported`);
  }
  if (sampleRate < 1 || sampleRate > 384000) {
    throw new ToolError("wav_rate_unsupported", `WAV sample rate ${sampleRate} is not supported`);
  }
  if (dataStart < 0) {
    // A container with no audio payload at all: an empty file, honestly.
    return { channels: [new Float32Array(0)], sampleRate, duration: 0 };
  }
  if (blockAlign === 0) blockAlign = numCh * bytesPer;
  const frames = Math.floor(dataSize / blockAlign);
  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) channels.push(new Float32Array(frames));
  for (let f = 0; f < frames; f++) {
    const base = dataStart + f * blockAlign;
    for (let c = 0; c < numCh; c++) {
      const o = base + c * bytesPer;
      let v = 0;
      if (format === 3 && bytesPer === 4) {
        v = view.getFloat32(o, true);
      } else if (bytesPer === 1) {
        v = (view.getUint8(o) - 128) / 128;
      } else if (bytesPer === 2) {
        v = view.getInt16(o, true) / 32768;
      } else if (bytesPer === 3) {
        const b0 = view.getUint8(o);
        const b1 = view.getUint8(o + 1);
        const b2 = view.getUint8(o + 2);
        let iv = (b2 << 16) | (b1 << 8) | b0;
        if (iv & 0x800000) iv -= 0x1000000;
        v = iv / 8388608;
      } else {
        v = view.getInt32(o, true) / 2147483648;
      }
      channels[c][f] = v;
    }
  }
  return { channels, sampleRate, duration: sampleRate > 0 ? frames / sampleRate : 0 };
}

function writeAscii(view: DataView, offset: number, s: string): void {
  for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
}

/** Interleave to 16-bit PCM and wrap in a RIFF/WAVE container. */
export function encodeWav16(channels: Float32Array[], sampleRate: number): Blob {
  const numCh = Math.max(1, channels.length);
  const length = channels.length ? channels[0].length : 0;
  const dataBytes = length * numCh * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  let off = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = channels[c][i];
      s = s > 1 ? 1 : s < -1 ? -1 : s;
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}
