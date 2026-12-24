// Mutants of the introduction's draw and events (v1.427.0): each is applied to a copy of neural/src/intro-draw.src.js and
// tests/intro_draw.test.mjs is run on it. A mutant is killed only if the test it NAMES is red; the copy unchanged must be green.
//   node tests/artifacts/intro_draw_mutants.mjs [words of a name]     (two at a time; nothing in the tree is touched)
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const ROOT = resolve(import.meta.dirname, "../.."), FILE = "neural/src/intro-draw.src.js", TEST = "tests/intro_draw.test.mjs";
const src = readFileSync(join(ROOT, FILE), "utf8");
// [name, the test that must be red, old, new]
const M = [
  ["shares: a quarter more for one group", 1, "* NG_INTRO_GROUPS.length)]", "* 5) % 4]"],
  ["shares: the last group is never drawn", 1, "* NG_INTRO_GROUPS.length)]", "* 3)]"],
  ["drawn again on every page", 2, "if (this.read() || !ngIntroNewcomer", "if (!ngIntroNewcomer"],
  ["two tabs: no lock", 2, 'if (typeof locks?.request !== "function") return take();', "return take();"],
  ["a refused lock draws nothing", 2, "return ran ? null : take();", "return null;"],
  ["a returning visitor is drawn", 3, "app._returningVisitor() || ", ""],
  ["a signed-in one is drawn", 3, "app.user || ", ""],
  ["a stored session is drawn", 3, "if (app._auth()?.isAuthenticated()) return false;", ""],
  ["a failing auth part counts as a guest", 3, "catch (e) { return false; }\n  for", "catch (e) { }\n  for"],
  ["an account played offline is drawn", 3, "app._progressLocalOnly || ", ""],
  ["coming back from a sign-in is drawn", 3, "|| /[?&](code|error)=/.test(search)", ""],
  ["an account signed out of here is drawn", 11, "if (/^bjj-neural-owner:account:/.test(store.key(i))) return false;", ""],
  ["`today` is not counted", 4, "if (v.c) { this.sent.call", 'if (v.c && g !== "today") { this.sent.call'],
  ["`today` is left open", 4, 'd: g === "today" ? 1 : 0', "d: 0"],
  ["a step is sent twice", 4, "|| n <= v.s) return; v.s = n;", ") return; v.s = n;"],
  ["done is sent twice", 4, "done() { this.tell((v) => { if (v.d) return; v.d = 1;", "done() { this.tell((v) => { v.d = 1;"],
  ["left after the end", 4, "leave(why) {\n    this.tell((v) => {\n      if (v.d) return;", "leave(why) {\n    this.tell((v) => {"],
  ["left names the step before", 4, "Math.min(v.s + 1, NG_INTRO_STEPS)", "v.s"],
  ["sent before it is written", 4, "      this.write(v);\n      if (v.c && e[0]) this.app.track(\"neural_onboarding_\" + e[0], { group: v.g, ...e[1], how: v.how });", "      if (v.c && e[0]) this.app.track(\"neural_onboarding_\" + e[0], { group: v.g, ...e[1], how: v.how });\n      this.write(v);"],
  ["the way in is not told", 4, "...e[1], how: v.how }", "...e[1] }"],
  ["counted although the draw never was", 5, "if (v.c && e[0])", "if (e[0])"],
  ["an opted-out visitor counts as counted", 5, "|| ph.has_opted_out_capturing?.() === true) return 0;", ") return 0;"],
  ["a lost queue counts as sent", 5, "if (v.c === 1 || this.winner)", "if (this.winner)"],
  ["a queue that was taken counts as lost", 5, "if (v.c !== 1) return; v.c = 2; return [];", "return;"],
  ["the group is registered without a counted draw", 5, "if (v.c) this.carry(v);", "this.carry(v);"],
  ["a statistics part that throws stops the draw", 5, "try { this.win.posthog.register(this.group); } catch (e) { /* the statistics never break the app */ }", "this.win.posthog.register(this.group);"],
  ["a reload begins at the start", 6, "return { g: v.g, how: v.how, s: v.s, begun: !!v.b };", "return { g: v.g, how: v.how, s: 0, begun: !!v.b };"],
  ["closed is the end", 6, 'if (why !== "closed") v.d = 1;', "v.d = 1;"],
  ["skipped is not the end", 6, 'if (why !== "closed") v.d = 1;', ""],
  ["left is sent twice", 6, "return once ? [] :", "return"],
  ["a story begun is dropped once progress is saved", 6, "if (!v.b && !ngIntroNewcomer", "if (!ngIntroNewcomer"],
  ["the library is not told the group", 7, "this.win.posthog.register(this.group);", ""],
  ["the app's events lose their own properties", 7, "...(self.standing && { in_story: true }), ...props }", "...(self.standing && { in_story: true }) }"],
  ["the app's events are not marked", 8, "...(self.standing && { in_story: true }), ", ""],
  ["the mark stays on the app's events", 8, "this.standing = on; this.mark();", "this.standing = this.standing || on; this.mark();"],
  ["the library's events are not marked", 8, "if (on) { this.hook(this.win.posthog); this.listen(); return; }", "if (on) { this.listen(); return; }"],
  ["a library that lands in the middle is not marked", 8, "return []; }); self.hook(this); })", "return []; }); })"],
  ["the mark stays on the library's events", 8, "ph.set_config({ before_send: was });", ""],
  ["the filter that was there is lost", 8, "[].concat(was || [], (e)", "[].concat([], (e)"],
  ["undefined cannot be given back", 8, "ph.config.before_send ?? null", "ph.config.before_send"],
  ["what waited in the queue is marked late", 8, '&& e.properties.variant !== "neural")', ")"],
  ["the mark is registered, and outlives the page", 8, "this.standing = on; this.mark();", "this.standing = on; this.mark(); try { on && this.win.posthog.register({ in_story: true }); } catch (e) {}"],
  ["a look is stored and counted", 9, "tell(change) {\n    if (this.look) return;", "tell(change) {"],
  ["a look draws", 9, 'if (this.look) return { g: this.look, how: "look", s: 0 };', ""],
  ["a look goes on with the device's own story", 9, "owed() {\n    if (this.look) return null;", "owed() {"],
  ["the end: still drawn", 10, "const g = this.winner || ", "const g = "],
  ["the end: still counted", 10, "c: this.winner ? 0 : this.counting()", "c: this.counting()"],
  ["the end: a loser goes on", 10, "|| (this.winner && v.g !== this.winner)", ""],
  ["the end: the winner's rest is counted", 10, "if (v.c === 1 || this.winner)", "if (v.c === 1)"],
  ["a store that forgets is drawn on every visit", 12, "if (this.read()?.g !== g) return null;", ""],
  ["a cleared key is written again", 12, "const v = this.read(), e = v && change(v);", 'const v = this.read() || { g: "film", how: "auto", s: 0, c: 1 }, e = change(v);'],
  ["a damaged key is drawn over", 12, '{ g: "", how: "", s: 0, d: 1 }', "null"],
  ["nonsense steps are taken", 12, "Number.isInteger(v.s) && v.s >= 0 && v.s <= NG_INTRO_STEPS", "true"],
  ["a player who never asked meets it later", 13, "if (!v.b && !ngIntroNewcomer(this.app, this.store, this.win.location?.search)) return null;", ""],
  ["asked begins at once", 13, 'b: how === "auto" ? 1 : 0', "b: 1"],
  ["begin is not kept", 13, "v.b = 1; return [];", "v.b = 1; return;"],
];
const base = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "intro-draw-"));
const run = (name, text) => new Promise((ok) => {
  const dir = join(base, name.replace(/\W+/g, "-")); mkdirSync(join(dir, "neural"), { recursive: true }); mkdirSync(join(dir, "tests"));
  cpSync(join(ROOT, "neural/src"), join(dir, "neural/src"), { recursive: true, filter: (f) => !/\.(json|html|png|dc\.html)$/.test(f) });
  for (const f of [TEST, "tests/_knowledge_profile_harness.mjs"]) cpSync(join(ROOT, f), join(dir, f));
  symlinkSync(join(ROOT, "package.json"), join(dir, "package.json")); writeFileSync(join(dir, FILE), text);
  const p = spawn("node", ["--test", "--test-reporter=tap", TEST], { cwd: dir }); let out = "";
  p.stdout.on("data", (b) => { out += b; }); p.on("close", () => { rmSync(dir, { recursive: true, force: true }); ok({ red: [...out.matchAll(/^not ok \d+ - (\d+)\./gm)].map((m) => +m[1]), ran: [...out.matchAll(/^(not )?ok \d+ - \d+\./gm)].length }); });
});
let bad = 0;
const clean = await run("clean", src); if (clean.ran !== 14 || clean.red.length) { console.log("CONTROL NOT GREEN", clean); process.exit(2); }
const only = process.argv.slice(2).join(" "), todo = M.filter((m) => m[0].includes(only)), queue = [...todo];
if (!todo.length) { console.log("no mutant of that name"); process.exit(2); }
await Promise.all([0, 1].map(async () => { for (let m; (m = queue.shift());) {
  const [name, want, old, now] = m; if (src.split(old).length !== 2) { bad++; console.log("NO SINGLE MATCH  " + name); continue; }
  const r = await run(name, src.replace(old, () => now)), dead = r.red.includes(want); if (!dead || r.ran !== 14) bad++;
  console.log((dead && r.ran === 14 ? "killed " : "SURVIVED ") + "test " + want + "  " + name + "  (red: " + (r.red.join(", ") || "none") + (r.ran === 14 ? "" : ", ran " + r.ran) + ")");
} }));
rmSync(base, { recursive: true, force: true });
console.log(todo.length - bad + " of " + todo.length + " killed at the test they name; control green, 14 tests"); process.exit(bad ? 1 : 0);
