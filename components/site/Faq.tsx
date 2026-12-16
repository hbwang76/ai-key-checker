import type { ReactNode } from "react";

// Shared FAQ block and the tiny inline-markdown renderer the frozen copy's
// [text](/link/) patterns need. One FAQ style across the site; the legal and
// contact pages reuse the same renderer.

const LINK_RE = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export function renderInlineLinks(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  let key = 0;
  LINK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = LINK_RE.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <a key={key++} href={match[2]}>
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.length === 1 ? parts[0] : parts;
}

// A body paragraph split across `body` + `bodyMore[]` renders as one
// scannable run of paragraphs; every string is sanitized separately by
// lib/content.ts, so the split survives.
export function renderParagraphs(
  text: string,
  more?: string[],
  className?: string,
): ReactNode {
  return [text, ...(more ?? [])]
    .filter(Boolean)
    .map((para, index) => (
      <p className={className} key={index}>
        {renderInlineLinks(para)}
      </p>
    ));
}

export function FaqBlock({
  items,
  title = "Frequently asked questions",
}: {
  items?: { question: string; answer: string }[];
  title?: string;
}) {
  if (!items || items.length === 0) return null;
  return (
    <section className="block faq-block" id="faq">
      <h2>{title}</h2>
      <div className="faq-list ss-faq">
        {items.map((item) => (
          <details key={item.question} className="ss-faq-item">
            <summary>{item.question}</summary>
            <p>{renderInlineLinks(item.answer)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
