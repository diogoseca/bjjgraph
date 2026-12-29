// Mutants of the landing's file, asked for on the way there: each is one change of app.src.jsx, run through LANDING_FILE_APP, and must turn
// the NAMED test of tests/landing_file_ahead.test.mjs red; only that test is run on it. A neutral control runs first, on every test, and
// must stay green. What a player sees of a landing's own request is e2e/journeys/late-film.spec.ts's.
//   node tests/artifacts/landing_file_mutants.mjs [id ...]
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url)), src = readFileSync(join(ROOT, "neural/src/app.src.jsx"), "utf8");
const Y = "a move of yours that lands", X = "a miss the opponent answers", H = "the opponent's turn", E = "the round's last move", P = "a player who shows neither", S = "in and out of a submission", W = "in one place an article";
const CLEAR = "this._readerWas = this._readerQueued; this._readerQueued = null;";
const TO = "this._tableLanding(act, this.playerRole, opt.idx, this.currentPos))", LAST = "act.ty !== \"submissions\" && (this._studyRoll || this.moveCount + 1 < this.maxMoves)", ASK = "if (success) this._askLanding(opt);";
const M = {
  control: [null, "this._askOnTheWay(actualDest);", "this._askOnTheWay(actualDest );"],
  "yours-not-asked": [Y, TO, "-1)"],
  "yours-where-you-stood": [Y, TO, "this.currentPos)"],
  "yours-the-other-side": [Y, TO, "this.nodes[" + TO.slice(0, -1) + "].pi)"],
  "yours-asked-at-the-verdict": [Y, ASK, ""],
  "your-miss-asks": [Y, ASK, "this._askLanding(opt);"],
  "every-miss-asks": [X, "if (held && r.role !== held.fromRole) this._askOnTheWay(dest, true)", "this._askOnTheWay(dest, true)"],
  "caught-by-the-miss-not-asked": [X, "if (held && r.role !== held.fromRole) this._askOnTheWay(dest, true)", ""],
  "his-move-not-asked": [H, "this._askOnTheWay(actualDest)", "0"],
  "his-move-from-his-side": [H, "this._askOnTheWay(actualDest)", "this._askOnTheWay(intendDest)"],
  "his-move-asks-the-move": [H, "this._askOnTheWay(actualDest)", "this._askOnTheWay(actualDest), this._askOnTheWay(def)"],
  "his-finish-not-asked": [H, "this._prefetchDefendDeck(def); this._askOnTheWay(def, true);", "this._prefetchDefendDeck(def);"],
  "an-alias-asks-for-itself": [H, "const i = this.canonicalState(idx), n = this.nodes[i],", "const i = idx, n = this.nodes[i],"],
  "last-move-asks": [E, LAST, "act.ty !== \"submissions\""],
  "a-study-does-not": [E, LAST, LAST.replace("this._studyRoll || ", "")],
  "a-study-asks-late": [E, "if (this._studyRoll) this._askLanding(opt);", ""],
  "his-last-move-asks": [E, "if (this.moveCount + 1 < this.maxMoves) this._askOnTheWay(actualDest)", "this._askOnTheWay(actualDest)"],
  "asked-with-nothing-shown": [P, "if (n && (card || this._layerOn(\"film\"))) this.ngContentFor(n);", "if (n) this.ngContentFor(n);"],
  "questions-not-asked": [Y, "caught ? this._prefetchDefendDeck(i) : this._prefetchLandDeck(i);", ""],
  "questions-of-where-you-stood": [Y, "caught ? this._prefetchDefendDeck(i) : this._prefetchLandDeck(i);", "this._prefetchLandDeck(this.currentPos);"],
  "questions-of-the-attacker-after-a-miss": [X, "this._askOnTheWay(dest, true)", "this._askOnTheWay(dest)"],
  "questions-of-the-attacker-in-his-finish": [H, "this._askOnTheWay(def, true)", "this._askOnTheWay(def)"],
  "questions-with-no-card": [P, "if (n && card) caught", "if (n) caught"],
  "entry-not-asked": [S, " this._askOnTheWay(sub.idx);", ""],
  "his-escape-not-asked": [S, "      this._askOnTheWay(idx);\n", ""],
  "your-escape-not-asked": [S, "          this._askOnTheWay(landed);\n", ""],
  "a-landing-keeps-the-last-request": [W, CLEAR + " // the last landing's", "// the last landing's"],
  "a-defence-keeps-the-last-request": [W, CLEAR + "   // a landing of its own", "// a landing of its own"],
  "a-landing-waits-again": [W, CLEAR + " // the last landing's", "this._readerQueued = null; // the last landing's"],
  "a-defence-waits-again": [W, CLEAR + "   // a landing of its own", "this._readerQueued = null;   // a landing of its own"],
  "every-landing-waits-again": [W, "at: was?.path === p && (was.at || was.t0)", "at: 0"],
  "a-quick-landing-waits-again": [W, "(was.at || was.t0)", "was.t0"],
  "your-escape-guessed": [S, "      this.startTravel([subIdx, opt.res], () => {", "      this._askOnTheWay(opt.res);\n      this.startTravel([subIdx, opt.res], () => {"],
};
const ALL = readFileSync(join(ROOT, "tests/landing_file_ahead.test.mjs"), "utf8").match(/^test\(/gm).length;
const only = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), "landing-file-")); let bad = 0, ran = 0;
for (const [id, [claim, ...edits]] of Object.entries(M)) {
  if (only.length && !only.includes(id) && id !== "control") continue;
  let s = src;
  for (let i = 0; i < edits.length; i += 2) { const n = s.split(edits[i]).length - 1; if (n !== 1) { console.log(`${id}: the text to change stands ${n} times`); bad++; } s = s.replace(edits[i], () => edits[i + 1]); }
  const f = join(dir, id + ".jsx"); writeFileSync(f, s);
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...(claim ? ["--test-name-pattern", "^" + claim] : []), "tests/landing_file_ahead.test.mjs"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, LANDING_FILE_APP: f } });
  const red = [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]), green = [...r.stdout.matchAll(/^ok \d+ - /gm)].length; ran++;
  const ok = claim ? red.length === 1 && red[0].startsWith(claim) : !red.length && green === ALL;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "MISS"} ${id}: ${red.length ? "red: " + red.map((t) => t.slice(0, 48)).join(" | ") : green + " green"}`);
}
rmSync(dir, { recursive: true, force: true });
console.log(bad ? `${bad} of ${ran} not as claimed` : `all ${ran - 1} mutants red at the claim they break, the control green`); process.exit(bad ? 1 : 0);
