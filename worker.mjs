// CSP script-src (CSP_SCRIPT_SRC wrangler var):
//   unset / anything else -> no script-src of either kind (the default). The
//                            enforced header still carries base-uri,
//                            object-src, frame-src, frame-ancestors and
//                            form-action on every response.
//   "enforce"             -> script-src joins the enforced header, by an
//                            explicit per-site decision.
// The default used to be Content-Security-Policy-Report-Only with no report
// endpoint: it enforced nothing, reported nowhere, and every browser logged a
// console error about it on every page, which the QA tester reported as the
// site's defect (Mashup Creator run_0a7bd2d5-2e9-infra-qa, 2026-11-14).
// Enforcing by default is not safe yet: the sites' ad and analytics tags load
// scripts the allowlist cannot foresee, and a blocked script is a broken tool
// or lost revenue that nothing on the page reports.
// The enforce allowlist comes from dist/__shipsite/csp.json (written by the
// postbuild generate-csp-manifest.mjs): per-route sha256 hashes for inline
// scripts plus the sanctioned external script hosts, with 'wasm-unsafe-eval'
// and blob: for the in-browser tools (WebAssembly decoders, blob-URL workers
// and audio worklets). A missing manifest or an unmapped route fails open: no
// script-src is sent for that response, with a console note so the gap is
// observable.
const cspManifestCache = new WeakMap();

// The site's analytics report through its own Content-Security-Policy. A
// feature that reaches another host (sign-in, payments, a model download)
// adds that host to the header's connect-src or script-src; the measurement
// hosts stay beside it, whatever else the header names. Pitch Changer
// (2026-12-10): the build that turned sign-in on wrote `connect-src 'self'`
// plus Google's sign-in hosts, and every GA4 and Plausible hit was refused
// while the page still carried both tags. withMeasurementHosts runs on the
// final header, so the header can grow anywhere above it. A directive the
// header leaves out allows everything already; with default-src only, the
// directive is spelled out from it. Must stay a superset of what
// shared/measurement-csp.ts reads on the live page.
const MEASUREMENT_SCRIPT_HOSTS = [
  "https://www.googletagmanager.com", "https://*.googletagmanager.com",
  "https://www.google-analytics.com", "https://*.google-analytics.com",
  "https://www.clarity.ms", "https://*.clarity.ms",
  "https://static.cloudflareinsights.com",
  "https://plausible.io",
];
const MEASUREMENT_CONNECT_HOSTS = [
  ...MEASUREMENT_SCRIPT_HOSTS,
  "https://*.analytics.google.com", "https://www.google.com",
  "https://cloudflareinsights.com",
];

/** `policy` with the measurement hosts (plus `extraHosts`: the site's own Plausible and ad hosts from csp.json) in its connect-src and script-src. */
export function withMeasurementHosts(policy, extraHosts = []) {
  const parts = String(policy ?? "").split(";").map((part) => part.trim()).filter(Boolean);
  const named = (name) => parts.findIndex((part) => part.split(/\s+/)[0].toLowerCase() === name);
  const fallback = named("default-src");
  for (const [directive, hosts] of [["connect-src", MEASUREMENT_CONNECT_HOSTS], ["script-src", MEASUREMENT_SCRIPT_HOSTS]]) {
    let at = named(directive);
    if (at < 0) {
      if (fallback < 0) continue;
      parts.push(`${directive} ${parts[fallback].split(/\s+/).slice(1).join(" ")}`.trim());
      at = parts.length - 1;
    }
    const [name, ...sources] = parts[at].split(/\s+/);
    const kept = sources.filter((source) => source.toLowerCase() !== "'none'");
    const have = new Set(kept.map((source) => source.toLowerCase()));
    const added = [...hosts, ...extraHosts.filter((host) => /^https:\/\/[a-z0-9*.-]+$/i.test(String(host)))].filter((host) => !have.has(host.toLowerCase()) && have.add(host.toLowerCase()));
    if (!added.length && kept.length === sources.length) continue;
    parts[at] = [name, ...(kept.length || added.length ? [...kept, ...added] : ["'none'"])].join(" ");
  }
  return parts.join("; ");
}

