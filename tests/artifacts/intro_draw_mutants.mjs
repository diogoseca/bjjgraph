// Mutants of the introduction's draw and events (v1.430.0): each is applied to a copy of neural/src/intro-draw.src.js and
// tests/intro_draw.test.mjs is run on it. A mutant is killed only if the test it NAMES is red; the copy unchanged must be green.
//   node tests/artifacts/intro_draw_mutants.mjs [words of a name]     (two at a time; nothing in the tree is touched)
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const ROOT = resolve(import.meta.dirname, "../.."), FILE = "neural/src/intro-draw.src.js", TEST = "tests/intro_draw.test.mjs";
const src = readFileSync(join(ROOT, FILE), "utf8");
const TESTS = 30;
// [name, the test that must be red, old, new, the file if it is not the draw itself]
const ASK = "neural/src/intro-ask.src.js";
const M = [
  ["shares: twice as much for one group", 1, "* NG_INTRO_GROUPS.length)]", "* 4) % 3]"],
  ["shares: the last group is never drawn", 1, "* NG_INTRO_GROUPS.length)]", "* 2)]"],
  ["drawn again on every page", 2, "if (this.page.over || this.read() || !ngIntroNewcomer", "if (this.page.over || !ngIntroNewcomer"],
  ["two tabs: no lock", 2, 'if (typeof locks?.request !== "function") return take();', "return take();"],
  ["a refused lock draws nothing", 2, "return ran ? null : take();", "return null;"],
  ["a returning visitor is drawn", 3, "!app._returningVisitor() && !ngIntroAccount", "!ngIntroAccount"],
  ["a signed-in one is drawn", 3, "app.user || ", ""],
  ["a stored session is drawn", 3, "if (app._auth()?.isAuthenticated()) return true;", ""],
  ["a failing auth part counts as a guest", 3, "catch (e) { return true; }\n  for", "catch (e) { }\n  for"],
  ["an account played offline is drawn", 3, "app._progressLocalOnly || ", ""],
  ["coming back from a sign-in is drawn", 3, "|| /[?&](code|error)=/.test(search)", ""],
  ["an account signed out of here is drawn", 3, "if (/^bjj-neural-owner:account:/.test(store.key(i))) return true;", ""],
  ["`today` is not counted", 4, "if (v.c) {\n      this.page.queued", 'if (v.c && g !== "today") {\n      this.page.queued'],
  ["`today` is left open", 4, 'd: g === "today" ? 1 : 0', "d: 0"],
  ["a step is sent twice", 4, "|| n <= v.s) return; v.s = n;", ") return; v.s = n;"],
  ["done is sent twice", 4, "done() { this.end(); this.tell((v) => { if (v.d) return; v.d = 1;", "done() { this.end(); this.tell((v) => { v.d = 1;"],
  ["left after the end", 4, "this.tell((v) => {\n      if (v.d) return;", "this.tell((v) => {"],
  ["left names the step before", 4, "Math.min(v.s + 1, NG_INTRO_STEPS)", "v.s"],
  ["sent before it is written", 4, "      this.write(v);\n      if (e[0] && this.counts(v)) this.app.track(\"neural_onboarding_\" + e[0], { group: v.g, ...e[1], how: v.how });", "      if (e[0] && this.counts(v)) this.app.track(\"neural_onboarding_\" + e[0], { group: v.g, ...e[1], how: v.how });\n      this.write(v);"],
  ["the way in is not told", 4, "...e[1], how: v.how }", "...e[1] }"],
  ["counted although the draw never was", 5, "if (e[0] && this.counts(v))", "if (e[0])"],
  ["an opted-out visitor counts as counted", 5, "|| ph.has_opted_out_capturing?.() === true) return 0;", ") return 0;"],
  ["a lost queue counts as sent", 5, "(v.c === 1 && !!this.page.queued)", "v.c === 1"],
  ["a queue that was taken counts as lost", 5, "if (v.c !== 1 || !self.page.queued) return; v.c = 2; return [];", "return;"],
  ["the group is registered without a counted draw", 5, "if (this.counts(v)) this.carry(v);", "this.carry(v);"],
  ["a statistics part that throws stops the draw", 5, "try { this.win.posthog.register(this.group); } catch (e) { /* the statistics never break the app */ }", "this.win.posthog.register(this.group);"],
  ["a reload begins at the start", 6, "return { g: v.g, how: v.how, s: v.s, begun: !!v.b };", "return { g: v.g, how: v.how, s: 0, begun: !!v.b };"],
  ["closed is the end", 6, 'if (why !== "closed") v.d = 1;', "v.d = 1;"],
  ["skipped is not the end", 6, 'if (why !== "closed") v.d = 1;', ""],
  ["left is sent twice", 6, "return once ? [] :", "return"],
  ["a story begun is dropped once progress is saved", 6, "(v.b ? ngIntroAccount(this.app, this.store, search) || v.p !== played(this.app) : !ngIntroNewcomer(this.app, this.store, search))", "!ngIntroNewcomer(this.app, this.store, search)"],
  ["the library is not told the group", 7, "this.win.posthog.register(this.group);", ""],
  ["the app's events lose their own properties", 7, "...(self.standing && { in_story: true }), ...props }", "...(self.standing && { in_story: true }) }"],
  ["the app's events are not marked", 8, "...(self.standing && { in_story: true }), ", ""],
  ["the mark stays on the app's events", 8, "this.standing = on; this.mark();", "this.standing = this.standing || on; this.mark();"],
  ["the library's events are not marked", 8, "this.hook(this.win.posthog); this.listen();", "this.listen();"],
  ["a library that lands in the middle is not marked", 8, "return []; }); self.hook(this); })", "return []; }); })"],
  ["the mark stays on the library's events", 8, "if (now === h.all) h.ph.set_config({ before_send: h.was });", "if (now === h.all) return;"],
  ["the filter that was there is lost", 8, "[].concat(was || [], mine)", "[].concat([], mine)"],
  ["undefined cannot be given back", 8, "ph.config.before_send ?? null", "ph.config.before_send"],
  ["what waited in the queue is marked late", 8, '&& e.properties.variant !== "neural")', ")"],
  ["the mark is registered, and outlives the page", 8, "this.standing = on; this.mark();", "this.standing = on; this.mark(); try { on && this.win.posthog.register({ in_story: true }); } catch (e) {}"],
  ["a look is stored and counted", 9, "tell(change) {\n    if (this.look) return;", "tell(change) {"],
  ["a look draws", 9, 'if (this.look) return { g: this.look, how: "look", s: 0 };', ""],
  ["a look goes on with the device's own story", 9, "owed() {\n    if (this.look) return null;", "owed() {"],
  ["the end: still drawn", 10, "this.next ||= this.winner || ", "this.next ||= "],
  ["the end: still counted", 10, "c: this.winner ? 0 : this.counting()", "c: this.counting()"],
  ["the end: a loser goes on", 10, "(this.winner && v.g !== this.winner) || ", ""],
  ["the end: the winner's rest is counted", 10, "return !this.winner && (v.c === 2", "return (v.c === 2"],
  ["a store that forgets is drawn on every visit", 12, "if (this.read()?.g !== g) return null;", ""],
  ["a cleared key is written again", 12, "const v = this.read(), e = v && change(v);", 'const v = this.read() || { g: "watch", how: "auto", s: 0, c: 1 }, e = change(v);'],
  ["a damaged key is drawn over", 12, '{ g: "", how: "", s: 0, d: 1 }', "null"],
  ["nonsense steps are taken", 12, "Number.isInteger(v.s) && v.s >= 0 && v.s <= NG_INTRO_STEPS", "true"],
  ["a player who never asked meets it later", 13, "(v.b ? ngIntroAccount(this.app, this.store, search) || v.p !== played(this.app) : !ngIntroNewcomer(this.app, this.store, search))", "ngIntroAccount(this.app, this.store, search)"],
  ["asked begins at once", 13, 'b: how === "auto" ? 1 : 0', "b: 1"],
  ["begin is not kept", 13, "v.b ||= 1; v.r = (v.r || 0) + 1; v.p = played(this.app); this.write(v);", "v.b ||= 1; v.r = (v.r || 0) + 1;"],
  ["`drawn` always says loaded", 15, "loaded: v.c === 2, ", "loaded: true, "],
  ["the library's state is not told", 15, ", loaded: v.c === 2, ", ", "],
  ["the exposure is not marked", 4, " && how === \"auto\" && { \"$feature/onboarding\": g }", " && {}"],
  ["a line on an article is an exposure too", 4, "v.c === 2 && how === \"auto\" && {", "v.c === 2 && {"],
  ["a draw that may be lost is an exposure too", 15, "v.c === 2 && how === \"auto\" && {", "how === \"auto\" && {"],
  ["the side picked is not told", 29, "...(side && { side })", ""],
  ["the side picked is not kept", 29, "if (side === \"bottom\") v.b = 2; ", ""],
  ["...only until the story begins again", 29, "v.b ||= 1; v.r", "v.b = 1; v.r"],
  ["the side kept is not read", 29, "if (v.b === 2) this.side = \"bottom\";", ""],
  ["everybody is taken for the bottom", 29, "if (v.b === 2) this.side", "if (v.b) this.side"],
  ["a device through with it has no label", 16, "if (this.counts(v)) this.carry(v);\n      if (v.d || this.page.over) return null;", "if (v.d || this.page.over) return null;\n      if (this.counts(v)) this.carry(v);"],
  ["a story that kills its page comes back for ever", 17, 'if (v.r >= NG_INTRO_TRIES) { this.leave("failed"); return null; }', ""],
  ["one try fewer", 17, "NG_INTRO_TRIES = 3", "NG_INTRO_TRIES = 2"],
  ["given up without a word", 17, 'if (v.r >= NG_INTRO_TRIES) { this.leave("failed"); return null; }', "if (v.r >= NG_INTRO_TRIES) return null;"],
  ["a new step does not begin the count again", 17, "v.s = n; v.r = 1;", "v.s = n;"],
  ["a page only looked at is a try", 17, "return { g: v.g, how: v.how, s: v.s, begun: !!v.b };", "v.r++; this.write(v); return { g: v.g, how: v.how, s: v.s, begun: !!v.b };"],
  ["a skip that was not kept is asked again on the page", 17, 'if (why !== "closed") this.end();', ""],
  ["the end is this app's, not the page's", 17, "this.page = pageOf(win);", "this.page = {};"],
  ["ended here, it is owed all the same", 17, "if (v.d || this.page.over) return null;", "if (v.d) return null;"],
  ["ended here, it begins all the same", 17, "if (!v || v.d || this.page.over) return false;", "if (!v || v.d) return false;"],
  ["ended here, the page draws again", 17, "if (this.page.over || this.read()", "if (this.read()"],
  ["a beginning that was not kept begins", 17, "return this.read()?.r === v.r;", "return true;"],
  ["the marks outlive their app", 18, 'addEventListener("abort", this.gone ||= () => this.stand(false), { once: true })', 'addEventListener("abort", () => {}, { once: true })'],
  ["an app that is gone has a story", 18, "|| (on && this.app.__ngDestroyed)", ""],
  ["a second tab takes the draw for lost", 19, "      if (v.d || this.page.over) return null;", "      if (v.c === 1 && !this.page.queued) { v.c = 0; this.write(v); }\n      if (v.d || this.page.over) return null;"],
  ["a second tab's library takes the draw for sent", 19, "if (v.c !== 1 || !self.page.queued) return;", "if (v.c !== 1) return;"],
  ["the page that holds the draw is not known", 19, "this.page.queued = v.c === 1;", ""],
  ["a story goes on over an account", 20, "(v.b ? ngIntroAccount(this.app, this.store, search) || v.p !== played(this.app) : !ngIntroNewcomer(this.app, this.store, search))", "(!v.b && !ngIntroNewcomer(this.app, this.store, search))"],
  ["over an account it is only put off", 20, "{ v.d = 1; this.write(v); return null; }", "return null;"],
  ["over an account it is told as failed", 20, "{ v.d = 1; this.write(v); return null; }", '{ this.leave("failed"); return null; }'],
  ["somebody else's filter is wiped", 21, "if (now === h.all) h.ph", "if (true) h.ph"],
  ["ours stays beside theirs", 21, "else if (Array.isArray(now) && now.includes(h.mine)) h.ph.set_config({ before_send: now.filter((f) => f !== h.mine) });", ""],
  ["ours marks on inside theirs", 21, "if (this.standing && e?.properties", "if (e?.properties"],
  ["a device drawn fetches the file on every page", 22, "?? (app._returningVisitor() || '\"d\":0'))", "&& (app._returningVisitor() || '\"d\":0'))", ASK],
  ["a player's device fetches the file", 22, "(app._returningVisitor() || '\"d\":0')", "'\"d\":0'", ASK],
  ["a newcomer's device fetches nothing", 22, "?? (app._returningVisitor() || '\"d\":0')", "", ASK],
  ["a journey meets it", 22, "app.isTest() || win.navigator.webdriver", "win.navigator.webdriver", ASK],
  ["a browser under remote control is drawn", 22, "app.isTest() || win.navigator.webdriver", "app.isTest()", ASK],
  ["a journey that asks does not meet it", 22, "win.__NG_INTRO__ || ", "", ASK],
  ["a storage that is refused stops the app's start", 22, "catch (e) { return false; }", "catch (e) { throw e; }", ASK],
  ["Settings offers `today` something", 23, 'v.b && v.g !== "today" &&', "v.b &&"],
  ["Settings offers what was never met", 23, 'return v.b && v.g !== "today"', 'return v.g !== "today"'],
  ["Settings offers a telling there is none of", 23, '&& NG_INTRO_GROUPS.includes(v.g) ? NG_INTRO_WINNER || v.g : "";', '? NG_INTRO_WINNER || v.g : "";'],
  ["`drawn` waits for the library's next batch", 24, "}, { send_instantly: true });", "});"],
  ["`drawn` is none of the app's events", 24, '{ variant: "neural", app_version', "{ app_version"],
  ["six steps passed is begun again", 25, "if (v.s === NG_INTRO_STEPS) { this.done(); return null; }", ""],
  ["six steps passed is over without a word", 25, "if (v.s === NG_INTRO_STEPS) { this.done(); return null; }", "if (v.s === NG_INTRO_STEPS) { v.d = 1; this.write(v); return null; }"],
  ["the key grows when the story is left", 26, "this.counting(), l: 0, d:", "this.counting(), d:"],
  ["a request fetches nothing", 22, "/[?&]onboarding=/.test(win.location.search)\n      || ", "", ASK],
  ["what is drawn is not what was fetched", 27, "const g = this.guess();", "this.next = null; const g = this.guess();"],
  ["knowing the group keeps it", 27, '? "" : this.guess(); }', '? "" : this.take("auto").g; }'],
  ["a player's page fetches ahead", 27, "this.page.over || this.read() || !ngIntroNewcomer(this.app, this.store, this.win.location?.search) ?", "this.page.over || this.read() ?"],
  ["a device drawn fetches another's ahead", 27, "this.page.over || this.read() || !ngIntroNewcomer(this.app, this.store, this.win.location?.search) ?", "this.page.over || !ngIntroNewcomer(this.app, this.store, this.win.location?.search) ?"],
  ["a page where it has ended fetches ahead", 27, "try { return this.page.over || this.read()", "try { return this.read()"],
  ["a story left in the middle fetches nothing", 27, "if (this.look || left) return this.look || left.g;", "if (this.look) return this.look;"],
  ["a storage that is refused stops it", 27, 'this.guess(); } catch (e) { return ""; }', "this.guess(); } catch (e) { throw e; }"],
  ["played since: told all the same", 28, " || v.p !== played(this.app)", ""],
  ["the story's own play ends it", 28, "      if (this.standing) v.p = played(this.app);", "      "],
  ["play on any page is taken for the story's", 28, "if (this.standing) v.p = played", "v.p = played"],
  ["a card is no play", 28, "[app.srs, app.moves, app.flow, app.lists]", "[app.moves, app.flow, app.lists]"],
  ["a move is no play", 28, "[app.srs, app.moves, app.flow, app.lists]", "[app.srs, app.flow, app.lists]"],
  ["an exchange is no play", 28, "[app.srs, app.moves, app.flow, app.lists]", "[app.srs, app.moves, app.lists]"],
  ["a list is no play", 28, "[app.srs, app.moves, app.flow, app.lists]", "[app.srs, app.moves, app.flow]"],
  ["a place seen is play", 28, "app.flow, app.lists]", "app.flow, app.lists, app._exploredKeys?.size]"],
  ["an empty progress is another one than none", 28, ".map((x) => x || {})", ""],
  ["the key grows after the draw", 26, ".padStart(7, \"0\")", ".padStart(7 + (app._zz = (app._zz || 0) + 1), \"0\")"],
  ["a telling that has left the test goes on", 30, 'NG_INTRO_GROUPS = ["today", "watch", "pick"]', 'NG_INTRO_GROUPS = ["today", "watch", "pick", "map"]'],
  ["a device with an old name stays open", 30, "if (shut !== raw) this.store.setItem(NG_INTRO_KEY, shut); return null; }", "return null; }"],
  ["a device with an old name is told", 30, "if (shut !== raw) this.store.setItem(NG_INTRO_KEY, shut); return null; }", 'if (shut !== raw) { this.store.setItem(NG_INTRO_KEY, shut); this.app.track("neural_onboarding_left", { group: "map", step: 1, why: "failed", how: "auto" }); } return null; }'],
  ["a device with an old name forgets what it held", 30, "this.store.setItem(NG_INTRO_KEY, shut); return null; }", "this.write(v); return null; }"],
  ["the word comes only with the story", 26, ", p: played(this.app) };", " };"],
];
const base = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "intro-draw-"));
const run = (name, text, file = FILE) => new Promise((ok) => {
  const dir = join(base, name.replace(/\W+/g, "-")); mkdirSync(join(dir, "neural"), { recursive: true }); mkdirSync(join(dir, "tests"));
  cpSync(join(ROOT, "neural/src"), join(dir, "neural/src"), { recursive: true, filter: (f) => !/\.(json|html|png|dc\.html)$/.test(f) });
  for (const f of [TEST, "tests/_knowledge_profile_harness.mjs"]) cpSync(join(ROOT, f), join(dir, f));
  symlinkSync(join(ROOT, "package.json"), join(dir, "package.json")); writeFileSync(join(dir, file), text);
  const p = spawn("node", ["--test", "--test-reporter=tap", TEST], { cwd: dir }); let out = "";
  p.stdout.on("data", (b) => { out += b; }); p.on("close", () => { rmSync(dir, { recursive: true, force: true }); ok({ red: [...out.matchAll(/^not ok \d+ - (\d+)\./gm)].map((m) => +m[1]), ran: [...out.matchAll(/^(not )?ok \d+ - \d+\./gm)].length }); });
});
let bad = 0;
const clean = await run("clean", src); if (clean.ran !== TESTS || clean.red.length) { console.log("CONTROL NOT GREEN", clean); process.exit(2); }
const only = process.argv.slice(2).join(" "), todo = M.filter((m) => m[0].includes(only)), queue = [...todo];
if (!todo.length) { console.log("no mutant of that name"); process.exit(2); }
await Promise.all([0, 1].map(async () => { for (let m; (m = queue.shift());) {
  const [name, want, old, now, file = FILE] = m, src = readFileSync(join(ROOT, file), "utf8"); if (src.split(old).length !== 2) { bad++; console.log("NO SINGLE MATCH  " + name); continue; }
  const r = await run(name, src.replace(old, () => now), file), dead = r.red.includes(want); if (!dead || r.ran !== TESTS) bad++;
  console.log((dead && r.ran === TESTS ? "killed " : "SURVIVED ") + "test " + want + "  " + name + "  (red: " + (r.red.join(", ") || "none") + (r.ran === TESTS ? "" : ", ran " + r.ran) + ")");
} }));
rmSync(base, { recursive: true, force: true });
console.log(todo.length - bad + " of " + todo.length + " killed at the test they name; control green, " + TESTS + " tests"); process.exit(bad ? 1 : 0);
