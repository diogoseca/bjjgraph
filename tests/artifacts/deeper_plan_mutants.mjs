// THE DEEPER PLAN'S MUTANTS (v1.423.0): each claim of tests/plan_deeper.test.mjs (the badge's: tests/choice_certified.test.mjs; the days line's evening, E1 to E11: tests/belt_avatar.test.mjs) mutated at its source, IN A COPY of the tree (never
// this one, so nothing is ever restored), the NAMED test run alone and required red on an assertion. A clean copy runs first: every
// named test green. A target must be found exactly once, or the mutant is refused (a mutant that edits nothing is a check that
// never ran). Three copies side by side, about a minute; run it under the units lock:
//   node tests/artifacts/deeper_plan_mutants.mjs            (ONLY=D4,D6 runs some; JOBS=1 one at a time)
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { answer, once, PLACES } from "./_places.mjs";
const ROOT = resolve(import.meta.dirname, "../.."), PQ = "neural/src/practice-queue.src.js", GP = "neural/src/gameplan.src.js", APP = "neural/src/app.src.jsx", CV = "neural/src/choice-value.src.js", BA = "neural/src/belt-art.src.js", RT = "neural/src/rating.src.js";
const PRICE = "a new thing's price", HAND = "the app's order is the rule", NEAR = "a tenth, no wider", SEATS = "met first, at a position", DUE = "what is due reads neither",
  WHAT = "what counts as met", REACH = "a technique played in a roll", SINCE = "a place met since the last plan", MORE = "More new cards and the study comparison", DAY = "in the middle of his day",
  TIE = "an exact tie: the badge", OFF = "U9 today's answers come off its day", FACE = "U10 a number fresh from today's answers", BIG = "the evening of a day of 70", PLAIN = "the evening of a day of 20", HELD = "the slab reads his record once a reading", KEPT = "U11 a number over the floor always has its days", OWN = "the pace from the app's own state";