function loadCspManifest(env, requestUrl) {
  let cached = cspManifestCache.get(env.ASSETS);
  if (!cached) {
    cached = env.ASSETS.fetch(new URL("/__shipsite/csp.json", requestUrl))
      .then(async (response) => {
        if (!response.ok) throw new Error(`status_${response.status}`);
        const manifest = await response.json();
        if (!manifest || typeof manifest !== "object" || typeof manifest.routes !== "object" || manifest.routes === null) {
          throw new Error("malformed_manifest");
        }
        return manifest;
      })
      .catch((error) => {
        console.warn(`csp-manifest-unavailable: withholding script-src (fail-open): ${error?.message ?? error}`);
        return null;
      });
    cspManifestCache.set(env.ASSETS, cached);
  }
  return cached;
}

// Request pathname -> manifest route key. Must stay behavior-identical to
// routeKeyForDistPath in scripts/generate-csp-manifest.mjs.
export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

// huggingface.co answers a model download whose Referer is a *.workers.dev
// page with a 404 and no CORS header, while the same request with no Referer,
// or with a custom-domain or pages.dev Referer, gets its CDN redirect and
// Access-Control-Allow-Origin (measured 2026-11-17). Under
// strict-origin-when-cross-origin every preview's on-device model failed to
// load and the tool fell back silently (Mashup Creator HTDemucs). A page on
// workers.dev (previews, dev Workers, a site with no domain yet) therefore
// sends no Referer off its own origin; a site on its own domain keeps the
// default policy, so ad networks, partners' referral reports and API keys
// restricted by referrer still see where the visitor came from. Must stay
// behavior-identical to referrerPolicyFor in worker.backend.mjs.
export function referrerPolicyFor(requestUrl) {
  let host = "";
  try { host = new URL(requestUrl).hostname.toLowerCase(); } catch { /* unparsable: strictest */ return "same-origin"; }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

// Search hygiene the asset layer leaves out (claude-seo audit of Beat Maker,
// 2026-11-18). Must stay behavior-identical to the same functions in
// worker.backend.mjs.
// - A visitor or crawler on plain http is sent to https once, permanently.
//   HSTS only works after a first https visit, and http answered 200, so
//   every page also existed at a second, insecure URL. Local hosts
//   (wrangler dev, the local stack) keep http.
export function httpsRedirectFor(requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

// - A page or crawler request is moved with 301. Any other method (a
//   webhook or form POST sent to http) gets 308, because a 301 lets the
//   client resend it as a GET without its body.
export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

// - The asset layer's trailing-slash redirect (/pricing -> /pricing/) is a
//   307, which says "temporary"; the slash URL is the canonical one for
//   good, so the redirect says so (308 keeps the method like 307 does).
export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

// - Next's hashed build output (/_next/static/), and the platform files
//   emit-static-assets.mjs names by their hash (/__shipsite/static/), never
//   change under their name, yet they were served max-age=0, so every page
//   view re-checked every script and stylesheet. Hashed files are cached for
//   a year, on a 304 too, since a revalidation answer replaces the cached
//   headers.
export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/")) ? "public, max-age=31536000, immutable" : null;
}

// Canonical-host hygiene for static public pages (production only). The
// owner's domain serves both the apex and www; NEXT_PUBLIC_SITE_URL names
// the canonical one, and the other twin is moved to it with a permanent
// redirect so search engines keep one host. Everything uncertain is skipped,
// never guessed:
//  - preview and non-production never redirect,
//  - only GET/HEAD (a form POST or webhook is passed through untouched),
//  - the configured site URL must be an https origin at its root with a
//    public, non-platform hostname (no workers.dev / pages.dev / localhost),
//  - only the other twin of the canonical host is moved; an unrelated host,
//    a non-https scheme or an explicit port is served as it arrived,
//  - only static public page paths (plain path segments, robots.txt,
//    sitemap.xml) move — /api/, auth, payment, billing, account and admin
//    paths never do, and neither does any URL carrying code/token/state/
//    session_id (OAuth and checkout return trips).
export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || url.protocol !== "https:" ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.hostname = site.hostname;
  return url.href;
}

// Retained stylesheet: hashed public CSS is immutable, but a deploy that
// loses a build's files answers 404 and a cached page keeps requesting the
// old hash. Production retains each 200 text/css answer for those hashed
// paths in the edge cache (through ctx.waitUntil, so delivery never waits
// for the write) and, on a production 404, restores the exact retained copy.
// Cache availability never blocks asset delivery; preview is untouched.
async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

