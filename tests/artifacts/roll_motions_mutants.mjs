// Mutants of the three motions of a roll (v1.427.0): each is one change of app.src.jsx, run through ROLL_MOTIONS_APP, and must turn the
// NAMED test of tests/roll_motions.test.mjs red; only that test is run on it. A neutral control runs first, on every test, and must stay green.
//   node tests/artifacts/roll_motions_mutants.mjs [id ...]
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url)), src = readFileSync(join(ROOT, "neural/src/app.src.jsx"), "utf8");
const N = "the needle is drawn back", F = "the ring is 22 map units", V = "the verdict stays", C = "reduced motion: the needle", L = "a landing's lights", W = "the arrowheads that show direction", K = "a landing whose place lies under a card", B = "the place you leave goes out", Q = "reduced motion: nothing travels", Y = "his failed arrow", O = "each of the opponent's arrows", R = "reduced motion: the whole path", Z = "a turn that stands still", G = "a turn that is left";
const H = "the opponent's move that lands elsewhere", E = "a roll that ends on its last move", E2 = "a finish: the submission", S = "a move that misses and leaves you";
const M = {
  control: [null, "ngSpring(u, 0.42, 0.22)", "ngSpring(u, 0.42, 0.220)"],
  "needle-not-drawn-back": [N, "back = 14 / 360", "back = 0"],
  "needle-stiff": [N, "ngSpring(u, 0.42, 0.22)", "ngSpring(u, 0.42, 0.001)"],
  "needle-off-the-roll": [N, "(x + (1 - x) * in1(1 + (u - sw.dur) / 0.06))", "x"],
  "needle-ring-any-size": [F, "k = Math.min(Math.max(1, 2 / scale), 72 / 22 / scale)", "k = Math.max(1, 2 / scale)"],
  "needle-ring-too-small": [F, "k = Math.min(Math.max(1, 2 / scale), 72 / 22 / scale)", "k = Math.min(1, 72 / 22 / scale)"],
  "verdict-gone-at-once": [V, "end: this.now + NG_SWEPT }", "end: this.now }"],
  "verdict-one-colour": [V, "red = sw.end && !sw.hit", "red = false"],
  "verdict-no-ring": [V, "if (sw.end && sw.hit && !calm) arc(", "if (false) arc("],
  "verdict-for-ever": [V, "if (this._swept && !this._before(this._swept.end)) this._swept = null;", ""],
  "verdict-outlives-the-board": [V, "this._sweep = this._swept = null; this._hitStop", "this._sweep = null; this._hitStop"],
  "needle-second-draw": [V, "this._swept = { ...sweep, hit: success,", "this._swept = { ...sweep, hit: this.rng(\"resolve\") < chance,"],
  "calm-needle-thrown": [C, "calm ? sw.roll :", "false ? sw.roll :"],
  "calm-map-shakes": [C, "if (!this._reducedMotion()) this._shake", "this._shake"],
  "lights-one-by-one": [L, "i * Math.min(0.04, 0.2 / (to.length - 1))", "i * 0.04"],
  "lights-slow": [L, "dur: 0.5 }", "dur: 0.95 }"],
  "lights-of-the-last-landing-stay": [L, "(this.ripples || []).filter((r) => r.k)", "(this.ripples || [])"],
  "arrowheads-at-once": [W, "up = wait ? 0 :", "up = true ? 1 : wait ? 0 :"],
  "arrowheads-at-once-under-a-card": [K, "up = wait ? 0 :", "up = still ? 1 : wait ? 0 :"],
  "glow-back-while-it-is-decided": [B, "pu && !this._replay && this._exchangeAt() !== fi) dep = 0", "false) dep = 0"],
  "glow-back-after-a-drag": [B, "fi === drawFocus && pu && !this._replay", "fi === drawFocus && this._execution?.camera !== false && pu && !this._replay"],
  "glow-back-while-the-landing-loads": [B, "fi === drawFocus && pu && !this._replay", "fi === drawFocus && this._execution && !this._replay"],
  "glow-back-for-a-frame": [B, "(!p.done || p.onArrive)", "!p.done"],
  "glow-back-at-the-opponents-landing": [H, "(!p.done || p.onArrive)", "(!p.done || ex && p.onArrive)"],
  "a-light-that-never-has-led": [S, "p.onArrive = null; cb();", "cb();"],
  "glow-back-at-the-rounds-end": [E, "this.focusIdx = this._lastFinish?.idx ?? this.currentPos;", ""],
  "finish-leaves-the-old-place-lit": [E2, "this.focusIdx = this._lastFinish?.idx ?? this.currentPos;", "this.focusIdx = this.currentPos;"],
  "staged-miss-lights-nothing": [S, "    this.focusIdx = this.currentPos;   // (a staged", "    // (a staged"],
  "staged-miss-lights-nothing-in-its-own-table": [S, "{ this.focusIdx = dest; this.after(1.25", "{ this.after(1.25"],
  "glow-gone-after-a-miss": [B, "pu && !this._replay && this._exchangeAt() !== fi) dep = 0", "pu && !this._replay) dep = 0"],
  "arrowheads-beside-a-light": [W, "=== n.idx ? q.t0 + 0.5 : t, 0)", "=== n.idx ? 0 : t, 0)"],
  "arrowheads-after-a-second": [W, "this._wayT = this.now + 0.6", "this._wayT = this.now + 0.8"],
  "arrowheads-before-the-camera-lands": [W, "wait = op?.rip && !op.landed && !op.cancelled", "wait = false"],
  "arrowheads-gone-for-ever": [W, "wait = op?.rip && !op.landed && !op.cancelled", "wait = op?.rip && !op.landed"],
  "calm-lights-travel": [Q, "to = neighborIdxs.filter((i) => this.nodes[i]), still = this._reducedMotion()", "to = neighborIdxs.filter((i) => this.nodes[i]), still = false"],
  "calm-arrowheads-wait": [Q, "if (still) for (const i of to) this.flare(i, 0, 1);", "if (still) { for (const i of to) this.flare(i, 0, 1); this._wayT = this.now + 0.6; }"],
  "own-arrow-at-once": [Y, "Math.min(1, (this.now - ch.t0) / 0.3)", "1"],
  "own-travel-taken-for-the-arrow": [Y, "const i = p && !p.done ? ", "const i = p ? "],
  "cross-before-its-arrow": [Y, "if (you && L.res && g === 1)", "if (you && L.res)"],
  "cross-not-stamped": [Y, "q = 3.5 * (2.2 - 1.2 * s)", "q = 3.5"],
  "his-legs-at-once": [O, "(p.seg > i ? 1 : p.seg < i ? 0 : this.ease(p.t))", "1"],
  "his-tip-off-the-pulse": [O, "0 : this.ease(p.t))", "0 : p.t * p.t)"],
  "a-later-pulse-takes-back": [O, "L.g = Math.max(L.g || 0, ", "L.g = Math.max(0, "],
  "calm-path-drawn": [R, "calm ? 1 : ch.ended ? 0", "ch.ended ? 0"],
  "a-held-arrow-keeps-the-map-awake": [Z, 'else if (i < 0) this._live("chain")', 'else this._live("chain")'],
  "his-own-arrow-stops-half-way": [Z, 'else if (i < 0) this._live("chain")', 'else if (i < 0 && !this.paused) this._live("chain")'],
  "a-turn-that-is-left-is-whole": [G, "ch.ended ? 0 : i >= 0", "i >= 0"],
};
const ALL = readFileSync(join(ROOT, "tests/roll_motions.test.mjs"), "utf8").match(/^test\(/gm).length;
const only = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), "roll-motions-")); let bad = 0, ran = 0;
for (const [id, [claim, ...edits]] of Object.entries(M)) {
  if (only.length && !only.includes(id) && id !== "control") continue;
  let s = src;
  for (let i = 0; i < edits.length; i += 2) { const n = s.split(edits[i]).length - 1; if (n !== 1) { console.log(`${id}: the text to change stands ${n} times`); bad++; } s = s.replace(edits[i], () => edits[i + 1]); }
  const f = join(dir, id + ".jsx"); writeFileSync(f, s);
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...(claim ? ["--test-name-pattern", "^" + claim] : []), "tests/roll_motions.test.mjs"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ROLL_MOTIONS_APP: f } });
  const red = [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]), green = [...r.stdout.matchAll(/^ok \d+ - /gm)].length; ran++;
  const ok = claim ? red.length === 1 && red[0].startsWith(claim) : !red.length && green === ALL;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "MISS"} ${id}: ${red.length ? "red: " + red.map((t) => t.slice(0, 48)).join(" | ") : green + " green"}`);
}
rmSync(dir, { recursive: true, force: true });
console.log(bad ? `${bad} of ${ran} not as claimed` : `all ${ran - 1} mutants red at the claim they break, the control green`); process.exit(bad ? 1 : 0);
