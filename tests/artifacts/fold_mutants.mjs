// Mutants of the space above the moves (v1.432.0): each is applied to a copy of neural/src and tests/fold.test.mjs is run on it. A mutant is
// killed only if the test it NAMES is red; the copy unchanged must be green.
//   node tests/artifacts/fold_mutants.mjs [words of a name]     (two at a time; nothing in the tree is touched)
// What the reader does with it has its rows in neural_app_mutants.mjs (`fold-*`), which need a browser.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const ROOT = resolve(import.meta.dirname, "../.."), TEST = "tests/fold.test.mjs", APP = "neural/src/app.src.jsx";
const TESTS = 3;
// [name, the test that must be red, the file, old, new]
const M = [
  ["the video looks out more", 1, APP, "H - NG_SPACE.film -", "H - 2 * NG_SPACE.film -"],
  ["the moves are taken for lower than they are", 1, APP, "- NG_SPACE.moves - own);", "- NG_SPACE.moves + 32 - own);"],
  ["the top of the map is forgotten", 1, APP, "- NG_SPACE.moves - own);", "- NG_SPACE.moves);"],
  ["less map than before in a low window", 2, APP, "height = Math.max(height, H - NG_SPACE", "height = Math.min(1e9, H - NG_SPACE"],
  ["a low window gets it too", 2, APP, "_fold() { return this.H > 500 &&", "_fold() { return this.H > 0 &&"],
  ["a live catch loses its first screen", 2, APP, 'return this.H > 500 && !this._caught(); }', "return this.H > 500; }"],
  ["a catch with its questions put away is taken for one that asks", 2, APP, '!!this._defensePressure && (this._caughtQ || this._layerOn("card"))', "!!this._defensePressure"],
  ["a catch forgets its question as it is put away", 2, APP, '(this._caughtQ || this._layerOn("card"))', '(this._layerOn("card"))'],
  ["a catch that never ends", 2, APP, '= !!this._defensePressure && (this._caughtQ ||', '= this._caughtQ || !!this._defensePressure && ('],
  ["a story on a large map", 2, "neural/src/intro.src.js", 'this.over("_fold", (was) => () => !!this.own && was.call(a));', ""],
  ["the film gives back a story's page", 2, "neural/src/intro.src.js", "back() { this.own = true; ", "back() { "],
  ["a second copy of the numbers", 3, APP, "const NG_SPACE = { film: 46, moves: 256, bars: 120 };", "const NG_SPACE = { film: 23 * 2, moves: 256, bars: 120 };"],
];
const base = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "fold-"));
const run = (name, file, text) => new Promise((ok) => {
  const dir = join(base, name.replace(/\W+/g, "-")); mkdirSync(join(dir, "neural"), { recursive: true }); mkdirSync(join(dir, "tests"));
  cpSync(join(ROOT, "neural/src"), join(dir, "neural/src"), { recursive: true, filter: (f) => !/\.(json|html|png|dc\.html)$/.test(f) });
  for (const f of [TEST, "tests/_knowledge_profile_harness.mjs"]) cpSync(join(ROOT, f), join(dir, f));
  symlinkSync(join(ROOT, "package.json"), join(dir, "package.json")); if (file) writeFileSync(join(dir, file), text);
  const p = spawn("node", ["--test", "--test-reporter=tap", TEST], { cwd: dir }); let out = "";
  p.stdout.on("data", (b) => { out += b; }); p.on("close", () => { rmSync(dir, { recursive: true, force: true }); ok({ red: [...out.matchAll(/^not ok \d+ - (\d+)\./gm)].map((m) => +m[1]), ran: [...out.matchAll(/^(not )?ok \d+ - \d+\./gm)].length }); });
});
let bad = 0;
const clean = await run("clean"); if (clean.ran !== TESTS || clean.red.length) { console.log("CONTROL NOT GREEN", clean); process.exit(2); }
const only = process.argv.slice(2).join(" "), todo = M.filter((m) => m[0].includes(only)), queue = [...todo];
if (!todo.length) { console.log("no mutant of that name"); process.exit(2); }
await Promise.all([0, 1].map(async () => { for (let m; (m = queue.shift());) {
  const [name, want, file, old, now] = m, src = readFileSync(join(ROOT, file), "utf8"); if (src.split(old).length !== 2) { bad++; console.log("NO SINGLE MATCH  " + name); continue; }
  const r = await run(name, file, src.replace(old, () => now)), dead = r.red.includes(want) && r.ran === TESTS; if (!dead) bad++;
  console.log((dead ? "killed " : "SURVIVED ") + "test " + want + "  " + name + "  (red: " + (r.red.join(", ") || "none") + (r.ran === TESTS ? "" : ", ran " + r.ran) + ")");
} }));
rmSync(base, { recursive: true, force: true });
console.log(todo.length - bad + " of " + todo.length + " killed at the test they name; control green, " + TESTS + " tests"); process.exit(bad ? 1 : 0);
