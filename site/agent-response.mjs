import {
  categoryRedirect,
  compileRules,
  FALLBACK_HEADER,
} from "./redirect-fallback.mjs";

// Only explicit Markdown preferences opt in; ordinary browser Accept stays HTML.
export function prefersMarkdown(accept = "") {
  const ranges = accept.split(",").map((part) => {
    const [media, ...parameters] = part.trim().toLowerCase().split(";");
    const quality = parameters
      .map((p) => p.trim())
      .find((p) => p.startsWith("q="));
    const q = quality ? Number(quality.slice(2)) : 1;
    return {
      media: media.trim(),
      q: Number.isFinite(q) && q >= 0 && q <= 1 ? q : 0,
    };
  });
  const quality = (media) => {
    for (const match of [media, "text/*", "*/*"]) {
      const entries = ranges.filter((r) => r.media === match);
      if (entries.length) return Math.max(...entries.map((r) => r.q));
    }
    return 0;
  };
  return (
    ranges.some((r) => r.media === "text/markdown") &&
    quality("text/markdown") > 0 &&
    quality("text/markdown") >= quality("text/html")
  );
}

const CATEGORIES = new Set([
  "Positions",
  "Transitions",
  "Submissions",
  "Principles",
  "Systems",
  "Learning",
]);
const SIGNAL = "search=yes, ai-input=yes";
// The category pages' tier in _headers; Pages applies _headers to asset responses only, so the
// fallback's redirect and the slash form's carry the value the asset server's own redirects got.
// check_headers_cache.py reads functions/ only: tests/redirect_fallback.test.mjs pins this value.
const PAGE_CACHE = "public, max-age=300, stale-while-revalidate=3600";
const DISCOVERY_LINKS =
  '<https://bjjgraph.org/sitemap.xml>; rel="sitemap"; type="application/xml", <https://bjjgraph.org/.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json", <https://bjjgraph.org/llms.txt>; rel="describedby"; type="text/plain"';

// Pages does not apply _headers to Function responses. Keep the security policy
// identical to its canonical source; the runtime tests compare every key/value.
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "geolocation=(), microphone=(), camera=(), interest-cohort=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Content-Security-Policy-Report-Only":
    "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; img-src 'self' data: https: blob:; font-src 'self' data: https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline' https://assets.mediadelivery.net https://www.youtube.com https://s.ytimg.com https://cdn.jsdelivr.net https://*.posthog.com https://*.i.posthog.com https://www.clarity.ms https://static.cloudflareinsights.com https://*.bjjgraph.org; connect-src 'self' https://api.github.com https://*.supabase.co https://*.posthog.com https://*.i.posthog.com https://www.clarity.ms https://cloudflareinsights.com https://*.bjjgraph.org; worker-src 'self' blob:; manifest-src 'self'; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://iframe.mediadelivery.net https://player.mediadelivery.net",
};

// The Function entry (functions/_middleware.js) passes the build's own category redirect table,
// bundled at deploy time. Without one this is pure content negotiation, as tests/agent_discovery
// exercises it.
export function withRedirects(table) {
  const redirects = compileRules(table);
  return (context) => respond(context, redirects);
}

export const onRequest = withRedirects(null);

// THE SLASH FORM OF A CATEGORY PAGE (v1.410.5). A page that has sub-pages is built twice, X.html and
// X/index.html, and the host serves one at /X and the other at /X/: one article at two addresses, about
// 1,500 times. `_redirects` cannot hold a rule for each, and no wildcard there strips a slash. So a GET or
// HEAD whose path ends in a slash answers 301 to the path without it, the query kept, and only when the
// host itself answers 200 there. A folder with no page of its own has only X/index.html: the host sends
// /X to /X/ with a 308, and redirecting that back would loop. Hence `redirect: "manual"`: followed, that
// 308 ends in the folder's 200 and reads as a flat page.
// COST: one internal lookup (HEAD, none of the reader's headers) for a slash address only. A path without
// a slash makes none.
function withoutSlash({ pathname }) {
  let end = pathname.length;
  while (end > 0 && pathname[end - 1] === "/") end -= 1;
  return end === pathname.length ? "" : pathname.slice(0, end);
}

async function slashRedirect(url, flat, env) {
  try {
    const page = await env.ASSETS.fetch(
      new Request(url.origin + flat, { method: "HEAD", redirect: "manual" }),
    );
    await page.body?.cancel();
    if (page.status !== 200) return null;
  } catch {
    // Asset unavailability must not prevent normal page navigation.
    return null;
  }
  return new Response(null, {
    status: 301,
    headers: {
      Location: flat + url.search,
      [FALLBACK_HEADER]: "slash",
      "Cache-Control": PAGE_CACHE,
    },
  });
}

