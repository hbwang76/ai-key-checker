// The site's recipe sheet: palette, type treatment and the look of every
// block the pages render. The platform kit (app/frame.css) owns geometry,
// spacing and the .ss-* components; everything below is the site's own look.
export const recipeStyles: string = `
:root {
  --background: #0B0F17;
  --surface: #121926;
  --surface-alt: #151C2B;
  --surface-deep: #0E1420;
  --surface-raise: #1A2233;
  --text: #E9EDF5;
  --text-dim: #A9B3C4;
  --accent: #7150F4;
  --accent-hover: #9C82FF;
  --accent-2: #C473FF;
  --accent-deep: #9440E8;
  --accent-soft: rgba(113, 80, 244, 0.16);
  --on-accent: #FFFFFF;
  --success: #34D399;
  --error: #F87171;
  --line: rgba(255, 255, 255, 0.08);
  --line-strong: rgba(255, 255, 255, 0.14);
  --radius: 16px;
  --radius-sm: 10px;
  --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 24px rgba(0, 0, 0, 0.35);
  --field-line: rgba(158, 170, 197, 0.6);
  --ease: cubic-bezier(0.2, 0.6, 0.3, 1);
  --font-heading: 'Familjen Grotesk', system-ui, sans-serif;
  --font-body: 'Public Sans', system-ui, sans-serif;
}

html { background: var(--background); }

body {
  margin: 0;
  color: var(--text);
  font-family: var(--font-body);
  font-size: var(--step-0);
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
  background: var(--background);
  background-attachment: fixed;
}

::selection { background: rgba(113, 80, 244, 0.45); }

:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }

.eyebrow {
  font-size: var(--step--1);
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--accent-hover);
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}

/* ── Type ─────────────────────────────────────────────────────────────── */
:where(main, .site-header, .site-footer) :where(h1, h2, h3, h4) {
  font-family: var(--font-heading);
  color: var(--text);
}
:where(main) h1 { font-size: var(--step-4); line-height: 1.12; letter-spacing: -0.02em; font-weight: 700; }
:where(main) h2 { font-size: var(--step-3); line-height: 1.18; letter-spacing: -0.015em; font-weight: 700; }
:where(main) h3 { font-size: var(--step-1); line-height: 1.3; font-weight: 600; }
:where(main) :where(p, li) { max-inline-size: 68ch; text-wrap: pretty; }
:where(main) :where(h1, h2, h3, h4) { text-wrap: balance; }
@media (min-width: 900px) { :where(main) h1 { font-size: var(--step-5); } }

:where(main) a:not([class]) { color: var(--accent-2); text-decoration: underline; text-underline-offset: 3px; }
:where(main) a:not([class]):hover { color: var(--accent-hover); text-decoration: underline; }

/* ── Header ───────────────────────────────────────────────────────────── */
.site-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(11, 15, 23, 0.8);
  backdrop-filter: blur(12px);
}
.chrome-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-xs-s);
  inline-size: min(72rem, 100% - 2 * var(--ss-gutter));
  margin-inline: auto;
  min-block-size: 60px;
  padding-block: var(--space-3xs);
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2xs);
  min-block-size: 44px;
  font-family: var(--font-heading);
  font-size: var(--step-1);
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text);
  text-decoration: none;
}
.brand-mark { border-radius: 8px; }
.brand-tail { color: var(--accent-2); }
.chrome-nav { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3xs); }
.chrome-nav a {
  display: inline-flex;
  align-items: center;
  min-block-size: 44px;
  padding-inline: var(--space-xs-s);
  border-radius: 999px;
  color: var(--text-dim);
  font-weight: 500;
  text-decoration: none;
  transition: color 0.2s, background 0.2s;
}
.chrome-nav a:hover { color: var(--text); background: var(--accent-soft); }
/* ── Reading measure: one column for headings across every native page ── */
:where(.site-main) :where(h1, h2, h3, h4) { max-inline-size: var(--ss-measure, 68ch); }
/* ── Scannable step cards: badge + title on one line ──────────────────── */
.step-top { display: flex; align-items: center; gap: var(--space-xs-s); margin-block: 0 var(--space-2xs); }
.step-top h3 { margin-block: 0; }
.step-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 2rem;
  block-size: 2rem;
  flex: none;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-hover);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* ── Code-drawn visuals (flow strip, LUFS scale, gain chips): flat fills ─ */
.flow-visual { margin: var(--space-m-l) 0; }
.flow-strip { display: flex; flex-wrap: wrap; align-items: stretch; gap: var(--space-2xs); }
.flow-node {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2xs);
  padding: var(--space-2xs) var(--space-xs-s);
  border-radius: var(--radius);
  background: var(--surface-raise);
  color: var(--text);
  font-size: var(--step--1);
}
.flow-node.chip-result { background: var(--accent-soft); }
.flow-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 1.5rem;
  block-size: 1.5rem;
  flex: none;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-hover);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.flow-label { font-weight: 500; }
.chip-value { font-weight: 700; font-variant-numeric: tabular-nums; }
.flow-note { margin-block: var(--space-2xs) 0; color: var(--text-dim); font-size: var(--step--1); }

.lufs-scale { max-inline-size: 34rem; margin-inline: auto; }
.lufs-track {
  position: relative;
  margin-block-start: 6rem;
  block-size: 0.75rem;
  border-radius: 999px;
  background: var(--surface-raise);
}
.lufs-mark {
  position: absolute;
  inset-block-end: 100%;
  inset-inline-start: var(--pos, 50%);
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3xs);
  text-align: center;
}
.lufs-mark::after {
  content: "";
  inline-size: 2px;
  block-size: 1rem;
  border-radius: 1px;
  background: var(--accent-hover);
}
/* Alternate marks sit one step higher so neighbouring values ("-14", "-16")
   never cover each other; the longer tick keeps each label anchored to the
   track it belongs to. */
.lufs-mark:nth-child(even) { transform: translateX(-50%) translateY(-1.5rem); }
.lufs-mark:nth-child(even)::after { block-size: 2.5rem; }
.lufs-value { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
.lufs-name { color: var(--text-dim); font-size: var(--step--1); }
.lufs-ends { display: flex; justify-content: space-between; margin-block-start: var(--space-2xs); }

.skip-link {
  position: absolute;
  inset-inline-start: var(--space-s);
  top: -100%;
  z-index: 30;
  min-block-size: 44px;
  display: inline-flex;
  align-items: center;
  padding-inline: var(--space-s);
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
  text-decoration: none;
}
.skip-link:focus { top: var(--space-3xs); }

/* ── Page rhythm ──────────────────────────────────────────────────────── */
.page-blocks { padding-block-end: var(--space-xl); }
.block { padding-block: var(--ss-section); }
.hero { display: flex; flex-direction: column; gap: var(--space-m-l); padding-block: var(--space-xl-2xl) var(--ss-section); }
.hero h1 { text-align: center; text-wrap: balance; }
.hero-intro { text-align: center; color: var(--text-dim); }
.block-lede { color: var(--text-dim); }
.page-updated { margin-block: 0; color: var(--text-dim); font-size: var(--step--1); }
.page-updated time { color: var(--text); font-variant-numeric: tabular-nums; }

.steps {
  list-style: none;
  margin: var(--space-l) 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: var(--space-s-m);
}
.step {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.03), transparent 55%), var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: var(--space-m-l);
  transition: transform 0.18s var(--ease), border-color 0.18s var(--ease);
}
.step h3 { margin-block: 0 var(--space-2xs); color: var(--accent-hover); }
.step p { margin-block: 0; color: var(--text-dim); }

.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: var(--space-s-m); }
.target-card, .panel {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.03), transparent 55%), var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: var(--space-m-l);
  transition: transform 0.18s var(--ease), border-color 0.18s var(--ease);
}
.target-card h3, .panel h3 { margin-block: 0 var(--space-2xs); color: var(--accent-hover); }
.target-card p, .panel p { margin-block: 0; color: var(--text-dim); }
.step:hover, .target-card:hover, .panel:hover { transform: translateY(-2px); border-color: var(--line-strong); }
.panel-list { display: grid; gap: var(--space-s-m); }

/* ── Comparison table ─────────────────────────────────────────────────── */
.ss-scroll {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}
.compare-table { min-inline-size: 34rem; }
.compare-table th {
  font-family: var(--font-heading);
  font-size: var(--step--1);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-dim);
  padding-block: var(--space-xs-s);
}
.compare-table td { padding-block: var(--space-xs-s); color: var(--text); }
.compare-table tbody tr:nth-child(even) { background: rgba(255, 255, 255, 0.03); }
.compare-table tbody tr:hover { background: var(--accent-soft); }
.table-note { color: var(--text-dim); font-size: var(--step--1); }

/* ── Tool card ────────────────────────────────────────────────────────── */
.ss-tool {
  position: relative;
  text-align: left;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}
.ss-tool::before {
  content: "";
  position: absolute;
  inset-inline: 0;
  top: 0;
  block-size: 1px;
  background: linear-gradient(90deg, transparent, rgba(156, 130, 255, 0.5), transparent);
}
/* The kit stylesheet centres the drop zone's and the buttons' labels; this
   component keeps one alignment (left) per the post-launch alignment finding. */
.ss-tool .ss-drop,
.ss-tool .ss-primary,
.ss-tool .ss-secondary { text-align: left; }
.ss-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-xs-s);
  min-block-size: 13rem;
  padding: var(--space-l-xl);
  border: 2px dashed rgba(156, 130, 255, 0.6);
  border-radius: 14px;
  background: rgba(113, 80, 244, 0.08);
  cursor: pointer;
  transition: border-color 0.18s var(--ease), background 0.18s var(--ease), transform 0.18s var(--ease);
}
.ss-drop:hover { border-color: var(--accent-hover); background: rgba(113, 80, 244, 0.16); }
.ss-drop.is-dragover {
  border-style: solid;
  background: rgba(113, 80, 244, 0.28);
}
.drop-input { position: absolute; inline-size: 1px; block-size: 1px; opacity: 0; overflow: hidden; clip-path: inset(50%); }
.ss-drop:has(.drop-input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.drop-icon {
  inline-size: 3.25rem;
  block-size: 3.25rem;
  padding: 0.85rem;
  border-radius: 14px;
  background: var(--accent);
  color: var(--on-accent);
}
.choose {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-block-size: 48px;
  padding-inline: var(--space-l);
  border-radius: 12px;
  background: linear-gradient(135deg, var(--accent), var(--accent-deep));
  color: var(--on-accent);
  font-family: var(--font-heading);
  font-size: var(--step-0);
  font-weight: 700;
  letter-spacing: 0.01em;
}
.drop-file { font-size: var(--step--1); font-weight: 500; color: var(--text-dim); }
.drop-hint { font-size: var(--step--1); color: var(--text-dim); max-inline-size: 34rem; }

/* The tool's stacked controls (drop zone, fields, custom target, action, hint)
   keep a visible gap so their rounded edges never touch, including after file
   selection and when the custom-target field appears. */
.tool-part {
  display: flex;
  flex-direction: column;
  gap: var(--space-s-m);
}
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: var(--space-s-m); }
.field { display: flex; flex-direction: column; gap: var(--space-3xs); }
.field-label {
  font-size: var(--step--1);
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-dim);
}
.custom-field { max-inline-size: 16rem; }
.ss-tool :where(select, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"])) {
  background: var(--surface-deep);
  border: 1px solid var(--field-line);
  border-radius: var(--radius-sm);
  color: var(--text);
  padding-inline: var(--space-xs);
  min-block-size: 48px;
  font-family: var(--font-body);
  font-size: var(--step-0);
  transition: border-color 0.2s, box-shadow 0.2s;
}
.ss-tool :where(select, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"])):hover { border-color: var(--accent); }
.ss-tool :where(select, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"])):focus-visible {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  outline: none;
}

/* ── Buttons ──────────────────────────────────────────────────────────── */
.ss-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2xs);
  min-block-size: 52px;
  padding-inline: var(--space-l);
  border: 0;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--accent), var(--accent-deep));
  color: var(--on-accent);
  font-family: var(--font-heading);
  font-size: var(--step-0);
  font-weight: 700;
  letter-spacing: 0.01em;
  cursor: pointer;
  text-decoration: none;
  transition: filter 0.18s var(--ease), transform 0.18s var(--ease), box-shadow 0.18s var(--ease);
}
.ss-primary:hover { filter: brightness(1.08); }
.ss-primary:active { transform: translateY(1px); }
.ss-primary[aria-disabled="true"] { opacity: 1; cursor: not-allowed; box-shadow: none; filter: none; }
.ss-secondary, .quiet-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2xs);
  min-block-size: 48px;
  padding-inline: var(--space-l);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: transparent;
  color: var(--text);
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition: border-color 0.18s var(--ease), background 0.18s var(--ease), color 0.18s var(--ease), transform 0.18s var(--ease);
}
:where(main) :where([id]) { scroll-margin-block-start: 84px; }

.ss-secondary:hover, .quiet-link:hover { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-hover); }
.ss-secondary:active, .quiet-link:active { transform: translateY(1px); }
/* The way back from a legal or contact page is a quiet text link on the page's
   own left edge (post-launch alignment finding: a padded button's label sat 36px
   inside the column every other block starts at). */
.legal-tool-link { margin-block: 0; }
.legal-tool-link .quiet-link {
  justify-content: flex-start;
  padding-inline: 0;
  border: 0;
  min-block-size: 44px;
  color: var(--accent-2);
}
.legal-tool-link .quiet-link:hover {
  border-color: transparent;
  background: transparent;
  color: var(--accent-hover);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.tool-hint { color: var(--text-dim); font-size: var(--step--1); }

/* ── Result, progress, error ──────────────────────────────────────────── */
.result-part {
  background: var(--surface-deep);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: var(--space-m-l);
  display: flex;
  flex-direction: column;
  gap: var(--space-s-m);
}
.progress { display: grid; gap: var(--space-2xs); }
.stage { margin-block: 0; color: var(--accent-2); font-weight: 600; }
.bar { block-size: 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.08); overflow: hidden; }
.bar i {
  display: block;
  block-size: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  transition: width 0.25s;
}
.pct { font-variant-numeric: tabular-nums; color: var(--text-dim); }
.nums { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-s-m); }
.num {
  background: var(--surface-raise);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: var(--space-xs-s);
  display: grid;
  gap: 2px;
}
.num span { font-size: var(--step--1); letter-spacing: 0.05em; text-transform: uppercase; color: var(--text-dim); }
.num b { font-size: var(--step-2); font-variant-numeric: tabular-nums; }
.num.after b { color: var(--success); }
.ok { margin-block: 0; color: var(--success); font-weight: 600; }
.gain-line { margin-block: 0; color: var(--text-dim); }
.wave { inline-size: 100%; block-size: auto; }
.wave-bar { fill: var(--accent); }
.wave-target { stroke: var(--accent-2); stroke-width: 2; stroke-dasharray: 4 4; }
.preview-controls { margin-block: 0; display: flex; flex-wrap: wrap; gap: var(--space-s-m); }
.preview-btn {
  min-block-size: 44px;
  padding-inline: var(--space-s);
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  background: transparent;
  color: var(--text);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s, color 0.2s;
}
.preview-btn:hover { border-color: var(--accent); background: var(--accent-soft); }
.preview-btn[data-playing="true"] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-hover); }
.listen { margin-block: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-s-m); }
.listen .seek {
  flex: 1 1 12rem;
  min-block-size: 44px;
  accent-color: var(--accent);
}
.listen .time {
  font-variant-numeric: tabular-nums;
  color: var(--text-dim);
  font-size: var(--step--1);
  white-space: nowrap;
}
.listen > .fine { flex-basis: 100%; }
.preview-btn.ab[data-side] { border-color: var(--accent); color: var(--accent-hover); }
.ab-tag {
  font-size: var(--step--1);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-dim);
  margin-inline-end: 0.4em;
}
.download-row { margin-block: 0; display: flex; }
.fine { margin-block: 0; color: var(--text-dim); font-size: var(--step--1); }
.err {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-s-m);
  background: rgba(248, 113, 113, 0.08);
  border: 1px solid rgba(248, 113, 113, 0.35);
  border-radius: 12px;
  padding: var(--space-s-m);
}
.err p { margin-block: 0; color: #FCA5A5; }
.retry {
  min-block-size: 44px;
  padding-inline: var(--space-s);
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  background: transparent;
  color: var(--text);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}
.retry:hover { border-color: var(--accent); background: var(--accent-soft); }

/* ── FAQ ──────────────────────────────────────────────────────────────── */
/* Hairlines are off (only real tables and form fields keep lines): sections
   separate with space, a tone step or scale. Overrides the kit's FAQ rules. */
.ss-faq { border-block-start: 0; gap: var(--space-xs-s); }
.ss-faq-item { border-block-end: 0; }
main :where(.ss-faq-item, details:not([class], .ss-tool details)) { border-block-end: 0; border-block-start: 0; }
.ss-faq-item > summary { transition: color 0.2s; border-radius: var(--radius-sm); }
.ss-faq-item > summary:hover { color: var(--accent-hover); }
.ss-faq-item > summary::after {
  content: "";
  inline-size: 9px;
  block-size: 9px;
  border-inline-end: 2px solid var(--accent-2);
  border-block-end: 2px solid var(--accent-2);
  transform: rotate(45deg);
  transition: transform 0.2s;
}
.ss-faq-item[open] > summary::after { transform: rotate(-135deg); }

/* ── Closing band ─────────────────────────────────────────────────────── */
.closing { padding-block: var(--ss-section); }
.closing-inner {
  max-inline-size: 46rem;
  margin-inline: auto;
  text-align: center;
  display: grid;
  gap: var(--space-s-m);
  padding: var(--space-2xl) var(--space-l-xl);
  background: var(--surface-raise);
  border: 1px solid var(--line-strong);
  border-radius: 24px;
  box-shadow: var(--shadow-card);
}
.closing-inner h2 { margin-block: 0; }
.closing-inner p { margin-block: 0; color: var(--text-dim); }
.closing-ctas { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-s-m); }

/* ── Footer ───────────────────────────────────────────────────────────── */
.site-footer {
  margin-block-start: var(--space-xl);
  background: var(--surface-deep);
}
.chrome-foot {
  inline-size: min(72rem, 100% - 2 * var(--ss-gutter));
  margin-inline: auto;
  padding-block: var(--space-xl-2xl);
  display: grid;
  gap: var(--space-l-xl);
}
.foot-groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-l); }
.foot-group { display: flex; flex-direction: column; gap: var(--space-3xs); }
.foot-title {
  margin-block: 0 var(--space-3xs);
  font-size: var(--step--1);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-dim);
}
.foot-group a {
  display: inline-flex;
  align-items: center;
  min-block-size: 44px;
  color: var(--text-dim);
  text-decoration: none;
  transition: color 0.2s;
}
.foot-group a:hover { color: var(--text); }
.foot-note { margin-block: 0; color: var(--text-dim); font-size: var(--step--1); }

/* ── Forms outside the tool (contact) ─────────────────────────────────── */
:where(main) :where(input:not([type="checkbox"], [type="radio"], [type="file"]), select, textarea) {
  background: var(--surface-deep);
  border: 1px solid var(--field-line);
  border-radius: var(--radius-sm);
  color: var(--text);
  padding: var(--space-2xs) var(--space-xs);
  font-family: var(--font-body);
  font-size: var(--step-0);
}
:where(main) :where(input, select, textarea):focus-visible { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); outline: none; }
:where(main) button:not([class]) {
  min-block-size: 48px;
  padding-inline: var(--space-l);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: transparent;
  color: var(--text);
  font-weight: 600;
  cursor: pointer;
}

/* ── Small screens ────────────────────────────────────────────────────── */
@media (max-width: 640px) {
  .ss-primary, .ss-secondary, .quiet-link, :where(main) button:not([class]) { inline-size: 100%; }
  .chrome-bar { justify-content: center; }
  .custom-field { max-inline-size: none; }
  .closing-inner { padding: var(--space-xl) var(--space-m-l); }
}
@media (prefers-reduced-motion: reduce) {
  * { transition: none; }
}
`;
