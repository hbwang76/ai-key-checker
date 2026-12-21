"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeAudioFile } from "@/lib/audio/decode";
import { ToolError, type AudioData } from "@/lib/audio/types";
import { encodeMp3 } from "@/lib/audio/mp3";
import { encodeWav16 } from "@/lib/audio/wav";
import { yieldToUi } from "@/lib/audio/util";
import { fmt, type UiStrings } from "@/lib/ui-strings";
// The join tool: several audio files, one joined track, decoded and mixed in
// the browser. The visitor adds files, orders them (undoable), sets the
// crossfade between neighbours and exports WAV or MP3. Nothing uploads; the
// loaded session is kept in IndexedDB so a refresh restores the draft.

type JoinFormat = "wav" | "mp3";

type PendingFile = { id: string; name: string; size: number; type: string; bytes: ArrayBuffer };

type JoinResult = {
  href: string;
  fileName: string;
  kind: JoinFormat;
  bytes: number;
  order: { id: string; name: string; duration: string }[];
  totalDuration: string;
  crossfade: number;
};

type JoinState = "idle" | "working" | "success";

const DRAFT_DB = "ai-key-checker";
const DRAFT_STORE = "join-draft";
const LARGE_TOTAL_BYTES = 200 * 1024 * 1024;
const MAX_CROSSFADE = 5;

