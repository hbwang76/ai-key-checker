import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { FaqBlock, renderInlineLinks, renderParagraphs } from "@/components/site/Faq";
import { FlowDiagram, LufsScale, GainChips } from "@/components/native/Diagrams";
import { NormalizerTool } from "@/components/native/NormalizerTool";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";
import type { PageSection } from "@/lib/content";

// The "loudness normalization online" landing variant: the same normalizer
// tool, framed by the frozen copy for visitors who arrive with a specific
// LUFS target rather than a generic volume question. Same chrome, palette and
// section family as the home page — a content variant, not a new look.

function ItemsSection({ section }: { section: PageSection }) {
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? renderParagraphs(section.body, section.bodyMore, "block-lede") : null}
      {section.scale ? <LufsScale marks={section.scale} /> : null}
      <div className="cards">
        {(section.items ?? []).map((item) => (
          <div className="target-card" key={item.title}>
            <h3>{item.title}</h3>
            <p>{renderInlineLinks(item.body)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function LoudnessSection({ section }: { section: PageSection }) {
  if (section.items && section.items.length > 0) return <ItemsSection section={section} />;
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? renderParagraphs(section.body, section.bodyMore, "block-lede") : null}
      {section.flow ? <FlowDiagram nodes={section.flow} note={section.flowNote} /> : null}
      {section.chips ? <GainChips chips={section.chips} note={section.chipsNote} /> : null}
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

export default function LoudnessPage({ route, content, config }: NativeRouteProps) {
  const blocks = content.sections.filter((section) => section.id !== "closing");
  const closing = content.sections.find((section) => section.id === "closing");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <NormalizerTool ui={uiStringsFor(config.language ?? "en")} />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
          </section>
          {blocks.map((section) => (
            <LoudnessSection key={section.id} section={section} />
          ))}
          <FaqBlock items={content.faq} />
          {closing && <ClosingSection section={closing} ctas={content.ctas} />}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
