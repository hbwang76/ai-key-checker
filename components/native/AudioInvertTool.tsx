"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeAudioFile } from "@/lib/audio/decode";
import { measureLoudness } from "@/lib/audio/lufs";
import { encodeWav16 } from "@/lib/audio/wav";
import { encodeMp3 } from "@/lib/audio/mp3";
import { ToolError, type AudioData } from "@/lib/audio/types";
import { yieldToUi } from "@/lib/audio/util";
import {
  Waveform,
  computePeaks,
  formatBytes,
  formatDb,
  formatSeconds,
} from "@/components/native/NormalizerTool";
import { fmt, type UiStrings } from "@/lib/ui-strings";

// Audio invert — its own tool component per the tool spec (input ids "file"
// and "format"): one audio file in, every sample negated, BS.1770-4
// loudness measured before and after the flip to prove loudness and
// duration are untouched, the inverted file exported as WAV or MP3. Decode,
// flip and encode all run in the tab; the file is never uploaded.

type ToolState = "empty" | "working" | "success" | "error";
type FormatValue = "wav" | "mp3";
type Preview = "original" | "flipped" | "both";
const CAUTION_BYTES = 150 * 1024 * 1024;

type RunResult = {
  fileName: string;
  kind: FormatValue;
  href: string;
  beforeDb: number | null;
  afterDb: number | null;
  silent: boolean;
  duration: number;
  peaks: number[];
};

