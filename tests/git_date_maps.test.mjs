// Real Git histories exercise the shared driver index. RED controls: missing sibling,
// add-only history, author/committer confusion, oldest-as-latest, repeated cold walks,
// and fabricated unknown dates. Merge resolutions are pinned explicitly: the batched
// map includes them; the native modified reader does not. The frozen transformer's git
// tier READS the batched map for unflagged paths and DEFERS to the native per-file reader
// for explicitly flagged ones; both compatibility directions are pinned below.
// Sparse merge-origin flags identify ONLY the selected modified entry, not any older
// merge in a path's history. D-237 changes the PROGRAMME driver policy: it supplies an
// empty fallback-flag map so the batched merge-resolution date is authoritative. Tests
// below distinguish raw collector flags and legacy explicit-flag compatibility from
// programme main/worker preparation, including real-transformer date assertions.
// This does not assert universal equivalence to libgit2 on arbitrary merged histories.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// source/node_modules is PROMISED by ci-validate.yml (v1.195.9). Under CI an absent module
// fails this file on this line with the install step named; at home it skips every case
// below with the same reason, and the count line at the end says what ran.
// THE MANIFEST IS WHAT THE TRANSFORMER PATH RESOLVES, NOT WHAT THIS FILE IMPORTS (v1.195.12).
// This file requires two packages; lastmod.ts, the util modules, parse.ts and the bundled
// worker resolve additional packages that a grep of tests/ cannot see. Listing only the two let
// a partial install fail INSIDE a case with a raw module error instead of being named here.
// The dev trace baseline is extended here from source imports for the programme worker's
// render path and VFile restoration; workerpool is no longer reached by the native driver.
// Recompute and verify the combined runtime trace with
//   TRACE_OUT=/tmp/t.json node --import tests/artifacts/_promised_deps_trace.mjs tests/git_date_maps.test.mjs
const deps = depsPromised(import.meta.url, {
  ...SOURCE_DEPS,
  modules: [
    "tsx/esm/api", "esbuild", // this file
    "@napi-rs/simple-git", "chalk", "github-slugger", "rfdc", // lastmod.ts, util/path.ts
    "cli-spinner", "pretty-time", // util/log.ts, util/perf.ts
    "remark-parse", "remark-rehype", "to-vfile", "unified", "vfile", // processors/parse.ts
    "source-map-support", "unist-util-visit", // the bundled native worker
    "preact/jsx-runtime", "preact-render-to-string", // worker render imports
  ],
});
const { test, assert, require } = deps;
const opts = {
  parentURL: import.meta.url,
  tsconfig: path.join(ROOT, "source/tsconfig.json"),
};
const { tsImport, api, CreatedModifiedDate } = await deps.setup(async () => {
  const { tsImport } = require("tsx/esm/api");
  const api = await tsImport("../source/quartz/util/publication.ts", opts);
  const { CreatedModifiedDate } = await tsImport(
    "../source/quartz/plugins/transformers/lastmod.ts",
    opts,
  );
  return { tsImport, api, CreatedModifiedDate };
});
const gitBinary = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
const iso = (year) => `${year}-02-03T04:05:06.000Z`;
function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "git-date-maps-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(gitBinary, args, {
      cwd,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  git("init", "-b", "main");
  git("config", "user.name", "Date Fixture");
  git("config", "user.email", "fixture@example.invalid");
  fs.mkdirSync(path.join(cwd, "content"));
  fs.mkdirSync(path.join(cwd, "source"));
  const write = (name, text) =>
    fs.writeFileSync(path.join(cwd, "content", name), text);
  const commit = (name, author, committer = author) => {
    git("add", "--all");
    execFileSync(gitBinary, ["commit", "-qm", name], {
      cwd,
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: iso(author),
        GIT_COMMITTER_DATE: iso(committer),
      },
    });
  };
  return { cwd, git, write, commit };
}
function mergedFixture(t) {
  const f = fixture(t);
  f.write("Note.md", "base\n");
  f.write("Other.md", "untouched\n");
  f.commit("base", 2020);
  f.git("checkout", "-b", "side");
  f.write("Note.md", "side\n");
  f.commit("side", 2021);
  f.git("checkout", "main");
  f.write("Note.md", "main\n");
  f.commit("main", 2022);
  assert.throws(() => f.git("merge", "--no-ff", "side"));
  f.write("Note.md", "resolved\n");
  f.commit("resolve", 2023);
  return f;
}

