// MUTANTS OF THE INTRODUCTION'S JOURNEY (v1.430.0): each is one change of one claim of e2e/journeys/introduction.spec.ts in the files of the
// story, and must turn that claim red in a browser. The story's files are fetched by themselves, so none of them needs a build of its own:
// this writes ONE throwaway commit on HEAD (never a branch, the tree and the index stay as they are) with one spec file per mutant,
// `zz-intro-<name>.spec.ts`: the journey itself, the one test that must see it, and the changed file put in the served one's place.
// Run: node tests/artifacts/intro_journey_mutants.mjs [names]. It prints the commit, then the spec names; run those specs at that commit:
// every one of them must have exactly one red test, at the claim named here. (No line of a mutant says "ok": a green one is a survivor.)
// THE CHANGED FILE HAS TO REACH THE PAGE, AND SAYS SO. The harness lays routes of its own over everything as it boots, and the last one laid
// answers first: a route laid before the boot was never asked, and in the first run 66 of 67 mutants were green for that alone. It is laid
// after the boot's now (`beforeNavigate`), and a mutant whose file was not fetched is red at "the changed file was served", which is no claim.
// OUT, because what they took away changes nothing a story can show: the second way to see that one is caught (a `land` as the defender: inside a
// story only the opponent's finish leads there, and that one says `caught`); `beginPlay` before a story from an article (the roll that opens the
// story leaves the reading by itself); "It ..." said twice (the core list has it, test 6); a digit let through before a side is picked (the
// app plays no card of a hand that is held back).
// NOT COVERED by a journey, so no row: the wait for the reader to place the hand before its words come (`_rowsPlaced` in `move`), a name tag on the title at a desk (none comes near it at 1280 x 800), the room for the place's name at the
// last map's right edge (the names there stand far from it), the room for Skip where the map's name tags are laid (at 1440 x 900 none comes near it), and the loose row of moves before the reader has taken it in (too short to be seen).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)), only = process.argv.slice(2), work = mkdtempSync(join(tmpdir(), "intro-journey-"));
const FILM = "film: a newcomer", MAP = "map: a newcomer", KEYS = "the keyboard alone", SET = "Settings shows it once more", ART = "an article is not stopped", LINE = "the quiet line takes no room", WRONG = "the other side and a missed needle", BACK = "left in the middle", MOST = "map: the move people try most", LATE = "a file that is late", WIDE = ": nothing of the page stands in its picture", LEFT = "film: it ends in the game, after a move that was countered", MOVING = ": the first press on Skip ends it";
// [name, the file, the test, the claim that must be red, the text as it is, the text as broken]
const M = [
  ["clock", "intro", WRONG, "keeps all its time", 'this.over("_tickDecision", () => () => {});', ""],
  ["news", "intro", FILM, "the app's own line of it is away", "this.run = true; this.now(this.last);", 'this.run = true; this.now(this.last); this.show("news");'],
  ["told", "intro", FILM, "premise: the map wrote names while a line", "this.root.append(e); this.live", "this.live"],
  ["works", "intro", FILM, "what the move does is told", "if (this.hit) this.now(`Your ${name} works`);", ""],
  ["works-overwritten", "intro", MOST, "what the move does is told", "if (this.hit) await this.nap(1500, true);", ""],   // (the place comes with the verdict, v1.433.0)
  ["where", "intro", WRONG, "what the move does is told", 'this.now("You are " + this.end);', ""],
  ["away", "intro", "film: it ends in the game, after caught", "the picture goes with the move", 'if (!this.hit || n.ty !== "submissions") a.releaseCamera();', ""],
  ["nameless", "intro", "light: a missed needle", "the place one is in now has its name", "    this.caught = caught;\n", ""],
  ["veiled", "intro", "light: a missed needle", "the place one is in now has its name", " && !(b.r - b.l >= cv.width && b.b - b.t >= cv.height)", ""],
  ["black", "intro-light", "light: a newcomer", "is under", "S.rad = rad; return dark(1);", "S.rad = rad; S.w = S.h = 0; return dark(1);"],
  ["marks", "intro", SET, "the map's edge has no marks", "a._pins?.clear(); a._marks = []; return () => null;", "return a._edge;"],
  ["torn", "intro", FILM, "no marks while a story stands", 'this.over("_edge", () => { a._pins?.clear(); a._marks = []; return () => null; });', ""],
  ["nomarks", "intro", FILM, "the marks along the map's edges come once the story is over", 'if (!a._edge && a._beltArtLoad) import(', 'if (0) import('],
  ["cutname", "intro-light", "light: a missed needle", "the whole name of where you are is in the light", "T.nameEnd() + 22", "0"],
  ["swing", "intro", FILM, "a win is shown where it happens", 'if (!this.hit || n.ty !== "submissions") a.releaseCamera();', "a.releaseCamera();"],
  ["lies", "intro", "light: a newcomer", "stands low, under the picture", "innerHeight * 0.76; }", "innerHeight * 0.3; }"],
  ["onbar", "intro-film", FILM, "in the film on its own bar", "low: edge + 26,", "low: edge - 60,"],
  ["still", "intro-map", MAP, "every title and line is on the screen", 'y)) + "px"; return e;', 'y)) + "px"; { const q = T.here(), [x0, y0] = T.xy(q), go = () => { const [x1, y1] = T.xy(q); e.style.transform = `translate(${x1 - x0}px,${y1 - y0}px)`; if (e.isConnected) requestAnimationFrame(go); }; go(); } return e;'],
  ["number", "intro", FILM, "the number the words speak of", "i < 40 && none()", "0 && none()"],
  ["dumb", "intro", WRONG, "a number is spoken of where there is one", "this.dumb = none();", "this.dumb = false;"],
  ["wide", "intro", MAP, "own place is on the last map", "return c + (s - Math.min(hi, Math.max(lo, s))) * z;", "return c;"],
  ["drawer", "intro", SET, "the drawer Settings stood in", "if (a.deckShown) a.setDeckOpen(false);", ""],
  ["frame", "intro", FILM, "nothing of the question's card", ".ng-landcard,.ng-landstack,[data-land-nav]", ".ng-landcard,[data-land-nav]"],
  ["hides", "intro", FILM, "toEqual", "root.remove(); style.remove(); this.hides.remove();", "root.remove(); style.remove();"],
  ["undone", "intro", FILM, "toEqual", "if (own) a[name] = was; else delete a[name];", ""],
  ["keys", "intro", "with less motion", "a card keeps its digit", 'if (this.free && /^([1-9]|', 'if (0 && /^([1-9]|'],
  ["esc", "intro", KEYS, "", 'if (e.key === "Escape") this.leave("skip"); else if', 'if (e.key === "Escape") 0; else if'],
  ["resume", "intro", BACK, "What you know", "Math.min(passed + 1, NG_INTRO_STEPS)", "1"],
  ["calm", "intro", "with less motion", "Arrows out", "Arrows out are", "Pulses out are"],
  ["flow", "intro", LINE, "moved", "position:absolute;top:8px", "top:8px"],
  ["over", "intro", LINE, "under", "position:absolute;top:8px;right:8px", "position:absolute;top:40%;left:40%"],
  ["miss", "intro", WRONG, "Not this time", 'this.hit === false ? "miss"', 'this.hit === false ? "hit"'],
  ["asked", "intro", ART, "", "position:absolute;top:8px;right:8px", "position:absolute;top:8px;left:50%;width:20px;overflow:hidden"],
  ["names", "intro", LINE, '"names": false', "r.game.prepend(line);", "r.root.prepend(line);"],
  ["fade", "intro", LINE, '"names": false', "margin:0;opacity:1", "margin:0"],
  ["centre", "intro", "light: a newcomer", "does not lie over the move's name", 'this.over("showCenter", () => () => {});', ""],
  ["gold", "intro-light", "light: a newcomer", "a colour of its own", "color:#ffe7a6!important}", "color:#ffe7a6}"],
  ["foot", "intro-map", MAP, "the words of step 1 are on the screen", "Math.min(H - 10 - e.offsetHeight, y)", "y"],
  ["carried", "intro-map", MAP, "words stand still", "if (f) { untag(); ", "if (f) { "],
  ["flyin", "intro-map", MAP, "every title and line is on the screen", '"ngm-tag", `<span class="ngi-in">', '"ngm-tag ngi-in", `<span>'],
  ["near", "intro-map", MAP, "the names are those of the moves people try most", ".sort((p, q) => q.w - p.w), often", ".sort((p, q) => Math.hypot(p.n.x - c.x, ly(p.n) - ly(c)) - Math.hypot(q.n.x - c.x, ly(q.n) - ly(c))), often"],
  ["rare", "intro-map", MOST, "no name on a move hardly anybody tries", "(q) => q.w >= 3)", "(q) => q.w >= 0)"],
  ["share", "intro-map", MOST, "there is a choice", " * 1e4 / (a.nodes[o.idx].cal?.successRate || 100)", " * 1e2"],
  ["tagwide", "intro-map", MAP, "every name tag has room", '"99%").width) + 44;', '"99%").width) + 8;'],
  ["dash", "intro-map", MAP, "a number that is not worked out yet", "if (/\\d/.test(p)) {", "{"],
  ["forget", "intro-map", MAP, "a number once written stays", "if (/\\d/.test(p)) {", 'if (!/\\d/.test(p)) b.querySelector("b").textContent = ""; else {'],
  ["first", "intro", FILM, "nothing of a landing shows", 'if (this.first) { this.hush(...all.filter((k) => k !== "chrome")); this.fade("chrome"); }', "if (this.first) {}"],
  ["twice", "intro", MAP, "the story's own place is the first thing that lands", "free(); app.introDone = true;", "free();"],
  ["held", "intro", LATE, "the opening goes on without it", "const LATE = 1500;", "const LATE = 1e6;"],
  ["word", "intro", LATE, "has a word on the map", "if (app._introHold) word =", "if (0) word ="],
  ["second", "intro", LATE, "", "await Promise.race([over, story.load(got.g)])", "await story.load(got.g)"],
  ["url", "intro", FILM, "the address stays the front page's", 'this.over("_syncUrl", () => (idx) => { this.url = idx; });', ""],
  ["urlend", "intro", FILM, "the place's own when it is over", "if (this.url != null) a._syncUrl(this.url, this.first);", ""],
  ["role", "intro", KEYS, "no such label", "a._camOpen = this.pair", "this.pair"],
  ["under", "intro-map", KEYS, "every name tag stands clear", "if (more?.tag && word) word.after(e); else root.prepend(e);", "root.prepend(e);"],
  ["tagkeys", "intro-map", KEYS, "the first name tag has the keys", 'root.querySelector(".ngm-tag")?.focus({ preventScroll: true });', ""],
  // the choice of a side, v1.430.3
  ["shown", "intro", FILM, "no question, answer or clock of one", "await this.rest(); await t.say(3);", 'await this.rest(); this.show("land"); await t.say(3); this.hush("land");'],
  ["place", "intro-light", "light: a newcomer", "never called a place", '"Tap to go on"],', '"Tap your place"],'],
  // the film's end is the game, v1.435.9 (until then a screen of credits, whose two rows these follow)
  ["screen", "intro-film", FILM, "the film ends in the game, with nothing to press away", "await clear(); await bars(false); return", "await clear(); await bars(false); await T.press(null); return"],
  ["byitself", "intro-film", LEFT, "the film ends in the game, with nothing to press away", "T.nap(3200, true)", "T.nap(1e6, true)"],
  ["goldline", "intro-film", FILM, "the gold line at the foot reaches its end", "await bars(true); far(6);", "await bars(true);"],
  ["endtold", "intro-film", FILM, "its end is told aloud, in one short line", 'return a._reader?.say("The introduction is over. The game is yours.");', "return;"],
  ["nextroll", "intro", FILM, "after a win the next roll is under way", "if (a.endZoom) { a.endZoom = false; a.startRoll(); }", ""],
  ["framed", "intro-film", LEFT, "the film's last flight goes to where the app itself frames the place", "T.back(); await clear();", "T.home(); await clear();"],
  ["nearer", "intro", "film" + WIDE, "the film's last flight goes to where the app itself frames the place", "a.paused = false; this.home(); a.paused = was;", "this.home();"],
  ["jumps", "intro", WRONG, "the cards stand still from the first frame", 'a.requestFrame("intro"); a._reader?.layoutNow();', 'a.requestFrame("intro");'],
  // Skip is a button one sees, and the page's list of contents is not in the picture, v1.435.9
  ["index", "intro", "film" + WIDE, "nothing of the page that is not the story's", ",.ng-reader-toc", ""],
  ["indexlight", "intro", "light" + WIDE, "nothing of the page that is not the story's", ",.ng-reader-toc", ""],
  ["edgeless", "intro", FILM, "Skip is a button one sees", "border:1.5px solid rgba(242,243,247,.55);border-radius:22px", "border:0;border-radius:22px"],
  ["skiplow", "intro", FILM, "Skip is a button one sees", "top:10px;height:44px", "top:10px;height:36px"],
  ["skipunder", "intro", FILM, "Skip", "font-weight:700;z-index:9}", "font-weight:700;z-index:-1}"],
  ["skipname", "intro", "map" + WIDE, "Skip is a button one sees", '"[data-words],.ngi-skip"', '"[data-words]"'],
  ["skiptwice", "intro", "map" + MOVING, "", 'skip.onclick = () => this.leave("skip");', 'let k = 0; skip.onclick = () => k++ && this.leave("skip");'],
  ["notreal", "intro", MAP, "stands on the side they picked", "i !== own && this.deal(", "0 && this.deal("],
  ["redeal", "intro", FILM, "who keeps their side keeps their roll", "i !== own && this.deal(", "this.deal("],
  ["swapped", "intro", FILM, "the two sides, in the app's own words", "p.y - q.y", "q.y - p.y"],
  ["far", "intro", MAP, "an orb is large enough for a finger", "z = 6.8 / (", "z = 13.6 / ("],
  ["offorb", "intro", MAP, "each press lies on its own orb", "x - w / 2, y - w / 2, w, w", "x - w / 2, y, w, w"],
  ["sidekept", "intro", BACK, "the side picked is still theirs", 'this.dev.side || "top"', '"top"'],
  ["owntab", "intro", KEYS, "Enter keeps the side one stands on", "btns[own].focus({ preventScroll: true });", "0;"],
  ["turn", "intro", "a phone turned in the middle", "", "Math.abs(innerWidth - W) > W / 8 || innerHeight < H * 0.8", "false"],
  ["bars", "intro", "a phone turned in the middle", "390 x 560", "innerHeight < H * 0.8", "innerHeight < H"],
  ["study", "intro", "Settings shows it with the opponent Off", "It worked", "const ENDS = [\"land\", \"roll_end\", \"study_finish\"];", "const ENDS = [\"land\", \"roll_end\"];"],
  ["breaks", "intro", "a story that breaks as it starts", "", "try { this.mount(); this.teller = make(this); await", "this.mount(); this.teller = make(this); try { await"],
  ["empty", "intro", "a story that breaks as it starts", "a place, and a hand to play", "if (this.first && a.currentPos == null) a.introDone = false;", ""],
  ["again", "intro", "a story that breaks in the middle", "one landing, no second beginning", "if (this.first && a.currentPos == null)", "if (this.first)"],
  ["attack", "intro", "an attack and its finish played elsewhere", "no story over a player's game", "const left = dev.since(); if (!app", "const left = dev.owed(); if (!app"],
  ["way", "intro", "film: the opponent's way", "keeps clear of the film's upper bar", "if (!this.run) return r;", "return r;"],
  ["filmpress", "intro", "a film opened from a card", "its X closes it", " || a._filmTheater || ", " || "],
  ["filmkeys", "intro", "a film opened from a card", "Escape closes the film", "if (a._filmTheater) return;", ""],
  ["result", "intro", FILM, "the place one is in now has its name", "if (at) a.pulse = null; a.endZoom = false;", "if (at) a.pulse = null;"],
];