async function respond(context, redirects) {
  const { request, env } = context;
  const url = new URL(request.url);
  const readable = ["GET", "HEAD"].includes(request.method);
  // The path without its slash, or "" when there is none to take off ("/" itself included).
  const flat = readable ? withoutSlash(url) : "";
  // A retired or renamed URL under a category answers BEFORE any page lookup, as Cloudflare's own
  // _redirects did (v1.237.2, RDR546): _redirects cannot hold every rule (100 dynamic), and a page
  // a deploy removed can still be served from Cloudflare's retention cache for days.
  // The slash form of a retired URL asks the table for the URL without it FIRST (v1.410.5): as written it
  // would match the page's `/*` rule with nothing after the slash and land on the new page's own slash
  // form, a second redirect.
  const moved =
    (flat &&
      categoryRedirect(
        redirects,
        { url: url.origin + flat + url.search },
        PAGE_CACHE,
      )) ||
    categoryRedirect(redirects, request, PAGE_CACHE);
  let path;
  try {
    path = decodeURIComponent(url.pathname).replace(/\/$/, "") || "/";
  } catch {
    return moved || context.next();
  }
  const inCategory = CATEGORIES.has(path.split("/")[1]);
  const isPublic =
    path === "/" || path === "/terms" || path === "/privacy" || inCategory;
  if (
    !isPublic ||
    !readable ||
    path.split("/").some((p) => p === "." || p === "..") ||
    /[\\\u0000-\u001f]/.test(path)
  ) {
    return moved || context.next();
  }

  let response =
    moved || (flat && inCategory && (await slashRedirect(url, flat, env)));
  let markdown = false;
  const markdownPath =
    "/markdown/" + (path === "/" ? "index" : path.slice(1)) + ".md";
  if (!response && prefersMarkdown(request.headers.get("accept") || "")) {
    const asset = new URL(url.origin);
    asset.pathname = markdownPath;
    // Fresh internal GET: no user credentials, Range, or HTML validators forwarded.
    try {
      const candidate = await env.ASSETS.fetch(
        new Request(asset, { headers: { Accept: "text/markdown" } }),
      );
      if (
        candidate.status === 200 &&
        candidate.headers
          .get("content-type")
          ?.toLowerCase()
          .startsWith("text/markdown")
      ) {
        response = candidate;
        markdown = true;
      } else {
        await candidate.body?.cancel();
      }
    } catch {
      // Asset unavailability must not prevent normal page navigation.
    }
  }
  response ||= await context.next();
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS))
    headers.set(key, value);
  const vary = new Set(
    (headers.get("Vary") || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  if (!vary.has("*")) vary.add("accept");
  headers.set("Vary", [...vary].join(", "));
  // Cloudflare's ordinary cache key does not vary by Accept. Negotiated responses
  // never enter the shared CDN cache; the internal static assets still use it.
  headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  headers.set("CDN-Cache-Control", "no-store");
  if (response.ok) {
    headers.set("Content-Signal", SIGNAL);
    const alternate = `<https://bjjgraph.org${new URL(markdownPath, url).pathname}>; rel="alternate"; type="text/markdown"`;
    headers.set(
      "Link",
      [headers.get("Link"), DISCOVERY_LINKS, alternate]
        .filter(Boolean)
        .join(", "),
    );
  }
  if (markdown) {
    headers.set("Content-Type", "text/markdown; charset=utf-8");
    headers.set("Cache-Control", "private, no-store");
    headers.set("Content-Location", new URL(markdownPath, url).pathname);
    // The negotiated URL is the canonical HTML URL: never inherit the direct
    // /markdown/* noindex policy onto it.
    if (url.hostname === "bjjgraph.org") headers.delete("X-Robots-Tag");
    else headers.set("X-Robots-Tag", "noindex, follow");
    // ASSETS returns decoded bytes. Its validators describe the static asset URL.
    for (const key of [
      "content-length",
      "content-encoding",
      "etag",
      "last-modified",
    ])
      headers.delete(key);
    headers.append(
      "Link",
      `<https://bjjgraph.org${url.pathname}>; rel="canonical"`,
    );
  } else if (response.ok && !headers.has("Cache-Control")) {
    headers.set("Cache-Control", PAGE_CACHE);
  }
  if (request.method === "HEAD") await response.body?.cancel();
  return new Response(request.method === "HEAD" ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
