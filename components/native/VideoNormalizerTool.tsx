"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  isLargeForMemory,
  normalizeVideoAudio,
  probeVideo,
  VideoToolError,
  type VideoJobInfo,
  type VideoNormalizeResult,
} from "@/lib/video/normalize";
import { formatBytes, formatDb, formatSeconds } from "@/components/native/NormalizerTool";
import { fmt, type UiStrings } from "@/lib/ui-strings";
// The video audio normalizer: one video in, its audio track measured with the
// same BS.1770-4 method as the audio tool, the gain applied through the same
// look-ahead limiter, and the video stream copied bit-for-bit into a new file.
// Everything runs on the visitor's machine; the video is never uploaded.

type ToolState = "empty" | "working" | "success" | "error";

export function VideoNormalizerTool({ ui }: { ui: UiStrings }) {
  const [state, setState] = useState<ToolState>("empty");
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<VideoJobInfo | null>(null);
  const [target, setTarget] = useState("-14");
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState({ pct: 0, stage: "", est: "" });
  const [result, setResult] = useState<VideoNormalizeResult | null>(null);
  const [resultUrl, setResultUrl] = useState("");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorText, setErrorText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);
  const cancelRef = useRef(false);
  const runIdRef = useRef(0);

  // The page-level state hook the recipe's CSS reads (result arrival, error).
  useEffect(() => {
    document.documentElement.setAttribute("data-state", state);
    return () => document.documentElement.removeAttribute("data-state");
  }, [state]);

  const applyError = useCallback((err: unknown, runId: number) => {
    if (runId !== runIdRef.current) return;
    const text =
      err instanceof VideoToolError
        ? err.code === "no-video"
          ? ui.videoErrorNoVideo
          : err.code === "no-audio"
            ? ui.videoErrorNoAudio
            : err.code === "silent"
              ? ui.videoErrorSilent
              : err.code === "canceled"
                ? ui.videoErrorCanceled
                : err.code === "video-copy" || err.code === "empty-output"
                  ? ui.videoErrorCopy
                  : ui.videoErrorGeneric
        : ui.videoErrorGeneric;
    setErrorText(text);
    setErrorCode(err instanceof VideoToolError ? err.code : "generic");
    setState("error");
  }, [ui]);

  const pickFile = useCallback(
    (picked?: File | null) => {
      if (!picked) return;
      cancelRef.current = true; // a new file deliberately replaces any running job
      const runId = ++runIdRef.current;
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
        setResultUrl("");
      }
      setFile(picked);
      setResult(null);
      setErrorCode(null);
      setErrorText("");
      setInfo(null);
      setState("empty");
      probeVideo(picked)
        .then((jobInfo) => {
          if (runId !== runIdRef.current) return;
          setInfo(jobInfo);
        })
        .catch((err) => applyError(err, runId));
    },
    [applyError],
  );

  const run = useCallback(async () => {
    if (state === "working") return;
    if (!file) {
      inputRef.current?.focus();
      return;
    }
    // The button is never disabled: if the visitor presses it before the probe
    // has finished, finish the probe here and carry on.
    let jobInfo = info;
    if (!jobInfo) {
      try {
        jobInfo = await probeVideo(file);
        if (!jobInfo) return;
        setInfo(jobInfo);
      } catch (err) {
        applyError(err, runIdRef.current);
        return;
      }
    }
    cancelRef.current = false;
    const runId = ++runIdRef.current;
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
      setResultUrl("");
    }
    setResult(null);
    setErrorCode(null);
    setErrorText("");
    setState("working");
    const t0 = performance.now();
    setProgress({ pct: 0, stage: ui.videoStageMeasure, est: "" });
    const onStage = (stage: "measure" | "process", fraction: number) => {
      const overall = stage === "measure" ? fraction * 0.5 : 0.5 + fraction * 0.5;
      const pct = Math.min(100, Math.max(0, Math.round(overall * 100)));
      let est = "";
      if (overall > 0.04) {
        const elapsed = (performance.now() - t0) / 1000;
        const remaining = Math.max(0, Math.round((elapsed / overall) * (1 - overall)));
        est = fmt(ui.videoEstimate, { seconds: formatSeconds(remaining) });
      }
      setProgress({
        pct,
        stage: stage === "measure" ? ui.videoStageMeasure : ui.videoStageProcess,
        est,
      });
    };
    normalizeVideoAudio({ file, info: jobInfo, targetLufs: Number(target), onStage, isCanceled: () => cancelRef.current })
      .then((res) => {
        if (runId !== runIdRef.current) return;
        const url = URL.createObjectURL(res.blob);
        urlRef.current = url;
        setResultUrl(url);
        setResult(res);
        setState("success");
      })
      .catch((err) => applyError(err, runId));
  }, [applyError, file, state, target, ui]);

  const outName = result
    ? `${(info?.name ?? "video").replace(/\.[^.]+$/, "")}-normalized.${result.ext}`
    : "";

  const targetOptions = [
    { value: "-14", label: ui.preset14 },
    { value: "-16", label: ui.preset16 },
    { value: "-23", label: ui.preset23 },
  ];

  return (
    <section
      className="ss-tool"
      data-capability="video-normalize"
      data-operation="tool-spec"
      data-state={state}
      data-error={state === "error" && errorCode ? errorCode : undefined}
      aria-label={ui.videoDropAria}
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
              id="source"
              name="source"
              data-tool-input="source"
              accept="video/*,.mp4,.mov,.webm,.mkv,.m4v"
              onChange={(e) => pickFile(e.target.files?.[0])}
              aria-label={ui.videoDropAria}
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
                <span className="choose">{ui.videoFileSelected}</span>
                <span className="drop-file">
                  {file.name} · {formatBytes(file.size)}
                </span>
              </>
            ) : (
              <>
                <span className="choose">{ui.videoChoose}</span>
                <span className="drop-hint">{ui.videoDropHint}</span>
              </>
            )}
          </label>
          {info && (
            <p className="file-meta">
              {fmt(ui.videoInfoLine, {
                container: info.container.toUpperCase(),
                duration: formatSeconds(info.durationSec),
                size: formatBytes(info.bytes),
                vcodec: info.videoCodec ?? "—",
                acodec: info.audioCodec ?? "—",
              })}
            </p>
          )}
          {info && isLargeForMemory(info) && (
            <p className="file-meta caution">{fmt(ui.videoCaution, { size: formatBytes(info.bytes) })}</p>
          )}
          <div className="fields">
            <div className="field">
              <label className="field-label" htmlFor="target">
                {ui.targetLabel}
              </label>
              <select
                id="target"
                name="target"
                data-tool-input="target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                {targetOptions.map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            className="ss-primary"
            data-jtbd-action="normalize-export"
            aria-disabled={state === "working" ? "true" : undefined}
            onClick={() => void run()}
          >
            {state === "working" ? ui.videoWorking : file && info ? ui.videoPrimaryReady : ui.videoPrimaryNotReady}
          </button>
          {state === "working" && (
            <button type="button" className="retry" onClick={() => { cancelRef.current = true; }}>
              {ui.videoStop}
            </button>
          )}
          <p className="tool-hint">{ui.videoToolHint}</p>
        </div>
        {state !== "empty" && (
          <div className="result-part" id="result" data-tool-output="video-normalize" data-state={state}>
            {state === "working" && (
              <div className="progress">
                <p className="stage">{progress.stage}</p>
                <div
                  className="bar"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress.pct}
                  aria-label={ui.videoProgressLabel}
                >
                  <i style={{ width: `${progress.pct}%` }} />
                </div>
                <span className="pct">{progress.pct}%</span>
                {progress.est && <span className="est">{progress.est}</span>}
              </div>
            )}
            {state === "success" && result && (
              <div className="readout">
                <div className="nums">
                  <div className="num">
                    <span>{ui.beforeLabel}</span>
                    <b>
                      {formatDb(result.beforeLufs)}
                      <small> {ui.lufsUnit}</small>
                    </b>
                  </div>
                  <div className="num">
                    <span>{ui.targetTile}</span>
                    <b>
                      {formatDb(result.targetLufs)}
                      <small> {ui.lufsUnit}</small>
                    </b>
                  </div>
                  <div className="num after">
                    <span>{ui.afterLabel}</span>
                    <b>
                      {formatDb(result.afterLufs)}
                      <small> {ui.lufsUnit}</small>
                    </b>
                  </div>
                  <div className="num">
                    <span>{ui.videoPeakTile}</span>
                    <b>
                      {formatDb(result.peakOutDb)}
                      <small> dB</small>
                    </b>
                  </div>
                </div>
                <p className="gain-line">{fmt(ui.gainLine, { gain: `${formatDb(result.gainDb)} dB` })}</p>
                <p className="ok">{result.limited ? ui.limiterNote : ui.onTarget}</p>
                <p className="fine">{fmt(ui.videoStreamNote, { codec: result.audioCodec.toUpperCase() })}</p>
                <video className="result-video" controls preload="metadata" src={resultUrl} aria-label={ui.videoPreviewAria} />
                <div className="result-row">
                  <a className="ss-secondary" href={resultUrl} download={outName} data-tool-download={result.ext}>
                    {result.ext === "webm" ? ui.videoDownloadWebm : ui.videoDownloadMp4}
                  </a>
                </div>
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