async function maps(cwd) {
  assert.equal(
    typeof api.gitDateMaps,
    "function",
    "the shared collector must expose both maps",
  );
  return api.gitDateMaps(cwd);
}

test("latest modifications include M-only commits and use committer dates without changing publication", async (t) => {
  const f = fixture(t);
  const name = " spaced\tname.md";
  f.write(name, "original\n");
  f.commit("add", 2020, 2021);
  f.write(name, "edited\n");
  f.commit("edit with older author date", 2019, 2023);
  f.write("untracked.md", "unknown\n");
  const result = await maps(f.cwd);
  assert.deepEqual(result.published, { [`content/${name}`]: iso(2020) });
  assert.deepEqual(result.modified, { [`content/${name}`]: iso(2023) });
  // Even a clock-skewed descendant is the last commit, not the maximum timestamp.
  f.write(name, "edited again\n");
  f.commit("backdated committer", 2018, 2022);
  const next = await maps(f.cwd);
  assert.equal(next.modified[`content/${name}`], iso(2022));
  assert.equal(next.published[`content/${name}`], iso(2020));
  // D-195 / D-208: the git tier now READS the batched sibling. An UNFLAGGED path with a
  // batched value present takes that value; the 1999 sentinel is read, not ignored. Until
  // v1.195.8 this assertion expected iso(2022), the native value, as a tripwire for exactly
  // this migration; the migration is the explicit act it was waiting for.
  const unflagged = {
    cwd: path.join(f.cwd, "source"),
    data: { filePath: `../content/${name}` },
  };
  await CreatedModifiedDate().markdownPlugins({
    gitPublicationDates: next.published,
    gitModifiedDates: { [`content/${name}`]: iso(1999) },
  })[0]()({}, unflagged);
  assert.equal(
    unflagged.data.dates.modified.toISOString(),
    iso(1999),
    "an unflagged path with a batched value present takes the batched value",
  );
  // The reverse tripwire, the direction that still matters: the SAME path flagged as a
  // merge-origin entry must NOT take the batched value. It defers to the native reader.
  const flagged = {
    cwd: path.join(f.cwd, "source"),
    data: { filePath: `../content/${name}` },
  };
  await CreatedModifiedDate().markdownPlugins({
    gitPublicationDates: next.published,
    gitModifiedDates: { [`content/${name}`]: iso(1999) },
    gitModifiedDatesFromMerge: { [`content/${name}`]: true },
  })[0]()({}, flagged);
  assert.equal(
    flagged.data.dates.modified.toISOString(),
    iso(2022),
    "a merge-flagged path must never take the batched value; it defers to the native reader",
  );
});

test("rename/copy publication lineage stays oldest while modifications retain each current path's last commit", async (t) => {
  const f = fixture(t);
  const body = Array.from(
    { length: 50 },
    (_, i) => `original line ${i}\n`,
  ).join("");
  f.write("Old.md", body);
  f.commit("add", 2020, 2021);
  f.git("mv", "content/Old.md", "content/Renamed.md");
  f.commit("rename", 2022);
  f.write("Copied.md", body);
  f.commit("copy unchanged source", 2023);
  f.write("Renamed.md", body + "later edit\n");
  f.commit("modify only", 2024);
  const result = await maps(f.cwd);
  assert.deepEqual(result.published, {
    "content/Renamed.md": iso(2020),
    "content/Copied.md": iso(2020),
  });
  assert.deepEqual(result.modified, {
    "content/Renamed.md": iso(2024),
    "content/Copied.md": iso(2023),
  });
});