let nextFileId = 0;
const nextId = () => `join-file-${++nextFileId}`;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function openDraftDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") {
        resolve(null);
        return;
      }
      const open = indexedDB.open(DRAFT_DB, 1);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains(DRAFT_STORE)) open.result.createObjectStore(DRAFT_STORE);
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function loadDraft(): Promise<{ files: { name: string; type: string; bytes: ArrayBuffer }[]; crossfade: number; format: JoinFormat } | null> {
  return new Promise((resolve) => {
    void openDraftDb().then((db) => {
      if (!db) {
        resolve(null);
        return;
      }
      try {
        const tx = db.transaction(DRAFT_STORE, "readonly");
        const req = tx.objectStore(DRAFT_STORE).get("current");
        req.onsuccess = () => resolve((req.result as typeof req.result & null) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

function saveDraft(payload: {
  files: { name: string; type: string; bytes: ArrayBuffer }[];
  crossfade: number;
  format: JoinFormat;
}): void {
  void openDraftDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(DRAFT_STORE, "readwrite");
      tx.objectStore(DRAFT_STORE).put({ ...payload, at: Date.now() }, "current");
    } catch {
      /* a full or blocked draft store must never break the tool */
    }
  });
}

async function resampleTo(part: AudioData, rate: number): Promise<AudioData> {
  if (part.sampleRate === rate) return part;
  const sourceFrames = part.channels[0]?.length ?? 0;
  const frames = Math.max(1, Math.round((sourceFrames * rate) / part.sampleRate));
  const ctx = new OfflineAudioContext(Math.max(1, part.channels.length), frames, rate);
  const buffer = ctx.createBuffer(Math.max(1, part.channels.length), Math.max(1, sourceFrames), part.sampleRate);
  part.channels.forEach((channel, index) => buffer.copyToChannel(new Float32Array(channel), index));
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
  const rendered = await ctx.startRendering();
  return {
    channels: part.channels.map((_, index) => rendered.getChannelData(index)),
    sampleRate: rate,
    duration: rendered.duration,
  };
}

function joinParts(parts: AudioData[], crossfadeSeconds: number): AudioData {
  const rate = parts[0].sampleRate;
  const channelCount = Math.max(1, ...parts.map((part) => part.channels.length));
  const normalized = parts.map((part) => {
    const channels: Float32Array[] = [];
    for (let c = 0; c < channelCount; c++) {
      channels.push(part.channels[Math.min(c, part.channels.length - 1)] ?? new Float32Array(0));
    }
    return channels;
  });
  const lens = normalized.map((channels) => channels[0]?.length ?? 0);
  let xf = Math.round(Math.max(0, crossfadeSeconds) * rate);
  for (let i = 0; i < lens.length - 1; i++) xf = Math.min(xf, lens[i], lens[i + 1]);
  const total = Math.max(
    0,
    lens.reduce((sum, len) => sum + len, 0) - xf * Math.max(0, lens.length - 1),
  );
  const out: Float32Array[] = [];
  for (let c = 0; c < channelCount; c++) out.push(new Float32Array(total));
  let cursor = 0;
  for (let i = 0; i < normalized.length; i++) {
    const len = lens[i];
    if (i > 0 && xf > 0) {
      const start = cursor - xf;
      for (let c = 0; c < channelCount; c++) {
        const src = normalized[i][c];
        const dst = out[c];
        for (let f = 0; f < xf; f++) {
          const k = f / xf;
          dst[start + f] = dst[start + f] * (1 - k) + src[f] * k;
        }
        if (len > xf) dst.set(src.subarray(xf, len), start + xf);
      }
      cursor = start + len;
    } else {
      for (let c = 0; c < channelCount; c++) out[c].set(normalized[i][c].subarray(0, len), cursor);
      cursor += len;
    }
  }
  return { channels: out, sampleRate: rate, duration: total / rate };
}

const ERROR_MESSAGES: Record<string, keyof UiStrings> = {
  decode: "errorDecode",
  mp3: "errorMp3",
  empty: "errorEmpty",
  nowebaudio: "errorNoWebAudio",
  nofiles: "errorNoFiles",
  generic: "errorGeneric",
};

export function JoinAudioTool({ ui }: { ui: UiStrings }) {
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [crossfade, setCrossfade] = useState(0);
  const [format, setFormat] = useState<JoinFormat>("wav");
  const [state, setState] = useState<JoinState>("idle");
  const [progress, setProgress] = useState<{ pct: number; stage: string } | null>(null);
  const [result, setResult] = useState<JoinResult | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [moved, setMoved] = useState(false);
  const [draftBack, setDraftBack] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const initialOrderRef = useRef<string[]>([]);
  const restoredRef = useRef(false);

  useEffect(() => {
    void loadDraft().then((draft) => {
      if (!draft || draft.files.length === 0) return;
      const restored: PendingFile[] = draft.files.map((entry) => ({
        id: nextId(),
        name: entry.name,
        size: entry.bytes.byteLength,
        type: entry.type,
        bytes: entry.bytes,
      }));
      restoredRef.current = true;
      initialOrderRef.current = restored.map((entry) => entry.id);
      setFiles(restored);
      setCrossfade(Number.isFinite(draft.crossfade) ? Math.min(MAX_CROSSFADE, Math.max(0, draft.crossfade)) : 0);
      if (draft.format === "wav" || draft.format === "mp3") setFormat(draft.format);
      setDraftBack(true);
    });
    // Draft restore runs once per mount; the tab keeps the session alive.
  }, []);

  useEffect(() => {
    if (files.length === 0) return;
    const timer = setTimeout(() => {
      saveDraft({
        files: files.map((entry) => ({ name: entry.name, type: entry.type, bytes: entry.bytes })),
        crossfade,
        format,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [files, crossfade, format]);

  const addFiles = useCallback(async (list: FileList | File[]) => {
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    const loaded: PendingFile[] = [];
    for (const file of incoming) {
      const bytes = await file.arrayBuffer();
      loaded.push({ id: nextId(), name: file.name, size: file.size, type: file.type || "audio", bytes });
    }
    setFiles((prev) => {
      if (prev.length === 0 && initialOrderRef.current.length === 0) {
        initialOrderRef.current = loaded.map((entry) => entry.id);
      } else {
        initialOrderRef.current = [...initialOrderRef.current, ...loaded.map((entry) => entry.id)];
      }
      setMoved(false);
      return [...prev, ...loaded];
    });
  }, []);

  const moveFile = (index: number, delta: number) => {
    setFiles((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      const [entry] = next.splice(index, 1);
      next.splice(target, 0, entry);
      setMoved(true);
      return next;
    });
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((entry) => entry.id !== id));
  };

  const undoOrder = () => {
    setFiles((prev) => {
      const order = new Map(initialOrderRef.current.map((id, index) => [id, index]));
      const next = [...prev].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      setMoved(false);
      return next;
    });
  };

  const inInitialOrder =
    initialOrderRef.current.filter((id) => files.some((entry) => entry.id === id)).join("|") ===
    files.map((entry) => entry.id).join("|");

  const totalBytes = files.reduce((sum, entry) => sum + entry.size, 0);
  const ready = files.length > 0 && state !== "working";
  const primaryLabel =
    files.length === 0 ? ui.joinPrimaryNotReady : state === "working" ? ui.joinPrimaryWorking : ui.joinPrimaryReady;

  const messageFor = (code: string): string => {
    const key = ERROR_MESSAGES[code] ?? "errorGeneric";
    return String(ui[key]);
  };

  const loadDemoFiles = async (): Promise<PendingFile[]> => {
    const demoTracks = [
      { url: "/samples/carefree-clip-1.mp3", name: "carefree-clip-1.mp3" },
      { url: "/samples/carefree-clip-2.mp3", name: "carefree-clip-2.mp3" },
    ];
    const picks: PendingFile[] = [];
    for (const track of demoTracks) {
      const res = await fetch(track.url);
      if (!res.ok) throw new Error("demo_missing");
      const bytes = await res.arrayBuffer();
      picks.push({ id: nextId(), name: track.name, size: bytes.byteLength, type: "audio/mpeg", bytes });
    }
    return picks;
  };

  const start = async () => {
    if (state === "working") return;
    if (files.length === 0) {
      try {
        const demo = await loadDemoFiles();
        initialOrderRef.current = demo.map((entry) => entry.id);
        setMoved(false);
        setFiles(demo);
        await runJoin(demo);
      } catch {
        setError({ code: "nofiles", message: ui.errorNoFiles });
      }
      return;
    }
    await runJoin(files);
  };

  const runJoin = async (jobFiles: PendingFile[]) => {
    if (state === "working") return;
    setError(null);
    setState("working");
    setPlaying(false);
    const durations: string[] = [];
    try {
      setProgress({ pct: 2, stage: ui.joinStageReading });
      const parts: AudioData[] = [];
      for (let i = 0; i < jobFiles.length; i++) {
        const file = new File([jobFiles[i].bytes], jobFiles[i].name, { type: jobFiles[i].type });
        const part = await decodeAudioFile(file);
        durations.push(formatClock(part.duration));
        parts.push(part);
        setProgress({ pct: Math.round(((i + 1) / jobFiles.length) * 70), stage: ui.joinStageReading });
        await yieldToUi();
      }
      const rate = parts[0].sampleRate;
      for (let i = 0; i < parts.length; i++) parts[i] = await resampleTo(parts[i], rate);
      setProgress({ pct: 76, stage: ui.joinStageFading });
      await yieldToUi();
      const joined = joinParts(parts, crossfade);
      setProgress({ pct: 86, stage: format === "wav" ? ui.stageEncodingWav : ui.stageEncodingMp3 });
      await yieldToUi();
      let blob: Blob;
      if (format === "wav") {
        blob = encodeWav16(joined.channels, joined.sampleRate);
      } else {
        blob = await encodeMp3(joined, { kbps: 192 });
      }
      setProgress({ pct: 100, stage: ui.joinStageWriting });
      if (result) URL.revokeObjectURL(result.href);
      setResult({
        href: URL.createObjectURL(blob),
        fileName: format === "wav" ? "joined.wav" : "joined.mp3",
        kind: format,
        bytes: blob.size,
        order: jobFiles.map((entry, index) => ({ id: entry.id, name: entry.name, duration: durations[index] ?? "0:00" })),
        totalDuration: formatClock(joined.duration),
        crossfade,
      });
      setState("success");
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({
          block: "nearest",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      });
    } catch (err) {
      const code = err instanceof ToolError ? err.code : "generic";
      setError({ code, message: messageFor(code) });
      setState(result ? "success" : "idle");
    } finally {
      setProgress(null);
    }
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  return (
    <section
      className="ss-tool"
      data-capability="audio-join"
      data-operation="tool-spec"
      data-state={state}
      data-error={error && !result ? error.code : undefined}
      aria-label={ui.joinDropAria}
    >
      <div className="ss-tool-body">
        <div className="tool-part">
          <label
            className={dragOver ? "ss-drop is-dragover" : "ss-drop"}
            data-over={dragOver || undefined}
            onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => { event.preventDefault(); setDragOver(false); void addFiles(event.dataTransfer.files ?? []); }}
          >
            <input
              ref={inputRef}
              className="drop-input"
              type="file"
              id="join-files"
              name="join-files"
              data-tool-input="sources"
              multiple
              accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac"
              onChange={(event) => {
                void addFiles(event.target.files ?? []);
                event.target.value = "";
              }}
              aria-label={ui.joinDropAria}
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
            {files.length > 0 ? (
              <>
                <span className="choose">{ui.fileSelectedLabel}</span>
                <span className="drop-file">
                  {files.length} {files.length === 1 ? "file" : "files"} · {formatBytes(totalBytes)}
                </span>
                <span className="drop-hint">{ui.joinAddLabel}</span>
              </>
            ) : (
              <>
                <span className="choose">{ui.chooseFile}</span>
                <span className="drop-hint">{ui.dropHint}</span>
              </>
            )}
          </label>
          {files.length > 0 && (
            <div className="join-list">
              <p className="field-label">{ui.joinFilesLabel}</p>
              <ul className="join-files">
                {files.map((entry, index) => (
                  <li className="join-row" key={entry.id}>
                    <span className="row-name">{entry.name}</span>
                    <span className="row-size">{formatBytes(entry.size)}</span>
                    <button
                      type="button"
                      className="row-btn"
                      onClick={() => moveFile(index, -1)}
                      disabled={index === 0}
                      aria-label={ui.joinMoveUp}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="row-btn"
                      onClick={() => moveFile(index, 1)}
                      disabled={index === files.length - 1}
                      aria-label={ui.joinMoveDown}
                    >
                      ↓
                    </button>
                    <button type="button" className="row-btn" onClick={() => removeFile(entry.id)} aria-label={ui.joinRemove}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
              {moved && !inInitialOrder && (
                <button type="button" className="ss-secondary join-undo" onClick={undoOrder}>
                  {ui.joinResetOrder}
                </button>
              )}
            </div>
          )}
          <div className="fields">
            <div className="field">
              <label className="field-label" htmlFor="crossfade">
                {ui.joinCrossfadeLabel}
              </label>
              <input
                id="crossfade"
                name="crossfade"
                data-tool-input="crossfade"
                type="number"
                inputMode="decimal"
                min={0}
                max={MAX_CROSSFADE}
                step="0.5"
                value={crossfade}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setCrossfade(Number.isFinite(value) ? Math.min(MAX_CROSSFADE, Math.max(0, value)) : 0);
                }}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="join-format">
                {ui.formatLabel}
              </label>
              <select
                id="join-format"
                name="join-format"
                data-tool-input="format"
                value={format}
                onChange={(event) => setFormat(event.target.value as JoinFormat)}
              >
                <option value="wav">{ui.formatWav}</option>
                <option value="mp3">{ui.formatMp3}</option>
              </select>
            </div>
          </div>
          {totalBytes > LARGE_TOTAL_BYTES && (
            <p className="caution" role="note">
              {fmt(ui.joinCaution, { size: formatBytes(totalBytes) })}
            </p>
          )}
          <button
            type="button"
            className="ss-primary"
            data-jtbd-action="join-export"
            aria-busy={state === "working" ? "true" : undefined}
            onClick={() => void start()}
          >
            {primaryLabel}
          </button>
          <p className="tool-hint">{ui.joinToolHint}</p>
          {error && !result && (
            <p className="err" role="alert" data-error={error.code}>
              {error.message}
              <button type="button" className="retry" onClick={() => setError(null)}>
                {ui.retry}
              </button>
            </p>
          )}
        </div>
        {state === "working" && progress && (
          <div className="result-part" data-state="working" aria-live="polite">
            <div className="progress">
              <p className="stage">{progress.stage}</p>
              <div
                className="bar"
                role="progressbar"
                aria-label={ui.joinProgressLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.pct}
              >
                <span style={{ width: `${progress.pct}%` }} />
              </div>
              <p className="pct">{progress.pct}%</p>
            </div>
          </div>
        )}
        {state === "success" && result && (
          <div className="result-part" data-state="success" data-tool-output="join-audio" ref={resultRef}>
            <p className="result-title">{ui.joinResultTitle}</p>
            <p className="ok">{files.length === 1 ? ui.joinOneJoined : fmt(ui.joinFilesJoined, { count: String(files.length) })}</p>
            {files.length === 1 && <p className="fine">{ui.joinOneFile}</p>}
            <div className="field">
              <span className="field-label">{ui.joinOrderLabel}</span>
              <ol className="join-order">
                {result.order.map((entry, index) => (
                  <li key={entry.id}>
                    <span className="order-idx">{index + 1}.</span>
                    <span className="order-name">{entry.name}</span>
                    <span className="order-time">{entry.duration}</span>
                  </li>
                ))}
              </ol>
            </div>
            <p className="total-line">
              {ui.joinTotalLabel}: {result.totalDuration}
            </p>
            {result.crossfade > 0 && <p className="fine">{fmt(ui.joinCrossfadeNote, { seconds: String(result.crossfade) })}</p>}
            <div className="preview-controls">
              <button
                type="button"
                className="preview-btn"
                data-playing={playing ? "true" : "false"}
                aria-label={playing ? ui.stopPlayback : ui.joinPlayLabel}
                onClick={togglePlay}
              >
                {playing ? ui.stopPlayback : ui.joinPlayLabel}
              </button>
              <audio
                ref={audioRef}
                src={result.href}
                preload="none"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
              />
            </div>
            <p className="download-row">
              <a
                className="ss-secondary"
                href={result.href}
                download={result.fileName}
                data-tool-download={result.kind}
              >
                {result.kind === "wav" ? ui.joinDownloadWav : ui.joinDownloadMp3}
              </a>
              <span className="fine">
                {result.fileName} · {formatBytes(result.bytes)}
              </span>
            </p>
            <p className="fine">{ui.joinDraftNote}</p>
          </div>
        )}
      </div>
    </section>
  );
}
