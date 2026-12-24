// MUTANTS OF THE INTRODUCTION'S CORE (v1.427.0), neural/src/intro.src.js: each is one change of one claim of tests/intro_core.test.mjs and
// must turn that claim's test red. Every mutant runs in a folder of its own, so the tree is never touched. Run: node tests/artifacts/intro_core_mutants.mjs
// What the browser shows is e2e/journeys/introduction.spec.ts, whose mutants stand in its own header.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)), TESTS = 5, src = readFileSync(ROOT + "neural/src/intro.src.js", "utf8");
// [what breaks, the test that must see it, the text as it is, the text as broken]
const M = [
  ["a try is counted after the file came", 1, "  if (!dev.begin()) return;   // that", "  await import(app._appAsset(`intro-${got.g}.js`)); if (!dev.begin()) return;   // that"],
  ["a file that fails is not told", 2, 'if (!make || this.seat < 0) { this.dev.leave("failed"); return; }', "if (!make || this.seat < 0) return;"],
  ["it begins under the opening", 3, "return !op || op.boardDone && (op.landed || op.cancelled);", "return true;"],
  ["it begins over a player's own move", 3, "app._rollActed || ", ""],
  ["it begins over an open drawer", 3, "app.deckShown || ", ""],
  ["it begins over a page being read", 3, "app._readerIntent || ", ""],
  ["it goes on on any page", 4, "left?.begun && reload", "left?.begun"],
  ["it does not go on where it was reloaded", 4, " || left?.begun && reload", ""],
  ["a shared class is talked over", 4, "&& !app._sharedIncoming, dev", ", dev"],
  ["a name that is no group is played", 4, "if (look != null && !NG_INTRO_GROUPS.includes(look)) return;", ""],
  // (`begin` refuses it too, so in claim 3 this one is not seen)
  ["`today` on request fetches a file", 4, 'if (!got || got.g === "today") return;\n  if (!dev', "if (!got) return;\n  if (!dev"],
  ["Settings waits for a hand there is none of", 4, "if (!now && !await settled", "if (!await settled"],
  ["the line is drawn as the test's own", 5, 'dev.draw("asked")', 'dev.draw("auto")'],
  ["`today` gets the line", 5, 'if (!got || got.g === "today" || !here()) return;', "if (!got || !here()) return;"],
  // (that it comes on one page only is the draw's own rule, "never drawn again": tests/intro_draw.test.mjs)
  ["the line under a shared class", 5, "return app._sharedIncoming ?", "return false ?"],
  ["the line takes room in the article", 5, "r.root.prepend(line);", "r.body.prepend(line);"],
  ["the line is in the flow", 5, "position:absolute;top:8px", "top:8px"],
  ["the line stays over a roll", 5, "function () { off(); return leave.call(this); }", "function () { return leave.call(this); }"],
  ["the line's end keeps the reader from ending", 5, "off(); return leave.call(this);", "off();"],
  ["the line leaves its own way out behind", 5, " r.leaveReading = leave; }", " }"],
  ["the line stays on another page", 5, "new MutationObserver(off)", "new MutationObserver(() => {})"],
  ["it watches on when the line is gone", 5, " other.disconnect();", ""],
  ["the line over the opening", 5, ' !== "true" || !opened(app); i++', ' !== "true"; i++'],
  ["the line where nobody reads", 5, "&& app._readerIntent && r.body", "&& r.body"],
  ["the line on a page opened meanwhile", 5, "&& r.body === page && page?.isConnected", "&& page"],
  ["the line before the article stands", 5, 'r?.root.dataset.readerReady !== "true"', "!r"],
  ["a press that nothing remembers", 5, "if (dev.begin()) new Intro", "new Intro"],
];
const only = process.argv.slice(2), work = mkdtempSync(join(tmpdir(), "intro-core-")); let bad = 0, ran = 0;
function run(text) {
  const dir = mkdtempSync(join(work, "m-")); mkdirSync(join(dir, "neural/src"), { recursive: true }); mkdirSync(join(dir, "tests"));
  writeFileSync(join(dir, "neural/src/intro.src.js"), text); cpSync(ROOT + "neural/src/intro-draw.src.js", join(dir, "neural/src/intro-draw.src.js")); cpSync(ROOT + "tests/intro_core.test.mjs", join(dir, "tests/intro_core.test.mjs")); cpSync(ROOT + "package.json", join(dir, "package.json"));
  return new Promise((done) => execFile(process.execPath, ["--test", "--test-reporter=tap", "tests/intro_core.test.mjs"], { cwd: dir, timeout: 40000 }, (e, out = "") => done(read(out))));
}
function read(out) {
  return { ok: [...out.matchAll(/^ok \d+ - (\d+)\./gm)].map((m) => +m[1]), red: [...out.matchAll(/^not ok \d+ - (\d+)\./gm)].map((m) => +m[1]) };
}
try {
  const clean = await run(src);
  if (clean.ok.length !== TESTS || clean.red.length) { console.error("the file itself is not green:", clean); process.exit(2); }
  // five side by side: the tests mostly wait, so together they cost hardly more than one
  const todo = M.filter(([name]) => !only.length || only.some((o) => name.includes(o)));
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let m; (m = todo.shift());) {
      const [name, want, a, b] = m; ran++;
      if (src.split(a).length !== 2) { bad++; console.log("NO SINGLE MATCH", name); continue; }
      const { red } = await run(src.replace(a, () => b)), hit = red.includes(want); if (!hit) bad++;
      console.log(hit ? "killed  " : "SURVIVED", `${want}. ${name}${hit ? "" : `   (red: ${red.join(", ") || "none"})`}`);
    }
  }));
} finally { rmSync(work, { recursive: true, force: true }); }
console.log(`${ran - bad} of ${ran} killed`); process.exit(bad || !ran ? 1 : 0);
