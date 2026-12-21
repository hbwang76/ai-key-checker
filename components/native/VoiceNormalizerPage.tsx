import { NormalizerTool } from "@/components/native/NormalizerTool";
import { RenderSections } from "@/components/native/PageSections";
import { renderInlineLinks } from "@/components/site/Faq";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

// Voice normalizer: the same browser normalizer as the home, MP3 and
// loudness pages, presented as the tool-variant landing for the spoken-word
// −16 LUFS preset. The frozen copy frames it below (the three steps, why
// voice uses −16, what the before/after pair shows, what gain only means,
// what happens to the noise floor), the FAQ answers what remains, and the
// page ends on the tool's own verb, back at the tool. The tool opens with
// the −16 LUFS preset selected; no new tool, no new dependency — content
// only.

export default function VoiceNormalizerPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <NormalizerTool ui={ui} defaultTarget="-16" />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
          </section>
          <RenderSections
            sections={content.sections}
            faq={content.faq}
            verbLabel={ui.primaryReady}
            ctas={content.ctas}
            selfPath={route.path}
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
