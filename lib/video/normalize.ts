// The video-normalize engine: reads a local video file in the browser, copies
// its video stream bit-for-bit, and re-levels the audio track to the chosen
// LUFS target with the same BS.1770-4 measurement and look-ahead limiting the
// audio tool uses. Two streaming passes, so a long track never sits in memory:
// AudioBufferSink + StreamingLufs measure the integrated loudness, then
// mediabunny's Conversion re-encodes the audio through a StreamingLimiter
// while the video packets are muxed through untouched.

import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioSample,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  getFirstEncodableAudioCodec,
} from "mediabunny";
import type { AudioCodec, OutputFormat } from "mediabunny";
import { StreamingLufs } from "@/lib/audio/lufs-stream";
import { StreamingLimiter } from "@/lib/audio/stream-limiter";

export class VideoToolError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "VideoToolError";
  }
}

export type VideoJobInfo = {
  name: string;
  bytes: number;
  container: string;
  durationSec: number;
  videoCodec: string | null;
  audioCodec: string | null;
  width: number | null;
  height: number | null;
  sampleRate: number;
  channels: number;
};

export type VideoNormalizeResult = {
  blob: Blob;
  ext: string;
  mime: string;
  beforeLufs: number;
  afterLufs: number;
  targetLufs: number;
  gainDb: number;
  limited: boolean;
  peakOutDb: number;
  videoCodec: string;
  audioCodec: string;
  durationSec: number;
  bytes: number;
};

// Decoded audio floats this big deserve a heads-up before the job starts
// (parity T6: warn before processing instead of crashing on files large for
// device memory).
const MEMORY_WARN_BYTES = 320 * 1024 * 1024;

export function decodedAudioBytes(info: VideoJobInfo): number {
  return info.durationSec * info.sampleRate * info.channels * 4;
}

export function isLargeForMemory(info: VideoJobInfo): boolean {
  return decodedAudioBytes(info) > MEMORY_WARN_BYTES;
}

function containerOf(mime: string): string {
  if (mime.includes("webm") || mime.includes("matroska")) return "webm";
  if (mime.includes("quicktime")) return "mov";
  if (mime.includes("mp4")) return "mp4";
  return mime || "unknown";
}

export async function probeVideo(file: File): Promise<VideoJobInfo> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack().catch(() => null);
  if (!video) {
    throw new VideoToolError(
      "no-video",
      "This file has no video track — the audio normalizer is the tool for sound-only files.",
    );
  }
  const audio = await input.getPrimaryAudioTrack().catch(() => null);
  if (!audio) {
    throw new VideoToolError("no-audio", "This video has no audio track, so there is nothing to normalize.");
  }
  const durationSec = await input.computeDuration().catch(() => 0);
  const mime = file.type || (await input.getMimeType().catch(() => ""));
  return {
    name: file.name,
    bytes: file.size,
    container: containerOf(mime),
    durationSec,
    videoCodec: video.codec,
    audioCodec: audio.codec,
    width: video.displayWidth,
    height: video.displayHeight,
    sampleRate: audio.sampleRate,
    channels: audio.numberOfChannels,
  };
}

type ContainerPlan = {
  ext: string;
  mime: string;
  make: () => OutputFormat;
  codecs: AudioCodec[];
};

