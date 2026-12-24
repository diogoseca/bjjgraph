// Executes the real emitter, checker and Head; malformed/missing assets must go red.
// The site's icons and share pictures too (v1.420.0): what the checked pages name must be there, at its size.
// Workflow fixtures also prove that losing one deploy step or its configuration is red.
// Not covered: live HTTPS headers/redirects, Play signing, device verification, offline
// launch or a service worker. Phase 1 deliberately makes none of those claims.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const deps = depsPromised(import.meta.url, {
  ...SOURCE_DEPS,
  modules: ["tsx/esm/api", "preact-render-to-string", "preact", "github-slugger", "js-yaml"],
});
const { test, assert, require } = deps;
const { makeHead, render, yaml } = await deps.setup(async () => {
  const { tsImport } = require("tsx/esm/api");
  const { default: makeHead } = await tsImport("../source/quartz/components/Head.tsx", {
    parentURL: import.meta.url,
    tsconfig: path.join(ROOT, "source/tsconfig.json"),
  });
  return { makeHead, render: require("preact-render-to-string").render, yaml: require("js-yaml") };
});
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "pwa/manifest.json")));
const certA = Array(32).fill("AB").join(":");
const certB = Array(32).fill("CD").join(":");
const configured = { TWA_PACKAGE_ID: "org.example.fixture", TWA_SHA256_CERT_FINGERPRINTS: `${certA.toLowerCase()},${certB}\n${certA}` };

function run(script, output, env = {}, release = false) {
  return spawnSync("python3", [path.join(ROOT, "scripts", script), "--output", output, ...(release ? ["--release"] : [])], {
    cwd: ROOT,
    env: { ...process.env, TWA_PACKAGE_ID: "", TWA_SHA256_CERT_FINGERPRINTS: "", ...env },
    encoding: "utf8",
  });
}
function good(result) {
  assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout);
}
function bad(result, pattern) {
  assert.equal(result.status, 1, result.stderr || result.stdout);
  assert.match(result.stderr, pattern);
}
function head(slug) {
  return render(makeHead()({
    cfg: { locale: "en-US", baseUrl: "bjjgraph.org", theme: { cdnCaching: false } },
    fileData: { slug, frontmatter: { title: "Fixture" }, schemas: [{ "@type": "WebPage", name: "Fixture" }] },
    externalResources: { css: [], js: [] },
  }));
}
const CATEGORIES = ["Learning", "Positions", "Principles", "Submissions", "Systems", "Transitions"];
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pwa-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // [file, the slug the engine gives its head]: a category's front page is two files, and both carry the slug of
  // content/<category>.md. Given "<category>/index" here, a head that missed all twelve was green, and red on the real build.
  const pages = ["index", "Positions/Mount/Top", "404", ...CATEGORIES.flatMap((c) => [c, `${c}/Fixture`])].map((p) => [p, p]);
  for (const [name, slug] of [...pages, ...CATEGORIES.map((c) => [`${c}/index`, c])]) {
    const file = path.join(dir, `${name}.html`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, head(slug));
  }
  fs.copyFileSync(path.join(ROOT, "source/quartz/static/_headers"), path.join(dir, "_headers"));
  // the engine copies source/quartz/static to /static as it is
  for (const file of fs.readdirSync(path.join(ROOT, "source/quartz/static")).filter((f) => /^(icon|og)/.test(f)))
    fs.cpSync(path.join(ROOT, "source/quartz/static", file), path.join(dir, "static", file), { recursive: true });
  return dir;
}

test("real Head resolves install metadata from root, category, deep, trailing slash and arbitrary 404 URLs", () => {
  for (const [slug, route] of [
    ["index", "/"], ["Positions/index", "/Positions/"],
    ["Positions/Mount/Top", "/Positions/Mount/Top"],
    ["Positions/Mount/index", "/Positions/Mount/"],
    ["404", "/missing/deep/path"], ["404", "/missing/deep/path/"],
  ]) {
    const html = head(slug);
    for (const [rel, expected] of [["manifest", "/manifest.webmanifest"], ["apple-touch-icon", "/apple-touch-icon.png"]]) {
      const links = [...html.matchAll(new RegExp(`<link rel="${rel}"[^>]*href="([^"]+)"`, "g"))];
      assert.equal(links.length, 1, `${slug} ${rel}`);
      assert.equal(new URL(links[0][1], `https://bjjgraph.org${route}`).href, `https://bjjgraph.org${expected}`, `${slug} ${route}`);
    }
    assert.equal((html.match(/name="theme-color"/g) || []).length, 1);
    assert.ok(html.includes(`name="theme-color" content="${manifest.theme_color}"`));
  }
});

