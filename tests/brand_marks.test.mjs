// THE SITE'S MARK AND ITS PICTURES AS COMMITTED (v1.420.0). scripts/render_brand_marks.py draws them by hand-run, so nothing
// rebuilds them and nothing else would notice one going stale. This reads branding/marks.json, which the renderer writes, against
// the files, the belt's drawing and the head that names them. No picture is drawn here: that needs cairo, which CI has not.
//
// NOT COVERED: that the pictures LOOK right, and that the map has moved since they were drawn (it does with most content
// changes, by a few links a picture; they are redrawn when somebody chooses to).
//
// MUTANTS (22 Dec 2026, each red by the test named): one byte of /static/icon.png changed -> "every file is the one..."; the
// knot's name edited in belt-art.src.js -> "the belt is the one the app ties"; the ICO written with 16 and 32 only -> "the
// favicon holds...", and the emitter refuses it; "Systems" taken out of Head.tsx's PICTURED -> "each category..."; the
// renderer's link check loosened to 6 map units -> not killed here (the check runs where the renderer does: it refuses the app
// of v1.416.1, whose lit links start 5.1 units from the orb).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
import { NG_BELT_KNOT } from "../neural/src/belt-art.src.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (p) => path.join(ROOT, p);
const marks = JSON.parse(fs.readFileSync(at("branding/marks.json"), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const CATEGORIES = fs.readdirSync(at("content"), { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => d.name);

/** The pixel sizes the gate's own reader finds in each file: the bytes', not a directory entry's. */
function sizes(files) {
  const code = "import json,sys; from pathlib import Path; from _pwa import picture_sizes; print(json.dumps([picture_sizes(Path(p)) for p in sys.argv[1:]]))";
  const r = spawnSync("python3", ["-c", code, ...files], { cwd: at("scripts"), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test("every file is the one the renderer wrote, at the size it wrote", () => {
  const files = Object.keys(marks.files);
  assert.equal(files.length, 18, "18 files: 10 icons, the favicon, 7 share pictures");
  const found = sizes(files.map(at));
  files.forEach((file, i) => {
    const { size, sha256 } = marks.files[file];
    assert.equal(sha(fs.readFileSync(at(file))), sha256, `${file} is not what scripts/render_brand_marks.py wrote`);
    assert.deepEqual(found[i], Array.isArray(size[0]) ? size : [size], file);
  });
});

test("the favicon holds 16, 32 and 48", () => {
  assert.deepEqual(sizes([at("pwa/icons/favicon.ico")]), [[[16, 16], [32, 32], [48, 48]]]);
});

test("the belt is the one the app ties", () => {
  assert.equal(marks.knot, sha(JSON.stringify(NG_BELT_KNOT)), "NG_BELT_KNOT moved: draw the mark again (scripts/render_brand_marks.py)");
});

test("each category of content/ has a picture of its own, drawn by the renderer and named by the head", () => {
  assert.ok(CATEGORIES.length >= 6, `only ${CATEGORIES.length} folders under content/`);
  const pictures = CATEGORIES.map((c) => `source/quartz/static/og/${c.toLowerCase()}.jpg`).sort();
  assert.deepEqual(Object.keys(marks.files).filter((f) => f.includes("/og/")).sort(), pictures);
  assert.equal(new Set(pictures.map((p) => marks.files[p].sha256)).size, pictures.length, "two categories share one picture");
  const named = fs.readFileSync(at("source/quartz/components/Head.tsx"), "utf8").match(/const PICTURED = \[([^\]]+)\]/)[1];
  assert.deepEqual([...named.matchAll(/"(\w+)"/g)].map((m) => m[1]).sort(), [...CATEGORIES].sort());
});

test("the drawer's head wears the mark, and never at boot", () => {
  const logo = fs.readFileSync(at("neural/src/app.src.jsx"), "utf8").match(/^const NG_DRAWER_LOGO = '(<img [^']+>)';$/m)?.[1];
  assert.ok(logo, "NG_DRAWER_LOGO is not one <img>");
  const src = logo.match(/src="\/static\/([^"]+)"/)[1];
  assert.ok(marks.files[`source/quartz/static/${src}`], `${src} is not one of the renderer's files`);
  assert.match(logo, / loading="lazy"/, "without it the closed drawer's picture is in the first download");
  assert.match(logo, / alt=""/, "the name stands beside it");
});
