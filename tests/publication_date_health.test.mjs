// The real broken build's 901 millisecond timestamps occupied ONE day. These controls pin
// `published`'s three spread checks, and `modified`'s rule (v1.425.0): every page prints its own
// source's date from Git, all pages, so no floor has to guess how many days an honest release spans.
// A healthy publication distribution must not mask a wrong modification field, or the reverse.
//
// The repository here is a real one, made by git fast-import in a temporary folder: 5,000 pages and
// 1,250 of them again at X/index.html, 17 commit days, author dates that are NOT the committer dates,
// a side branch, a rename. So the walk itself is under test, not a list typed beside it.
//
// 20 MUTANTS of scripts/check_publication_dates.py, all red (24 Dec 2026). Red in the healthy case and
// more: author date for committer date · the oldest record for the newest · renames followed · merge
// results left out · X/index.html not traced to X.md · JSON-LD dates not compared. Red in the case that
// names them: the comparison finds nothing, or compares days ("one page printing ...", "every page ...")
// · Git's own spread not compared ("every page ...") · the least number compared dropped ("nothing
// compared ...") · the shallow question dropped, a cut walk tolerated ("a shallow checkout ...") · an
// undated page, a date without a source tolerated ("a page that has a source ...") · the frontmatter date
// ignored, or read from the text too, --commit ignored ("a release that touches every page ...") · two
// sources for one address tolerated ("two sources ...") · a second tag hidden, a page cut at any </head>
// ("the dates are read from the page itself ...").
// NOT COVERED HERE: the emitter. That a built page prints what lastmod.ts was given is the journey's claim.
// The @curated journey runs this validator over the complete emitted tree on deploys.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGES = 5000;
const DAYS = 17;
const START = Date.UTC(2026, 4, 26, 9, 8, 7) / 1000;
const day = (n) => START + n * 7 * 86400;
const iso = (seconds) => new Date(seconds * 1000).toISOString();
const source = (i) => `content/Transitions/Move ${i}.md`;
const FIELDS = ["article:modified_time", "dateModified"];
let tmp, repo;
/** page -> the date its source has in Git. Filled by hand, from the commits below. */
const truth = new Map();

/** One commit for `git fast-import`. The author date is always a year older than the committer's. */
function commit(ref, mark, when, changes, parents = []) {
  const who = (t) => `Date Fixture <fixture@example.invalid> ${t} +0100`;
  return [
    `commit refs/heads/${ref}`,
    `mark :${mark}`,
    `author ${who(when - 365 * 86400)}`,
    `committer ${who(when)}`,
    "data 1",
    "x",
    ...parents.map((p, i) => `${i ? "merge" : "from"} ${typeof p === "number" ? `:${p}` : p}`),
    ...changes,
    "",
  ].join("\n");
}
const file = (name, text) => `M 100644 inline "${name}"\ndata ${Buffer.byteLength(text)}\n${text}`;

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "publication-health-"));
  repo = path.join(tmp, "repo");
  execFileSync("git", ["init", "-q", "-b", "main", repo]);
  const last = Array.from({ length: PAGES }, (_, i) => day(i % DAYS));
  const all = last.map((_, i) => file(source(i), `page ${i}\n`));
  const stream = [commit("main", 1, day(0), all)];
  for (let d = 1; d < DAYS; d++)
    stream.push(
      commit("main", d + 1, day(d), last.flatMap((_, i) => (i % DAYS === d ? [file(source(i), `page ${i} of day ${d}\n`)] : [])), [d]),
    );
  // Page 20 changes on a side branch and is merged later without a conflict: its date is the side
  // commit's. Page 21 is renamed, bytes untouched: that IS its last change. Page 22 differs from both
  // parents of the merge, so the merge itself wrote it.
  const at = day(DAYS);
  stream.push(commit("side", 90, at, [file(source(20), "side\n")], [DAYS]));
  stream.push(commit("main", 91, at + 60, [`R "${source(21)}" "content/Transitions/Renamed 21.md"`], [DAYS]));
  stream.push(commit("main", 92, at + 120, [file(source(20), "side\n"), file(source(22), "resolved\n")], [91, 90]));
  last[20] = at;
  last[21] = at + 60;
  last[22] = at + 120;
  execFileSync("git", ["fast-import", "--quiet"], { cwd: repo, input: stream.join("\n") + "\ndone\n" });
  for (let i = 0; i < PAGES; i++) {
    const slug = i === 21 ? "Transitions/Renamed-21" : `Transitions/Move-${i}`;
    truth.set(`${slug}.html`, iso(last[i]));
    if (i % 4 === 0) truth.set(`${slug}/index.html`, iso(last[i]));
  }
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** The rows of a whole site: `modified(page, honest, n)` says what each page prints, null for none. */
function site(modified = (_page, honest) => honest, published) {
  const rows = { "404.html": {}, "tags/guard.html": {}, "tags/index.html": {}, "Transitions/Bare/index.html": {} };
  let n = 0;
  for (const [page, honest] of truth) {
    const first = published?.(n) ?? new Date(Date.UTC(2024, 9, 5) + (n % 20) * 40 * 86400000).toISOString();
    const value = modified(page, honest, n++);
    rows[page] = {
      "property=article:published_time": first,
      "jsonld[0].datePublished": first,
      ...(value && { "property=article:modified_time": value, "jsonld[0].dateModified": value }),
    };
  }
  return rows;
}

