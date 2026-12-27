// CODE THE FIRST DOWNLOAD CARRIES AND NOTHING CAN RUN (v1.424.2). Three shapes of it were found and cut together, 1.9 KB gzip of
// neural.js and neural.css; each one looks alive to a grep, because its name is written somewhere. These checks name a new one:
//   1. a method of `class Component` whose name one of the challenge method objects also carries: `Object.assign(Component.prototype, …)`
//      replaces the class's body as the script loads, so that body never runs (the "White Challenges" card was drawn by one);
//   2. a `React.createRef()` whose name no element of the template binds: `.current` stays null, and what writes to it writes nothing;
//   3. a name published on `NGLists` that no browser spec reads: nothing that ships reads that global.
// Text only, no browser and no build. Each check also asserts how many names it looked at, so an expression that stops matching fails.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("neural/src/app.src.jsx");
const names = (text, re) => [...text.matchAll(re)].map((m) => m[1]);

test("no method of the class is replaced as the script loads", () => {
  const body = app.slice(app.indexOf("class Component extends DCLogic"));
  const cls = new Set(names(body, /^ {2}(?:async |static |get |set )*([A-Za-z_$][\w$]*)\s*\([^\n]*\{/gm));
  assert.ok(cls.size > 900, `${cls.size} class methods read`);
  let read_ = 0;
  for (const [file, object] of [["challenge-ui.src.js", "NG_CHALLENGE_UI_METHODS"], ["challenge-feedback.src.js", "NG_CHALLENGE_FEEDBACK_METHODS"], ["challenge-corridor.src.js"]]) {
    const src = read("neural/src/" + file);
    // the later file hands its methods over (`ngCorridor`), and the app lays them on the class when it lands
    const at = src.indexOf(object ? `const ${object} = {` : "export function ngCorridor("), end = object ? src.indexOf(`Object.assign(Component.prototype, ${object})`) : src.length;
    assert.ok(at >= 0 && end > at, `${object} and its Object.assign are in ${file}`);
    const own = names(src.slice(at, end), /^ {2}(?!return )(?:async )?([A-Za-z_$][\w$]*)\s*\([^\n]*\{/gm);
    read_ += own.length;
    assert.deepEqual(own.filter((n) => cls.has(n)), [], `${file} replaces these at load: their bodies in app.src.jsx never run`);
  }
  assert.ok(read_ >= 20, `${read_} methods read from the two objects`);
});

test("every ref the app makes is bound by an element of the template", () => {
  const made = names(app, /^ {2}([A-Za-z_$][\w$]*) = React\.createRef\(\);/gm);
  const tpl = read("neural/src/xdc-template.html").replace(/<!--[\s\S]*?-->/g, "");
  const bound = new Set(names(tpl, /ref="\{\{\s*([\w$]+)\s*\}\}"/g));
  assert.ok(made.length > 25 && bound.size > 25, `${made.length} made, ${bound.size} bound`);
  assert.deepEqual(made.filter((n) => !bound.has(n)), []);
});

test("NGLists publishes what the browser specs read, and no more", () => {
  const list = read("neural/build/build.mjs").match(/\(globalThis\)\.NGLists = \{([^}]*)\}/);
  assert.ok(list, "the NGLists line is in build.mjs");
  const published = names(list[1], /([A-Za-z_$][\w$]*)/g);
  const specs = ["journeys", "gen", "screens"].flatMap((d) => readdirSync(new URL("../e2e/" + d, import.meta.url)).filter((f) => f.endsWith(".ts")).map((f) => read(`e2e/${d}/${f}`)));
  const used = new Set(specs.flatMap((s) => names(s, /\.NGLists\.([\w$]+)/g)));
  assert.ok(specs.length > 200 && used.size > 0, `${specs.length} specs read, ${used.size} names used`);
  assert.deepEqual(published.toSorted(), [...used].toSorted());
});
