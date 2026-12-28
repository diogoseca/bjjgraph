// Mutants of the space above the moves (v1.432.0): each is applied to a copy of neural/src and tests/fold.test.mjs is run on it. A mutant is
// killed only if the test it NAMES is red; the copy unchanged must be green.
//   node tests/artifacts/fold_mutants.mjs [words of a name]     (two at a time; nothing in the tree is touched)
// What the reader does with the pick has its rows in neural_app_mutants.mjs (`fold-*`), which need a browser.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const ROOT = resolve(import.meta.dirname, "../.."), TEST = "tests/fold.test.mjs", DRAW = "neural/src/fold.src.js", APP = "neural/src/app.src.jsx";
const TESTS = 8;
// [name, the test that must be red, the file, old, new]
const M = [
  ["more of one group", 1, DRAW, "> 0.5 ?", "> 0.4 ?"],
  ["the groups the other way round", 1, DRAW, '? "moves" : "today"', '? "today" : "moves"'],
  ["drawn again on every page", 1, DRAW, "&& !/(^|,)bjj/.test(Object.keys(s))", ""],
  ["told again on every page", 1, DRAW, 'return s.getItem("bjj_fold");', 'return app._foldNew = s.getItem("bjj_fold");'],
  ["the front page draws", 2, DRAW, "/^\\/(Positions|Transitions|Submissions)\\/./.test(win.location.pathname) && ", ""],
  ["a list of places draws", 2, DRAW, "\\/./.test(win", "/.test(win"],
  ["positions only", 2, DRAW, "(Positions|Transitions|Submissions)", "(Positions)"],
  ["a journey is drawn", 2, DRAW, "!(app.isTest() || win.navigator.webdriver)", "!win.navigator.webdriver"],
  ["a robot is drawn", 2, DRAW, "!(app.isTest() || win.navigator.webdriver)", "!app.isTest()"],
  ["a journey cannot ask", 2, DRAW, "win.__NG_FOLD__ || ", ""],
  ["only progress counts as having been here", 2, DRAW, "/(^|,)bjj/", "/(^|,)bjj-neural-p/"],
  ["only a device's first key is read", 2, DRAW, "/(^|,)bjj/", "/^bjj/"],
  ["anybody's key counts as having been here", 2, DRAW, "/(^|,)bjj/", "/./"],
  ["drawn after the first frame may have been", 3, APP, "    this._foldG = ngFoldGroup(this);   // before", "    this.resize(); this._foldG = ngFoldGroup(this);   // before"],
  ["a draw that was not kept is told", 4, DRAW, 'app._foldNew = s.getItem("bjj_fold");\n', 'app._foldNew = "moves";\n'],
  ["a refused storage breaks the page", 4, DRAW, "catch (e) { /* no storage: today's page */ }", "finally { /* no storage */ }"],
  ["any value but today is the new page", 4, APP, 'this._foldG === "moves" &&', '(this._foldG ?? "today") !== "today" &&'],
  ["a look link is kept", 5, DRAW, "if (look) return look[1];", 'if (look) { s.setItem("bjj_fold", look[1]); return look[1]; }'],
  ["a look link is ignored on a drawn device", 5, DRAW, "if (look) return look[1];", 'if (look && !s.getItem("bjj_fold")) return look[1];'],
  ["the video peeks out more", 6, APP, "height, H - f.peek -", "height, H - 2 * f.peek -"],
  ["the moves are taken for lower than they are", 6, APP, "- 256 - own);", "- 224 - own);"],
  ["the top of the map is forgotten", 6, APP, "- 256 - own);", "- 256);"],
  ["less map than today in a low window", 6, APP, "height = Math.max(height, H - f.peek", "height = Math.min(1e9, H - f.peek"],
  ["a low window gets it too", 6, APP, 'this._foldG === "moves" && this.H > 500 &&', 'this._foldG === "moves" &&'],
  ["a live catch loses its first screen", 6, APP, ' && !(this._defensePressure && this._layerOn("card")) && NG_FOLD[', " && NG_FOLD["],
  ["everybody gets it", 6, APP, 'this._foldG === "moves" && this.H', "this.H"],
  ["a phone gets a computer's row", 7, DRAW, 'phone: { peek: 46, ask: "video"', 'phone: { peek: 46, ask: "moves"'],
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
