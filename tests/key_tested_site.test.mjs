// scripts/key_tested_site.mjs starts two site builds, and every site build writes the SAME files: source/quartz/.quartz-cache/transpiled-build.mjs
// and its chunks (source/quartz/cli/build.js), which it then imports. Started together, one read a chunk the other had half written ("chunk-….mjs
// does not provide an export named PerfTimer", once on a pull request, all 103 tests before it green). Here the real script runs over a stand-in
// for the builder that is red when a second build comes while one is under way: the overlap is seen every time, not once in many runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STAND_IN = `import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
const out = process.argv[process.argv.indexOf("-o") + 1], busy = "quartz/busy", url = process.env.SUPABASE_URL;
if (existsSync(busy)) { console.error("a second build came while one was under way"); process.exit(3); }
writeFileSync(busy, ""); await new Promise((r) => setTimeout(r, 400));
mkdirSync(out, { recursive: true });
writeFileSync(out + "/postscript.js", 'window.__NEURAL_BUILD = "1.0.0";' + (url ? 'window.__SUPABASE_URL = "' + url + '";window.K = "' + process.env.SUPABASE_ANON_KEY + '";' : ""));
appendFileSync("quartz/builds", (url ? "keyed" : "keyless") + "\\n"); rmSync(busy);
`;

test("the two fixture builds never run at the same time, and the site gets the key", () => {
  const root = mkdtempSync(join(tmpdir(), "key-tested-site-test-"));
  try {
    for (const d of ["scripts", "source/quartz", "site"]) mkdirSync(join(root, d), { recursive: true });
    cpSync(join(ROOT, "scripts/key_tested_site.mjs"), join(root, "scripts/key_tested_site.mjs"));
    writeFileSync(join(root, "source/quartz/bootstrap-cli.mjs"), STAND_IN);
    writeFileSync(join(root, "site/postscript.js"), 'window.__NEURAL_BUILD = "1.2.3";');
    const r = spawnSync(process.execPath, ["scripts/key_tested_site.mjs", "site"], { cwd: root, encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(readFileSync(join(root, "source/quartz/builds"), "utf8").trim().split("\n"), ["keyless", "keyed"], "both builds ran, one after the other");
    assert.match(readFileSync(join(root, "site/postscript.js"), "utf8"), /__NEURAL_BUILD = "1\.2\.3";window\.__SUPABASE_URL = "https:\/\/auth-owner-fixture\.supabase\.invalid"/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
