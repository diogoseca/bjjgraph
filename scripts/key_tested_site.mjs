#!/usr/bin/env node
/**
 * KEY AN ALREADY BUILT SITE, as a deploy is keyed (v1.418.1).
 *
 * A deploy is built with SUPABASE_URL and SUPABASE_ANON_KEY; a pull request's build is not, and must not be: it holds no secret.
 * So what the app does only on a site with accounts was first run by the deploy's own `@curated` gate. v1.418.0 went green on its
 * pull request and red there: a guest's Save on a received class meets the list door where there are accounts, and one curated
 * journey still expected the class to be kept.
 *
 * The key lives in ONE emitted file, `postscript.js` (`window.__SUPABASE_URL = …`, componentResources.ts), so the site need not be
 * built again. The REAL emitter writes that file here from a one-file corpus, twice: without a key, which must be byte for byte
 * what the site already carries (else this would test a script the site does not have, and it fails; only the version stamp, which
 * moves with package.json, is taken from the site), and with the address of
 * e2e/fixtures/neural-auth-sdk.ts, a `.invalid` host that resolves nowhere. The journeys abort every request off their origin.
 *
 * Run: node scripts/key_tested_site.mjs <site>      it REPLACES <site>/postscript.js: give it a copy, unless the site is thrown away.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const URL_ = "https://auth-owner-fixture.supabase.invalid", KEY = "synthetic-public-key";
const fail = (m) => { console.error(`[key-tested-site] FAIL: ${m}`); process.exitCode = 1; };

const target = process.argv[2] && join(resolve(process.argv[2]), "postscript.js");
if (!target || !existsSync(target)) { fail("give the built site's folder, the one that holds postscript.js"); process.exit(); }

const work = mkdtempSync(join(tmpdir(), "key-tested-site-"));
/** the emitter's postscript.js under these two values; "" is what a build without the variables reads (quartz.config.ts) */
const emitted = (name, url, key) => new Promise((done, bad) => {
  const corpus = join(work, name, "content"), out = join(work, name, "public");
  mkdirSync(corpus, { recursive: true });
  writeFileSync(join(corpus, "index.md"), "---\ntitle: Keyed site fixture\n---\n\nThe scripts do not read the content.\n");
  const p = spawn(process.execPath, ["quartz/bootstrap-cli.mjs", "build", "-d", corpus, "-o", out], { cwd: join(ROOT, "source"), env: { ...process.env, SUPABASE_URL: url, SUPABASE_ANON_KEY: key } });
  let said = ""; p.stdout.on("data", (d) => (said += d)); p.stderr.on("data", (d) => (said += d));
  p.on("error", bad); p.on("close", (code) => (code === 0 ? done(readFileSync(join(out, "postscript.js"), "utf8")) : bad(new Error(`the ${name} fixture build ended with ${code}\n${said.slice(-1500)}`))));
});
const STAMP = /window\.__NEURAL_BUILD\s*=\s*"[^"]*"/;
const writes = (js) => (js.match(/window\.__SUPABASE_URL\s*=[^=]/g) || []).length;

try {
  const site = readFileSync(target, "utf8"), stamp = (site.match(STAMP) || [])[0];
  if (!stamp) throw new Error(`${target} carries no version stamp`);
  // ONE AFTER THE OTHER, NEVER AT ONCE (v1.425.1). Each has a corpus and an output of its own, but every site build writes its own code first,
  // to the SAME files (source/quartz/.quartz-cache/transpiled-build.mjs and the chunks beside it, quartz/cli/build.js), and then imports them.
  // Started together, one read a chunk the other had half written: "chunk-….mjs does not provide an export named PerfTimer".
  // Held by tests/key_tested_site.test.mjs, whose stand-in for the builder is red as soon as two overlap.
  const plain = (await emitted("keyless", "", "")).replace(STAMP, () => stamp);
  const keyed = (await emitted("keyed", URL_, KEY)).replace(STAMP, () => stamp);
  if (site !== plain) fail(`${target} (${site.length} characters, ${writes(site)} writes of the key) is not what the emitter writes without one (${plain.length}): it is keyed already, or built from other sources`);
  else if (writes(plain) !== 0 || writes(keyed) !== 1 || !keyed.includes(URL_) || !keyed.includes(KEY)) fail(`the emitter wrote the key ${writes(plain)} times without one and ${writes(keyed)} times with one; expected 0 and 1`);
  else {
    rmSync(target); // a new file, never the old one written over: a copy made of hard links shares its bytes with the original
    writeFileSync(target, keyed);
    console.log(`[key-tested-site] OK: ${target} now carries the fixture's address, as a deploy carries its own (${plain.length} to ${keyed.length} characters)`);
  }
} catch (e) { fail(e.message); } finally { rmSync(work, { recursive: true, force: true }); }
