/**
 * GET /api/plan/config (v1.408.0).
 * Whether the plan is offered on this deployment, and the PUBLIC values the payment form needs (the provider's
 * client-side token, the price's id, the price as text). `{on: false}` when any setting is missing; nothing at all
 * (the static 404, as before this file existed) while PLAN_ON is not "on".
 *
 * SWITCHED OFF unless the Pages variable PLAN_ON is "on": the handler then returns context.next() before it reads
 * anything, so this path answers exactly as it did before the file existed.
 *
 * SHARE_STATIC_HEADERS is the site-wide security block, byte-identical to `_headers` /* (scripts/check_headers_cache.py
 * reads it the same way it reads functions/unsubscribe.js's copy): `_headers` does not apply to a Function's own
 * response. Cache-Control is set by site/plan-server.mjs ("no-store" on every answer this handler makes); there
 * is no `_headers` tier for /api/plan/* because no static file is served there, so the gate's rung (6) has nothing to
 * compare it with.
 */
import { handleConfig } from "../../../site/plan-server.mjs";

const SHARE_STATIC_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), microphone=(), camera=(), interest-cohort=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Content-Security-Policy-Report-Only": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; img-src 'self' data: https: blob:; font-src 'self' data: https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline' https://assets.mediadelivery.net https://www.youtube.com https://s.ytimg.com https://cdn.jsdelivr.net https://*.posthog.com https://*.i.posthog.com https://www.clarity.ms https://static.cloudflareinsights.com https://*.bjjgraph.org; connect-src 'self' https://api.github.com https://*.supabase.co https://*.posthog.com https://*.i.posthog.com https://www.clarity.ms https://cloudflareinsights.com https://*.bjjgraph.org; worker-src 'self' blob:; manifest-src 'self'; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://iframe.mediadelivery.net https://player.mediadelivery.net",
};

export const onRequest = (context) => handleConfig(context, { headers: SHARE_STATIC_HEADERS });
