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
          <p className="legal-tool-link">
            <a className="quiet-link" href="/">
              {ui.backToTool}
            </a>
          </p>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