export async function normalizeVideoAudio(opts: {
  file: File;
  info: VideoJobInfo;
  targetLufs: number;
  onStage: (stage: "measure" | "process", fraction: number) => void;
  isCanceled?: () => boolean;
}): Promise<VideoNormalizeResult> {
  const { file, info, targetLufs } = opts;

  // Pass 1 — measure the track the way the audio tool does (BS.1770-4).
  const measureInput = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const video = await measureInput.getPrimaryVideoTrack().catch(() => null);
  if (!video) throw new VideoToolError("no-video", "This file has no video track.");
  const audio = await measureInput.getPrimaryAudioTrack().catch(() => null);
  if (!audio) throw new VideoToolError("no-audio", "This video has no audio track, so there is nothing to normalize.");

  const meter = new StreamingLufs(audio.sampleRate, audio.numberOfChannels, { truePeak: false });
  const sink = new AudioBufferSink(audio);
  const duration = info.durationSec > 0 ? info.durationSec : 0;
  for await (const wrapped of sink.buffers()) {
    if (opts.isCanceled?.()) throw new VideoToolError("canceled", "The job was stopped before it finished.");
    const buffer = wrapped.buffer;
    const planes: Float32Array[] = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) planes.push(buffer.getChannelData(c));
    meter.push(planes);
    if (duration > 0) opts.onStage("measure", Math.min(1, Math.max(0, wrapped.timestamp / duration)));
  }
  opts.onStage("measure", 1);
  const before = meter.finish();
  if (before.integrated === null) {
    throw new VideoToolError(
      "silent",
      "The audio track is silent — there is no loudness to normalize. Check the file and try again.",
    );
  }
  const gainDb = targetLufs - before.integrated;

  const pipeline: {
    limiter: StreamingLimiter | null;
    afterMeter: StreamingLufs | null;
    rate: number;
  } = { limiter: null, afterMeter: null, rate: 0 };

  const transform = (sample: AudioSample): AudioSample | null => {
    if (opts.isCanceled?.()) throw new VideoToolError("canceled", "The job was stopped before it finished.");
    const frames = sample.numberOfFrames;
    const rate = sample.sampleRate;
    const ch = sample.numberOfChannels;
    if (!pipeline.limiter || !pipeline.afterMeter || pipeline.rate !== rate) {
      pipeline.limiter = new StreamingLimiter(rate, gainDb);
      pipeline.afterMeter = new StreamingLufs(rate, ch, { truePeak: false });
      pipeline.rate = rate;
    }
    const planes: Float32Array[] = [];
    for (let c = 0; c < ch; c++) {
      const plane = new Float32Array(frames);
      sample.copyTo(plane, { planeIndex: c, format: "f32-planar" });
      planes.push(plane);
    }
    sample.close();
    const batch = pipeline.limiter.process(planes);
    if (batch.planes.length && batch.planes[0].length > 0) {
      pipeline.afterMeter.push(batch.planes);
      const outFrames = batch.planes[0].length;
      const data = new Float32Array(batch.planes.length * outFrames);
      for (let c = 0; c < batch.planes.length; c++) data.set(batch.planes[c], c * outFrames);
      return new AudioSample({
        data,
        format: "f32-planar",
        numberOfChannels: batch.planes.length,
        sampleRate: rate,
        timestamp: batch.offset / rate,
      });
    }
    return null;
  };

  // Pass 2 — copy the video packets, re-encode the audio through gain +
  // limiter. The container keeps the video codec it can actually hold:
  // WebM sources stay WebM, MP4/MOV sources go to MP4, and each falls back
  // to the other container when the video codec doesn't fit the first one.
  const mime = file.type || (await measureInput.getMimeType().catch(() => ""));
  const webmFirst = mime.includes("webm") || mime.includes("matroska");
  const mp4Factory = () => new Mp4OutputFormat({ fastStart: "in-memory" });
  const webmFactory = () => new WebMOutputFormat();
  const plans: ContainerPlan[] = webmFirst
    ? [
        { ext: "webm", mime: "video/webm", make: webmFactory, codecs: ["opus"] },
        { ext: "mp4", mime: "video/mp4", make: mp4Factory, codecs: ["aac", "mp3"] },
      ]
    : [
        { ext: "mp4", mime: "video/mp4", make: mp4Factory, codecs: ["aac", "mp3"] },
        { ext: "webm", mime: "video/webm", make: webmFactory, codecs: ["opus"] },
      ];

  const videoCodec = String(video.codec);
  let lastReason = "";
  for (const plan of plans) {
    if (opts.isCanceled?.()) throw new VideoToolError("canceled", "The job was stopped before it finished.");
    const trackRateCodecs = plan.codecs.filter((c) => c !== "opus");
    let codec: AudioCodec | null = null;
    if (trackRateCodecs.length) {
      codec = await getFirstEncodableAudioCodec(trackRateCodecs, {
        numberOfChannels: audio.numberOfChannels,
        sampleRate: audio.sampleRate,
      });
    }
    if (!codec && plan.codecs.includes("opus")) {
      codec = await getFirstEncodableAudioCodec(["opus"], {
        numberOfChannels: audio.numberOfChannels,
        sampleRate: 48000,
      });
    }
    if (!codec) {
      lastReason = `no encodable audio codec for .${plan.ext}`;
      continue;
    }
    const output = new Output({ format: plan.make(), target: new BufferTarget() });
    const passInput = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    let conv: Conversion | null = null;
    try {
      conv = await Conversion.init({
        input: passInput,
        output,
        audio: { forceTranscode: true, codec, quality: "high", process: transform },
      });
    } catch (err) {
      lastReason = err instanceof Error ? err.message : String(err);
      continue;
    }
    if (!conv.isValid) {
      lastReason = `the ${videoCodec} video stream can't be written into .${plan.ext}`;
      continue;
    }
    conv.onProgress = (fraction) => opts.onStage("process", Math.min(1, Math.max(0, fraction)));
    try {
      await conv.execute();
    } catch (err) {
      if (opts.isCanceled?.()) throw new VideoToolError("canceled", "The job was stopped before it finished.");
      throw err;
    }
    const written = conv.output.target;
    const buffer = written instanceof BufferTarget ? written.buffer : null;
    if (!buffer) throw new VideoToolError("empty-output", "The job finished but produced no file. Try again.");
    const usedLimiter = pipeline.limiter;
    const usedMeter = pipeline.afterMeter;
    if (!usedLimiter || !usedMeter) {
      throw new VideoToolError("empty-output", "The job finished but no audio was re-levelled. Try again.");
    }
    const after = usedMeter.finish();
    return {
      blob: new Blob([buffer], { type: plan.mime }),
      ext: plan.ext,
      mime: plan.mime,
      beforeLufs: before.integrated,
      afterLufs: after.integrated ?? before.integrated + gainDb,
      targetLufs,
      gainDb,
      limited: usedLimiter.limited,
      peakOutDb: usedLimiter.peakOutDb,
      videoCodec,
      audioCodec: String(codec),
      durationSec: info.durationSec,
      bytes: buffer.byteLength,
    };
  }
  throw new VideoToolError(
    "video-copy",
    `This browser can't copy the video's ${videoCodec} stream into a supported container (${lastReason || "no compatible output"}). Try an MP4 or WebM source.`,
  );
}
