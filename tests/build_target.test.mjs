// THE APP'S ONE BROWSER FLOOR (ES2020, v1.399.3): every esbuild `build(` call in the app's build files states its target, and
// every target is the floor. The floor and why it is safe are written at `NG_BUNDLE_TARGET` in neural/build/build.mjs. A
// target left behind (es2019 ships `?.` and `??` rewritten, heavier) or raised (a browser the floor admits fails to parse a
// bundle) changes who can play without any gate seeing it, so this fails naming the file and the line. A call with NO target is
// esbuild's default, esnext: no floor at all, and fails too. It counts what it read and fails below the bundles the build
// writes today (11), so a pattern matching nothing cannot pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const FLOOR = "es2020";
const FILES = ["neural/build/build.mjs", "neural/build/game-bundles.mjs", "neural/build/study-bundles.mjs", "neural/build/worker-core.mjs"];
const MIN_BUILDS = 11;

// the source with comments blanked (newlines kept, so offsets keep their line numbers) and strings left whole
function code(src) {
  let out = "", i = 0;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") { while (i < src.length && src[i] !== "\n") { out += " "; i++; } continue; }
    if (c === "/" && d === "*") { const e = src.indexOf("*/", i + 2), end = e < 0 ? src.length : e + 2; out += src.slice(i, end).replace(/[^\n]/g, " "); i = end; continue; }
    if (c === '"' || c === "'" || c === "`") { let j = i + 1; while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1; out += src.slice(i, j + 1); i = j + 1; continue; }
    out += c; i++;
  }
  return out;
}
// the argument text of the call whose "(" is at `open`: to its matching ")", strings skipped
function args(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") { let j = i + 1; while (j < s.length && s[j] !== c) j += s[j] === "\\" ? 2 : 1; i = j; continue; }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return s.slice(open + 1, i);
  }
  throw new Error("unbalanced call at offset " + open);
}

test("every app bundle builds at the one browser floor (es2020), and states it", () => {
  const constSrc = code(readFileSync(new URL("../neural/build/build.mjs", import.meta.url), "utf8"));
  const m = constSrc.match(/const NG_BUNDLE_TARGET = ["'](\w+)["']/);
  assert.ok(m, "neural/build/build.mjs: the floor's constant NG_BUNDLE_TARGET is gone");
  assert.equal(m[1], FLOOR, `neural/build/build.mjs: NG_BUNDLE_TARGET is ${m[1]}, the floor is ${FLOOR}`);
  const bad = [], seen = [];
  for (const f of FILES) {
    const s = code(readFileSync(new URL("../" + f, import.meta.url), "utf8"));
    let n = 0;
    for (const hit of s.matchAll(/\bbuild\(/g)) {
      const open = hit.index + hit[0].length - 1, a = args(s, open), line = s.slice(0, hit.index).split("\n").length;
      n++;
      const t = a.match(/\btarget\s*:\s*(?:["'](\w+)["']|(NG_BUNDLE_TARGET)\b)/);
      const value = !t ? null : t[1] || m[1];
      seen.push(`${f}:${line} ${value}`);
      if (value !== FLOOR) bad.push(`${f}:${line} builds at ${value == null ? "no target (esbuild's default, esnext)" : value}, not ${FLOOR}`);
    }
    assert.ok(n > 0, `${f}: no esbuild build( call found (the file moved, or this reader no longer matches it)`);
  }
  console.log(`build targets read: ${seen.length} esbuild builds in ${FILES.length} files, all checked against ${FLOOR}`);
  assert.deepEqual(bad, [], "every app bundle at the floor:\n  " + bad.join("\n  "));
  assert.ok(seen.length >= MIN_BUILDS, `read ${seen.length} builds, fewer than the ${MIN_BUILDS} the build writes:\n  ${seen.join("\n  ")}`);
});
