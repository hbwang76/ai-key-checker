import { AudioInvertTool } from "@/components/native/AudioInvertTool";
import { RenderSections } from "@/components/native/PageSections";
import { renderInlineLinks } from "@/components/site/Faq";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

function formatUpdated(value: string, locale: string): string {
  return new Date(value).toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// Audio invert: its own tool component per the tool spec (one file in, the
// polarity flipped, LUFS measured before and after, WAV or MP3 out) is this
// page's first screen. The frozen copy frames it below (what flipping does,
// when it helps, what stays the same, how to check), the FAQ answers what
// remains, and the page ends on the tool's own verb, back at the tool.

export default function AudioInvertPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <AudioInvertTool ui={ui} />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
            {content.lastUpdated ? (
              <p className="page-updated">
                Last updated{" "}
                <time dateTime={content.lastUpdated}>
                  {formatUpdated(content.lastUpdated, config.language ?? "en")}
                </time>
              </p>
            ) : null}
          </section>
          <RenderSections
            sections={content.sections}
            faq={content.faq}
            verbLabel={ui.invertPrimaryReady}
            ctas={[...(content.ctas ?? []), { label: ui.relatedMp3Normalizer, href: "/mp3-normalizer/" }]}
            selfPath={route.path}
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