const PC = "const pc = 1000 + NG_BELT_KEPT * (kept - 1000);", PC0 = "const pc = Math.max(points, 1000 + NG_BELT_KEPT * (kept - 1000));", OVER = "const over = done >= pace ? 1 : 0;";
const MUTANTS = [
  ["D1", PQ, "export const NG_PQ_SHARE = 0.5;", "export const NG_PQ_SHARE = 0;", PRICE],
  ["D2", PQ, "export const NG_PQ_SHARE = 0.5;", "export const NG_PQ_SHARE = 1;", PRICE],
  ["D3", PQ, "const w = it.w == null && all ? game.deckUnit.get(it.deck) : it.w;", "const w = it.w;", PRICE],
  ["D4", PQ, "const NG_PQ_NEAR = 0.9;", "const NG_PQ_NEAR = 0;", NEAR],
  ["D5", PQ, "const NG_PQ_NEAR = 0.9;", "const NG_PQ_NEAR = 1.01;", SEATS],
  ["D6", PQ, "known.has(m) + known.has(c)];", "0];", SEATS],
  ["D6b", PQ, "known.has(m) + known.has(c)];", "+(known.has(m) || known.has(c))];", SEATS],
  ["D7", APP, "rolled: this.flowCounts(), stood:", "stood:", REACH],
  ["D8", APP, "rolled: this.flowCounts(), stood: this._exploredKeys,", "rolled: this.flowCounts(),", REACH],
  ["D9", PQ, 'at.has(it.deck) || at.has(it.deck.split("|")[0])', 'at.has(it.deck) || (it.deck.endsWith("|Attacker") && at.has(it.deck.split("|")[0]))', WHAT],
  ["D10", GP, "ngPqMetFirst(priced, (x) => x[1], order.met && ((x) => order.met({ deck: x[0] })))", "priced", MORE],
  ["D11", GP, "rows: ngPqMetFirst(rows, (r) => r.score, met && ((r) => met({ deck: r.key }))), missing,", "rows, missing,", MORE],
  ["D12", GP, "input.rolled, input.stood?.size,", "input.rolled,", SINCE],
  ["D13", PQ, "if (!memo || memo.whole !== (met ? met.n : 0)) ngPqWarm(job);", "if (!memo || memo.whole == null) ngPqWarm(job);", SINCE],
  ["D14", PQ, "for (const [k, L] of owed) score.set(k, L.map(W)", "for (const [k, L] of owed) score.set(k, L.map((it) => W(it) * (met && met(it) ? 9 : 1))", DUE],
  ["D15", APP, "if (old && old.order === \"worth\" && !round && !(chosen && chosen.length)) {", "if (false) {", DAY],
  ["D16", PQ, "return ngPqNum(w) ? v + all * w : v;", "return ngPqNum(w) ? Math.max(0, v) + all * w : v;", PRICE],
  ["D17", CV, "figures(r) === figures(top) && ", "", TIE],
  ["D18", CV, "r.outcomes.win === top.outcomes.win && figures(r) === figures(top)", "ngChoiceValuePercent(r.outcomes.win) === ngChoiceValuePercent(top.outcomes.win)", TIE],
  ["D19", CV, "other && !played(id)", "other", TIE],
  ["D20", CV, " && played(r.actionId));", ");", TIE],
  ["E1", BA, OVER, "const over = 0;", OFF],
  ["E2", BA, "let owed = over ? due[0] || 0 : done;", "let owed = over ? due[0] || 0 : 0;", OFF],
  ["E3", BA, "let owed = over ? due[0] || 0 : done;", "let owed = over ? 0 : done;", OFF],
  ["E4", BA, PC, PC0, FACE],
  ["E5", BA, PC, PC0, BIG],
  ["E6", BA, OVER, "done = 0; const over = 0;", BIG],
  ["E7", BA, OVER, "done = 0; const over = 0;", PLAIN],
  ["E8", APP, "    return this._goalHeldOf;\n", "    this._goalHeldOf.done = done; return this._goalHeldOf;\n", HELD],
  ["E9", RT, "since = Math.max(0, day - row[2]);", "since = Math.abs(day - row[2]);", KEPT],
  ["E10", BA, "today: (days[dayKey(now)] || 0) * mix, mix", "today: 0, mix", BIG],
  ["E11", BA, "today: (days[dayKey(now)] || 0) * mix, mix", "today: days[dayKey(now)] || 0, mix", OWN],
];
if (PLACES) answer(MUTANTS.map(([id, file, from, to]) => [id, () => once(readFileSync(resolve(ROOT, file), "utf8"), from, to)]));
const base = mkdtempSync(resolve(process.env.TMPDIR || tmpdir(), "deeper-mutants-"));
function copy(name) {
  const d = resolve(base, name); mkdirSync(resolve(d, "source/quartz/static"), { recursive: true });
  cpSync(resolve(ROOT, "neural/src"), resolve(d, "neural/src"), { recursive: true }); cpSync(resolve(ROOT, "tests"), resolve(d, "tests"), { recursive: true, filter: (f) => !f.includes("/artifacts/") });
  symlinkSync(resolve(ROOT, "source/quartz/static/neural"), resolve(d, "source/quartz/static/neural")); symlinkSync(resolve(ROOT, "package.json"), resolve(d, "package.json"));
  return d;
}
const run = (d, names) => new Promise((done) => {
  const p = spawn(process.execPath, ["--test", "--test-reporter=tap", ...names.map((n) => "--test-name-pattern=" + n), ...new Set(names.map((n) => (n === TIE ? "tests/choice_certified.test.mjs" : [OFF, FACE, BIG, PLAIN, HELD, KEPT, OWN].includes(n) ? "tests/belt_avatar.test.mjs" : "tests/plan_deeper.test.mjs")))], { cwd: d }); let out = "";
  p.stdout.on("data", (x) => (out += x)); p.stderr.on("data", (x) => (out += x));
  p.on("close", () => { const n = (k) => Number((out.match(new RegExp("^# " + k + " (\\d+)", "m")) || [])[1] || 0); done({ pass: n("pass"), fail: n("fail"), assertion: /ERR_ASSERTION/.test(out), out }); });
});
let bad = 0;
try {
  const only = (process.env.ONLY || "").split(",").filter(Boolean), list = MUTANTS.filter((m) => !only.length || only.includes(m[0])), named = [...new Set(list.map((m) => m[4]))];
  const clean = await run(copy("clean"), named), green = named.filter((n) => clean.out.split("\n").some((l) => /^ok \d+ - /.test(l) && l.includes(n))).length;
  console.log(`clean: ${green} of ${named.length} named tests green`);
  if (green !== named.length || clean.fail) { console.log(clean.out.slice(-3000)); bad++; }
  const todo = bad ? [] : list.slice(), one = async () => {
    for (let m; (m = todo.shift());) {
      const [id, file, from, to, test] = m, d = copy(id), text = readFileSync(resolve(d, file), "utf8"), n = text.split(from).length - 1;
      if (n !== 1) { console.log(`${id} REFUSED: its target is there ${n} times`); bad++; continue; }
      writeFileSync(resolve(d, file), text.replace(from, () => to));
      const r = await run(d, [test]), killed = r.fail === 1 && r.assertion;
      if (!killed) bad++;
      console.log(`${id} ${killed ? "killed" : "SURVIVED"} by "${test}…" (${r.pass} green, ${r.fail} red${r.fail && !r.assertion ? ", not on an assertion" : ""})`);
      rmSync(d, { recursive: true });
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.JOBS || 3) }, one));
  console.log(`${list.length} mutants, ${bad ? bad + " NOT killed" : "all killed"}`);
} finally { rmSync(base, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