test("merge does not restamp unchanged files but records a resolution that changes both parents", async (t) => {
  const f = mergedFixture(t);
  const result = await maps(f.cwd);
  assert.equal(result.modified["content/Note.md"], iso(2023));
  assert.equal(result.modified["content/Other.md"], iso(2020));
  assert.equal(result.published["content/Note.md"], iso(2020));
  assert.deepEqual(result.modifiedFromMerge, { "content/Note.md": true });
  f.write("Note.md", "later non-merge edit\n");
  f.commit("edit after resolution", 2024);
  const later = await maps(f.cwd);
  assert.equal(later.modified["content/Note.md"], iso(2024));
  assert.equal(later.published["content/Note.md"], iso(2020));
  assert.deepEqual(
    later.modifiedFromMerge,
    {},
    "an older merge must not flag a newer non-merge date",
  );
});

test("concurrent driver and legacy getters share exactly one history walk and one copy-detection batch", async (t) => {
  const f = fixture(t);
  f.write("Note.md", "note\n");
  f.commit("add", 2020);
  const bin = path.join(f.cwd, "bin"),
    trace = path.join(f.cwd, "calls.jsonl");
  fs.mkdirSync(bin);
  const wrapper = `#!${process.execPath}\nimport fs from 'node:fs';import {spawnSync} from 'node:child_process';\nconst args=process.argv.slice(2);fs.appendFileSync(${JSON.stringify(trace)},JSON.stringify(args)+'\\n');const r=spawnSync(${JSON.stringify(gitBinary)},args,{stdio:'inherit'});process.exit(r.status??1);\n`;
  fs.writeFileSync(path.join(bin, "package.json"), '{"type":"module"}');
  fs.writeFileSync(path.join(bin, "git"), wrapper, { mode: 0o755 });
  const oldPath = process.env.PATH;
  process.env.PATH = bin + path.delimiter + oldPath;
  try {
    assert.equal(
      typeof api.gitModifiedDates,
      "function",
      "sibling getter must share the cache",
    );
    assert.equal(
      typeof api.gitModifiedDatesFromMerge,
      "function",
      "merge-origin getter must share the cache",
    );
    const [both, published, modified, modifiedFromMerge] = await Promise.all([
      maps(f.cwd),
      api.gitPublicationDates(f.cwd),
      api.gitModifiedDates(f.cwd),
      api.gitModifiedDatesFromMerge(f.cwd),
    ]);
    assert.strictEqual(published, both.published);
    assert.strictEqual(modified, both.modified);
    assert.strictEqual(modifiedFromMerge, both.modifiedFromMerge);
    const calls = fs
      .readFileSync(trace, "utf8")
      .trim()
      .split("\n")
      .map(JSON.parse);
    assert.equal(
      calls.filter((args) => args.includes("log")).length,
      1,
      "one graph walk across all getters",
    );
    assert.equal(
      calls.filter((args) => args.includes("diff-tree")).length,
      1,
      "one batched rename/copy pass",
    );
  } finally {
    process.env.PATH = oldPath;
  }
});

test("shallow, unavailable and unborn history supplies neither date map", async (t) => {
  const f = fixture(t);
  assert.deepEqual(await maps(f.cwd), {
    published: {},
    modified: {},
    modifiedFromMerge: {},
  });
  f.write("Note.md", "note\n");
  f.commit("base", 2020);
  f.write("Note.md", "edited\n");
  f.commit("later", 2021);
  const shallow = path.join(f.cwd, "shallow");
  f.git("clone", "--depth=1", `file://${f.cwd}`, shallow);
  assert.deepEqual(await maps(shallow), {
    published: {},
    modified: {},
    modifiedFromMerge: {},
  });
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "no-git-dates-"));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  assert.deepEqual(await maps(outside), {
    published: {},
    modified: {},
    modifiedFromMerge: {},
  });
});

