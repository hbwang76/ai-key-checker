import { FaqBlock, renderInlineLinks, renderParagraphs } from "@/components/site/Faq";
import { FlowDiagram, GainChips, LufsScale } from "@/components/native/Diagrams";
import type { PageCta, PageImage, PageSection, PageTable } from "@/lib/content";

// Shared section renderers for the tool and guide pages. Sections render in
// content order (the owner reorders them from the Studio without code); the
// renderer picks the layout from each section's shape — numbered steps,
// cards for items, the scroll table, plain prose. The closing band renders
// from the page's own call to action, anchored to the page's tool (#tool),
// so every tool page ends on the tool's own verb.

// A section's own figure (asset-plan media): a quiet full-width image under
// the lede, before the section's cards or prose. Shared across all section
// layouts so a page can bind media without a per-page override.
function SectionImage({ image }: { image?: PageImage }) {
  if (!image) return null;
  return (
    <figure className="block-figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image.src} alt={image.alt} loading="lazy" />
      {image.caption ? <figcaption className="table-note">{image.caption}</figcaption> : null}
    </figure>
  );
}

type SectionAsideData = NonNullable<PageSection["aside"]>;

// A section's aside panel: a key-numbers figure, a pipeline strip or the
// site's tool index, set in the right column beside the section's prose
// (frame.css ss-body[data-aside]) so the column never stands half-empty.
function AsidePanel({ aside }: { aside: SectionAsideData }) {
  return (
    <div className="panel ss-aside-panel">
      {aside.title ? <h3>{aside.title}</h3> : null}
      {aside.body ? <p>{renderInlineLinks(aside.body)}</p> : null}
      {aside.flow?.length ? <FlowDiagram nodes={aside.flow} note={aside.flowNote} /> : null}
      {aside.scale?.length ? <LufsScale marks={aside.scale} /> : null}
      {aside.links?.length ? (
        <ul className="ss-aside-links">
          {aside.links.map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function StepsSection({ section }: { section: PageSection }) {
  const aside = section.aside;
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      <div className={aside ? "ss-body" : undefined} data-aside={aside ? "" : undefined}>
        <div>
          {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
          {aside?.flow?.length ? (
            <FlowDiagram nodes={aside.flow} note={aside.flowNote} />
          ) : (
            <FlowDiagram nodes={section.flow} note={section.flowNote} />
          )}
          <ol className="steps">
            {(section.steps ?? []).map((step, index) => (
              <li className="step" key={step.title}>
                <div className="step-top">
                  <span className="step-num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <h3>{step.title}</h3>
                </div>
                <p>{renderInlineLinks(step.body)}</p>
              </li>
            ))}
          </ol>
        </div>
        {aside ? (
          <aside className="ss-aside" aria-label={aside.title ?? "More about this"}>
            <AsidePanel aside={aside} />
          </aside>
        ) : null}
      </div>
    </section>
  );
}

export function ItemsSection({ section, wide }: { section: PageSection; wide?: boolean }) {
  const aside = section.aside;
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      <div className={aside ? "ss-body" : undefined} data-aside={aside ? "" : undefined}>
        <div>
          {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
          <SectionImage image={section.image} />
          {section.scale ? <LufsScale marks={section.scale} /> : null}
          {section.chips ? <GainChips chips={section.chips} note={section.chipsNote} /> : null}
          <div className={wide ? "panel-list" : "cards"}>
            {(section.items ?? []).map((item) => (
              <div className={wide ? "panel" : "target-card"} key={item.title}>
                <h3>{item.title}</h3>
                <p>{renderInlineLinks(item.body)}</p>
              </div>
            ))}
          </div>
        </div>
        {aside ? (
          <aside className="ss-aside" aria-label={aside.title ?? "More about this"}>
            <AsidePanel aside={aside} />
          </aside>
        ) : null}
      </div>
    </section>
  );
}

export function TableSection({ section }: { section: PageSection }) {
  const table: PageTable | undefined = section.table;
  const caption = (table as (PageTable & { caption?: string }) | undefined)?.caption;
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
      {table && (
        <figure className="table-figure">
          <div className="ss-scroll">
            <table className="compare-table">
              {caption ? <caption className="table-caption">{caption}</caption> : null}
              <thead>
                <tr>
                  {table.columns.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row.cells[0]}>
                    {row.cells.map((cell, index) => (
                      <td key={`${row.cells[0]}-${index}`} data-label={table.columns[index]}>
                        {index === 0 && row.sourceUrl ? (
                          <span className="entity">
                            {row.recordKey ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={`/images/entities/${row.recordKey}.svg`} alt="" width={20} height={20} />
                            ) : null}
                            <a href={row.sourceUrl}>{cell}</a>
                          </span>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table.lastCheckedAt ? (
            <figcaption className="table-note">
              Checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
            </figcaption>
          ) : null}
        </figure>
      )}
      <FlowDiagram nodes={section.flow} note={section.flowNote} />
    </section>
  );
}

export function ProseSection({ section }: { section: PageSection }) {
  const aside = section.aside;
  const content = (
    <>
      {section.body ? renderParagraphs(section.body, section.bodyMore, "block-lede") : null}
      <SectionImage image={section.image} />
      <FlowDiagram nodes={section.flow} note={section.flowNote} />
      {section.chips ? <GainChips chips={section.chips} note={section.chipsNote} /> : null}
    </>
  );
  if (!aside) {
    return (
      <section className="block" id={section.id}>
        <h2>{section.title}</h2>
        {content}
      </section>
    );
  }
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      <div className="ss-body" data-aside="">
        <div>{content}</div>
        <aside className="ss-aside" aria-label={aside.title ?? "More about this"}>
          <AsidePanel aside={aside} />
        </aside>
      </div>
    </section>
  );
}

export function ClosingBand({
  title,
  body,
  actionLabel,
  actionHref = "#tool",
  quietCtas,
}: {
  title?: string;
  body?: string;
  actionLabel: string;
  actionHref?: string;
  quietCtas?: PageCta[];
}) {
  return (
    <section className="closing" id="closing">
      <div className="closing-inner">
        {title ? <h2>{title}</h2> : null}
        {body ? <p>{renderInlineLinks(body)}</p> : null}
        <div className="closing-ctas">
          <a className="ss-primary closing-btn" href={actionHref}>
            {actionLabel}
          </a>
          {(quietCtas ?? []).map((cta) => (
            <a className="closing-quiet" key={cta.href + cta.label} href={cta.href}>
              {cta.label}
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RenderSections({
  sections,
  faq,
  verbLabel,
  wideItems,
  ctas,
  selfPath,
}: {
  sections: PageSection[];
  faq?: { question: string; answer: string }[];
  verbLabel: string;
  wideItems?: boolean;
  ctas?: PageCta[];
  selfPath?: string;
}) {
  const blocks = sections.filter((section) => section.id !== "closing");
  const closing = sections.find((section) => section.id === "closing");
  // The closing band always goes back to this page's tool with the tool's
  // own verb. When the page's first approved cta points at this page itself
  // (the home's "Normalize a file now"), its words become the band's primary
  // action; the rest of the ctas sit beside it as quiet links.
  const list = ctas ?? [];
  const selfFirst = list.length > 0 && list[0].href === (selfPath ?? "\u0000");
  const primaryLabel = selfFirst ? list[0].label : verbLabel;
  const quietCtas = selfFirst ? list.slice(1) : list;
  return (
    <>
      {blocks.map((section) => {
        if (section.steps && section.steps.length > 0) return <StepsSection key={section.id} section={section} />;
        if (section.table) return <TableSection key={section.id} section={section} />;
        if (section.items && section.items.length > 0)
          return <ItemsSection key={section.id} section={section} wide={wideItems} />;
        return <ProseSection key={section.id} section={section} />;
      })}
      <FaqBlock items={faq} />
      {closing ? (
        <ClosingBand title={closing.title} body={closing.body} actionLabel={primaryLabel} quietCtas={quietCtas} />
      ) : null}
    </>
  );
}
