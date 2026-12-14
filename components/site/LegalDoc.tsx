import { renderInlineLinks } from "@/components/site/Faq";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageCta, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

// Shared body renderer for the legal pages (privacy, terms, cookies). The
// design drew no inner page for these, so they share one document layout:
// a reading column beside a small page index, ending with a link to the tool.
// The native legal pages share it unchanged.

export function LegalDoc({
  config,
  sections,
  heroText,
  ctas,
}: {
  config: SiteConfig;
  sections: PageSection[];
  heroText: string;
  // A page that names its own closing action (about) renders it here instead
  // of the shared back-to-tool link; legal pages keep the default.
  ctas?: PageCta[];
}) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <div className="legal-layout">
      <div className="legal-body">
        <p className="block-lede">{heroText}</p>
        {sections.map((section) => (
          <section className="legal-section" id={section.id} key={section.id}>
            <h2>{section.title}</h2>
            {section.body ? <p>{renderInlineLinks(section.body)}</p> : null}
            {(section.items ?? []).map((item) => (
              <div className="legal-item" key={item.title}>
                <h3>{item.title}</h3>
                <p>{renderInlineLinks(item.body)}</p>
              </div>
            ))}
          </section>
        ))}
        <p className="legal-tool-link">
          {ctas && ctas.length > 0
            ? ctas.map((cta) => (
                <a
                  className={cta.primary ? "ss-primary" : "quiet-link"}
                  href={cta.href}
                  key={cta.href}
                >
                  {cta.label}
                </a>
              ))
            : (
              <a className="quiet-link" href="/">
                {ui.backToTool}
              </a>
            )}
        </p>
      </div>
      <nav className="legal-index" aria-label={ui.onPageTitle}>
        <p className="legal-index-title">{ui.onPageTitle}</p>
        <ol>
          {sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>{section.title}</a>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
