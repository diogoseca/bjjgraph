// Public-page content negotiation, plus the category redirects Cloudflare's _redirects cannot hold
// (v1.237.2, RDR546). The table is the build's own static/redirect-fallback.json, which
// scripts/regenerate_redirects.py writes beside _redirects; wrangler bundles it into this Function at
// deploy time, so there is no runtime fetch and it always matches the deployed _redirects. A deploy
// whose build did not write it fails at bundling instead of shipping a Function without its table.
// The slash form of a category page is redirected to the page's one address there too (v1.410.5).
// Other Pages Functions pass through unchanged. Behaviour: tests/agent_discovery.test.mjs and
// tests/redirect_fallback.test.mjs (which also bundles this file).
// v1.335.0: the monthly allowance of new pages wraps it (site/allowance-edge.mjs). It is OFF unless the
// Pages variable METER_HOLD is "on", and off it returns this middleware's own response, untouched
// (tests/allowance_edge.test.mjs).
import table from "../source/public/static/redirect-fallback.json" with { type: "json" };
import { withRedirects } from "../site/agent-response.mjs";
import { withAllowance } from "../site/allowance-edge.mjs";

export const onRequest = withAllowance(withRedirects(table));
