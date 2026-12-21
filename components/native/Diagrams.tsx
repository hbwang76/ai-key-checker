import type { CSSProperties } from "react";

// Code-drawn visuals shared by the native pages: a pipeline strip (FlowDiagram),
// a LUFS target scale (LufsScale) and a measured→gain→result chip row
// (GainChips). Every surface is a flat fill from the site's own tokens — no
// gradients, no outline-only boxes, no shadows (QA design-tell) — and no
// external origins: the markup is all span/figure text.

export function FlowDiagram({ nodes, note }: { nodes?: string[]; note?: string }) {
  if (!nodes || nodes.length === 0) return null;
  return (
    <figure className="flow-visual">
      <div className="flow-strip">
        {nodes.map((node, index) => (
          <span className="flow-node" key={`${index}-${node}`}>
            <span className="flow-index" aria-hidden="true">
              {index + 1}
            </span>
            <span className="flow-label">{node}</span>
          </span>
        ))}
      </div>
      {note ? <figcaption className="flow-note">{note}</figcaption> : null}
    </figure>
  );
}

export function LufsScale({ marks }: { marks?: { lufs: number; label: string }[] }) {
  if (!marks || marks.length === 0) return null;
  const low = -30;
  const high = -6;
  const posFor = (lufs: number) => Math.round(((lufs - low) / (high - low)) * 100);
  return (
    <figure
      className="flow-visual flow-scale"
      role="img"
      aria-label={`Loudness scale from ${low} to ${high} LUFS with targets at ${marks
        .map((mark) => `${mark.lufs} (${mark.label})`)
        .join(", ")}`}
    >
      <div className="lufs-track">
        {marks.map((mark) => (
          <span
            className="lufs-mark"
            key={mark.label}
            style={{ ["--pos" as string]: `${posFor(mark.lufs)}%` } as CSSProperties}
          >
            <span className="lufs-value">{mark.lufs} LUFS</span>
            <span className="lufs-name">{mark.label}</span>
          </span>
        ))}
      </div>
      <figcaption className="flow-note lufs-ends">
        <span>{low} LUFS</span>
        <span>{high} LUFS</span>
      </figcaption>
    </figure>
  );
}

export function GainChips({ chips, note }: { chips?: { label: string; value: string }[]; note?: string }) {
  if (!chips || chips.length === 0) return null;
  return (
    <figure className="flow-visual gain-chips">
      <div className="flow-strip">
        {chips.map((chip, index) => (
          <span
            className={`flow-node${index === chips.length - 1 ? " chip-result" : ""}`}
            key={`${index}-${chip.label}`}
          >
            <span className="flow-label">{chip.label}</span>
            <span className="chip-value">{chip.value}</span>
          </span>
        ))}
      </div>
      {note ? <figcaption className="flow-note">{note}</figcaption> : null}
    </figure>
  );
}
