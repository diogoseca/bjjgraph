// MUTANTS OF THE INTRODUCTION'S CORE (v1.430.0), neural/src/intro.src.js: each is one change of one claim of tests/intro_core.test.mjs and
// must turn that claim's test red. Every mutant runs in a folder of its own, so the tree is never touched. Run: node tests/artifacts/intro_core_mutants.mjs
// What the browser shows is e2e/journeys/introduction.spec.ts, whose mutants stand in its own header.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)), TESTS = 10, source = (f) => readFileSync(ROOT + `neural/src/${f}.src.js`, "utf8");
// [what breaks, the test that must see it, the text as it is, the text as broken, the file if it is not intro.src.js]
const M = [
  ["a try is counted after the file ran", 1, "|| !dev.begin()) return free();", ") return free(); await import(app._appAsset(TELLING)); if (!dev.begin()) return free();"],
  ["a file that fails is not told", 2, "dev.leave(make ? \"busy\" : make === 0 ? \"late\" : \"failed\"); return free();", "return free();"],
  ["a file that fails holds the opening to its limit", 2, "dev.leave(make ? \"busy\" : make === 0 ? \"late\" : \"failed\"); return free();", "dev.leave(make ? \"busy\" : make === 0 ? \"late\" : \"failed\"); return;"],
  ["a device through with it holds the opening", 2, "if (app.introDone || !g) return free();", "if (app.introDone) return free();"],
  ["the file is not fetched ahead", 3, " document.head.append(ahead);", ""],
  ["the file runs ahead", 3, "ahead.rel = \"modulepreload\";", "ahead.rel = \"modulepreload\"; import(app._appAsset(TELLING));"],
  ["`today` fetches a file ahead", 3, "if (g !== \"today\") { const ahead", "{ const ahead"],
  ["`today` holds the opening", 3, "if (!got || got.g === \"today\" || !dev.begin()) return free();", "if (got?.g === \"today\") return; if (!got || !dev.begin()) return free();"],
  ["over a page that starts nothing", 3, "app._refPage || ", ""],
  ["a shared class is talked over", 3, "!!(app._refPage || app._sharedIncoming ||", "!!(app._refPage ||"],
  ["over a staged board", 3, "app._staged != null || ", ""],
  ["over a place somebody stands in", 3, "app.currentPos != null || ", ""],
  ["over an open drawer", 3, "app.deckShown || ", ""],
  ["over a page being read", 3, "app._readerIntent || app.modalRef", "app.modalRef"],
  ["over a window that is open", 3, " || app.modalRef.current?.style.display === \"flex\"", ""],
  ["an app that is gone draws", 3, "if (app.__ngDestroyed || look != null", "if (look != null"],
  ["a name that is no group is drawn for", 3, " || look != null && !NG_INTRO_GROUPS.includes(look)) return free();", ") return free();"],
  ["it begins over what the player has opened meanwhile", 4, "if (!make || busy(app)) {", "if (!make) {"],
  ["the app lands somewhere of its own too", 4, "free(); app.introDone = true;", "free();"],
  ["it does not know that it is the first landing", 4, "got.s, true);", "got.s);"],
  ["a reload begins at the start", 4, "story.play(make, got.s, true)", "story.play(make, 0, true)"],
  ["a reload fetches nothing", 4, "dev.coming(left)", "dev.coming()"],
  ["`today` on request fetches a file", 4, "if (g === \"today\" || !dev.begin()) return;", "if (!dev.begin()) return;"],
  ["a name that is no group draws somebody", 5, "  if (look != null && !NG_INTRO_GROUPS.includes(look)) return;\n", ""],
  ["the reader asks on the front page too", 4, "if (location.pathname === \"/\") return;", ""],
  ["drawn before the app is ready", 3, "await new Promise((ready) => { app._introHold = () => { over ||= real(LATE).then(() => { free(); return 0; }); ready(); return true; }; });", "app._introHold = () => true; over = real(LATE).then(() => { free(); return 0; });"],
  ["the opening is held past its limit", 4, "over ||= real(LATE).then(() => { free(); return 0; });", "over ||= real(LATE).then(() => 0);"],
  ["twice the limit", 4, "const LATE = 1500;", "const LATE = 3000;"],
  ["it lets go by frames, not by the clock", 4, "ready(); return true; }; });", "ready(); return (app.frames = (app.frames || 0) + 1) < 3; }; });"],
  ["a file that never comes is never told", 4, "await Promise.race([over, story.load(got.g)])", "await story.load(got.g)"],
  ["late is told as failed", 4, "make === 0 ? \"late\" : \"failed\"", "\"failed\""],
  ["the wait has no word", 4, "if (app._introHold) word =", "if (0) word ="],
  ["the word at once, for a wait nobody notices", 4, ".append(line), 350);", ".append(line), 0);"],
  ["the word stays", 4, "clearTimeout(word); line.remove(); };", "clearTimeout(word); };"],
  ["the word comes though the story has begun", 4, "clearTimeout(word); line.remove(); };", "line.remove(); };"],
  ["it draws under an opening that went on without it", 4, "if (app.introDone || !g) return free();", "if (!g) return free();"],
  ["the line is drawn as the test's own", 5, 'dev.draw("asked")', 'dev.draw("auto")'],
  ["`today` gets the line", 5, 'if (!got || got.g === "today" || !here()) return;', "if (!got || !here()) return;"],
  // (that it comes on one page only is the draw's own rule, "never drawn again": tests/intro_draw.test.mjs)
  ["the line under a shared class", 5, 'if (!app._sharedIncoming) await offer', 'await offer'],
  ["the line takes room in the article", 5, "r.game.prepend(line);", "r.body.prepend(line);"],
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
  ["a press that nothing remembers", 5, 'if (g === "today" || !dev.begin()) return;', 'if (g === "today") return;'],
  ["a reload forgets the line that was pressed", 5, "got = left ? again && left :", "got = left ? null :"],
  ["the pressed line on every page", 5, '[0]?.type === "reload"', "[0]"],
  ["the front page's story on an article", 5, 'left.how === "asked" && ', ""],
  ["the line a second time", 5, "left?.begun && left.how", "left?.how"],
  ["the move's origin is told too", 6, '.replace(/ from ((?! failed$| was countered$).)+/i, "")', ""],
  ["the origin takes the verb with it", 6, "((?! failed$| was countered$).)+", ".+"],
  ["two facts in one line", 6, '.replace(/: .*/, "")', ""],
  ["where the opponent's move led is said twice", 6, '(/^It /.test(text) ? "" : text)', "text"],
  ["whatever the app says is told", 6, '/^(You go|Opponent goes) for$/.test(kicker) ? kicker + " " + text : ""', 'kicker + " " + text'],
  ["a reload begins the asked story at its start", 5, "tell(app, dev, got); };", "tell(app, dev, { ...got, s: 0 }); };"],
  ["who opened something of their own is told as a skip", 4, "dev.leave(make ? \"busy\" : make === 0", "dev.leave(make ? \"skip\" : make === 0"],
  ["the layer stands before the net", 7, "try { this.mount(); this.teller = make(this); await", "this.mount(); try { this.teller = make(this); await"],
  ["the telling is made before the net", 7, "try { this.mount(); this.teller = make(this); await", "this.mount(); this.teller = make(this); try { await"],
  ["broken before its place: the opening is not given back", 7, "if (this.first && a.currentPos == null) a.introDone = false;", ""],
  ["broken at its place: a second beginning", 7, "if (this.first && a.currentPos == null)", "if (this.first)"],
  ["asked for and broken: a roll nobody began", 7, "if (this.first && a.currentPos == null)", "if (a.currentPos == null)"],
  ["a slow file takes away what was begun", 8, "make && at() === was", "make"],
  ["...a place", 8, "location.pathname, app.currentPos, app._staged", "location.pathname, app._staged"],
  ["...a place staged", 8, "app.currentPos, app._staged, app._execution", "app.currentPos, app._execution"],
  ["...a move", 8, "app._staged, app._execution?.idx].join", "app._staged].join"],
  ["...another page", 8, "[location.pathname, app.currentPos, app._staged", "[app.currentPos, app._staged"],
  ["...and is told as failed", 8, "dev.leave(make ? \"busy\" : \"failed\")", "dev.leave(\"failed\")"],
  ["an old name in the address begins a story", 10, "look != null && !NG_INTRO_GROUPS.includes(look)) return free();", "0) return free();"],
  ["...and one from Settings", 10, "  if (look != null && !NG_INTRO_GROUPS.includes(look)) return;\n", ""],
  ["a story left in the middle is not watched on another page", 9, "const left = dev.since(); if (!app", "const left = dev.owed(); if (!app"],
  ["...nor on the front page", 9, "left = dev.since(), g = dev.coming(left);", "left = dev.owed(), g = dev.coming(left);"],
  ["...nor there once the app has opened by itself", 9, "  if (app.__ngDestroyed || look != null &&", "  if (app.introDone || app.__ngDestroyed || look != null &&"],
  ["the watch for play elsewhere: a card is no play", 9, "(commit|land_q_answered)", "(land_q_answered)", "intro-draw"],
  ["the watch for play elsewhere: an answer is no play", 9, "(commit|land_q_answered)", "(commit)", "intro-draw"],
  ["the watch for play elsewhere: any beat is play", 9, "if (/^(commit|land_q_answered)$/.test(beat))", "if (1)", "intro-draw"],
  ["the watch for play elsewhere: it stays while the story stands", 9, "    this.off?.();\n", "", "intro-draw"],
  ["the watch for play elsewhere: it stays after its work", 9, "{ self.off(); self.tell(", "{ self.tell(", "intro-draw"],
  ["the watch for play elsewhere: it takes the beats from a story over it", 9, "if (a.fx === mine) if (own)", "if (own)", "intro-draw"],
  ["the watch for play elsewhere: the app does not hear its beat", 9, "return was.call(this, beat, ...x); };\n    this.off", "was.call(this, beat); };\n    this.off", "intro-draw"],
  ["the watch for play elsewhere: it is laid over everybody", 9, "if (!left?.begun) return left;", "", "intro-draw"],
];
const only = process.argv.slice(2), work = mkdtempSync(join(tmpdir(), "intro-core-")); let bad = 0, ran = 0;
function run(text, file = "intro") {
  const dir = mkdtempSync(join(work, "m-")); mkdirSync(join(dir, "neural/src"), { recursive: true }); mkdirSync(join(dir, "tests"));
  for (const f of ["intro", "intro-draw", "intro-ask"]) writeFileSync(join(dir, `neural/src/${f}.src.js`), f === file ? text : source(f)); cpSync(ROOT + "tests/intro_core.test.mjs", join(dir, "tests/intro_core.test.mjs")); cpSync(ROOT + "package.json", join(dir, "package.json")); symlinkSync(ROOT + "graph.json", join(dir, "graph.json"));
  return new Promise((done) => execFile(process.execPath, ["--test", "--test-reporter=tap", "tests/intro_core.test.mjs"], { cwd: dir, timeout: 40000 }, (e, out = "") => done(read(out))));
}
function read(out) {
  return { ok: [...out.matchAll(/^ok \d+ - (\d+)\./gm)].map((m) => +m[1]), red: [...out.matchAll(/^not ok \d+ - (\d+)\./gm)].map((m) => +m[1]) };
}
try {
  const clean = await run(source("intro"));
  if (clean.ok.length !== TESTS || clean.red.length) { console.error("the file itself is not green:", clean); process.exit(2); }
  // ten side by side: the tests mostly wait, so together they cost hardly more than one
  const todo = M.filter(([name]) => !only.length || only.some((o) => name.includes(o)));
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let m; (m = todo.shift());) {
      const [name, want, a, b, file = "intro"] = m, src = source(file); ran++;
      if (src.split(a).length !== 2) { bad++; console.log("NO SINGLE MATCH", name); continue; }
      const { red } = await run(src.replace(a, () => b), file), hit = red.includes(want); if (!hit) bad++;
      console.log(hit ? "killed  " : "SURVIVED", `${want}. ${name}${hit ? "" : `   (red: ${red.join(", ") || "none"})`}`);
    }
  }));
} finally { rmSync(work, { recursive: true, force: true }); }
console.log(`${ran - bad} of ${ran} killed`); process.exit(bad || !ran ? 1 : 0);