const git = (...a) => execFileSync("git", a, { cwd: ROOT, env: { ...process.env, GIT_INDEX_FILE: join(work, "index") }, maxBuffer: 1e8 }).toString().trim();
const put = (path, text) => { const f = join(work, "blob"); writeFileSync(f, text); git("update-index", "--add", "--cacheinfo", "100644," + git("hash-object", "-w", f) + "," + path); };
let spec = readFileSync(ROOT + "e2e/journeys/introduction.spec.ts", "utf8"), bad = 0; const at = "type W = any", names = [];
for (const [a, b] of [[at, at], ["...boot })\n", "...boot, beforeNavigate: async (p: Page) => { await zzServe(p); await (boot as any).beforeNavigate?.(p) } })\n"], [': r.abort() })\n    for (const [path, g]', ': r.abort() }); await zzServe(page)\n    for (const [path, g]']]) {
  if (spec.split(a).length !== 2) throw Error("the journey has no single place for the mutant's hook: " + a); spec = spec.replace(a, () => b);
}
try {
  git("read-tree", "HEAD");
  for (const [name, file, title, claim, a, b] of M) {
    if (only.length && !only.includes(name)) continue;
    const src = readFileSync(ROOT + `neural/src/${file}.src.js`, "utf8"); if (src.split(a).length !== 2) { bad++; console.error("NO SINGLE MATCH", name); continue; }
    const js = execFileSync(ROOT + "source/node_modules/.bin/esbuild", ["--bundle", "--format=esm", "--target=es2020", "--minify", "--charset=utf8", "--log-level=error"], { cwd: ROOT + "neural/src", input: src.replace(a, () => b) }).toString();
    const top = `// ${name}: must be red at "${claim}"\nimport { readFileSync as zzRead } from "node:fs"\nconst ZZ = zzRead(__dirname + "/zz-intro/${name}.txt", "utf8")\n`;
    const hook = `\ntest.beforeEach(({}, info) => { test.skip(!info.title.startsWith(${JSON.stringify(title)})) })\nlet zz = 0; const zzServe = (p: Page) => p.route("**/app/${file}.js*", (r) => { zz++; return r.fulfill({ status: 200, contentType: "text/javascript", body: ZZ }) })\ntest.afterEach(({}, info) => { if (info.status !== "skipped") expect(zz, "the changed file was served").toBeGreaterThan(0) })\n`;
    put(`e2e/journeys/zz-intro/${name}.txt`, js); put(`e2e/journeys/zz-intro-${name}.spec.ts`, top + spec.replace(at, () => hook + at)); if (names.includes("zz-intro-" + name)) throw Error("two mutants of one name, and only the last would run: " + name); names.push("zz-intro-" + name);
  }
  if (names.length) { console.log(git("commit-tree", git("write-tree"), "-p", git("rev-parse", "HEAD"), "-m", "never merged, only so that the browser tests run")); console.log(names.join(",")); }
} finally { rmSync(work, { recursive: true, force: true }); }
process.exit(bad || !names.length ? 1 : 0);
