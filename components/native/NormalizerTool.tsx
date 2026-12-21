"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { decodeAudioFile } from "@/lib/audio/decode";
import { measureLoudness } from "@/lib/audio/lufs";
import { applyGainWithLimiter } from "@/lib/audio/limiter";
import { encodeWav16 } from "@/lib/audio/wav";
import { encodeMp3 } from "@/lib/audio/mp3";
import { ToolError } from "@/lib/audio/types";
import { fmt, type UiStrings } from "@/lib/ui-strings";
// The loudness normalizer: one file in, a BS.1770-4 measurement, the gain to
// the chosen target with a look-ahead limiter where peaks would clip, and the
// exported WAV or MP3. Everything runs on the visitor's machine; the file is
// never uploaded.

type ToolState = "empty" | "working" | "success" | "error";
type TargetValue = "-14" | "-16" | "-23" | "-24" | "custom";
type FormatValue = "wav" | "mp3";

type RunResult = {
  beforeDb: number | null;
  afterDb: number | null;
  gainDb: number;
  limited: boolean;
  silent: "repaired" | "unchanged" | false;
  targetUsed: number;
  truePeakDb?: number;
  kind: FormatValue;
  fileName: string;
  href: string;
  peaks: number[];
  inverted?: boolean;
};

// The target options (values and their labels) come from the ui strings in
// the component below, so each language renders the spec's own labels.

