// site/redirect-fallback.mjs answers every category rule exactly as the Python port of Cloudflare's
// matcher does, and the middleware answers it BEFORE context.next() (v1.237.2, RDR546, RDR-R2).
//
// The table is emitted from THIS checkout's content by regenerate_redirects.py (no build), and the
// expected Location for every rule comes from scripts/check_redirect_limits.py, the port the gate
// runs, so the JS and the Python cannot drift apart without this file going red. The Function entry
// that bundles the built table is exercised by tests/redirect_fallback_bundle.test.mjs.
//
// THE SLASH FORM (v1.410.5, SLASH): the last seven tests. The fake host answers as Pages' asset server does
// (X.html at /X, X/index.html at /X/, 308 between them when only one exists) and, like a real fetch, FOLLOWS
// a redirect unless the request says `redirect: "manual"` (the pinned Wrangler's runtime does the same: with
// redirects followed, a folder-only page looped there). Mutants run on site/agent-response.mjs, each red on the
// test it names:
//   · redirect without asking for the flat page       -> "a folder-only page has no flat page ..."
//   · ask with redirects followed                     -> the same test
//   · drop the query                                  -> "the slash form of a page ... the query kept"; "HEAD on ..."
//   · redirect "/"; drop the category check (/terms/) -> "the home page and every path outside the categories ..."
//   · redirect a POST; ask the table for a POST's path without its slash -> "a POST to the slash form ..."
//   · ask the table with the slash still on           -> "a retired address written with a slash ... in one hop"
//   · never ask it as written                         -> "a wildcard whose source has no exact rule ..."
//   · 302, another cache value, no X-Redirect-Source, a GET lookup -> "the slash form of a page ..."
//   · look up on every request                        -> "a live page, an unknown page ..."; "a POST ..." (its last case)
// "the gate looks a slash form up as the middleware does" (v1.410.7) holds check_redirect_limits.flat_first to the
// middleware for every rule. Mutants of the gate: flat_first asking for the address as written only, or first.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { onRequest, withRedirects } from "../site/agent-response.mjs";
import {
  CATEGORY_PREFIXES,
  FALLBACK_HEADER,
  compileRules,
  resolveRedirect,
} from "../site/redirect-fallback.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ORIGIN = "https://bjjgraph.org";
const CHILDREN = ["", "Attacker", "Defender", "x/y"];
const PAGE_CACHE = "public, max-age=300, stale-while-revalidate=3600";
const isWild = (source) => /\*|:[A-Za-z]/.test(source);

function python(code, args = [], input = undefined) {
  const run = spawnSync("python3", ["-B", "-c", code, ...args], { cwd: ROOT, encoding: "utf8", input });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  return run.stdout;
}

