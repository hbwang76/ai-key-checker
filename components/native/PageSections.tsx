import { FaqBlock, renderInlineLinks, renderParagraphs } from "@/components/site/Faq";
import { FlowDiagram, GainChips, LufsScale } from "@/components/native/Diagrams";
import type { PageCta, PageSection, PageTable } from "@/lib/content";

// Shared section renderers for the tool and guide pages. Sections render in
// content order (the owner reorders them from the Studio without code); the
// renderer picks the layout from each section's shape — numbered steps,
// cards for items, the scroll table, plain prose. A page that asks for
// stepsAside pairs its first steps section with the section right after it
// (steps in the main column, that section's items as a compact aside);
// plainItems sets the remaining item sections as a plain list instead of a
// row of cards. The closing band renders from the page's own call to action,
// anchored to the page's tool (#tool), so every tool page ends on the tool's
// own verb.

export function StepsSection({ section }: { section: PageSection }) {
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
      <FlowDiagram nodes={section.flow} note={section.flowNote} />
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
    </section>
  );
}

export function ItemsSection({
  section,
  wide,
  variant,
}: {
  section: PageSection;
  wide?: boolean;
  variant?: "aside" | "plain";
}) {
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
      {section.scale ? <LufsScale marks={section.scale} /> : null}
      {variant ? (
        <ul className={variant === "aside" ? "aside-list" : "plain-list"}>
          {(section.items ?? []).map((item) => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{renderInlineLinks(item.body)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <div className={wide ? "panel-list" : "cards"}>
          {(section.items ?? []).map((item) => (
            <div className={wide ? "panel" : "target-card"} key={item.title}>
              <h3>{item.title}</h3>
              <p>{renderInlineLinks(item.body)}</p>
            </div>
          ))}
        </div>
      )}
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
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? renderParagraphs(section.body, section.bodyMore, "block-lede") : null}
      <FlowDiagram nodes={section.flow} note={section.flowNote} />
      {section.chips ? <GainChips chips={section.chips} note={section.chipsNote} /> : null}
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
  stepsAside,
  plainItems,
}: {
  sections: PageSection[];
  faq?: { question: string; answer: string }[];
  verbLabel: string;
  wideItems?: boolean;
  ctas?: PageCta[];
  selfPath?: string;
  stepsAside?: boolean;
  plainItems?: boolean;
}) {
  const blocks = sections.filter((section) => section.id !== "closing");
  const closing = sections.find((section) => section.id === "closing");
  // The closing band always goes back to this page's tool with the tool's
  // own verb. When the page's first approved cta points at this page itself
  // (the home's "Normalize a file now"), its words become the band's primary
  // action; the rest of the ctas sit beside it as quiet links. The band
  // renders whenever the page has its own cta, with or without a closing
  // section in the content.
  const list = ctas ?? [];
  const selfFirst = list.length > 0 && list[0].href === (selfPath ?? "\u0000");
  const primaryLabel = selfFirst ? list[0].label : verbLabel;
  const quietCtas = selfFirst ? list.slice(1) : list;
  // With stepsAside, the first steps section and the section right after it
  // share one row on wide screens (steps main, that section's items as the
  // aside); everything after renders in content order.
  let rowPair: [PageSection, PageSection] | null = null;
  let flow = blocks;
  if (stepsAside && blocks.length >= 2 && blocks[0].steps?.length && blocks[1].items?.length) {
    rowPair = [blocks[0], blocks[1]];
    flow = blocks.slice(2);
  }
  return (
    <>
      {rowPair ? (
        <div className="section-row">
          <div className="section-main">
            <StepsSection section={rowPair[0]} />
          </div>
          <aside className="section-aside">
            <ItemsSection section={rowPair[1]} variant="aside" />
          </aside>
        </div>
      ) : null}
      {flow.map((section) => {
        if (section.steps && section.steps.length > 0) return <StepsSection key={section.id} section={section} />;
        if (section.table) return <TableSection key={section.id} section={section} />;
        if (section.items && section.items.length > 0)
          return (
            <ItemsSection
              key={section.id}
              section={section}
              wide={wideItems}
              variant={plainItems && !rowPair ? "plain" : undefined}
            />
          );
        return <ProseSection key={section.id} section={section} />;
      })}
      <FaqBlock items={faq} />
      {closing || selfFirst ? (
        <ClosingBand title={closing?.title} body={closing?.body} actionLabel={primaryLabel} quietCtas={quietCtas} />
      ) : null}
    </>
  );
}