test("default emission is deterministic, preserves other well-known files and cannot pass release", (t) => {
  const dir = fixture(t);
  fs.mkdirSync(path.join(dir, ".well-known"));
  fs.writeFileSync(path.join(dir, ".well-known/api-catalog"), "keep me");
  const emitted = run("regenerate_pwa.py", dir);
  good(emitted);
  assert.match(emitted.stdout, /PLACEHOLDER/);
  good(run("check_pwa.py", dir));
  assert.equal(fs.readFileSync(path.join(dir, ".well-known/api-catalog"), "utf8"), "keep me");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "manifest.webmanifest"))), manifest);
  const links = JSON.parse(fs.readFileSync(path.join(dir, ".well-known/assetlinks.json")));
  assert.equal(links.length, 1);
  assert.deepEqual(links[0].relation, ["delegate_permission/common.handle_all_urls"]);
  assert.equal(links[0].target.namespace, "android_app");
  assert.equal(links[0].target.package_name, "org.example.bjjgraph");
  assert.deepEqual(links[0].target.sha256_cert_fingerprints, [Array(32).fill("00").join(":")]);
  const before = fs.readFileSync(path.join(dir, ".well-known/assetlinks.json"));
  good(run("regenerate_pwa.py", dir));
  assert.deepEqual(fs.readFileSync(path.join(dir, ".well-known/assetlinks.json")), before);
  bad(run("check_pwa.py", dir, {}, true), /Release requires/);
  bad(run("regenerate_pwa.py", dir, {}, true), /Release requires/);
  assert.deepEqual(fs.readFileSync(path.join(dir, ".well-known/assetlinks.json")), before);
});

test("configured identities support rotation, normalize fingerprints and reject partial or malformed input before writing", (t) => {
  const dir = fixture(t);
  good(run("regenerate_pwa.py", dir, configured, true));
  good(run("check_pwa.py", dir, configured, true));
  const target = JSON.parse(fs.readFileSync(path.join(dir, ".well-known/assetlinks.json")))[0].target;
  assert.equal(target.package_name, configured.TWA_PACKAGE_ID);
  assert.deepEqual(target.sha256_cert_fingerprints, [certA, certB]);
  const before = fs.readFileSync(path.join(dir, ".well-known/assetlinks.json"));
  for (const [env, error] of [
    [{ TWA_PACKAGE_ID: "org.example.fixture" }, /BOTH/],
    [{ TWA_SHA256_CERT_FINGERPRINTS: certA }, /BOTH/],
    [{ ...configured, TWA_PACKAGE_ID: "../../bad" }, /application ID/],
    [{ ...configured, TWA_SHA256_CERT_FINGERPRINTS: "AB:CD" }, /32-byte/],
    [{ ...configured, TWA_SHA256_CERT_FINGERPRINTS: `${certA},` }, /32-byte/],
    [{ ...configured, TWA_SHA256_CERT_FINGERPRINTS: Array(32).fill("00").join(":") }, /example package or zero/],
    [{ ...configured, TWA_PACKAGE_ID: "org.example.bjjgraph" }, /example package or zero/],
  ]) {
    bad(run("regenerate_pwa.py", dir, env), error);
    assert.deepEqual(fs.readFileSync(path.join(dir, ".well-known/assetlinks.json")), before);
  }
  bad(run("check_pwa.py", dir, { ...configured, TWA_PACKAGE_ID: "org.example.wrong" }, true), /does not match/);
});

