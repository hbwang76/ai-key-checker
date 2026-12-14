// File → Float32 channels. WAV files are parsed by hand first (their declared
// rate is kept exactly, and containers Web Audio rejects still decode);
// everything else goes through AudioContext.decodeAudioData. A WAV whose
// parse raises falls back to the browser decoder instead of failing.

import type { AudioData } from "./types";
import { ToolError } from "./types";
import { parseWav } from "./wav";

let sharedContext: AudioContext | null = null;

function getContext(): AudioContext {
  if (sharedContext) return sharedContext;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new ToolError("no_web_audio", "Web Audio is unavailable in this browser");
  sharedContext = new Ctor();
  return sharedContext;
}

function fromAudioBuffer(buffer: AudioBuffer): AudioData {
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    channels.push(new Float32Array(buffer.getChannelData(c)));
  }
  return {
    channels,
    sampleRate: buffer.sampleRate,
    duration: buffer.duration,
  };
}

export async function decodeAudioFile(file: File): Promise<AudioData> {
  if (file.size === 0) throw new ToolError("empty_file", "That file is empty");
  const buffer = await file.arrayBuffer();
  try {
    const parsed = parseWav(buffer);
    if (parsed) return parsed;
  } catch (error) {
    if (error instanceof ToolError) throw error;
    // A malformed WAV falls through to the browser decoder.
  }
  try {
    const decoded = await getContext().decodeAudioData(buffer.slice(0));
    return fromAudioBuffer(decoded);
  } catch {
    throw new ToolError(
      "decode_failed",
      `${file.name} could not be decoded in this browser`,
    );
  }
}
