import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { ContactForm } from "@/components/site/ContactForm";
import { renderInlineLinks } from "@/components/site/Faq";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

// Contact: the form is where the eye lands — h1, one lede line, then the form
// card — followed by the two approved sections and the way back to the tool.
// The form posts to the site's own Worker (/api/_site/contact).

function formatUpdated(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale === "zh" ? "zh-CN" : locale, { year: "numeric", month: "long", day: "numeric" });
}

export default function ContactPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <header className="page-head">
            <h1>{content.h1}</h1>
            <p className="block-lede">{renderInlineLinks(content.heroText)}</p>
            {content.lastUpdated ? (
              <p className="page-updated">
                Last updated{" "}
                <time dateTime={content.lastUpdated}>{formatUpdated(content.lastUpdated, config.language ?? "en")}</time>
              </p>
            ) : null}
          </header>
          <ContactForm ui={ui} path={route?.path ?? "/contact/"} />
          {content.sections.map((section) => (
            <section className="legal-section" id={section.id} key={section.id}>
              <h2>{section.title}</h2>
              {section.body ? <p className="block-lede">{renderInlineLinks(section.body)}</p> : null}
              {section.items ? (
                <div className="cards">
                  {section.items.map((item) => (
                    <div className="target-card" key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{renderInlineLinks(item.body)}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          ))}
        </div>
        {/* The page ends on the site's own job, not the form: one line and the
            next real route — the normalizer. A direct child of main so it reads
            as the page's last section, reusing the home closing band classes. */}
        <section className="closing">
          <div className="closing-inner">
            <p>
              Whatever brought you here, the way back is the tool itself: free, with no
              sign-up, and your audio never leaves your browser.
            </p>
            <div className="closing-ctas">
              <a className="ss-primary closing-btn" href="/">
                {ui.backToTool}
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
