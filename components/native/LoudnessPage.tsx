import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { FaqBlock, renderInlineLinks } from "@/components/site/Faq";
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
      {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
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
      <p className="block-lede">{renderInlineLinks(section.body)}</p>
    </section>
  );
}

export default function LoudnessPage({ route, content, config }: NativeRouteProps) {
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
          {content.sections.map((section) => (
            <LoudnessSection key={section.id} section={section} />
          ))}
          <FaqBlock items={content.faq} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