test("checker rejects absent assets, broken deep links, stale icons, bad DAL and comma-joined headers", (t) => {
  const dir = fixture(t);
  good(run("regenerate_pwa.py", dir));
  for (const relative of ["manifest.webmanifest", ".well-known/assetlinks.json", ...manifest.icons.map(i => i.src.slice(1)), "Positions/Mount/Top.html", "_headers"]) {
    const file = path.join(dir, relative);
    const original = fs.readFileSync(file);
    fs.rmSync(file);
    bad(run("check_pwa.py", dir), /No such file/);
    fs.writeFileSync(file, original);
  }
  for (const [relative, mutate, error] of [
    ["Positions/Mount/Top.html", s => s.replace('rel="manifest"', 'rel="broken"'), /manifest link/],
    ["404.html", s => s.replace('href="/manifest.webmanifest"', 'href="manifest.webmanifest"'), /manifest link/],
    ["index.html", s => s.replace('name="theme-color"', 'name="broken"'), /theme-color/],
    ["manifest.webmanifest", s => s.replace('"standalone"', '"browser"'), /differs/],
    [".well-known/assetlinks.json", s => s.replace('org.example.bjjgraph', 'org.example.wrong'), /does not match/],
    ["_headers", s => s + '\n/*\n  Cache-Control: public, max-age=300\n', /overlapping/],
    ["_headers", s => s.replace('application/manifest+json', 'text/plain'), /Content-Type/],
  ]) {
    const file = path.join(dir, relative);
    const original = fs.readFileSync(file, "utf8");
    const changed = mutate(original);
    assert.notEqual(changed, original, relative);
    fs.writeFileSync(file, changed);
    bad(run("check_pwa.py", dir), error);
    fs.writeFileSync(file, original);
  }
  const file = path.join(dir, "static/pwa/icon-maskable-512.png");
  fs.copyFileSync(path.join(dir, "static/pwa/icon-512.png"), file);
  bad(run("check_pwa.py", dir), /Stale or altered/);
});

// The four claims of the site's pictures, each with the change that breaks it. The checker is the one both deploys run on
// the built site, so a red here is a deploy that stops.
test("every address answers with the size its page declares; each category carries its own picture, and a missing one is red", (t) => {
  const dir = fixture(t);
  good(run("regenerate_pwa.py", dir));
  assert.match(run("check_pwa.py", dir).stdout, /14 pictures on pages of 6 categories/);
  const swap = (relative, from) => fs.copyFileSync(path.join(dir, from), path.join(dir, relative));
  const icon = (n) => new RegExp(`static/icon${n}\\.png holds .* the page says`);
  for (const [relative, mutate, error] of [
    ...CATEGORIES.map((c) => [`static/og/${c.toLowerCase()}.jpg`, (f) => fs.rmSync(f), new RegExp(`${c}/index\\.html: names a picture the build does not hold.*og/${c.toLowerCase()}`)]),
    ["static/og/positions.jpg", () => swap("static/og/positions.jpg", "static/icon.png"), /og\/positions\.jpg holds 256x256, the page says 1200x630/],
    ["static/og-image.png", (f) => fs.rmSync(f), /index\.html: names a picture the build does not hold/],
    ["static/icon-48.png", () => swap("static/icon-48.png", "static/icon-96.png"), icon("-48")],
    ["static/icon-96.png", () => swap("static/icon-96.png", "static/icon-48.png"), icon("-96")],
    ["static/icon-144.png", () => swap("static/icon-144.png", "static/icon-48.png"), icon("-144")],
    ["static/icon.png", () => swap("static/icon.png", "static/icon-48.png"), icon("")],
    ["apple-touch-icon.png", () => swap("apple-touch-icon.png", "static/pwa/icon-192.png"), /Stale or altered root icon/],
    ["favicon.ico", (f) => fs.rmSync(f), /No such file/],
    ["Systems/Fixture.html", (f) => fs.writeFileSync(f, fs.readFileSync(f, "utf8").replaceAll("og/systems.jpg", "og/positions.jpg")), /Systems\/Fixture\.html: must carry \/static\/og\/systems\.jpg/],
    ["Positions.html", (f) => fs.writeFileSync(f, fs.readFileSync(f, "utf8").replaceAll("og/positions.jpg", "og-image.png")), /Positions\.html: must carry/],
    ["Learning/index.html", (f) => fs.writeFileSync(f, fs.readFileSync(f, "utf8").replaceAll("og/learning.jpg", "og-image.png")), /Learning\/index\.html: must carry/],
    ["Principles/Fixture.html", (f) => fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace('"image":"https://bjjgraph.org/static/og/principles.jpg"', '"image":"x"')), /WebPage block carries x/],
    ["404.html", (f) => fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace('"/favicon.ico"', '"favicon.ico"')), /must be root-absolute/],
    ["index.html", (f) => fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("static/pwa/icon-512.png", "static/icon.png")), /icon\.png holds 256x256, the page says 512x512/],
  ]) {
    const file = path.join(dir, relative), original = fs.readFileSync(file);
    mutate(file);
    assert.ok(!fs.existsSync(file) || !fs.readFileSync(file).equals(original), `the mutant changed nothing: ${relative}`);
    bad(run("check_pwa.py", dir), error);
    fs.writeFileSync(file, original);
  }
  good(run("check_pwa.py", dir));
});