export function AudioInvertTool({ ui }: { ui: UiStrings }) {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<FormatValue>("wav");
  const [state, setState] = useState<ToolState>("empty");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [progress, setProgress] = useState({ pct: 0, stage: "" });
  const [dragOver, setDragOver] = useState(false);
  const [playing, setPlaying] = useState<Preview | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const originalRef = useRef<AudioData | null>(null);
  const flippedRef = useRef<AudioData | null>(null);

  // The recipe sheet styles the empty/working/done phases on <html>; mirror
  // the tool state there while the source of truth stays on the tool root.
  useEffect(() => {
    document.documentElement.setAttribute("data-state", state);
    return () => document.documentElement.removeAttribute("data-state");
  }, [state]);

  // Object URLs and audio sources are released only on unmount or when a
  // finished result is replaced (P27: never discard a result abruptly).
  useEffect(() => {
    return () => {
      for (const node of sourcesRef.current) {
        try {
          node.onended = null;
          node.stop();
        } catch {
          // already stopped
        }
      }
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const stopPlayback = useCallback(() => {
    for (const node of sourcesRef.current) {
      try {
        node.onended = null;
        node.stop();
      } catch {
        // already stopped
      }
    }
    sourcesRef.current = [];
    setPlaying(null);
  }, []);

  const ctx = useCallback((): AudioContext => {
    if (!ctxRef.current) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new Ctor();
    }
    return ctxRef.current;
  }, []);

  const startPlayback = useCallback(
    (what: Preview) => {
      const flipped = flippedRef.current;
      const original = originalRef.current;
      if (!flipped) return;
      const context = ctx();
      if (context.state === "suspended") void context.resume();
      stopPlayback();
      const nodes: AudioBufferSourceNode[] = [];
      const play = (channels: Float32Array[], sampleRate: number) => {
        if (!channels.length) return;
        const length = channels.reduce((max, ch) => Math.max(max, ch.length), 0);
        const buffer = context.createBuffer(channels.length, Math.max(1, length), sampleRate);
        channels.forEach((channel, index) => buffer.copyToChannel(new Float32Array(channel), index));
        const node = context.createBufferSource();
        node.buffer = buffer;
        node.connect(context.destination);
        node.onended = () => {
          if (sourcesRef.current.includes(node)) stopPlayback();
        };
        nodes.push(node);
      };
      // "Both" plays the original and the flip at once — identical samples
      // summed, which is the classic phase test: aligned polarity cancels.
      if (what !== "flipped" && original) play(original.channels, original.sampleRate);
      if (what !== "original" && flipped) play(flipped.channels, flipped.sampleRate);
      sourcesRef.current = nodes;
      nodes.forEach((node) => node.start());
      setPlaying(what);
    },
    [ctx, stopPlayback],
  );

  const togglePreview = useCallback(
    (what: Preview) => {
      if (playing === what) stopPlayback();
      else startPlayback(what);
    },
    [playing, startPlayback, stopPlayback],
  );

  const pickFile = useCallback(
    (picked: File | null | undefined) => {
      if (!picked) return;
      stopPlayback();
      setFile(picked);
      setResult(null);
      setErrorCode(null);
      setState("empty");
    },
    [stopPlayback],
  );

  const run = useCallback(async () => {
    if (state === "working") return;
    if (!file) {
      // The press still answers: it points at the one missing input.
      inputRef.current?.focus();
      inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      inputRef.current?.click();
      return;
    }
    stopPlayback();
    setErrorCode(null);
    setResult(null);
    setState("working");
    setProgress({ pct: 3, stage: ui.stageReading });
    try {
      const decoded = await decodeAudioFile(file);
      const allEmpty = decoded.channels.every((channel) => channel.length === 0);
      setProgress({ pct: 8, stage: ui.stageMeasuring });
      const before = allEmpty
        ? null
        : await measureLoudness(decoded, (f) =>
            setProgress({ pct: 8 + Math.round(f * 24), stage: ui.stageMeasuring }),
          );
      setProgress({ pct: 36, stage: ui.stageFlipping });
      await yieldToUi();
      const flipped = decoded.channels.map((channel) => {
        const out = new Float32Array(channel.length);
        for (let i = 0; i < channel.length; i++) out[i] = -channel[i];
        return out;
      });
      const flippedData: AudioData = {
        channels: flipped,
        sampleRate: decoded.sampleRate,
        duration: decoded.duration,
      };
      setProgress({ pct: 52, stage: ui.stageMeasuring });
      const after = allEmpty
        ? null
        : await measureLoudness(flippedData, (f) =>
            setProgress({ pct: 52 + Math.round(f * 14), stage: ui.stageMeasuring }),
          );
      setProgress({ pct: 70, stage: format === "wav" ? ui.stageEncodingWav : ui.stageEncodingMp3 });
      const blob =
        format === "wav"
          ? encodeWav16(flipped, decoded.sampleRate)
          : await encodeMp3(flippedData, {
              kbps: 192,
              onProgress: (f) =>
                setProgress({ pct: 70 + Math.round(f * 28), stage: ui.stageEncodingMp3 }),
            });
      originalRef.current = decoded;
      flippedRef.current = flippedData;
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const href = URL.createObjectURL(blob);
      objectUrlRef.current = href;
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "audio";
      setResult({
        fileName: `${base}-inverted.${format}`,
        kind: format,
        href,
        beforeDb: before?.integrated ?? null,
        afterDb: after?.integrated ?? null,
        silent: (before?.integrated ?? null) === null && (after?.integrated ?? null) === null,
        duration: decoded.duration,
        peaks: computePeaks(flipped),
      });
      setProgress({ pct: 100, stage: "" });
      setState("success");
    } catch (error) {
      originalRef.current = null;
      flippedRef.current = null;
      setErrorCode(error instanceof ToolError ? error.code : "generic");
      setState("error");
    }
  }, [file, format, state, stopPlayback, ui]);

  const notReady = !file || state === "working";
  const primaryLabel = state === "working" ? ui.primaryWorking : file ? ui.invertPrimaryReady : ui.invertPrimaryNotReady;

  const errorText = (() => {
    switch (errorCode) {
      case "decode_failed":
        return ui.errorDecode;
      case "mp3_encode_failed":
        return ui.errorMp3;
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
      data-capability="audio-invert"
      data-operation="tool-spec"
      data-state={state}
      data-error={state === "error" && errorCode ? errorCode : undefined}
      aria-label={ui.dropAriaInvert}
    >
      <div className="ss-tool-body">
        <div className="tool-part">
          <label
            className={dragOver ? "ss-drop is-dragover" : "ss-drop"}
            data-over={dragOver || undefined}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              pickFile(event.dataTransfer.files?.[0]);
            }}
          >
            <input
              ref={inputRef}
              className="drop-input"
              type="file"
              id="file"
              name="file"
              data-tool-input="source"
              accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac"
              onChange={(e) => pickFile(e.target.files?.[0])}
              aria-label={ui.dropAriaInvert}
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
            <div className="field">
              <label className="field-label" htmlFor="format">
                {ui.formatLabel}
              </label>
              <select
                id="format"
                name="format"
                data-tool-input="format"
                value={format}
                onChange={(e) => setFormat(e.target.value as FormatValue)}
              >
                <option value="wav">{ui.formatWav}</option>
                <option value="mp3">{ui.formatMp3}</option>
              </select>
            </div>
          </div>
          {file && file.size > CAUTION_BYTES && (
            <p className="tool-hint">{fmt(ui.invertCaution, { size: formatBytes(file.size) })}</p>
          )}
          <button
            type="button"
            className="ss-primary"
            data-jtbd-action="invert-export"
            aria-disabled={state === "working" ? "true" : undefined}
            aria-busy={state === "working" ? "true" : undefined}
            onClick={run}
          >
            {primaryLabel}
          </button>
          <p className="tool-hint">{ui.invertToolHint}</p>
        </div>
        {state !== "empty" && (
          <div className="result-part" id="result" data-tool-output="audio-invert" data-state={state}>
            {state === "working" && (
              <div className="progress">
                <p className="stage">{progress.stage}</p>
                <div
                  className="bar"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress.pct}
                  aria-label={ui.invertProgressLabel}
                >
                  <i style={{ width: `${progress.pct}%` }} />
                </div>
                <span className="pct">{progress.pct}%</span>
              </div>
            )}
            {state === "success" && result && (
              <div className="readout">
                <p className="gain-line">{ui.invertDoneNote}</p>
                <div className="nums">
                  <div className="num">
                    <span>{ui.beforeLabel}</span>
                    <b>
                      {result.beforeDb === null ? "—" : formatDb(result.beforeDb)}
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
                </div>
                <p className="ok">{result.silent ? ui.invertSilentLine : ui.invertLoudnessLine}</p>
                <p className="fine">{fmt(ui.invertDurationLine, { duration: formatSeconds(result.duration) })}</p>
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
                <p className="download-row">
                  <a
                    className="ss-secondary"
                    href={result.href}
                    download={result.fileName}
                    data-tool-download={result.kind}
                  >
                    {result.kind === "wav" ? ui.downloadWav : ui.downloadMp3}
                  </a>
                </p>
                <p className="fine">{ui.measuredNote}</p>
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