function check(rows, { in: at = repo, env, args = [] } = {}) {
  const capture = path.join(tmp, "dates.json");
  fs.writeFileSync(capture, JSON.stringify(rows));
  const run = spawnSync(
    "python3",
    ["scripts/check_publication_dates.py", "--captured-dates", capture, "--repo", at, ...args],
    { cwd: ROOT, encoding: "utf8", env: { ...process.env, ...env } },
  );
  assert.equal(run.error, undefined);
  assert.equal(run.stderr, "", "a crash is not a verdict");
  return { status: run.status, out: run.stdout, fails: run.stdout.split("\n").filter((l) => l.startsWith("FAIL ")) };
}
const wrongPages = (run, field) =>
  Number(run.out.match(new RegExp(`^FAIL ${field} NOT_ITS_SOURCE (\\d+) of `, "m"))?.[1] ?? 0);
// A checkout or build clock: 901 different milliseconds, a moment after the built commit.
const clock = (n) => new Date(Date.UTC(2026, 11, 24, 18) + (n % 901)).toISOString();

test("date health accepts separate healthy publication and modification distributions, and says what it compared", () => {
  const run = check(site());
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /^PASS published coverage and spread, every modified date its source's own, OG\/JSON-LD agreement$/m);
  for (const field of FIELDS) assert.match(run.out, new RegExp(`${field} ${truth.size} pages compared, 0 mismatches`));
  assert.match(run.out, /5000 sources \(0 with a date of their own, 0 with no page\), 1250 of the pages are a source's second address/);
  assert.match(run.out, /not compared: 2 x tag listing \(tags\/guard\.html, tags\/index\.html\)/);
  assert.match(run.out, /not compared: 1 x folder listing nobody wrote \(Transitions\/Bare\/index\.html\)/);
  assert.match(run.out, /not compared: 1 x redirect or shell page \(404\.html\)/);
});

test("all three published checks reject clock clustering despite 901 distinct values", () => {
  const run = check(site(undefined, clock));
  assert.equal(run.status, 1, run.out);
  for (const field of ["article:published_time", "datePublished"])
    for (const metric of ["DISTINCT_DAYS", "SPAN_DAYS", "MAX_DAY_SHARE"])
      assert.ok(run.out.includes(`FAIL ${field} ${metric}`), run.out);
  assert.equal(run.fails.length, 6, run.out);
});

for (const [name, value] of [
  ["the build time, 901 distinct values", (_p, _h, n) => clock(n)],
  ["one and the same instant", () => clock(0)],
]) {
  test(`every page printing ${name} is red on every page, on days, on span and on day share`, () => {
    const run = check(site(value));
    assert.equal(run.status, 1, run.out);
    for (const field of FIELDS) {
      assert.equal(wrongPages(run, field), truth.size, run.out);
      assert.ok(run.out.includes(`; ${truth.size} of them later than the commit`), run.out);
      for (const metric of ["DISTINCT_DAYS", "SPAN_DAYS", "MAX_DAY_SHARE"])
        assert.ok(run.out.includes(`FAIL ${field} ${metric}`), run.out);
    }
    assert.ok(!run.out.includes("FAIL article:published_time"), run.out);
    assert.ok(!run.out.includes("PAGE_COVERAGE"), run.out);
  });
}

// What no floor could see: one page of 6,250.
const ONE = "Transitions/Move-7.html";
for (const [name, value] of [
  ["the build time", () => clock(5)],
  ["its neighbour's date", () => truth.get("Transitions/Move-8.html")],
  ["its own second, half a second late", (honest) => honest.replace(".000Z", ".524Z")],
  ["its own instant with another zone", (honest) => honest.replace(".000Z", "+00:00")],
]) {
  test(`one page printing ${name} is red, and named`, () => {
    const run = check(site((page, honest) => (page === ONE ? value(honest) : honest)));
    assert.equal(run.status, 1, run.out);
    for (const field of FIELDS) {
      assert.equal(wrongPages(run, field), 1, run.out);
      assert.match(run.out, new RegExp(`FAIL ${field} NOT_ITS_SOURCE ${ONE} prints .* but content/Transitions/Move 7\\.md is of ${truth.get(ONE)} `));
    }
  });
}

test("a page that has a source and prints no date is red, and so is a date with no source", () => {
  const undated = check(site((page, honest) => (page === ONE ? null : honest)));
  assert.equal(undated.status, 1, undated.out);
  assert.deepEqual(undated.fails, [`FAIL UNDATED 1 pages have a source and no article:modified_time: ${ONE}`]);
  const rows = site();
  rows["Transitions/Bare/index.html"] = { ...rows[ONE] };
  const stray = check(rows);
  assert.equal(stray.status, 1, stray.out);
  for (const field of FIELDS) assert.match(stray.out, new RegExp(`FAIL ${field} NO_SOURCE 1 pages .*Transitions/Bare/index\\.html`));
});

test("nothing compared is red, not clean", () => {
  const empty = Object.fromEntries(Array.from({ length: 6100 }, (_, i) => [`tags/${i}.html`, {}]));
  const run = check(empty, { args: ["--only", "modified"] });
  assert.equal(run.status, 1, run.out);
  for (const field of FIELDS) assert.ok(run.out.includes(`FAIL ${field} COMPARED 0 pages with Git < 6000`), run.out);
});

test("a shallow checkout and a walk cut short are red before any page is read", () => {
  const shallow = path.join(tmp, "shallow");
  execFileSync("git", ["clone", "-q", "--depth", "3", `file://${repo}`, shallow]);
  const boundary = check(site(), { in: shallow });
  assert.equal(boundary.status, 1, boundary.out);
  assert.match(boundary.out, /^FAIL HISTORY this checkout is shallow/);
  // A `git` that exits 0 and hands over only the head of its own log.
  const real = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const bin = path.join(tmp, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(
    path.join(bin, "git"),
    `#!/bin/sh\ncase " $* " in *" --topo-order "*) "${real}" "$@" | head -c 20000; exit 0;; esac\nexec "${real}" "$@"\n`,
    { mode: 0o755 },
  );
  const cut = check(site(), { env: { PATH: `${bin}:${process.env.PATH}` } });
  assert.equal(cut.status, 1, cut.out);
  assert.match(cut.out, /^FAIL HISTORY (\d+ of 5000 sources have no commit in a walk of|the walk ends or breaks at)/);
});

test("a release that touches every page in one commit is green, and an authored date beats the commit", () => {
  const all = Array.from({ length: PAGES }, (_, i) =>
    file(i === 21 ? "content/Transitions/Renamed 21.md" : source(i), `---\ntitle: ${i}\n${i === 7 ? "lastmod: 2026-06-07\n" : ""}---\n${i === 8 ? "lastmod: in the text, not a date\n" : ""}`));
  const at = day(DAYS + 1);
  execFileSync("git", ["fast-import", "--quiet"], { cwd: repo, input: commit("release", 1, at, all, ["refs/heads/main^0"]) + "\ndone\n" });
  const honest = site((page) => (page === ONE ? "2026-06-07T00:00:00.000Z" : iso(at)));
  const run = check(honest, { args: ["--commit", "release"] });
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /5000 sources \(1 with a date of their own, 0 with no page\)/);
  assert.match(run.out, /Git's own spread for the pages: 2 days/);
  // The same site read against the commit before it: the day that was honest is wrong there.
  const before = check(honest, { args: ["--commit", "main"] });
  assert.equal(before.status, 1, before.out);
  assert.equal(wrongPages(before, "article:modified_time"), truth.size, before.out);
});

test("two sources that build to one address are red: nobody can say whose date the page prints", () => {
  const twin = file("content/Transitions/Move-9.md", "twin\n");
  execFileSync("git", ["fast-import", "--quiet"], { cwd: repo, input: commit("twins", 1, day(DAYS + 2), [twin], ["refs/heads/main^0"]) + "\ndone\n" });
  const run = check(site(), { args: ["--commit", "twins"] });
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /FAIL AMBIGUOUS Transitions\/Move-9 is built from content\/Transitions\/Move 9\.md and content\/Transitions\/Move-9\.md/);
});

test("the dates are read from the page itself: a second tag is not hidden, a </head> inside a text cuts nothing off", () => {
  const tree = path.join(tmp, "tree");
  fs.mkdirSync(tree);
  const t = "2026-05-26T09:08:07.000Z";
  const tag = (v) => `<meta property="article:modified_time" content="${v}"/>`;
  const ld = (text) => `<script type="application/ld+json">{"@type":"WebPage","name":"${text}","dateModified":"${t}"}</script>`;
  const write = (name, head) => fs.writeFileSync(path.join(tree, name), `<!DOCTYPE html><html><head>${head}</head><body><p>x</p></body></html>`);
  write("plain.html", tag(t) + ld("a"));
  write("twice.html", tag("2020-01-01T00:00:00.000Z") + tag(t) + ld("a"));
  write("quoted.html", tag(t) + ld("the </head> tag"));
  const out = path.join(tmp, "read.json");
  spawnSync("python3", ["scripts/check_publication_dates.py", "--tree", tree, "--repo", repo, "--write-dates", out], { cwd: ROOT });
  const both = { "property=article:modified_time": t, "jsonld[0].dateModified": t };
  assert.deepEqual(JSON.parse(fs.readFileSync(out, "utf8")), {
    "plain.html": both,
    "quoted.html": both,
    "twice.html": { ...both, "property=article:modified_time": `2020-01-01T00:00:00.000Z and ${t}` },
  });
});