test("programme main-thread preparation makes merge-resolution dates authoritative", async (t) => {
  const f = mergedFixture(t);
  const { parseMarkdown } = await tsImport(
    "../source/quartz/processors/parse.ts",
    opts,
  );
  const observer = {
    name: "CreatedModifiedDate",
    markdownPlugins: (ctx) => [
      () => (_tree, file) => {
        file.data.seen = {
          published: ctx.gitPublicationDates,
          modified: ctx.gitModifiedDates,
          modifiedFromMerge: ctx.gitModifiedDatesFromMerge,
        };
      },
    ],
  };
  const ctx = {
    buildId: "date-fixture",
    allSlugs: [],
    argv: {
      directory: path.join(f.cwd, "content"),
      concurrency: 1,
      verbose: false,
    },
    cfg: { plugins: { transformers: [observer] } },
  };
  const result = await parseMarkdown(ctx, [
    path.join(f.cwd, "content/Note.md"),
  ]);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0][1].data.seen, {
    published: { "content/Note.md": iso(2020), "content/Other.md": iso(2020) },
    modified: { "content/Note.md": iso(2023), "content/Other.md": iso(2020) },
    modifiedFromMerge: {},
  });
  let checkedDates = 0;
  for (const [name, expectedDate] of [
    ["Note.md", iso(2023)],
    ["Other.md", iso(2020)],
  ]) {
    const file = {
      cwd: path.join(f.cwd, "source"),
      data: { filePath: `../content/${name}` },
    };
    await CreatedModifiedDate().markdownPlugins(ctx)[0]()({}, file);
    assert.equal(
      file.data.dates.modified.toISOString(),
      expectedDate,
      `the real transformer consumes the programme policy for ${name}`,
    );
    checkedDates += 1;
  }
  assert.equal(checkedDates, 2);
  console.log(
    "Main date policy coverage: 2/2 dates, 1 merge-resolution date, 1 unchanged page",
  );
});

async function bundledDateDriver(t) {
  // Replace only site configuration, so the real worker, processor and file parser run.
  // The observer reads the same BuildCtx seam that production plugins receive.
  const temp = fs.mkdtempSync(path.join(ROOT, "source/.date-worker-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  await require("esbuild").build({
    entryPoints: {
      "transpiled-worker": path.join(ROOT, "source/quartz/worker.ts"),
      parse: path.join(ROOT, "source/quartz/processors/parse.ts"),
    },
    outdir: temp,
    outExtension: { ".js": ".mjs" },
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    jsx: "automatic",
    jsxImportSource: "preact",
    plugins: [
      {
        name: "fixture-config",
        setup(build) {
          build.onResolve({ filter: /quartz\.config$/ }, () => ({
            path: "fixture-config",
            namespace: "fixture",
          }));
          build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: `import {threadId} from 'node:worker_threads'; export default {plugins:{transformers:[{name:'CreatedModifiedDate',markdownPlugins:ctx=>[()=> (_tree,file)=>{file.data.seen={published:ctx.gitPublicationDates,modified:ctx.gitModifiedDates,modifiedFromMerge:ctx.gitModifiedDatesFromMerge};file.data.observerThreadId=threadId}]}]}}`,
          }));
          // The programme entry also hosts emit workers, so bundling it reaches Body's
          // client imports. Match the parse bundle's empty-text resource semantics.
          build.onLoad({ filter: /\.scss$|\.inline\.(?:ts|js)$/ }, () => ({
            contents: "",
            loader: "text",
          }));
        },
      },
    ],
  });
  return {
    ...(await import(path.join(temp, "transpiled-worker.mjs"))),
    ...(await import(path.join(temp, "parse.mjs"))),
  };
}

test("real worker forwards the seventh merge-origin map and accepts old four/five/six argument calls", async (t) => {
  const f = fixture(t);
  f.write("Note.md", "# Note\n");
  const { parseFiles } = await bundledDateDriver(t);
  const argv = { directory: path.join(f.cwd, "content"), verbose: false };
  const paths = [path.join(f.cwd, "content/Note.md")];
  const published = { "content/Note.md": iso(2020) },
    modified = { "content/Note.md": iso(2021) };
  const result = await parseFiles(
    "fixture",
    argv,
    paths,
    [],
    published,
    modified,
  );
  assert.deepEqual(result[0][1].data.seen, {
    published,
    modified,
    modifiedFromMerge: undefined,
  });
  const legacy = await parseFiles("fixture", argv, paths, [], published);
  assert.deepEqual(legacy[0][1].data.seen, {
    published,
    modified: undefined,
    modifiedFromMerge: undefined,
  });
  const fourArguments = await parseFiles("fixture", argv, paths, []);
  assert.deepEqual(fourArguments[0][1].data.seen, {
    published: undefined,
    modified: undefined,
    modifiedFromMerge: undefined,
  });
  const modifiedFromMerge = { "content/Note.md": true };
  const flagged = await parseFiles(
    "fixture",
    argv,
    paths,
    [],
    published,
    modified,
    modifiedFromMerge,
  );
  assert.deepEqual(flagged[0][1].data.seen, {
    published,
    modified,
    modifiedFromMerge,
  });
});

