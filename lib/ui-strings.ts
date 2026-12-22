// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // chrome
  skipToContent: "Skip to content",
  navLabel: "Site",
  chromeCta: "Normalize now",
  menuLabel: "Menu",
  homeDisplayLine: "Audio Normalization Online — free, no upload",
  // tool-variant cross links: a quiet related-page link in the closing band
  relatedMp3Normalizer: "Normalize an MP3 instead",
  relatedVoiceNormalizer: "Normalize voice to −16 LUFS instead",
  // legal pages
  backToTool: "Back to the normalizer",
  onPageTitle: "On this page",
  // contact form
  contactFormLabel: "Contact the site",
  contactEmailLabel: "Your email",
  contactMessageLabel: "Message",
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactStatusSent: "Thanks — your message is with us. If you asked for a reply, watch {email}.",
  contactStatusError: "Something went wrong sending your message. Please try again.",
  // normalizer: input
  chooseFile: "Choose an audio file",
  fileSelectedLabel: "File chosen",
  dropHint: "MP3, WAV, FLAC, OGG, M4A or AAC — decoded on your device, never uploaded",
  dropAria: "Audio normalizer: drop a file, pick a loudness target and export",
  // video preset (the same tool, video-container input)
  chooseVideoFile: "Choose a video file",
  videoDropHint: "MP4, MOV, WebM or audio files — the sound track is decoded on your device, never uploaded",
  videoDropAria: "Video audio normalizer: drop a video, pick a loudness target and export",
  // home hero hint, one line under the h1 pointing at the tool
  homeToolHint: "Normalize a file right at the top of this page: choose it, pick a −14/−16/−23 LUFS target, process locally and export WAV or MP3 — the before/after LUFS and the applied gain are shown.",
  targetLabel: "Target loudness",
  customLabel: "Custom target (LUFS)",
  customPlaceholder: "e.g. −16",
  formatLabel: "Export format",
  formatWav: "WAV — uncompressed, for further editing",
  formatMp3: "MP3 — smaller, ready to publish",
  // normalizer: action
  primaryNotReady: "Choose a file to start",
  primaryReady: "Normalize and export",
  primaryWorking: "Working…",
  toolHint: "Nothing uploads. Measuring, gain and export all run in your browser.",
  // normalizer: progress
  progressLabel: "Normalization progress",
  stageReading: "Reading and decoding your file",
  stageMeasuring: "Measuring loudness (LUFS)",
  stageApplying: "Applying the gain",
  stageRemeasure: "Checking the new loudness",
  stageEncodingWav: "Writing the WAV",
  stageEncodingMp3: "Encoding the MP3",
  // normalizer: result
  beforeLabel: "Before",
  afterLabel: "After",
  lufsUnit: "LUFS",
  gainLine: "Gain applied: {gain}",
  targetLine: "Normalized to {target} LUFS.",
  limiterNote: "On target, with peaks held to −1 dBFS so nothing clips.",
  onTarget: "On target.",
  silentRepaired: "The file measured as digital silence, so it was repaired and exported unchanged at {target}. A silent file has no loudness to raise.",
  silentUnchanged: "The file measured as digital silence, so it was exported unchanged at {target}. A silent file has no loudness to raise.",
  waveformAria: "Waveform of the normalized file",
  downloadWav: "Download WAV",
  downloadMp3: "Download MP3",
  measuredNote: "Measured with the same BS.1770 method streaming platforms use.",
  // invert preset (the same tool, polarity-flip mode)
  dropAriaInvert: "Audio invert: drop a file, flip its polarity and export",
  invertPrimaryReady: "Invert and export",
  invertToolHint: "Nothing uploads. Decoding, the polarity flip and export all run in your browser.",
  invertProgressLabel: "Polarity flip progress",
  stageFlipping: "Flipping the polarity of every sample",
  invertDoneNote: "Polarity flipped: every sample negated, the level untouched.",
  invertWaveformAria: "Waveform of the polarity-flipped file",
  invertPreviewAria: "Preview the polarity flip",
  playOriginal: "Play original",
  playFlipped: "Play flipped",
  playBoth: "Play both",
  stopPlayback: "Stop",
  // invert tool: result readout
  invertLoudnessLine: "Measured integrated loudness, before and after the flip — unchanged.",
  invertDurationLine: "Duration unchanged: {duration}.",
  invertSilentLine: "This file is digital silence: there is no loudness to state, and the flip leaves it silent.",
  invertCaution: "This file is {size} — large for one browser tab. If it slows down, work on shorter files.",
  // join tool: input and order
  joinDropAria: "Audio joiner: add audio files, set their order and export",
  joinFilesLabel: "Files to join, in order",
  joinAddLabel: "Add another file",
  joinCrossfadeLabel: "Crossfade between neighbours (seconds)",
  joinPrimaryNotReady: "Choose audio files to start",
  joinPrimaryReady: "Join files",
  joinPrimaryWorking: "Working…",
  joinToolHint: "Nothing uploads. Decoding, the crossfade and export all run in your browser.",
  joinDraftNote: "Draft kept in this tab — a refresh brings it back.",
  joinResetOrder: "Undo order changes",
  joinMoveUp: "Move earlier",
  joinMoveDown: "Move later",
  joinRemove: "Remove from list",
  // join tool: progress and result
  joinProgressLabel: "Joining progress",
  joinStageReading: "Reading and decoding the files",
  joinStageFading: "Crossfading between neighbours",
  joinStageWriting: "Writing the joined file",
  joinResultTitle: "Joined track",
  joinFilesJoined: "{count} files joined",
  joinOneJoined: "1 file joined",
  joinOneFile: "One file loaded — add another to hear the join.",
  joinOrderLabel: "Order in the joined track",
  joinTotalLabel: "Total",
  joinPlayLabel: "Play the joined track",
  joinCrossfadeNote: "Crossfade: {seconds} s between neighbours.",
  joinWaveformAria: "Waveform of the joined track",
  joinDownloadWav: "Download joined WAV",
  joinDownloadMp3: "Download joined MP3",
  joinCaution: "These files total {size} — large for one browser tab. If the tab slows down, join fewer at a time.",
  // normalizer: errors and retry
  retry: "Try again",
  errorNoFiles: "Add at least one audio file first.",
  errorDecode: "This file could not be decoded. Try exporting it as WAV or MP3 and loading that instead.",
  errorMp3: "The MP3 could not be encoded. Try the WAV export instead.",
  errorCustom: "Enter a target between −40 and 0 LUFS.",
  errorEmpty: "That file is empty. Choose an audio file with sound in it.",
  errorNoWebAudio: "This browser cannot decode audio in the page. Try a current version of Chrome, Edge, Firefox or Safari.",
  errorGeneric: "Something went wrong. Try the file again, or a different one.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Slot-filling shorthand the tools use: fmt(t.gainLine, { gain: "−3.2 dB" }). */
export function fmt(template: string, values: Record<string, string | number>): string {
  return formatMessage(template, values);
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
