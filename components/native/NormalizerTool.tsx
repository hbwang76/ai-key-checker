"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeAudioFile } from "@/lib/audio/decode";
import { measureLoudness, estimateTruePeakDb } from "@/lib/audio/lufs";
import { applyGainWithLimiter } from "@/lib/audio/limiter";
import { encodeWav16 } from "@/lib/audio/wav";
import { encodeMp3 } from "@/lib/audio/mp3";
import { ToolError } from "@/lib/audio/types";
import { fmt, type UiStrings } from "@/lib/ui-strings";
import { track } from "@/lib/shipsite-events";

// The loudness normalizer: one file in, a BS.1770-4 measurement, the gain to
// the chosen target with a look-ahead limiter where peaks would clip, and the
// exported WAV or MP3. Everything runs on the visitor's machine; the file is
// never uploaded.

type ToolState = "empty" | "working" | "done" | "error";
type TargetValue = "-14" | "-16" | "-23" | "custom";
type FormatValue = "wav" | "mp3";

type RunResult = {
  beforeDb: number | null;
  afterDb: number | null;
  gainDb: number;
  limited: boolean;
  silent: "repaired" | "unchanged" | false;
  targetUsed: number;
  kind: FormatValue;
  fileName: string;
  href: string;
  peaks: number[];
  truePeakDb: number | null;
  inverted?: boolean;
};

const PRESETS: { value: TargetValue; label: string }[] = [
  { value: "-14", label: "-14 LUFS (streaming)" },
  { value: "-16", label: "-16 LUFS (podcast)" },
  { value: "-23", label: "-23 LUFS (broadcast)" },
  { value: "custom", label: "Custom LUFS…" },
];