test("native parse workers receive the authoritative programme date policy for every parsed page", async (t) => {
  const f = mergedFixture(t);
  const { parseMarkdown } = await bundledDateDriver(t);
  const ctx = {
    buildId: "native-date-fixture",
    allSlugs: [],
    argv: {
      directory: path.join(f.cwd, "content"),
      concurrency: 2,
      verbose: true,
    },
    cfg: { plugins: { transformers: [{ name: "CreatedModifiedDate" }] } },
  };
  const expected = {
    published: { "content/Note.md": iso(2020), "content/Other.md": iso(2020) },
    modified: { "content/Note.md": iso(2023), "content/Other.md": iso(2020) },
    modifiedFromMerge: {},
  };
  const files = ["Note.md", "Other.md"].map((name) =>
    path.join(f.cwd, "content", name),
  );
  const result = await parseMarkdown(ctx, files);
  assert.deepEqual(
    result.map(([, file]) => file.data.filePath),
    files,
    "both distinct tasks must return in input order",
  );
  assert.deepEqual(
    {
      published: ctx.gitPublicationDates,
      modified: ctx.gitModifiedDates,
      modifiedFromMerge: ctx.gitModifiedDatesFromMerge,
    },
    expected,
    "the host must prepare all three maps before dispatch",
  );
  const threads = new Set();
  let checkedDates = 0;
  for (const [, file] of result) {
    assert.deepEqual(
      file.data.seen,
      expected,
      `all three maps on ${file.data.filePath}`,
    );
    assert.ok(
      file.data.observerThreadId > 0,
      "the observer must run in a native worker",
    );
    threads.add(file.data.observerThreadId);
    const name = path.basename(file.data.filePath);
    const transformed = {
      cwd: path.join(f.cwd, "source"),
      data: { filePath: `../content/${name}` },
    };
    const received = file.data.seen;
    await CreatedModifiedDate().markdownPlugins({
      gitPublicationDates: received.published,
      gitModifiedDates: received.modified,
      gitModifiedDatesFromMerge: received.modifiedFromMerge,
    })[0]()({}, transformed);
    assert.equal(
      transformed.data.dates.modified.toISOString(),
      name === "Note.md" ? iso(2023) : iso(2020),
      `the real transformer consumes the worker-received policy for ${name}`,
    );
    checkedDates += 1;
  }
  assert.equal(
    threads.size,
    2,
    "both worker initializations must receive the maps",
  );
  assert.equal(checkedDates, 2);
  console.log(
    "Date transport coverage: 3 host maps, 2/2 worker pages, 2/2 worker threads, 2/2 dates, 1 merge-resolution date, 1 unchanged page, 0 fallback flags by programme policy",
  );
});

