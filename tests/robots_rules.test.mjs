// robots.txt KEEPS RULE-OBEYING RENDERERS OUT OF THE APP'S FOLDER, EXCEPT ITS STYLESHEET (v1.410.6).
//
// THE RULE. Both groups carry `Disallow: /static/neural/` and `Allow: /static/neural/app/neural.css`. A renderer that
// obeys them is refused the app's bundle, so the loader (source/quartz/components/scripts/variant.inline.ts) puts the
// static article back, and the one stylesheet it may still fetch is where the dark ground under that article's pale
// text comes from. What such a renderer then SEES is e2e/journeys/robots-render.spec.ts; this file is the rule itself,
// read from the source file by the longest match (tests/_robots.mjs), for each agent the file names and for one it
// does not.
//
// MUTANTS of source/quartz/static/robots.txt, each applied alone, this file run, then reverted (21 Dec 2026):
//   the Allow line dropped from both groups          → RED "a renderer may fetch..." (neural.css)
//   the Disallow narrowed to content/ and flashcards/ → RED "the app and its data are refused" (neural.js)
//   both lines dropped                               → RED "the app and its data are refused"
//   both lines dropped from the named group alone    → RED "both groups carry the same rules", and the refused list
//   `Disallow: /static/` for /static/neural/         → RED "a renderer may fetch..." (/static/og-image.png)
// and of the matcher: the first match instead of the longest → RED "the longest match wins, whatever the order".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mayFetch, parseRobots, rulesFor } from "./_robots.mjs";

const TEXT = readFileSync(new URL("../source/quartz/static/robots.txt", import.meta.url), "utf8");
const GROUPS = parseRobots(TEXT);
const NAMED = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User"];
const AGENTS = ["Googlebot", "bingbot", ...NAMED];

/** What a page needs to be read, and what a reader of the text is offered. */
const ALLOWED = [
  "/", "/Positions/Mount", "/Transitions/Closed-Guard-to-Omoplata/Attacker", "/index.css", "/prescript.js", "/postscript.js",
  "/static/og-image.png", "/static/icon.png", "/markdown/Positions/Mount.md", "/sitemap.xml", "/llms.txt", "/robots.txt",
  "/static/neural/app/neural.css", "/static/neural/app/neural.css?v=1.410.6",
];
const REFUSED = [
  "/static/neural/app/neural.js", "/static/neural/app/neural.js?v=1.410.6", "/static/neural/app/reading.css?v=1.410.6",
  "/static/neural/graph-data.json", "/static/neural/content/mount__top.json", "/static/neural/flashcards/_index.json",
  "/static/neural/mdp/manifest.json", "/private/profile", "/dev/", "/dev/screens", "/l/abc", "/l.html", "/l-manifest.json",
  "/unsubscribe?token=x",
];

test("both groups carry the same rules, the two lines for the app's folder among them", () => {
  assert.deepEqual(GROUPS.map((g) => g.agents), [["*"], NAMED.map((n) => n.toLowerCase())]);
  const [everyone, named] = GROUPS;
  assert.ok(everyone.rules.length > 0, "no rule read from the `*` group");
  assert.deepEqual(named.rules, everyone.rules);
  for (const rule of [{ allow: false, path: "/static/neural/" }, { allow: true, path: "/static/neural/app/neural.css" }])
    assert.equal(everyone.rules.filter((r) => r.allow === rule.allow && r.path === rule.path).length, 1, JSON.stringify(rule));
});

test("a renderer may fetch every page, the site's own scripts and styles, and the app's stylesheet", () => {
  for (const agent of AGENTS) for (const path of ALLOWED) assert.equal(mayFetch(rulesFor(GROUPS, agent), path), true, `${agent} ${path}`);
});

test("the app and its data are refused, and so is everything refused before", () => {
  for (const agent of AGENTS) for (const path of REFUSED) assert.equal(mayFetch(rulesFor(GROUPS, agent), path), false, `${agent} ${path}`);
});

test("the longest match wins, whatever the order of the lines; at equal length Allow wins", () => {
  const may = (text, path) => mayFetch(rulesFor(parseRobots("User-agent: *\n" + text), "any"), path);
  for (const text of ["Disallow: /a/\nAllow: /a/b.css\nAllow: /", "Allow: /\nAllow: /a/b.css\nDisallow: /a/"]) {
    assert.deepEqual(["/a/b.css", "/a/b.css?v=1", "/a/b.js", "/a", "/"].map((p) => may(text, p)), [true, true, false, true, true], text);
  }
  assert.equal(may("Disallow: /a\nAllow: /a", "/a"), true);
  assert.equal(may("Allow: /a\nDisallow: /a", "/a"), true);
});

test("wildcards, the end mark, the query, case, escapes, and an empty rule", () => {
  const may = (text, path) => mayFetch(rulesFor(parseRobots("User-agent: *\n" + text), "any"), path);
  assert.deepEqual(["/x/a.json", "/x/a.json?v=1", "/x/a.js"].map((p) => may("Disallow: /*.json", p)), [false, false, true]);
  assert.deepEqual(["/x/a.json", "/x/a.json?v=1"].map((p) => may("Disallow: /*.json$", p)), [false, true]);
  assert.equal(may("Disallow: /Dev/", "/dev/x"), true);
  assert.equal(may("Disallow: /a%2fb", "/a%2Fb"), false);
  assert.equal(may("Disallow: /%61b", "/ab"), false);
  assert.equal(may("Disallow: /é", "/%C3%A9"), false);
  assert.equal(may("Disallow:", "/a"), true);
  assert.equal(may("Disallow: /", "/robots.txt"), true);
  assert.equal(may("Disallow: /a # a note", "/a"), false);
});

test("an agent is bound by every group that names it, in any case; another by `*`; no group binds nobody", () => {
  const groups = parseRobots("User-agent: One\nuser-agent: Two\nDisallow: /a\n\nUser-agent: *\nDisallow: /c\n\nUser-agent: one\nDisallow: /b\n");
  const refused = (agent) => ["/a", "/b", "/c"].filter((p) => !mayFetch(rulesFor(groups, agent), p));
  assert.deepEqual([refused("ONE"), refused("two"), refused("three")], [["/a", "/b"], ["/a"], ["/c"]]);
  assert.equal(mayFetch(rulesFor(parseRobots("User-agent: one\nDisallow: /\n"), "two"), "/a"), true);
});
