import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { FaqBlock, renderInlineLinks } from "@/components/site/Faq";
import { FlowDiagram, LufsScale } from "@/components/native/Diagrams";
import { NormalizerTool } from "@/components/native/NormalizerTool";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";
import type { PageSection, PageTable } from "@/lib/content";

// Home: the tool is the first screen (the approved comp's markup ported), the
// sections below answer the visitor's questions in the order they ask them,
// and the page ends back at the tool.

function StepsSection({ section }: { section: PageSection }) {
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

function ItemsSection({ section, wide }: { section: PageSection; wide?: boolean }) {
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
      <div className={wide ? "panel-list" : "cards"}>
        {(section.items ?? []).map((item) => (
          <div className={wide ? "panel" : "target-card"} key={item.title}>
            <h3>{item.title}</h3>
            <p>{renderInlineLinks(item.body)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function CompareSection({ section }: { section: PageSection }) {
  const table: PageTable | undefined = section.table;
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
      {table && (
        <>
          <div className="ss-scroll">
            <table className="compare-table">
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
          {table.lastCheckedAt && (
            <p className="table-note">
              Checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
            </p>
          )}
        </>
      )}
      <FlowDiagram nodes={section.flow} note={section.flowNote} />
    </section>
  );
}

function ClosingSection({ section, ctas }: { section: PageSection; ctas: { label: string; href: string; primary?: boolean }[] }) {
  return (
    <section className="closing" id={section.id}>
      <div className="closing-inner">
        <h2>{section.title}</h2>
        <p>{renderInlineLinks(section.body)}</p>
        <div className="closing-ctas">
          {ctas.map((cta) =>
            cta.primary ? (
              <a className="ss-primary closing-btn" href={cta.href} key={cta.href}>
                {cta.label}
              </a>
            ) : (
              <a className="quiet-link" href={cta.href} key={cta.href}>
                {cta.label}
              </a>
            ),
          )}
        </div>
      </div>
    </section>
  );
}

function HomeSection({ section, ctas }: { section: PageSection; ctas: { label: string; href: string; primary?: boolean }[] }) {
  switch (section.id) {
    case "how-it-works":
      return <StepsSection section={section} />;
    case "why-browser":
      return <ItemsSection section={section} wide />;
    case "loudness-targets":
      return <ItemsSection section={section} />;
    case "compare":
      return <CompareSection section={section} />;
    case "closing":
      return <ClosingSection section={section} ctas={ctas} />;
    default:
      return (
        <section className="block" id={section.id}>
          <h2>{section.title}</h2>
          <p className="block-lede">{renderInlineLinks(section.body)}</p>
        </section>
    );
  }
}

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  const blocks = content.sections.filter((section) => section.id !== "closing");
  const closing = content.sections.find((section) => section.id === "closing");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <NormalizerTool ui={ui} />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
          </section>
          {blocks.map((section) => (
            <HomeSection key={section.id} section={section} ctas={content.ctas} />
          ))}
          <FaqBlock items={content.faq} />
          {closing && <HomeSection section={closing} ctas={content.ctas} />}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