const dir = mkdtempSync(join(tmpdir(), "redirect-fallback-"));
let tableText;
let edgeRules;
let expected;
let slashExpected;
let prefixes;
const requests = [];
try {
  python(
    "import sys; sys.path.insert(0, 'scripts'); import check_redirect_limits as c; from pathlib import Path; " +
      "c.emit_from_source(Path(sys.argv[1]))",
    [dir],
  );
  const tablePath = join(dir, "static/redirect-fallback.json");
  tableText = readFileSync(tablePath, "utf8");
  edgeRules = readFileSync(join(dir, "_redirects"), "utf8").split("\n");
  // Every exact rule, and every wildcard's children, with and without a query string.
  for (const [source] of JSON.parse(tableText).rules) {
    const paths = isWild(source) ? CHILDREN.map((child) => source.replace("*", child)) : [source];
    for (const path of paths) requests.push({ path, search: "", rule: source }, { path, search: "?utm_source=x", rule: source });
  }
  [expected, slashExpected] = JSON.parse(
    python(
      [
        "import sys, json",
        "sys.path.insert(0, 'scripts')",
        "import check_redirect_limits as c",
        "_, _, fallback = c.load_fallback(open(sys.argv[1]).read())",
        "requests = json.load(sys.stdin)",
        "hits = [fallback.resolve(r['path'], r['search']) for r in requests]",
        // the gate's own lookup for the same addresses with a slash (v1.410.7)
        "slash = [c.flat_first(fallback, r['path'].rstrip('/') + '/', r['search']) for r in requests]",
        "print(json.dumps([[None if h is None else [h[0], h[1]] for h in hs] for hs in (hits, slash)]))",
      ].join("\n"),
      [tablePath],
      JSON.stringify(requests),
    ),
  );
  prefixes = JSON.parse(
    python(
      "import sys, json; sys.path.insert(0, 'scripts'); import regenerate_redirects as r, check_redirect_limits as c; " +
        "print(json.dumps([list(r.FALLBACK_PREFIXES), list(c.CATEGORY_PREFIXES)]))",
    ),
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const table = JSON.parse(tableText);

test("the table holds every category rule, exact rules first, and the three lists of prefixes agree", () => {
  assert.equal(table.version, 1);
  assert.ok(table.rules.length > 0, "the category table holds no rules: nothing was checked");
  assert.deepEqual(prefixes[0], CATEGORY_PREFIXES, "regenerate_redirects.FALLBACK_PREFIXES");
  assert.deepEqual(prefixes[1], CATEGORY_PREFIXES, "check_redirect_limits.CATEGORY_PREFIXES");
  const firstWild = table.rules.findIndex(([source]) => isWild(source));
  assert.ok(firstWild > 0, "the table carries exact rules and then wildcards");
  assert.ok(table.rules.slice(firstWild).every(([source]) => isWild(source)), "no exact rule follows a wildcard");
  for (const [source, , status] of table.rules) {
    assert.ok(CATEGORY_PREFIXES.some((p) => source.startsWith(p)), source);
    assert.ok([301, 302, 303, 307, 308].includes(status), `${source}: ${status}`);
  }
  assert.equal(compileRules(table).size, table.rules.length, "a rule failed to compile and was dropped");
});

test("JS resolves every rule exactly as the Python port of Cloudflare's matcher", () => {
  const compiled = compileRules(table);
  let compared = 0;
  for (const [i, { path, search }] of requests.entries()) {
    const got = resolveRedirect(compiled, ORIGIN + path + search);
    assert.deepEqual(got && [got.status, got.location], expected[i], path + search);
    compared += 1;
  }
  assert.ok(expected.every(Boolean), "every request matched a rule");
  console.log(`redirect fallback: ${compared} requests over ${table.rules.length} rules agree with the Python port`);
});

function context(path, { status = 200, method = "GET", accept = "text/html" } = {}) {
  const calls = [];
  const request = new Request(ORIGIN + path, { method, headers: { Accept: accept } });
  return {
    request,
    calls,
    env: {
      ASSETS: {
        fetch: async (r) => {
          calls.push("ASSETS " + new URL(r.url).pathname);
          return new Response("not found", { status: 404 });
        },
      },
    },
    next: async () => {
      calls.push("next");
      return new Response(status === 200 ? "<html>page</html>" : "<html>404 page</html>", {
        status,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  };
}

const middleware = withRedirects(table);

test("the middleware answers every category rule BEFORE any page lookup, and says so", async () => {
  let served = 0;
  for (const [source] of table.rules) {
    const path = isWild(source) ? source.replace("*", "Attacker") : source;
    const i = requests.findIndex((r) => r.path === path && r.rule === source && !r.search);
    // A page that a deploy removed may still be in Cloudflare's retention cache, so next() would
    // answer 200 noindex (RDR-R2): the redirect must not wait for a 404.
    const ctx = context(path, { status: 200 });
    const response = await middleware(ctx);
    assert.equal(response.status, expected[i][0], path);
    assert.equal(response.headers.get("Location"), expected[i][1], path);
    assert.equal(response.headers.get(FALLBACK_HEADER), "fallback", path);
    assert.equal(response.headers.get("Cache-Control"), PAGE_CACHE);
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(response.headers.get("Cloudflare-CDN-Cache-Control"), "no-store");
    assert.deepEqual(ctx.calls, [], `${path}: neither context.next() nor ASSETS may run before the redirect`);
    served += 1;
  }
  assert.equal(served, table.rules.length);
  console.log(`redirect fallback: ${served} category rules answered before any page lookup`);
});

// v1.420.0: three pages left behind by a rename were deleted, and their published addresses lead to the pages that
// replaced them. A deleted page can write no rule, so these are authored by hand and nothing else would miss one.
// Mutant: any of the three lines removed from source/quartz/static/_redirects.
test("the three pages without a source land on their replacements in one hop, with and without the slash", async () => {
  const from = "/Submissions/Cross-Collar-Choke/Finish";
  const to = "/Submissions/Cross-Collar-Choke/from-Invisible-Collar";
  for (const role of ["", "/Attacker", "/Defender"])
    for (const slash of ["", "/"]) {
      const ctx = context(from + role + slash);
      const response = await middleware(ctx);
      assert.deepEqual([response.status, response.headers.get("Location")], [301, to + role], from + role + slash);
      assert.deepEqual(ctx.calls, [], `${from + role + slash}: answered before any page lookup`);
      assert.equal(resolveRedirect(compileRules(table), ORIGIN + to + role), null, `${to + role} redirects again`);
    }
  // The lowercase address is outside the middleware's prefixes: _redirects itself answers it.
  assert.ok(edgeRules.includes(`${from.toLowerCase()} ${to} 301`), "the lowercase address has no rule");
});

test("a live page, an unknown page and a non-category path all reach the page lookup unchanged", async () => {
  const live = context("/Positions/Mount");
  const page = await middleware(live);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), "<html>page</html>");
  assert.equal(page.headers.get(FALLBACK_HEADER), null);
  assert.deepEqual(live.calls, ["next"]);

  const unknown = context("/Positions/No-Such-Page", { status: 404 });
  const missing = await middleware(unknown);
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), "<html>404 page</html>");
  assert.equal(missing.headers.get(FALLBACK_HEADER), null);

  for (const path of ["/l/abc", "/positions/grasshopper-guard/top", "/Tree/x"]) {
    const outside = context(path, { status: 404 });
    assert.equal((await middleware(outside)).headers.get(FALLBACK_HEADER), null, path);
    assert.deepEqual(outside.calls, ["next"], path);
  }
});

test("HEAD, a query string, Markdown and a POST behave as the edge rule did", async () => {
  const [source, , status] = table.rules.at(-1);
  const path = source.replace("*", "Defender");
  const head = await middleware(context(path, { method: "HEAD" }));
  assert.equal(head.status, status);
  assert.equal(head.body, null);
  const i = requests.findIndex((r) => r.path === path && r.search);
  const withQuery = await middleware(context(path + requests[i].search));
  assert.equal(withQuery.headers.get("Location"), expected[i][1]);
  assert.ok(expected[i][1].endsWith("?utm_source=x"), expected[i][1]);
  const markdown = context(path, { accept: "text/markdown" });
  assert.equal((await middleware(markdown)).status, status);
  assert.deepEqual(markdown.calls, [], "a negotiated request is redirected before its Markdown is looked up");
  // A non-GET request skipped negotiation before and still does; the edge redirected it anyway.
  const post = context(path, { method: "POST" });
  assert.equal((await middleware(post)).status, status);
  assert.deepEqual(post.calls, []);
});

test("the plain onRequest (no table) redirects nothing: content negotiation alone", async () => {
  const [source] = table.rules[0];
  const ctx = context(source, { status: 404 });
  assert.equal((await onRequest(ctx)).status, 404);
  assert.deepEqual(ctx.calls, ["next"]);
});

// ---- the slash form ----------------------------------------------------------------------------
const FLAT = "/Positions/Mount"; // X.html and X/index.html, like every page that has sub-pages
const FOLDER_ONLY = "/Submissions/Neck-Crank"; // X/index.html alone
const NEW_PAGES = table.rules.filter(([source]) => !isWild(source)).map(([, target]) => target);
const HOST_FILES = new Set([
  "/index.html", "/terms.html", "/tags/index.html",
  "/Positions.html", "/Positions/index.html", FLAT + ".html", FLAT + "/index.html", FLAT + "/Top.html",
  "/Learning/Caf\u00e9.html", "/Learning/Caf\u00e9/index.html",
  FOLDER_ONLY + "/index.html",
  // A page at the root (/terms, a move's target since v1.430.4) has no folder: only the pages below have one.
  ...NEW_PAGES.flatMap((page) => [page + ".html", ...(page.lastIndexOf("/") > 0 ? [page + "/index.html"] : [])]),
]);

// Pages' asset server on HOST_FILES: the four-case table of the slash forms, measured on the live host.
function serve(url) {
  const bare = decodeURIComponent(url.pathname).replace(/\/+$/, "");
  const slash = url.pathname.endsWith("/");
  const flat = HOST_FILES.has(bare + ".html");
  const folder = HOST_FILES.has(bare + "/index.html");
  const to = (path) => new Response(null, { status: 308, headers: { Location: path + url.search } });
  if (slash && folder) return new Response("<html>folder</html>", { headers: { "Content-Type": "text/html" } });
  if (slash && flat) return to(url.pathname.replace(/\/+$/, ""));
  if (!slash && flat) return new Response("<html>flat</html>", { headers: { "Content-Type": "text/html" } });
  if (!slash && folder) return to(url.pathname + "/");
  return new Response("<html>404 page</html>", { status: 404, headers: { "Content-Type": "text/html" } });
}

function hostContext(path, { method = "GET", accept = "text/html" } = {}) {
  const calls = [];
  const request = new Request(ORIGIN + path, { method, headers: { Accept: accept, Cookie: "private" } });
  return {
    request,
    calls,
    env: {
      ASSETS: {
        fetch: async (r) => {
          calls.push(`ASSETS ${r.method} ${new URL(r.url).pathname}${new URL(r.url).search}`);
          assert.equal(r.headers.get("cookie"), null, "a lookup never forwards the reader's request");
          let response = serve(new URL(r.url));
          for (let i = 0; i < 5 && r.redirect === "follow" && response.status === 308; i++)
            response = serve(new URL(response.headers.get("Location"), r.url));
          return response;
        },
      },
    },
    next: async () => {
      calls.push("next");
      return serve(new URL(request.url));
    },
  };
}

// Every hop a client sees, from the first request to the first answer that is not a redirect.
async function hops(path, options) {
  const seen = [];
  for (let at = path; seen.length < 6; ) {
    const response = await middleware(hostContext(at, options));
    const location = response.headers.get("Location");
    seen.push(`${response.status} ${location || at}`);
    if (!location) break;
    at = location;
  }
  return seen;
}

test("the slash form of a page that has a flat page answers 301 to the page's one address, the query kept", async () => {
  for (const [path, location] of [
    ["/Positions/", "/Positions"],
    [FLAT + "/", FLAT],
    [FLAT + "/?a=1&b=%2F", FLAT + "?a=1&b=%2F"],
    [FLAT + "//", FLAT],
    [FLAT + "/Top/", FLAT + "/Top"],
    ["/Learning/Caf%C3%A9/", "/Learning/Caf%C3%A9"],
  ]) {
    const ctx = hostContext(path);
    const response = await middleware(ctx);
    assert.equal(response.status, 301, path);
    assert.equal(response.headers.get("Location"), location, path);
    assert.equal(response.headers.get(FALLBACK_HEADER), "slash", "the response says which rule answered");
    assert.equal(response.headers.get("Cache-Control"), PAGE_CACHE, "the category redirects' own cache value");
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(response.headers.get("Cloudflare-CDN-Cache-Control"), "no-store");
    assert.deepEqual(ctx.calls, [`ASSETS HEAD ${location.split("?")[0]}`], "one lookup, no page served");
    assert.deepEqual(await hops(path), [`301 ${location}`, `200 ${location}`], "one hop, then the page");
  }
});

test("HEAD on the slash form answers the same 301 without a body", async () => {
  const response = await middleware(hostContext(FLAT + "/?a=1", { method: "HEAD" }));
  assert.equal(response.status, 301);
  assert.equal(response.headers.get("Location"), FLAT + "?a=1");
  assert.equal(response.body, null);
});

test("a folder-only page has no flat page: its slash form passes through and nothing loops", async () => {
  const ctx = hostContext(FOLDER_ONLY + "/?a=1");
  const response = await middleware(ctx);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "<html>folder</html>");
  assert.equal(response.headers.get(FALLBACK_HEADER), null);
  assert.deepEqual(ctx.calls, [`ASSETS HEAD ${FOLDER_ONLY}`, "next"]);
  assert.deepEqual(await hops(FOLDER_ONLY), [`308 ${FOLDER_ONLY}/`, `200 ${FOLDER_ONLY}/`]);
  assert.deepEqual(await hops("/Positions/No-Such-Page/"), ["404 /Positions/No-Such-Page/"]);
});

