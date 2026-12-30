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
// NOT COVERED by a journey, so no row: the wait for the reader to place the hand before its words come (`_rowsPlaced` in `move`) and the loose row of
// moves before the reader has taken it in (too short to be seen).
// v1.436.5: the rows of `light` and `map` left with their files; those of what both groups still share look at the film now.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)), only = process.argv.slice(2), work = mkdtempSync(join(tmpdir(), "intro-journey-"));
const WATCH = "watch: a newcomer", PICK = "pick: a newcomer", ONE = "watch: it asks for one press", TWO = "pick: it asks for two presses", SIDE = "the other side and a move that is countered", PLACE = "watch: it ends in the game, after a move that worked", MISS = "pick: it ends in the game, after the move, and the opponent escaped", STAYED = "watch: it ends in the game, after a miss on both sides", CAUGHT = "watch: it ends in the game, after caught", OUT = "pick: it ends in the game, after caught";
const KEYS = "the keyboard alone", CALM = "with less motion the story", SET = "Settings shows it once more", AWAY = "moves put away", ART = "an article is not stopped", LINE = "the quiet line takes no room", BACK = "left in the middle", LATE = "a file that is late", WIDE = ": nothing of the page stands in its picture", MOVING = ": the first press on Skip ends it";
// [name, the file, the test, the claim that must be red, the text as it is, the text as broken]
const M = [
  // what the move does is told, and the picture goes with it
  ["clock", "intro", SIDE, "keeps all its time", 'this.over("_tickDecision", () => () => {});', ""],
  ["news", "intro", WATCH, "the app's own line of it is away", "this.mute = false; this.now(this.last);", 'this.mute = false; this.now(this.last); this.show("news");'],
  ["told", "intro", WATCH, "premise: the map wrote names while a line", "this.root.append(e); this.live", "this.live"],
  ["works", "intro", WATCH, "what the move does is told", "if (this.hit) this.now(`Your ${name} works`);", ""],
  ["works-overwritten", "intro", PLACE, "what the move does is told", "if (this.hit) await this.nap(1500, true);", ""],   // (the place comes with the verdict, v1.433.0)
  ["where", "intro", SIDE, "what the move does is told", 'this.now("You are " + this.end);', ""],
  ["away", "intro", CAUGHT, "the picture goes with the move", 'if (!this.hit || n.ty !== "submissions") a.releaseCamera();', ""],
  ["nameless", "intro", CAUGHT, "the place one is in now has its name", "at = this.caught && p?.done", "at = 0"],
  ["veiled", "intro", CAUGHT, "the place one is in now has its name", " && !(b.r - b.l >= cv.width && b.b - b.t >= cv.height)", ""],
  ["swing", "intro", WATCH, "a win is shown where it happens", 'if (!this.hit || n.ty !== "submissions") a.releaseCamera();', "a.releaseCamera();"],
  ["onbar", "intro-film", WATCH, "stands low, under the picture, on the film's own bar", "low: edge + 26,", "low: edge - 60,"],
  ["centre", "intro", WATCH, "does not lie over the move's name", 'this.over("showCenter", () => () => {});', ""],
  ["result", "intro", WATCH, "the place one is in now has its name", "if (at) a.pulse = null; a.endZoom = false;", "if (at) a.pulse = null;"],
  ["way", "intro", "the opponent's way", "keeps clear of the film's upper bar", "if (!this.run) return r;", "return r;"],
  ["miss", "intro", SIDE, "Not this time", 'this.hit === false ? "miss"', 'this.hit === false ? "hit"'],
  // what is held back, and given back
  ["marks", "intro", SET, "the map's edge has no marks", "a._pins?.clear(); a._marks = []; return () => null;", "return a._edge;"],
  ["torn", "intro", WATCH, "nothing of the story is left", 'this.over("_edge", () => { a._pins?.clear(); a._marks = []; return () => null; });', ""],
  ["nomarks", "intro", WATCH, "the marks along the map's edges come once the story is over", 'if (!a._edge && a._beltArtLoad) import(', 'if (0) import('],
  ["drawer", "intro", SET, "the drawer Settings stood in", "if (a.deckShown) a.setDeckOpen(false);", ""],
  ["frame", "intro", WATCH, "nothing of the question's card", ".ng-landcard,.ng-landstack,[data-land-nav]", ".ng-landcard,[data-land-nav]"],
  ["shown", "intro", WATCH, "nothing of the page that is not the story's is seen", "await this.rest(); await t.say(3);", 'await this.rest(); this.show("land"); await t.say(3); this.hush("land");'],
  ["hides", "intro", WATCH, "nothing of the story is left", "root.remove(); style.remove(); this.hides.remove();", "root.remove(); style.remove();"],
  ["undone", "intro", WATCH, "toEqual", "if (own) a[name] = was; else delete a[name];", ""],
  ["index", "intro", "watch" + WIDE, "nothing of the page that is not the story's", ",.ng-reader-toc", ""],
  ["header", "intro-film", WATCH, "nothing of the page that is not the story's is seen", "[data-choice-group]>div:first-child,[data-hand-close]{visibility:hidden!important}", ""],
  // the beginning, the address, the page left and loaded again
  ["first", "intro", WATCH, "nothing of a landing shows", 'if (this.first) { this.hush(...all.filter((k) => k !== "chrome")); this.fade("chrome"); }', "if (this.first) {}"],
  ["twice", "intro", PICK, "the story's own place is the first thing that lands", "free(); app.introDone = true;", "free();"],
  ["held", "intro", LATE, "the opening goes on without it", "const LATE = 1500;", "const LATE = 1e6;"],
  ["word", "intro", LATE, "has a word on the map", "if (app._introHold) word =", "if (0) word ="],
  ["second", "intro", LATE, "", "await Promise.race([over, story.load(got.g)])", "await story.load(got.g)"],
  ["url", "intro", WATCH, "the address stays the front page's", 'this.over("_syncUrl", () => (idx) => { this.url = idx; });', ""],
  ["urlend", "intro", PLACE, "the address is the place's own as soon as it is over", "if (this.url != null) a._syncUrl(this.url, this.first);", ""],
  ["resume", "intro", BACK, "Every technique", "Math.min(passed + 1, NG_INTRO_STEPS)", "1"],
  ["sidekept", "intro", BACK, "the side picked is still theirs", 'this.dev.side || "top"', '"top"'],
  ["turn", "intro", "a phone turned in the middle", "", "Math.abs(innerWidth - W) > W / 8 || innerHeight < H * 0.8", "false"],
  ["bars", "intro", "a phone turned in the middle", "390 x 560", "innerHeight < H * 0.8", "innerHeight < H"],
  ["breaks", "intro", "a story that breaks as it starts", "", "try { this.mount(); this.teller = make(this); await", "this.mount(); this.teller = make(this); try { await"],
  ["empty", "intro", "a story that breaks as it starts", "a place, and a hand to play", "if (this.first && a.currentPos == null) a.introDone = false;", ""],
  ["again", "intro", "a story that breaks in the middle", "one landing, no second beginning", "if (this.first && a.currentPos == null)", "if (this.first)"],
  ["attack", "intro", "an attack and its finish played elsewhere", "no story over a player's game", "const left = dev.since(); if (!app", "const left = dev.owed(); if (!app"],
  ["role", "intro", KEYS, "the side stands clear over the name", "a._camOpen = this.pair", "this.pair"],
  // the quiet line on an article, and a film opened over the story
  ["flow", "intro", LINE, "moved", "position:absolute;top:8px", "top:8px"],
  ["over", "intro", LINE, "under", "position:absolute;top:8px;right:8px", "position:absolute;top:40%;left:40%"],
  ["names", "intro", LINE, '"names": false', "r.game.prepend(line);", "r.root.prepend(line);"],
  ["fade", "intro", LINE, '"names": false', "margin:0;opacity:1", "margin:0"],
  ["asked", "intro", ART, "", "position:absolute;top:8px;right:8px", "position:absolute;top:8px;left:50%;width:20px;overflow:hidden"],
  ["filmpress", "intro", "a film opened from a card", "its X closes it", " || a._filmTheater || ", " || "],
  ["filmkeys", "intro", "a film opened from a card", "Escape closes the film", "if (a._filmTheater) return;", ""],
  // the two sides
  ["order", "intro", WATCH, "the upper dot blinks with the first half of the line", "for (const i of [0, 1]) if (this.calm)", "for (const i of [1, 0]) if (this.calm)"],
  ["unlit", "intro", WATCH, "and then the upper stays lit", "this.lit(0); await this.nap(2450, true);", "await this.nap(2450, true);"],
  ["oneblinks", "intro", PICK, "both dots blink", "this.lit(k % 2);", "this.lit(0);"],
  ["still", "intro", CALM, "a still ring at both", "if (this.calm) this.lit(0, 1); else for", "if (0) this.lit(0, 1); else for"],
  ["chosen", "intro", PICK, "no side has the keys", "e.tabIndex = -1; e.focus({ preventScroll: true });", "btns[own].focus({ preventScroll: true });"],
  ["larger", "intro", PICK, "neither dot is drawn as the one stood on", "of(e.firstChild, d + 4);", "of(e.firstChild, i ? d + 4 : d + 14);"],
  ["mouse", "intro", "watch" + WIDE, "the side one starts on is written from the first", 'this.over("_updateHover", () => () => { a._hover = null; });', ""],
  ["said", "intro", TWO, "no side is written before it is picked", '(this.asks ? "" : was.apply(a, x))', "was.apply(a, x)"],
  ["flash", "intro", TWO, "no flash and no lights of an arrival once the side is picked", "this.quiet = true;", ""],
  ["twoflights", "intro", TWO, "the camera goes one way from the side to the move", "this.fly({ cx, cy, vw }); })", "this.wide(); })"],
  ["handsoon", "intro", TWO, "cards are shown while they are asked for, and never else", "await this.rest(); await t.hand(", 'this.show("hand"); await this.nap(300, true); this.hush("hand"); await this.rest(); await t.hand('],
  ["pressend", "intro", MISS, "the picture goes with the move", '"pointerup", "pointercancel", ', ""],
  ["band", "intro", PLACE, "the picture goes with the move", "bottom = Math.max(top + 48, this.low - 14 - y);", "bottom = Math.max(top + 48, Math.min(r.bottom, this.low - 14 - y));"],
  ["catchflies", "intro", CAUGHT, "the film's last flight goes to where the app itself frames the place, or the catch", "if (c) this.fly(c); else this.home();", "this.home();"],
  ["catchhold", "intro", CAUGHT, "no hold on the camera but a catch's own", "if (this.caught && a._dangerSet) a.frameNodes([...a._dangerSet]);", ""],
  ["catchframe", "intro", CAUGHT, "the place one is caught in lies clear of the line that says so", "a.frameNodes([...a._dangerSet]);", "{ a.frameNodes([...a._dangerSet]); a.camTarget.cy += 150; }"],
  ["twowords", "intro", WATCH, "the old words are gone before the new ones begin", "await t.picked(); this.mute = false;", "t.picked(); this.mute = false;"],
  ["twocaptions", "intro-film", ONE, "the old words are gone before the new ones begin", "{ await clear(); return put(", "{ clear(); return put("],
  ["handearly", "intro-film", SIDE, "cards are shown while they are asked for", 'await ready(); T.show("hand");', 'T.show("hand"); await ready();'],
  ["notreal", "intro", PICK, "stands on the side they picked", "i !== own && this.deal(", "0 && this.deal("],
  ["redeal", "intro", MISS, "who keeps their side keeps their roll", "i !== own && this.deal(", "this.deal("],
  ["swapped", "intro", PICK, "the two sides, in the app's own words", "p.y - q.y", "q.y - p.y"],
  ["far", "intro", PICK, "a dot is large enough for a finger", "z = 6.8 / (", "z = 13.6 / ("],
  ["lightpress", "intro", PICK, "a press on a dot is that dot's", "opacity:0;pointer-events:none;", "opacity:0;"],
  ["offorb", "intro", PICK, "each press lies on its own dot", "top:${y - w / 2}px;width", "top:${y}px;width"],
  // the player's turn, and what goes by itself after it
  ["number", "intro", WATCH, "the number the words speak of", "i < 40 && !number()", "0 && !number()"],
  ["dumb", "intro", SIDE, "a number is spoken of where there is one", "this.dumb = !number();", "this.dumb = false;"],
  ["arrows", "intro-film", WATCH, "two arrows, each at its own number", "left:${b.left + b.width / 2 - 4.5}px", "left:${b.left - 4.5}px"],
  ["arrowwords", "intro-film", WATCH, "two arrows, each at its own number", '"How often you win the whole roll", 128, 140', '"How often you win the whole roll", 60, 140'],
  ["soon", "intro-film", ONE, "the chance of a move stands about four seconds", "T.nap(4050, true)", "T.nap(1500, true)"],
  ["finish", "intro", WATCH, "Every move has", "a._optPick(end());", ""],
  ["onecard", "intro", WATCH, "nothing of the page that is not the story's is seen", "await this.nap(900, true);\n", 'this.show("hand"); await this.nap(900, true);\n'],
  ["split", "intro", WATCH, "is broken in its middle", "display:inline-block;white-space:nowrap}", "display:inline;white-space:normal}"],
  ["shortname", "intro-film", SIDE, "the map calls it by one name, in every frame", "Math.min(innerWidth * 0.5, innerWidth - 194)", "innerWidth * 0.5"],
  ["long", "intro-film", SIDE, "every title and line is on the screen in every frame it takes", "if (p && k < 1) p.style", "if (0) p.style"],
  ["noline", "intro-film", SIDE, "Your turn", "if (p && k < 1) p.style", "if (k < 1) p.style"],
  ["short", "intro-film", WATCH, "two arrows, each at its own number", "tight = pointed && foot + 74 > last(24)", "tight = false"],
  ["barpress", "intro", "a press on the film's own bar", "", 'root.contains(e.target) && e.target.closest("button") || a._filmTheater', "root.contains(e.target) || a._filmTheater"],
  ["keys", "intro", CALM, "a card keeps its digit", 'if (this.free && /^([1-9]|', 'if (0 && /^([1-9]|'],
  ["esc", "intro", KEYS, "", 'if (e.key === "Escape") this.leave("skip"); else if', 'if (e.key === "Escape") 0; else if'],
  ["calm", "intro", CALM, "Arrows out", "Arrows out:", "Pulses out:"],
  // the end is the game, v1.435.9 (until then a screen of credits, whose two rows these follow)
  ["screen", "intro-film", WATCH, "the film ends in the game, with nothing to press away", "await Promise.all([clear(), bars(false)]);   //", "await Promise.all([clear(), bars(false)]); await T.press(T.nap(1e6, true));   //"],
  ["byitself", "intro-film", TWO, "the film ends in the game, with nothing to press away", "T.nap(3200, true)", "T.nap(1e6, true)"],
  ["goldline", "intro-film", WATCH, "the gold line at the foot reaches its end", "far(6); if (T.caught)", "if (T.caught)"],
  ["endtold", "intro-film", WATCH, "its end is told aloud, in one short line", 'return a._reader?.say("The introduction is over. The game is yours.");', "return;"],
  ["nextroll", "intro", WATCH, "after a win the next roll is under way", "if (a.endZoom) { a.endZoom = false; a.startRoll(); }", ""],
  ["framed", "intro-film", TWO, "the film's last flight goes to where the app itself frames the place", "if (!a.endZoom && !T.caught) T.back();", "if (!a.endZoom && !T.caught) T.home();"],
  ["jumps", "intro", BACK, "the cards stand still from the first frame", 'a.requestFrame("intro"); a._reader?.layoutNow();', 'a.requestFrame("intro");'],
  ["ways", "intro-film", CAUGHT, "who is caught has the ways out before them", 'T.show("hand"); turn(w); T.ask(true);', "turn(w); T.ask(true);"],
  ["outlate", "intro", OUT, "ends the story at once", "this.out = true; this.go?.();", ""],
  ["study", "intro", "Settings shows it with the opponent Off", "It worked", "const ENDS = [\"land\", \"roll_end\", \"study_finish\"];", "const ENDS = [\"land\", \"roll_end\"];"],
  // low windows, moves put away, and who is still there, v1.436.6
  ["sideways", "intro-film", "in a window of 568 x 320", "the words of step 3 are on the screen", ".ngf-pick{display:grid;", ".ngf-pick{"],
  ["lowtype", "intro-film", "in a window of 320 x 320", "the words of step 3 are on the screen", "@media (max-height:539px){.ngf-cap h2", "@media (max-height:1px){.ngf-cap h2"],
  ["lowturn", "intro-film", "in a window of 390 x 600", "no number lies under the words", "if (y < foot + 14) {", "if (0) {"],
  ["titlealone", "intro-film", "in a window of 375 x 553", "no number lies under the words", "if (!under()) { p?.remove();", "if (0) { p?.remove();"],
  ["overcards", "intro-film", "in a window of 844 x 390", "the words of step 4 are on the screen", "p.remove(); y = 10; }", "p.remove(); }"],
  ["lowground", "intro-film", "in a window of 390 x 580", "no number lies under the words", ".ngf-near:before{inset:0 -30px -26px}", ""],
  ["longover", "intro-film", "in a window of 390 x 400", "words and numbers are on the screen", "if (p?.offsetHeight > 30) p.remove();", ""],
  ["handshown", "intro", AWAY, "the cards are there where the story asks for one", 'k === "landHand" ? true', 'k === "landHands" ? true'],
  ["handflash", "intro", AWAY, "no card is seen before the story asks for one", 'if (!a._handShown()) { this.hush("hand");', "if (!a._handShown()) {"],
  ["handaway", "intro", AWAY, "the moves are away again after Skip", "this.undo.push(() => a._applyLayers());", ""],
  ["handkept", "intro", AWAY, "the player's own setting is not touched", 'this.over("get", (was) => (k, d) => (k === "landHand" ? true : was.call(a, k, d)));', 'a.set("landHand", true);'],
  ["stillthere", "intro", "Settings shows it with the opponent Off", "who has just arrived in a submission", "[at?.idx, at?.pi].includes(this.seat)", "at?.posId === PLACE"],
  ["neverstill", "intro", STAYED, "still is said where they have not left the place", "[at?.idx, at?.pi].includes(this.seat)", "0"],
  ["laidover", "intro", WATCH, "nothing of the story is left", "this.over(name, (was) => (...x) => this.quiet", "((n, make) => { a[n] = make(a[n]); })(name, (was) => (...x) => this.quiet"],
  // the win chance that comes after the words, v1.436.13. (Of the two things that keep an arrow from coming after the pick, the hand that is gone and the step that is over,
  // each alone is enough: a row for one of them would be a survivor, so the row takes both.)
  ["latearrow", "intro-film", "watch, 1440x900: a win chance", "two arrows, each at its own number", "{ eye.disconnect(); sheet(late, first); }", "{ eye.disconnect(); }"],
  ["latemoves", "intro-film", "watch, 390x631: a win chance", "nothing else has moved", "{ eye.disconnect(); sheet(late, first); }", '{ eye.disconnect(); sheet(late, first); cap.style.top = parseFloat(cap.style.top) + 1 + "px"; }'],
  ["keptnumber", "intro-film", "watch, 1440x900: a win chance", "each still at its number", "const lay = () => {\n        const at = which.map(number);", "const at = which.map(number), lay = () => {\n       "],
  ["latepick", "intro-film", "pick, 1440x900: a move picked", "no arrow after the pick", "if (marks !== first) eye.disconnect(); else if (late.every(number)) {", "{"],
  // Skip is a button one sees, v1.435.9
  ["edgeless", "intro", WATCH, "Skip is a button one sees", "border:1.5px solid rgba(242,243,247,.55);border-radius:22px", "border:0;border-radius:22px"],
  ["skiplow", "intro", WATCH, "Skip is a button one sees", "top:10px;height:44px", "top:10px;height:36px"],
  ["skipunder", "intro", WATCH, "Skip", "font-weight:700;z-index:9}", "font-weight:700;z-index:-1}"],
  ["skipname", "intro", WATCH, "Skip is a button one sees", '"[data-words],.ngi-skip,[data-marks] p"', '"[data-words],[data-marks] p"'],
  ["skiptwice", "intro", "pick" + MOVING, "", 'skip.onclick = () => this.leave("skip");', 'let k = 0; skip.onclick = () => k++ && this.leave("skip");'],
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