export function formatDb(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "−∞";
  if (Math.abs(value) < 0.05) return "0.0";
  return value.toFixed(1);
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function formatSeconds(seconds: number): string {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Where a LUFS value sits on the result's ladder: the scale runs −40…−5 LUFS.
export function ladderPos(lufs: number): number {
  if (!Number.isFinite(lufs)) return 2;
  return Math.max(2, Math.min(98, ((lufs + 40) / 35) * 100));
}

export function computePeaks(channels: Float32Array[], bars = 48): number[] {
  const n = channels[0]?.length ?? 0;
  if (n === 0) return Array.from({ length: bars }, () => 0.03);
  const size = Math.max(1, Math.floor(n / bars));
  const peaks: number[] = [];
  let max = 0;
  for (let b = 0; b < bars; b++) {
    const start = b * size;
    const end = Math.min(n, start + size);
    let m = 0;
    for (const channel of channels) {
      for (let i = start; i < end; i++) {
        const a = channel[i] < 0 ? -channel[i] : channel[i];
        if (a > m) m = a;
      }
    }
    peaks.push(m);
    if (m > max) max = m;
  }
  const scale = max > 0 ? 1 / max : 1;
  return peaks.map((p) => Math.max(0.03, Math.min(1, p * scale)));
}

export function Waveform({ peaks, ariaLabel }: { peaks: number[]; ariaLabel: string }) {
  const barW = 5;
  const gap = 2;
  const w = peaks.length * (barW + gap);
  const h = 96;
  return (
    <svg
      className="wave"
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      height={h}
      role="img"
      aria-label={ariaLabel}
      preserveAspectRatio="none"
    >
      {peaks.map((p, i) => {
        const bh = Math.max(2, p * (h - 16));
        return (
          <rect
            key={i}
            className="wave-bar"
            x={i * (barW + gap)}
            y={(h - bh) / 2}
            width={barW}
            height={bh}
            rx={2}
          />
        );
      })}
      <line className="wave-target" x1={0} x2={w} y1={14} y2={14} />
    </svg>
  );
}

export function NormalizerTool({ ui, mode = "normalize" }: { ui: UiStrings; mode?: "normalize" | "invert" }) {
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<TargetValue>("-14");
  const [customLufs, setCustomLufs] = useState("-18");
  const [format, setFormat] = useState<FormatValue>("wav");
  const [state, setState] = useState<ToolState>("empty");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ pct: number; stage: string }>({ pct: 0, stage: "" });
  const [result, setResult] = useState<RunResult | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [sampleFailed, setSampleFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [playing, setPlaying] = useState<null | "original" | "flipped" | "both" | "ab">(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const originalChannelsRef = useRef<Float32Array[] | null>(null);
  const flippedChannelsRef = useRef<Float32Array[] | null>(null);
  const sampleRateRef = useRef<number>(44100);

  // The recipe sheet styles the empty/working/done phases on <html>; mirror
  // the tool state there while the source of truth stays on the tool root.
  useEffect(() => {
    document.documentElement.setAttribute("data-state", state);
    return () => document.documentElement.removeAttribute("data-state");
  }, [state]);

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      for (const src of sourcesRef.current) {
        try {
          src.stop();
          src.disconnect();
        } catch {}
      }
    },
    [],
  );

  const stopPlayback = useCallback(() => {
    for (const src of sourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {}
    }
    sourcesRef.current = [];
    setPlaying(null);
  }, []);

  // Preview playback: the original, the processed file, both at once (the
  // cancellation test the invert page's copy describes), or the A/B run the
  // normalizer shows — the original first, then the normalized take. Each
  // control toggles to Stop and stops from where it was started.
  const bufferOf = useCallback((channels: Float32Array[], ctx: AudioContext) => {
    const buffer = ctx.createBuffer(
      channels.length,
      Math.max(1, channels[0]?.length ?? 1),
      sampleRateRef.current || 44100,
    );
    channels.forEach((channel, index) =>
      buffer.copyToChannel(new Float32Array(channel), index),
    );
    return buffer;
  }, []);

  const togglePreview = useCallback(
    (what: "original" | "flipped" | "both" | "ab") => {
      if (playing === what) {
        stopPlayback();
        return;
      }
      stopPlayback();
      const ctx = (ctxRef.current ??= new AudioContext());
      if (ctx.state === "suspended") void ctx.resume();
      if (what === "ab") {
        const original = originalChannelsRef.current;
        const processed = flippedChannelsRef.current;
        if (!original || !processed) return;
        const srcA = ctx.createBufferSource();
        const bufA = bufferOf(original, ctx);
        srcA.buffer = bufA;
        const srcB = ctx.createBufferSource();
        srcB.buffer = bufferOf(processed, ctx);
        srcA.connect(ctx.destination);
        srcB.connect(ctx.destination);
        const at = ctx.currentTime + 0.02;
        srcA.start(at);
        srcB.start(at + bufA.duration + 0.25);
        srcA.onended = () => {
          sourcesRef.current = sourcesRef.current.filter((s) => s !== srcA);
        };
        srcB.onended = () => {
          sourcesRef.current = sourcesRef.current.filter((s) => s !== srcB);
          if (sourcesRef.current.length === 0) setPlaying(null);
        };
        sourcesRef.current = [srcA, srcB];
        setPlaying("ab");
        return;
      }
      const starts: Float32Array[][] = [];
      if (what !== "flipped" && originalChannelsRef.current) starts.push(originalChannelsRef.current);
      if (what !== "original" && flippedChannelsRef.current) starts.push(flippedChannelsRef.current);
      if (!starts.length) return;
      const nodes = starts.map((channels) => {
        const buffer = bufferOf(channels, ctx);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.onended = () => {
          sourcesRef.current = sourcesRef.current.filter((s) => s !== src);
          if (sourcesRef.current.length === 0) setPlaying(null);
        };
        return src;
      });
      sourcesRef.current = nodes;
      nodes.forEach((src) => src.start());
      setPlaying(what);
    },
    [playing, stopPlayback, bufferOf],
  );

  const pickFile = useCallback((picked: File | null | undefined) => {
    if (!picked) return;
    setFile(picked);
    setResult(null);
    setErrorCode(null);
    setState("empty");
  }, []);

  const resolveTarget = useCallback((): number | null => {
    if (target !== "custom") return Number(target);
    const value = Number(customLufs.trim());
    if (customLufs.trim() === "" || !Number.isFinite(value) || value < -40 || value > 0) return null;
    return value;
  }, [target, customLufs]);

  const finish = useCallback(
    (
      built: {
        beforeDb: number | null;
        afterDb: number | null;
        gainDb: number;
        limited: boolean;
        silent: RunResult["silent"];
        targetUsed: number;
        truePeakDb?: number;
        inverted?: boolean;
      },
      blob: Blob,
      kind: FormatValue,
      channels: Float32Array[],
      fileMeta: File | null,
    ) => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const href = URL.createObjectURL(blob);
      objectUrlRef.current = href;
      const targetLabel = Number.isInteger(built.targetUsed)
        ? String(built.targetUsed)
        : built.targetUsed.toFixed(1);
      const base = (fileMeta?.name ?? "audio").replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "audio";
      setResult({
        ...built,
        kind,
        fileName: built.inverted ? `${base}-inverted.${kind}` : `${base}-normalized-${targetLabel}LUFS.${kind}`,
        href,
        peaks: computePeaks(channels),
      });
      setProgress({ pct: 100, stage: "" });
      setState("success");
    },
    [],
  );

  const run = useCallback(async (source?: File) => {
    if (state === "working") return;
    const jobFile = source ?? file;
    if (!jobFile) {
      // The press still answers: it points at the one missing input.
      inputRef.current?.click();
      return;
    }
    if (mode === "invert") {
      setErrorCode(null);
      setResult(null);
      setState("working");
      stopPlayback();
      setProgress({ pct: 3, stage: ui.stageReading });
      try {
        const decoded = await decodeAudioFile(jobFile);
        setProgress({ pct: 52, stage: ui.stageFlipping });
        const flipped = decoded.channels.map((channel) => {
          const out = new Float32Array(channel.length);
          for (let i = 0; i < channel.length; i++) out[i] = -channel[i];
          return out;
        });
        setProgress({ pct: 74, stage: format === "wav" ? ui.stageEncodingWav : ui.stageEncodingMp3 });
        const blob =
          format === "wav"
            ? encodeWav16(flipped, decoded.sampleRate)
            : await encodeMp3(
                { channels: flipped, sampleRate: decoded.sampleRate, duration: decoded.duration },
                {
                  kbps: 192,
                  onProgress: (f) =>
                    setProgress({ pct: 74 + Math.round(f * 24), stage: ui.stageEncodingMp3 }),
                },
              );
        originalChannelsRef.current = decoded.channels;
        flippedChannelsRef.current = flipped;
        sampleRateRef.current = decoded.sampleRate;
        finish(
          { beforeDb: null, afterDb: null, gainDb: 0, limited: false, silent: false, targetUsed: 0, inverted: true },
          blob,
          format,
          flipped,
          jobFile,
        );
      } catch (error) {
        setErrorCode(error instanceof ToolError ? error.code : "generic");
        setState("error");
      }
      return;
    }
    const targetUsed = resolveTarget();
    if (targetUsed === null) {
      setErrorCode("custom_range");
      setState("error");
      return;
    }
    setErrorCode(null);
    setResult(null);
    setState("working");
    stopPlayback();
    setProgress({ pct: 3, stage: ui.stageReading });
    try {
      const decoded = await decodeAudioFile(jobFile);
      if (decoded.duration === 0 && decoded.channels.every((c) => c.length === 0)) {
        // A container with no audio payload at all: repair it into a valid,
        // silent one-second file at the chosen target instead of dead-ending.
        const rate = decoded.sampleRate || 44100;
        const out = [new Float32Array(Math.round(rate))];
        setProgress({ pct: 55, stage: format === "wav" ? ui.stageEncodingWav : ui.stageEncodingMp3 });
        const blob =
          format === "wav"
            ? encodeWav16(out, rate)
            : await encodeMp3({ channels: out, sampleRate: rate, duration: 1 }, {
                kbps: 192,
                onProgress: (f) =>
                  setProgress({ pct: 55 + Math.round(f * 40), stage: ui.stageEncodingMp3 }),
              });
        originalChannelsRef.current = out;
        flippedChannelsRef.current = out;
        sampleRateRef.current = rate;
        finish(
          { beforeDb: null, afterDb: targetUsed, gainDb: 0, limited: false, silent: "repaired", targetUsed },
          blob,
          format,
          out,
          jobFile,
        );
        return;
      }
      setProgress({ pct: 8, stage: ui.stageMeasuring });
      const report = await measureLoudness(decoded, (f) =>
        setProgress({ pct: 8 + Math.round(f * 42), stage: ui.stageMeasuring }),
      );
      if (report.integrated === null) {
        // Digital silence: nothing to normalize, export unchanged.
        setProgress({ pct: 84, stage: format === "wav" ? ui.stageEncodingWav : ui.stageEncodingMp3 });
        const blob =
          format === "wav"
            ? encodeWav16(decoded.channels, decoded.sampleRate)
            : await encodeMp3(
                { channels: decoded.channels, sampleRate: decoded.sampleRate, duration: decoded.duration },
                {
                  kbps: 192,
                  onProgress: (f) =>
                    setProgress({ pct: 84 + Math.round(f * 14), stage: ui.stageEncodingMp3 }),
                },
              );
        originalChannelsRef.current = decoded.channels;
        flippedChannelsRef.current = decoded.channels;
        sampleRateRef.current = decoded.sampleRate;
        finish(
          { beforeDb: null, afterDb: null, gainDb: 0, limited: false, silent: "unchanged", targetUsed },
          blob,
          format,
          decoded.channels,
          jobFile,
        );
        return;
      }
      const gainDb = targetUsed - report.integrated;
      setProgress({ pct: 52, stage: ui.stageApplying });
      const applied = await applyGainWithLimiter(decoded, gainDb, (f) =>
        setProgress({ pct: 52 + Math.round(f * 18), stage: ui.stageApplying }),
      );
      originalChannelsRef.current = decoded.channels;
      flippedChannelsRef.current = applied.channels;
      sampleRateRef.current = decoded.sampleRate;
      setProgress({ pct: 72, stage: ui.stageRemeasure });
      const after = await measureLoudness(
        { channels: applied.channels, sampleRate: decoded.sampleRate, duration: decoded.duration },
        (f) => setProgress({ pct: 72 + Math.round(f * 10), stage: ui.stageRemeasure }),
        { truePeak: true },
      );
      setProgress({ pct: 84, stage: format === "wav" ? ui.stageEncodingWav : ui.stageEncodingMp3 });
      const blob =
        format === "wav"
          ? encodeWav16(applied.channels, decoded.sampleRate)
          : await encodeMp3(
              { channels: applied.channels, sampleRate: decoded.sampleRate, duration: decoded.duration },
              {
                kbps: 192,
                onProgress: (f) =>
                  setProgress({ pct: 84 + Math.round(f * 15), stage: ui.stageEncodingMp3 }),
              },
            );
      finish(
        {
          beforeDb: report.integrated,
          afterDb: after.integrated,
          gainDb,
          limited: applied.report.limited,
          silent: false,
          targetUsed,
          truePeakDb: after.truePeakDb,
        },
        blob,
        format,
        applied.channels,
        jobFile,
      );
    } catch (error) {
      setErrorCode(error instanceof ToolError ? error.code : "generic");
      setState("error");
    }
  }, [file, format, resolveTarget, finish, state, ui, mode, stopPlayback]);

  // The built-in sample: one press fetches the real CC-licensed track and runs
  // the same job the visitor's own file takes — no second code path.
  const runSample = useCallback(async () => {
    if (sampleBusy || state === "working") return;
    setSampleFailed(false);
    setSampleBusy(true);
    try {
      const res = await fetch("/samples/carefree.mp3");
      if (!res.ok) throw new Error(`sample ${res.status}`);
      const sample = new File([await res.blob()], "Carefree (Kevin MacLeod).mp3", { type: "audio/mpeg" });
      pickFile(sample);
      await run(sample);
    } catch {
      setSampleFailed(true);
    } finally {
      setSampleBusy(false);
    }
  }, [sampleBusy, state, pickFile, run]);

  const primaryLabel = !file ? ui.primaryNotReady : state === "working" ? ui.primaryWorking : ui.primaryReady;
  const notReady = !file || state === "working";

  const errorText = (() => {
    switch (errorCode) {
      case "decode_failed":
        return ui.errorDecode;
      case "mp3_encode_failed":
        return ui.errorMp3;
      case "custom_range":
        return ui.errorCustom;
      case "empty_file":
        return ui.errorEmpty;
      case "no_web_audio":
        return ui.errorNoWebAudio;
      default:
        return ui.errorGeneric;
    }
  })();

  const targetOptions: { value: TargetValue; label: string }[] = [
    { value: "-14", label: ui.preset14 },
    { value: "-16", label: ui.preset16 },
    { value: "-23", label: ui.preset23 },
    { value: "-24", label: ui.preset24 },
    { value: "custom", label: ui.presetCustom },
  ];

  return (
    <section
      className="ss-tool"
      data-capability={mode === "invert" ? "audio-invert" : "audio-normalize"}
      data-operation="tool-spec"
      data-state={state}
      data-error={state === "error" && errorCode ? errorCode : undefined}
      aria-label={mode === "invert" ? ui.dropAriaInvert : ui.dropAria}
    >
      <div className="ss-tool-body">
        <div className="tool-part">
          <label
            className={dragOver ? "ss-drop is-dragover" : "ss-drop"}
            data-over={dragOver || undefined}
            onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => { event.preventDefault(); setDragOver(false); pickFile(event.dataTransfer.files?.[0]); }}
          >
            <input
              ref={inputRef}
              className="drop-input"
              type="file"
              id="source"
              name="source"
              data-tool-input="source"
              accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac"
              onChange={(e) => pickFile(e.target.files?.[0])}
              aria-label={mode === "invert" ? ui.dropAriaInvert : ui.dropAria}
            />
            <svg className="drop-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 16V4m0 0 4.5 4.5M12 4 7.5 8.5M4.5 16.5v1.2A2.3 2.3 0 0 0 6.8 20h10.4a2.3 2.3 0 0 0 2.3-2.3v-1.2"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {file ? (
              <>
                <span className="choose">{ui.fileSelectedLabel}</span>
                <span className="drop-file">
                  {file.name} · {formatBytes(file.size)}
                </span>
              </>
            ) : (
              <>
                <span className="choose">{ui.chooseFile}</span>
                <span className="drop-hint">{ui.dropHint}</span>
              </>
            )}
          </label>
          {!file && (
            <div className="sample-row">
              <button
                type="button"
                className="quiet-link"
                onClick={(event) => {
                  event.preventDefault();
                  void runSample();
                }}
                data-tool-sample=""
              >
                {sampleBusy ? ui.sampleFetching : ui.sampleCta}
              </button>
              <span className="sample-credit">
                {ui.sampleCreditName}
                {" · "}
                <a href={ui.sampleCreditSourceHref} target="_blank" rel="noopener noreferrer">
                  {ui.sampleCreditSourceLabel}
                </a>
                {" · "}
                <a href={ui.sampleCreditLicenceHref} target="_blank" rel="noopener noreferrer">
                  {ui.sampleCreditLicenceLabel}
                </a>
              </span>
              {sampleFailed && (
                <p className="sample-error" role="alert">
                  {ui.sampleError}
                </p>
              )}
            </div>
          )}
          <div className="fields">
            {mode !== "invert" && (
              <div className="field">
                <span className="field-label" id="target-label">
                  {ui.targetLabel}
                </span>
                <select
                  id="target"
                  name="target"
                  data-tool-input="target"
                  value={target}
                  onChange={(e) => setTarget(e.target.value as TargetValue)}
                  aria-labelledby="target-label"
                >
                  {targetOptions.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label className="field-label" htmlFor="format">
                {ui.formatLabel}
              </label>
              <select id="format" name="format" data-tool-input="format" value={format} onChange={(e) => setFormat(e.target.value as FormatValue)}>
                <option value="wav">{ui.formatWav}</option>
                <option value="mp3">{ui.formatMp3}</option>
              </select>
            </div>
          </div>
          {mode !== "invert" && target === "custom" && (
            <div className="field custom-field">
              <label className="field-label" htmlFor="custom-lufs">
                {ui.customLabel}
              </label>
              <input
                id="custom-lufs"
                name="custom-lufs"
                data-tool-input="custom-lufs"
                type="number"
                inputMode="decimal"
                min={-40}
                max={0}
                step="0.1"
                value={customLufs}
                placeholder={ui.customPlaceholder}
                onChange={(e) => {
                  setCustomLufs(e.target.value);
                  setTarget("custom");
                }}
              />
            </div>
          )}
          <button
            type="button"
            className="ss-primary"
            data-jtbd-action="normalize-export"
            aria-disabled={state === "working" ? "true" : undefined}
            onClick={() => void run()}
          >
            {mode === "invert"
              ? file && state !== "working"
                ? ui.invertPrimaryReady
                : ui.invertPrimaryNotReady
              : primaryLabel}
          </button>
          <p className="tool-hint">{mode === "invert" ? ui.invertToolHint : ui.toolHint}</p>
        </div>
        {state !== "empty" && (
          <div
            className="result-part"
            id="result"
            data-tool-output={mode === "invert" ? "audio-invert" : "audio-normalize"}
            data-state={state}
          >
            {state === "working" && (
              <div className="progress">
                <p className="stage">{progress.stage}</p>
                <div
                  className="bar"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress.pct}
                  aria-label={mode === "invert" ? ui.invertProgressLabel : ui.progressLabel}
                >
                  <i style={{ width: `${progress.pct}%` }} />
                </div>
                <span className="pct">{progress.pct}%</span>
              </div>
            )}
            {state === "success" && result && (
              <div className="readout">
                {result.inverted ? (
                  <>
                    <p className="gain-line">{ui.invertDoneNote}</p>
                    <Waveform peaks={result.peaks} ariaLabel={ui.invertWaveformAria} />
                    <div className="preview-controls" role="group" aria-label={ui.invertPreviewAria}>
                      <button
                        type="button"
                        className="preview-btn"
                        data-playing={playing === "original" ? "true" : undefined}
                        onClick={() => togglePreview("original")}
                      >
                        {playing === "original" ? ui.stopPlayback : ui.playOriginal}
                      </button>
                      <button
                        type="button"
                        className="preview-btn"
                        data-playing={playing === "flipped" ? "true" : undefined}
                        onClick={() => togglePreview("flipped")}
                      >
                        {playing === "flipped" ? ui.stopPlayback : ui.playFlipped}
                      </button>
                      <button
                        type="button"
                        className="preview-btn"
                        data-playing={playing === "both" ? "true" : undefined}
                        onClick={() => togglePreview("both")}
                      >
                        {playing === "both" ? ui.stopPlayback : ui.playBoth}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                <div className="nums">
                  <div className="num">
                    <span>{ui.beforeLabel}</span>
                    <b>
                      {result.beforeDb === null ? "—" : formatDb(result.beforeDb)}
                      <small> {ui.lufsUnit}</small>
                    </b>
                  </div>
                  <div className="num">
                    <span>{ui.targetTile}</span>
                    <b>
                      {formatDb(result.targetUsed)}
                      <small> {ui.lufsUnit}</small>
                    </b>
                  </div>
                  <div className="num after">
                    <span>{ui.afterLabel}</span>
                    <b>
                      {result.afterDb === null ? "—" : formatDb(result.afterDb)}
                      <small> {ui.lufsUnit}</small>
                    </b>
                  </div>
                  <div className="num">
                    <span>{ui.peakTile}</span>
                    <b>
                      {result.truePeakDb !== undefined && Number.isFinite(result.truePeakDb)
                        ? formatDb(result.truePeakDb)
                        : "—"}
                      <small> {ui.dbtpUnit}</small>
                    </b>
                  </div>
                </div>
                {result.silent === "repaired" && (
                  <p className="ok">{fmt(ui.silentRepaired, { target: formatDb(result.targetUsed) })}</p>
                )}
                {result.silent === "unchanged" && (
                  <p className="ok">{fmt(ui.silentUnchanged, { target: formatDb(result.targetUsed) })}</p>
                )}
                {result.silent === false && (
                  <>
                    <p className="gain-line">{fmt(ui.gainLine, { gain: formatDb(result.gainDb) })}</p>
                    <div className="ladder-wrap">
                      <div
                        className="lufs-scale"
                        role="img"
                        aria-label={fmt(ui.ladderAria, {
                          before: formatDb(result.beforeDb),
                          target: formatDb(result.targetUsed),
                        })}
                      >
                        <span
                          className="target-notch"
                          style={{ "--pos": `${ladderPos(result.targetUsed)}%` } as CSSProperties}
                        />
                        <span
                          className="marker"
                          style={{ "--pos": `${ladderPos(result.beforeDb ?? -40)}%` } as CSSProperties}
                        />
                        <span
                          className="marker after"
                          style={{ "--pos": `${ladderPos(result.afterDb ?? -14)}%` } as CSSProperties}
                        />
                      </div>
                      <p className="ladder-legend">
                        <span>{fmt(ui.legendBefore, { before: formatDb(result.beforeDb) })}</span>
                        <span>{fmt(ui.legendAfter, { after: formatDb(result.afterDb) })}</span>
                        <span>{fmt(ui.legendTarget, { target: formatDb(result.targetUsed) })}</span>
                      </p>
                    </div>
                    <Waveform peaks={result.peaks} ariaLabel={ui.waveformAria} />
                    <p className="ok">{result.limited ? ui.limiterNote : ui.onTarget}</p>
                  </>
                )}
                {result.silent !== false && <Waveform peaks={result.peaks} ariaLabel={ui.waveformAria} />}
                <div className="result-row">
                  <button
                    type="button"
                    className="play"
                    aria-label={playing === "ab" ? ui.abStopAria : ui.abPlayAria}
                    onClick={() => togglePreview("ab")}
                  >
                    {playing === "ab" ? "⏸" : "▶"}
                  </button>
                  <span className="readout-hint">{playing === "ab" ? ui.abPlaying : ui.abHint}</span>
                  <a className="ss-secondary" href={result.href} download={result.fileName} data-tool-download={result.kind}>
                    {result.kind === "wav" ? ui.downloadWav : ui.downloadMp3}
                  </a>
                </div>
                  </>
                )}
                {result.inverted && (
                  <p className="download-row">
                    <a className="ss-secondary" href={result.href} download={result.fileName} data-tool-download={result.kind}>
                      {result.kind === "wav" ? ui.downloadWav : ui.downloadMp3}
                    </a>
                  </p>
                )}
                {!result.inverted && <p className="fine">{ui.measuredNote}</p>}
              </div>
            )}
            {state === "error" && (
              <div className="err" role="alert">
                <p>{errorText}</p>
                <button type="button" className="retry" onClick={() => void run()}>
                  {ui.retry}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