test("the home page and every path outside the categories keep their slash, and no lookup is made", async () => {
  for (const [path, status] of [["/", 200], ["/?a=1", 200], ["/terms/", 308], ["/tags/", 200], ["/positions/mount/", 404], ["//Positions/Mount/", 404]]) {
    const ctx = hostContext(path);
    const response = await middleware(ctx);
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get(FALLBACK_HEADER), null, path);
    assert.deepEqual(ctx.calls, ["next"], path);
  }
});

test("a POST to the slash form passes through, and an ordinary page request makes no extra lookup", async () => {
  const post = hostContext(FLAT + "/", { method: "POST" });
  const response = await middleware(post);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Location"), null);
  assert.deepEqual(post.calls, ["next"]);
  // a retired URL answers a POST as its rule always did: the table is asked for the path as written
  const [source] = table.rules.find(([s]) => isWild(s) && resolveRedirect(compileRules(table), ORIGIN + s.replace("*", "")).location.endsWith("/"));
  const retired = source.replace("*", "");
  assert.equal(
    (await middleware(hostContext(retired, { method: "POST" }))).headers.get("Location"),
    resolveRedirect(compileRules(table), ORIGIN + retired).location,
  );
  const page = hostContext(FLAT + "?a=1");
  assert.equal((await middleware(page)).status, 200);
  assert.deepEqual(page.calls, ["next"], "the request without a slash costs what it did");
});

