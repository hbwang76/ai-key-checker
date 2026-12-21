import { NormalizerTool } from "@/components/native/NormalizerTool";
import { RenderSections } from "@/components/native/PageSections";
import { renderInlineLinks } from "@/components/site/Faq";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

// Loudness normalization explained: a guide that carries the real normalizer
// as its landing tool, then answers the questions a visitor arrives with —
// LUFS versus RMS versus peak, the platform targets table, choosing a target,
// what stays untouched — each once, in the frozen order, ending back at the
// tool.

export default function LoudnessPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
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
          <RenderSections
            sections={content.sections}
            faq={content.faq}
            verbLabel={ui.primaryReady}
            ctas={[
              ...(content.ctas ?? []),
              { label: ui.relatedMp3Normalizer, href: "/mp3-normalizer/" },
              { label: ui.relatedVoiceNormalizer, href: "/voice-normalizer/" },
            ]}
            selfPath={route.path}
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