// ---------------------------------------------------------------------------
// The site's own /api routes (owner-accounts.md). The pages call:
//   POST /api/_site/events   — the in-page record lib/shipsite-events.ts sends
//   POST /api/_site/contact  — the contact form (the bare /api/contact alias
//                              is kept for older links)
// Every other /api path answers 404 JSON, never a page.
// ---------------------------------------------------------------------------

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{1,39}$/;
// Payment-lifecycle names belong to the payment platform's webhook, never to
// a browser's beacon: a forged or doubled purchase row would sit in the
// owner's revenue. Refuse them and store nothing.
const REFUSED_EVENT_NAMES = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);
const CONTACT_WINDOW_MS = 60 * 60 * 1000;
const CONTACT_WINDOW_MAX = 5;

function randomId(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return `${prefix}${hex}`;
}

function apiJson(body, status, extraHeaders) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(extraHeaders ?? {}) };
  if (!headers["set-cookie"]) delete headers["set-cookie"];
  return new Response(JSON.stringify(body), { status, headers });
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

async function eventsRoute(request, env) {
  if (request.method !== "POST") return apiJson({ error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  if (!body) return apiJson({ error: "bad_json" }, 400);
  const name = typeof body.name === "string" ? body.name : "";
  if (!EVENT_NAME_RE.test(name)) return apiJson({ error: "bad_name" }, 400);
  if (REFUSED_EVENT_NAMES.has(name)) return apiJson({ error: "refused_name" }, 400);
  const path = typeof body.path === "string" && body.path.length <= 512 ? body.path : "/";
  const props = body.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  let propsJson;
  try {
    propsJson = JSON.stringify(props);
  } catch {
    return apiJson({ error: "bad_props" }, 400);
  }
  if (propsJson.length > 4096) return apiJson({ error: "props_too_long" }, 400);
  const sid = typeof body.sid === "string" && /^[0-9a-f]{16}$/.test(body.sid) ? body.sid : null;
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(randomId("evt_"), name, path, propsJson, new Date().toISOString(), sid)
      .run();
  } catch (error) {
    console.warn(`event_insert_failed: ${error?.message ?? error}`);
    return apiJson({ error: "store_failed" }, 500);
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

function visitorCookieId(request) {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "ss_v" && /^[0-9a-f]{16}$/.test(rest.join("="))) return rest.join("=");
  }
  return null;
}

async function contactRoute(request, env) {
  if (request.method !== "POST") return apiJson({ error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  if (!body) return apiJson({ error: "bad_json" }, 400);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return apiJson({ error: "bad_email" }, 400);
  }
  if (!message || message.length > 5000) return apiJson({ error: "bad_message" }, 400);
  // One visitor, one short burst per hour. The QA probe names its visit with
  // x-shipsite-qa-visit, and that header is the rate key when present — never
  // the address alone on a preview. A real visitor gets a first-party cookie
  // on the first send; the address is only the last resort.
  const cookieVisitor = visitorCookieId(request);
  const qaVisit = request.headers.get("x-shipsite-qa-visit") ?? "";
  const visitorKey = (qaVisit || cookieVisitor || `ip:${request.headers.get("cf-connecting-ip") ?? "unknown"}`).slice(0, 128);
  const now = Date.now();
  try {
    const row = await env.DB.prepare("SELECT window_started_at, count FROM shipsite_contact_rate WHERE visitor_key = ?")
      .bind(visitorKey)
      .first();
    const inWindow = Boolean(row) && now - Number(row.window_started_at) < CONTACT_WINDOW_MS;
    const count = inWindow ? Number(row.count) : 0;
    if (count >= CONTACT_WINDOW_MAX) return apiJson({ error: "rate_limited" }, 429);
    const startedAt = inWindow ? Number(row.window_started_at) : now;
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_rate (visitor_key, window_started_at, count) VALUES (?, ?, ?) ON CONFLICT (visitor_key) DO UPDATE SET window_started_at = excluded.window_started_at, count = excluded.count",
    )
      .bind(visitorKey, String(startedAt), count + 1)
      .run();
    const path = typeof body.path === "string" && body.path.length <= 512 ? body.path : "/";
    const payload = { ...body, email, message };
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
      .bind(randomId("msg_"), path, JSON.stringify(payload), new Date().toISOString())
      .run();
    const extra = cookieVisitor ? {} : { "set-cookie": `ss_v=${randomId("")}; Max-Age=31536000; Secure; SameSite=Lax; Path=/` };
    return apiJson({ ok: true }, 200, extra);
  } catch (error) {
    console.warn(`contact_insert_failed: ${error?.message ?? error}`);
    return apiJson({ error: "store_failed" }, 500);
  }
}

async function handleApi(request, env, pathname) {
  switch (pathname) {
    case "/api/_site/events":
      return eventsRoute(request, env);
    case "/api/_site/contact":
    case "/api/contact":
      return contactRoute(request, env);
    default:
      return apiJson({ error: "not_found" }, 404);
  }
}

export default {
  async fetch(request, env, ctx) {
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: secureUrl, "Cache-Control": "public, max-age=3600" } });
    // The site's own /api routes answer from the Worker before the asset
    // layer is asked; anything under /api/ the code below does not serve
    // still answers 404 (never a page, never a redirect).
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) return handleApi(request, env, pathname);
    // Static public pages only, production only, after the custom /api
    // routes: the canonical host is never reached here, so only the www
    // twin (or, were the canonical www, the apex) is redirected. API,
    // payment, auth and query-string-bearing requests never come this far
    // or are refused by the helper itself.
    const hostRedirect = publicHostRedirect(request, env);
    if (hostRedirect) return new Response(null, { status: 301, headers: { Location: hostRedirect, "Cache-Control": "public, max-age=3600" } });
    let response = await env.ASSETS.fetch(request);
    // A hashed stylesheet the asset layer has lost is answered from the
    // retained copy in cache; a fresh one is retained there through the
    // execution context. Awaited here, before the headers below are
    // applied, so whatever retainedStyle restores gets the same security
    // and cache headers a freshly served asset gets.
    response = await retainedStyle(request, response, env, ctx);
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(new URL(request.url).pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    // The assets layer answers a miss (404) with no Content-Type header at
    // all. Paired with the nosniff header this worker always sets, firefox
    // reports any such script/style miss as `blocked due to MIME type ("")
    // mismatch` — which reads like a serving bug and buried a propagation
    // 404 behind a MIME mystery (run_2873ca24-9c0-infra, 2026-08-12). A body
    // without a declared type is served as plain text, so the block message
    // names an honest type and the 404 stays diagnosable as a 404.
    if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");
    const preview = env.SHIPSITE_ENVIRONMENT === "preview";
    headers.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com`);
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    if (!preview) headers.set("X-Frame-Options", "DENY");
    else headers.delete("X-Frame-Options");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
    const enforceScriptSrc = String(env.CSP_SCRIPT_SRC ?? "").toLowerCase() === "enforce";
    if (enforceScriptSrc && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      // Unknown paths serve the exported 404 page, so its hashes are the
      // right ones for every 404 response regardless of the requested path.
      const routeKey = response.status === 404 ? "/404" : cspRouteKey(new URL(request.url).pathname);
      const hashes = manifest?.routes?.[routeKey];
      if (Array.isArray(hashes)) {
        const hosts = Array.isArray(manifest.hosts) ? manifest.hosts : [];
        const scriptSrc = ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hosts, ...hashes.map((hash) => `'${hash}'`)].join(" ");
        headers.set("Content-Security-Policy", `${headers.get("Content-Security-Policy")}; ${scriptSrc}; worker-src 'self' blob:`);
      } else if (manifest) {
        console.warn(`csp-route-unmapped:${routeKey} — withholding script-src (fail-open)`);
      }
    }
    const policy = headers.get("Content-Security-Policy") ?? "";
    if (/(^|;)\s*(connect-src|script-src|default-src)\s/i.test(policy) && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      headers.set("Content-Security-Policy", withMeasurementHosts(policy, Array.isArray(manifest?.hosts) ? manifest.hosts : []));
    }
    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, { status, statusText: status === response.status ? response.statusText : "Permanent Redirect", headers });
  },
};
