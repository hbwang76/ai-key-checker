import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { FaqBlock, renderInlineLinks, renderParagraphs } from "@/components/site/Faq";
import { NormalizerTool } from "@/components/native/NormalizerTool";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";
import type { PageSection } from "@/lib/content";

// The "audio invert online" variant: the same normalizer pipeline in its
// polarity-flip preset, framed by the frozen copy for visitors who arrive
// with a phase/polarity question rather than a loudness target. Same chrome,
// palette and section family as /loudness-normalization/ and /cookies/ — a
// content variant, not a new look.

function InvertSection({ section }: { section: PageSection }) {
  return (
    <section className="block" id={section.id}>
      <h2>{section.title}</h2>
      {section.body ? renderParagraphs(section.body, section.bodyMore, "block-lede") : null}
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

export default function AudioInvertPage({ route, content, config }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <NormalizerTool ui={uiStringsFor(config.language ?? "en")} mode="invert" />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
          </section>
          {content.sections.map((section) => (
            <InvertSection key={section.id} section={section} />
          ))}
          <FaqBlock items={content.faq} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