// SITEMAP1 (v1.398.0): a page's modified date is when its CONTENT changed. `X.md` and `X/<Role>.md`
// are generated from `X.json`, so they take that JSON's last commit: a source edit the generator has
// not re-rendered moves them, and a regeneration (a template change) does not. Every other page keeps
// its own history. Publication is untouched. The transformer's `changed` (what the sitemap prints)
// reads only that batched value: never the native reader, the filesystem or a future clock.
// Mutants, each red here on v1.398.0: pageSource returns the page itself; the role rule drops its
// exact-case set; the walk's JSON pathspec is removed (the collector throws, both maps go empty);
// the scope leaves the cache key; `changed ||= batched` removed; the future guard removed;
// `created ||= published` removed (created falls back to the file's birth time).
// NON-KILL, by design: counting JSON additions as publication commits changes only the copy pass's
// cost, never its dates (an added JSON has no Markdown record), so no assertion here can see it.
test("SITEMAP1: generated pages take their source JSON's last commit; others keep their own", async (t) => {
  const f = fixture(t);
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(f.cwd, name)), { recursive: true });
    fs.writeFileSync(path.join(f.cwd, name), text);
  };
  put("content/Pos.json", '{"v":1}\n');
  put("content/Pos.md", "hub\n");
  put("content/Pos/Top.md", "top\n");
  put("content/Pos/top.md", "a lower-case survivor the generator does not write\n");
  put("content/terms.md", "terms\n");
  put("docs/Guide.json", '{"v":1}\n');
  put("docs/Guide.md", "outside the content directory\n");
  f.commit("add", 2020);
  put("content/Pos.json", '{"v":2}\n');
  put("docs/Guide.json", '{"v":2}\n');
  f.commit("a source edit, not re-rendered yet", 2021);
  put("content/Pos.md", "hub, new template\n");
  put("content/Pos/Top.md", "top, new template\n");
  put("content/Pos/top.md", "survivor edited\n");
  f.commit("regenerate: a template change", 2022);
  put("content/terms.md", "terms edited\n");
  f.commit("hand edit", 2023);

  const scoped = await api.gitDateMaps(path.join(f.cwd, "content"));
  const whole = await maps(f.cwd);
  const expected = {
    "content/Pos.md": iso(2021),
    "content/Pos/Top.md": iso(2021),
    "content/Pos/top.md": iso(2022),
    "content/terms.md": iso(2023),
  };
  assert.deepEqual(scoped.modified, { ...expected, "docs/Guide.md": iso(2020) },
    "under the content directory a page takes its source's date; outside it, its own");
  assert.deepEqual(whole.modified, { ...expected, "docs/Guide.md": iso(2021) },
    "scoped to the whole repository, every page with a sibling JSON maps (the scope is in the cache key)");
  for (const m of [scoped, whole]) {
    assert.deepEqual(m.published, {
      "content/Pos.md": iso(2020),
      "content/Pos/Top.md": iso(2020),
      "content/Pos/top.md": iso(2020),
      "content/terms.md": iso(2020),
      "docs/Guide.md": iso(2020),
    }, "publication stays each page's own first appearance");
  }

  // Never backwards: unrelated history (a side branch, a merge, other pages) moves no date.
  f.git("checkout", "-q", "-b", "side");
  put("content/Other.md", "other\n");
  f.commit("side work", 2024);
  f.git("checkout", "-q", "main");
  put("content/Another.md", "another\n");
  f.commit("main work", 2024);
  f.git("merge", "-q", "--no-ff", "-m", "merge side", "side");
  put("content/Future.md", "a commit clock ahead of the build\n");
  f.commit("clock ahead", 2099);
  const later = await api.gitDateMaps(path.join(f.cwd, "content"));
  for (const [page, date] of Object.entries(expected)) {
    assert.equal(later.modified[page], date, `${page} moved without a change to its source`);
  }

  // The transformer: `changed` is the batched content date or nothing.
  const transform = async (name) => {
    const file = { cwd: path.join(f.cwd, "source"), data: { filePath: `../content/${name}` } };
    await CreatedModifiedDate().markdownPlugins({
      gitPublicationDates: later.published,
      gitModifiedDates: later.modified,
      gitModifiedDatesFromMerge: {},
    })[0]()({}, file);
    return file.data.dates;
  };
  const top = await transform("Pos/Top.md");
  assert.equal(top.changed?.toISOString(), iso(2021), "a role page's sitemap date is its hub JSON's last commit");
  assert.equal(top.modified.toISOString(), iso(2021), "and its modified date (JSON-LD, the visible line) agrees");
  assert.equal(top.created.toISOString(), iso(2020), "created is the page's publication, not the checkout's birth time (tag listings)");
  assert.equal((await transform("terms.md")).changed?.toISOString(), iso(2023));
  assert.equal((await transform("Future.md")).changed, undefined, "a commit dated after the build is not a date");
  put("content/Untracked.md", "not committed\n");
  const untracked = await transform("Untracked.md");
  assert.equal(untracked.changed, undefined, "an unknown history prints no date, not the file's mtime");
  assert.ok(untracked.modified instanceof Date, "modified keeps its filesystem fallback (unchanged contract)");
  console.log(
    "SITEMAP1 coverage: 5 pages x 2 scopes, 3 source-mapped, 2 own, 1 out of scope, 4 unmoved by later history, 6 transformer cases",
  );
});