function formatDb(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (Math.abs(value) < 0.05) return "0.0";
  return value.toFixed(1);
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatSeconds(seconds: number): string {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function computePeaks(channels: Float32Array[], bars = 48): number[] {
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

function Waveform({ peaks, ariaLabel }: { peaks: number[]; ariaLabel: string }) {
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [playing, setPlaying] = useState<null | "original" | "flipped" | "both">(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const originalChannelsRef = useRef<Float32Array[] | null>(null);
  const flippedChannelsRef = useRef<Float32Array[] | null>(null);
  const sampleRateRef = useRef<number>(44100);
  // Listen + A/B compare for the normalize result: one <audio> element whose
  // source swaps between the original file and the normalized export, the
  // play position and state carried across the swap.
  const [side, setSide] = useState<"normalized" | "original">("normalized");
  const [playState, setPlayState] = useState<"paused" | "playing">("paused");
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const origUrlRef = useRef<string | null>(null);
  const swapRef = useRef<{ time: number; resume: boolean } | null>(null);

  // The recipe sheet styles the empty/working/done phases on <html>; mirror
  // the tool state there while the source of truth stays on the tool root.
  useEffect(() => {
    document.documentElement.setAttribute("data-state", state);
    return () => document.documentElement.removeAttribute("data-state");
  }, [state]);

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      if (origUrlRef.current) URL.revokeObjectURL(origUrlRef.current);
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

  // Preview playback for the invert preset: the original, the flipped file,
  // or both at once (the cancellation test the page's copy describes). Each
  // control toggles to Stop and stops from where it was started.
  const togglePreview = useCallback(
    (what: "original" | "flipped" | "both") => {
      if (playing === what) {
        stopPlayback();
        return;
      }
      stopPlayback();
      const starts: Float32Array[][] = [];
      if (what !== "flipped" && originalChannelsRef.current) starts.push(originalChannelsRef.current);
      if (what !== "original" && flippedChannelsRef.current) starts.push(flippedChannelsRef.current);
      if (!starts.length) return;
      const ctx = (ctxRef.current ??= new AudioContext());
      if (ctx.state === "suspended") void ctx.resume();
      const nodes = starts.map((channels) => {
        const buffer = ctx.createBuffer(
          channels.length,
          Math.max(1, channels[0]?.length ?? 1),
          sampleRateRef.current || 44100,
        );
        channels.forEach((channel, index) =>
          buffer.copyToChannel(new Float32Array(channel), index),
        );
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
    [playing, stopPlayback],
  );

  const pickFile = useCallback((picked: File | null | undefined) => {
    if (!picked) return;
    setFile(picked);
    setResult(null);
    setErrorCode(null);
    setState("empty");
    setSide("normalized");
    setPlayState("paused");
    setTime(0);
    setDur(0);
    if (origUrlRef.current) URL.revokeObjectURL(origUrlRef.current);
    origUrlRef.current = URL.createObjectURL(picked);
  }, []);

  // The A/B player: play/pause, seek, and the swap that keeps the position.
  const togglePlay = useCallback(() => {
    const audio = audioElRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => setPlayState("paused"));
    else audio.pause();
  }, []);

  const toggleSide = useCallback(() => {
    const audio = audioElRef.current;
    if (!audio) return;
    const next = side === "normalized" ? "original" : "normalized";
    swapRef.current = { time: audio.currentTime, resume: !audio.paused };
    setSide(next);
    track("ab_compare", { side: next });
  }, [side]);

  const onLoadedMetadata = useCallback(() => {
    const audio = audioElRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration)) setDur(audio.duration);
    const swap = swapRef.current;
    if (swap) {
      swapRef.current = null;
      try {
        audio.currentTime = Math.min(swap.time, audio.duration || swap.time);
      } catch {}
      if (swap.resume) void audio.play().catch(() => setPlayState("paused"));
    }
  }, []);

  const onTimeUpdate = useCallback(() => {
    const audio = audioElRef.current;
    if (audio) setTime(audio.currentTime);
  }, []);

  const onSeek = useCallback((value: number) => {
    const audio = audioElRef.current;
    if (!audio) return;
    audio.currentTime = value;
    setTime(value);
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
      const truePeakDb = built.inverted
        ? null
        : (() => {
            const v = estimateTruePeakDb(channels);
            return Number.isFinite(v) ? v : null;
          })();
      setResult({
        ...built,
        kind,
        fileName: built.inverted ? `${base}-inverted.${kind}` : `${base}-normalized-${targetLabel}LUFS.${kind}`,
        href,
        peaks: computePeaks(channels),
        truePeakDb,
      });
      setProgress({ pct: 100, stage: "" });
      setSide("normalized");
      setPlayState("paused");
      setTime(0);
      setDur(0);
      setState("done");
    },
    [],
  );

  const run = useCallback(async () => {
    if (state === "working") return;
    if (!file) {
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
        const decoded = await decodeAudioFile(file);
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
          file,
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
      const decoded = await decodeAudioFile(file);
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
        finish(
          { beforeDb: null, afterDb: targetUsed, gainDb: 0, limited: false, silent: "repaired", targetUsed },
          blob,
          format,
          out,
          file,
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
        finish(
          { beforeDb: null, afterDb: null, gainDb: 0, limited: false, silent: "unchanged", targetUsed },
          blob,
          format,
          decoded.channels,
          file,
        );
        return;
      }
      const gainDb = targetUsed - report.integrated;
      setProgress({ pct: 52, stage: ui.stageApplying });
      const applied = await applyGainWithLimiter(decoded, gainDb, (f) =>
        setProgress({ pct: 52 + Math.round(f * 18), stage: ui.stageApplying }),
      );
      setProgress({ pct: 72, stage: ui.stageRemeasure });
      const after = await measureLoudness(
        { channels: applied.channels, sampleRate: decoded.sampleRate, duration: decoded.duration },
        (f) => setProgress({ pct: 72 + Math.round(f * 10), stage: ui.stageRemeasure }),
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
        },
        blob,
        format,
        applied.channels,
        file,
      );
    } catch (error) {
      setErrorCode(error instanceof ToolError ? error.code : "generic");
      setState("error");
    }
  }, [file, format, resolveTarget, finish, state, ui, mode, stopPlayback]);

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

  return (
    <section
      className="ss-tool"
      data-capability={mode === "invert" ? "audio-invert" : "loudness-normalizer"}
      data-operation={mode === "invert" ? "tool" : "tool-spec"}
      data-state={state}
      data-error={state === "error" && errorCode ? errorCode : undefined}
      aria-label={mode === "invert" ? ui.dropAriaInvert : ui.dropAria}
    >
      <div className="ss-tool-body">
        <div className="tool-part">
          <label className={dragOver ? "ss-drop is-dragover" : "ss-drop"}>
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
                  {PRESETS.map((preset) => (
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
          {mode !== "invert" && (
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
                aria-disabled={target !== "custom" ? "true" : undefined}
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
            aria-disabled={notReady ? "true" : undefined}
            onClick={run}
          >
            {mode === "invert" && file && state !== "working" ? ui.invertPrimaryReady : primaryLabel}
          </button>
          <p className="tool-hint">{mode === "invert" ? ui.invertToolHint : ui.toolHint}</p>
        </div>
        {state !== "empty" && (
          <div
            className="result-part"
            id="result"
            data-tool-output={mode === "invert" ? "audio-invert" : "loudness-normalizer"}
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
            {state === "done" && result && (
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
                    <span>{ui.targetNumLabel}</span>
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
                    <span>{ui.truePeakLabel}</span>
                    <b>
                      {formatDb(result.truePeakDb)}
                      <small> {ui.truePeakUnit}</small>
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
                    <p className="gain-line">{fmt(ui.targetLine, { target: formatDb(result.targetUsed) })}</p>
                    <p className="gain-line">{fmt(ui.gainLine, { gain: formatDb(result.gainDb) })}</p>
                    <div className="listen" role="group" aria-label={ui.listenAria}>
                      <audio
                        ref={audioElRef}
                        src={side === "original" ? (origUrlRef.current ?? result.href) : result.href}
                        preload="metadata"
                        onLoadedMetadata={onLoadedMetadata}
                        onTimeUpdate={onTimeUpdate}
                        onPlay={() => setPlayState("playing")}
                        onPause={() => setPlayState("paused")}
                        onEnded={() => {
                          setPlayState("paused");
                          setTime(0);
                        }}
                      />
                      <button
                        type="button"
                        className="preview-btn"
                        data-playing={playState === "playing" ? "true" : undefined}
                        onClick={togglePlay}
                      >
                        {playState === "playing" ? ui.pauseLabel : ui.playLabel}
                      </button>
                      <input
                        className="seek"
                        type="range"
                        min={0}
                        max={dur > 0 ? dur : 1}
                        step={0.01}
                        value={Math.min(time, dur > 0 ? dur : 0)}
                        onChange={(e) => onSeek(Number(e.target.value))}
                        aria-label={ui.seekAria}
                      />
                      <span className="time">
                        {formatSeconds(time)} / {formatSeconds(dur)}
                      </span>
                      <button
                        type="button"
                        className="preview-btn ab"
                        data-side={side}
                        onClick={toggleSide}
                        aria-label={fmt(ui.abToggleAria, {
                          side: side === "original" ? ui.abOriginal : ui.abNormalized,
                        })}
                      >
                        <span className="ab-tag">{ui.abLabel}</span>
                        {side === "original" ? ui.abNormalized : ui.abOriginal}
                      </button>
                      <p className="fine">{ui.abHint}</p>
                    </div>
                    <Waveform peaks={result.peaks} ariaLabel={ui.waveformAria} />
                    <p className="ok">{result.limited ? ui.limiterNote : ui.onTarget}</p>
                  </>
                )}
                {result.silent !== false && <Waveform peaks={result.peaks} ariaLabel={ui.waveformAria} />}
                  </>
                )}
                <p className="download-row">
                  <a className="ss-secondary" href={result.href} download={result.fileName} data-tool-download={result.kind} onClick={() => track("export", { format: result.kind })}>
                    {result.kind === "wav" ? ui.downloadWav : ui.downloadMp3}
                  </a>
                </p>
                {!result.inverted && (
                  <p className="fine">
                    {ui.measuredNote}
                    {result.silent === false ? ` · ${formatSeconds(0)}` : ""}
                  </p>
                )}
              </div>
            )}
            {state === "error" && (
              <div className="err" role="alert">
                <p>{errorText}</p>
                <button type="button" className="retry" onClick={run}>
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
