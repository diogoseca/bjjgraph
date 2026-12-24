// THE BROWSER CONTROLS OF THE APP STILL CHANGE THE APP (v1.424.3). tests/artifacts/neural_app_mutants.mjs breaks the served bundle one
// way per row and asks that one journey goes red at one claim. No gate runs it (each row is a browser), so a row whose target had left the bundle
// said nothing to anybody: 87 of 282 had. This builds the bundle and makes every row's edit, in seconds, without a browser.
//
// WHAT IT DOES NOT SEE: whether the journey still goes red. That is a run of the table itself. (That a row's journey is still there is asked of
// Playwright's own list where the site is built: `neural_app_mutants.mjs --listed`, e2e-full.)
// MUTANTS, each red here by name: a row's target gone, or standing twice; a replacement naming a local its target does not hold; one that does
// not parse; a stylesheet target gone; `ownWords` keeping the source lines, or the matcher's words beside a message; the matcher asking for the
// row's own local names, or letting one name stand for two.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs";
import { appBundle } from "./_app_bundle.mjs";
import { controls, mutate, ownWords, unlisted } from "./artifacts/neural_app_mutants.mjs";
import { edit, places } from "./artifacts/_minified_edit.mjs";

const { test, assert } = depsPromised(import.meta.url, { ...SOURCE_DEPS, modules: ["esbuild"] });

test("every row changes the app of today at exactly one place, and leaves it parsing", () => {
  const { js, css, late } = appBundle(), said = [];
  for (const row of controls) try { mutate(row, row[6] ? late[row[6]] : js, css); } catch (e) { said.push(e.message); }
  assert.deepEqual(said, [], `${said.length} of ${controls.length} rows no longer change the app: mend each to today's code, or remove it with its reason in the header`);
  assert.ok(controls.length > 250, `the table was read (${controls.length} rows)`);
});

test("every row has a name of its own, a journey that exists, something to change and a claim in words", () => {
  const names = new Set(), said = [];
  for (const [name, spec, grep, edits, claim, cssEdits] of controls) {
    if (names.has(name)) said.push(`${name}: a second row of this name`);
    names.add(name);
    if (!existsSync(resolve(import.meta.dirname, "../e2e/journeys", spec))) said.push(`${name}: no e2e/journeys/${spec}`);
    if (!grep) said.push(`${name}: no journey named`);
    if (!edits.length && !cssEdits?.length) said.push(`${name}: changes nothing`);
    if (typeof claim !== "string" || claim.length < 4) said.push(`${name}: its claim is not words of a message (${claim})`);
  }
  assert.deepEqual(said, []);
});

test("a row whose journey is gone from Playwright's list is named", () => {
  const specs = Array.from({ length: 1000 }, (_, i) => ({ title: `case ${i}`, file: "journeys/a.spec.ts" }));
  const list = { suites: [{ title: "journeys/a.spec.ts", file: "journeys/a.spec.ts", suites: [{ title: "390px", file: "journeys/a.spec.ts", specs }] }] };
  const rows = [["there", "a.spec.ts", "390px.*CASE 7"], ["renamed", "a.spec.ts", "390px.*state 7"], ["another file's", "b.spec.ts", "case 7"]];
  assert.deepEqual(unlisted(rows, list).map(([name]) => name), ["renamed", "another file's"]);
  assert.throws(() => unlisted(rows, { suites: [] }), /lists 0 tests/, "an empty list is no list");
});

test("a target's locals are whatever the minifier calls them now; everything longer is as written", () => {
  const app = "class A{go(q,r){let Dn=this.at(q);return Dn&&r<=0&&this.show(Dn,\"to q\")}stop(q){this.at(q)}}";
  const moved = edit(app, ["let s=this.at(t);return s&&e<=0&&", "let s=this.at(t);return e<=0&&"]);
  assert.equal(moved, app.replace("return Dn&&r<=0", "return r<=0"), "the replacement speaks of the same names");
  assert.equal(places(app, "return s&&e<=0&&this.show(e,").length, 0, "one name does not stand for two");
  assert.equal(places(app, "&&this.show(s,\"to x\")").length, 0, "a string is not a name");
  assert.equal(places(app, "&&this.hide(s,").length, 0, "a property is its own name");
  assert.equal(places(app, "this.at(t)").length, 2);
  assert.throws(() => edit(app, ["this.at(t)", "null"]), /matches 2 places/);
  assert.throws(() => edit(app, ["this.gone(t)", "null"]), /matches 0 places/);
  assert.throws(() => edit(app, ["return s&&e<=0&&", "return n&&e<=0&&"]), /names n, which its target does not hold/);
  assert.throws(() => edit(app, ["return s&&e<=0&&", "return s&&e<=0&&"]), /changes nothing/);
  assert.equal(edit(app, ["return s&&e<=0&&", "return [s].some(q=>q)&&e<=0&&"]), app.replace("return Dn&&r<=0", "return [Dn].some($new_q=>$new_q)&&r<=0"),
    "a name the replacement declares hides none of the app's");
});

test("a claim is looked for in what the failing assertion says, not in the lines printed around it", () => {
  const printed = "\n\n  201 |   expect(a, \"the neighbour's claim\").toBe(1)\n> 202 |   expect(b, \"its own claim\").toBe(1)\n      |                              ^\n    at e2e/journeys/x.spec.ts:202:30";
  const own = ownWords("Error: \u001b[2mits own claim\u001b[22m\n\nexpect(received).toBe(expected) // Object.is equality\n\nExpected: 1\nReceived: 2" + printed);
  assert.equal(own, "Error: its own claim", "the message its author gave it");
  const bare = ownWords("Error: expect(locator).toHaveText(expected) failed\n\nLocator:  locator('[data-save-line=\"belt\"]')\nExpected: \"a\"" + printed);
  assert.match(bare, /data-save-line="belt"/, "with no message of its own, Playwright's words for it");
  assert.doesNotMatch(own + bare, /neighbour|its own claim"/);
});