test("a retired address written with a slash lands on its new page in one hop, for every rule", async () => {
  let landed = 0;
  let slashTargets = 0;
  for (const [source] of table.rules) {
    const paths = isWild(source) ? ["Attacker", "x/y"].map((child) => source.replace("*", child)) : [source];
    for (const path of paths) {
      const i = requests.findIndex((r) => r.path === path && r.search);
      const [status, location] = expected[i];
      const ctx = hostContext(path + "/" + requests[i].search);
      const response = await middleware(ctx);
      assert.equal(response.status, status, path);
      assert.equal(response.headers.get("Location"), location, `${path}/ answers what ${path} answers`);
      assert.equal(response.headers.get(FALLBACK_HEADER), "fallback", path);
      assert.deepEqual(ctx.calls, [], `${path}/: the table answers before any lookup`);
      if (!isWild(source)) {
        const page = location.split("?")[0];
        assert.deepEqual(await hops(path + "/"), [`${status} ${page}`, `200 ${page}`], "one hop, then the page");
        // what the table says to the slash as written: the shape that would need a second hop. Nothing, for a
        // rule with no wildcard beside it: a role page has no children (the v1.410.9 case twins).
        slashTargets += Boolean(resolveRedirect(compileRules(table), ORIGIN + path + "/")?.location.endsWith("/"));
      }
      landed += 1;
    }
  }
  assert.ok(landed > table.rules.length, `only ${landed} addresses were asked`);
  assert.ok(slashTargets > 0, "no rule sends the slash form to a slash address: this test's case is gone");
  console.log(`redirect fallback: ${landed} retired addresses with a slash land in one hop (${slashTargets} would need two)`);
});

test("the gate looks a slash form up as the middleware does, for every rule", async () => {
  let compared = 0;
  for (const [i, { path, search }] of requests.entries()) {
    const slash = path.replace(/\/+$/, "") + "/";
    const response = await middleware(hostContext(slash + search));
    assert.deepEqual([response.status, response.headers.get("Location")], slashExpected[i], slash + search);
    compared += 1;
  }
  assert.ok(compared > table.rules.length, `only ${compared} slash forms were compared`);
});

test("a wildcard whose source has no exact rule still answers its own slash form", async () => {
  const only = withRedirects({ version: 1, rules: [["/Positions/Old/*", "/Positions/Mount", 301]] });
  const response = await only(hostContext("/Positions/Old/"));
  assert.equal(response.status, 301);
  assert.equal(response.headers.get("Location"), "/Positions/Mount");
  assert.equal(response.headers.get(FALLBACK_HEADER), "fallback");
});