function chainError(workflow) {
  const steps = Object.values(workflow.jobs).flatMap(j => j.steps || []);
  const engine = steps.findIndex(s => /quartz build/.test(s.run || ""));
  const pwa = steps.findIndex(s => /npm run regenerate:pwa/.test(s.run || ""));
  const deploy = steps.findIndex(s => /cloudflare\/wrangler-action/.test(s.uses || "") || /pages deploy/.test(s.run || ""));
  if (!(engine >= 0 && pwa > engine && deploy > pwa)) return "missing or misordered PWA emission";
  const step = steps[pwa];
  if (step.run.trim() !== "npm run regenerate:pwa\nnpm run validate:pwa") return "missing checker";
  if (step.if || step["continue-on-error"] || (step["working-directory"] && step["working-directory"] !== ".")) return "conditional or wrong-directory PWA emission";
  for (const key of ["TWA_PACKAGE_ID", "TWA_SHA256_CERT_FINGERPRINTS"]) {
    if (step.env?.[key] !== `\u0024{{ vars.${key} }}`) return `missing public ${key}`;
  }
  const stamps = steps.map((s, i) => /scripts\/apply_affiliate_ref.py/.test(s.run || "") ? i : -1).filter(i => i >= 0);
  if (stamps.length !== 2 || (pwa > stamps[0] && pwa < stamps[1])) return "PWA splits affiliate passes";
  return null;
}

test("root and BOTH explicit deploy chains emit then validate; removal/reordering/env mutants fail", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json")));
  assert.equal(pkg.scripts["regenerate:pwa"], "python3 scripts/regenerate_pwa.py");
  assert.equal(pkg.scripts["validate:pwa"], "python3 scripts/check_pwa.py");
  assert.match(pkg.scripts.build, /build --concurrency 4[\s\S]*npm run regenerate:pwa && npm run validate:pwa[\s\S]*npm run validate:payload/);
  for (const name of ["deploy.yaml", "deploy-dev.yaml"]) {
    const workflow = yaml.load(fs.readFileSync(path.join(ROOT, ".github/workflows", name), "utf8"));
    assert.equal(chainError(workflow), null, name);
    for (const mutation of [
      steps => { steps.splice(steps.findIndex(s => /regenerate:pwa/.test(s.run || "")), 1); },
      steps => { const i = steps.findIndex(s => /regenerate:pwa/.test(s.run || "")); steps.unshift(...steps.splice(i, 1)); },
      steps => { steps.find(s => /regenerate:pwa/.test(s.run || "")).run = "npm run regenerate:pwa"; },
      steps => { delete steps.find(s => /regenerate:pwa/.test(s.run || "")).env.TWA_PACKAGE_ID; },
      steps => { steps.find(s => /regenerate:pwa/.test(s.run || ""))["continue-on-error"] = true; },
    ]) {
      const changed = structuredClone(workflow);
      mutation(Object.values(changed.jobs).find(j => j.steps?.some(s => /regenerate:pwa/.test(s.run || ""))).steps);
      assert.ok(chainError(changed), `workflow mutant must fail: ${name}`);
    }
  }
  const ci = yaml.load(fs.readFileSync(path.join(ROOT, ".github/workflows/ci-validate.yml"), "utf8"));
  for (const input of ["pwa/**", "branding/**", "source/quartz/static/icon*.png", "source/quartz/static/og-image.png", "source/quartz/static/og/**", ".github/workflows/deploy.yaml", ".github/workflows/deploy-dev.yaml"]) {
    assert.ok(ci.on.pull_request.paths.includes(input), input);
  }
});
