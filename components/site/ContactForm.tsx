"use client";

import { useState } from "react";
import { fmt, type UiStrings } from "@/lib/ui-strings";

// The contact form. Posts JSON to the site's own Worker (/api/_site/contact),
// which rate-limits per visitor, stores the message in D1 and answers whether
// it was stored. All visible words come from lib/ui-strings.ts via props.

export function ContactForm({ ui, path }: { ui: UiStrings; path: string }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setStatus(null);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, message, path }),
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      setStatus(fmt(ui.contactStatusSent, { email }));
      setMessage("");
    } catch {
      setStatus(ui.contactStatusError);
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={submit} aria-label={ui.contactFormLabel}>
      <div className="field">
        <label htmlFor="contact-email">{ui.contactEmailLabel}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="contact-message">{ui.contactMessageLabel}</label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={6}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>
      <button className="ss-primary contact-submit" type="submit" disabled={sending} aria-busy={sending}>
        {sending ? ui.contactSending : ui.contactSubmit}
      </button>
      <p className="contact-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
