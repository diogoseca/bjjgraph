// A FAILURE ON A VISITOR'S DEVICE REACHES US (v1.431.0): what of it is told, and what never is. The rule is one function,
// `ngTellError` (neural/src/errors.src.js); who hands it a failure is the bundle's entry (neural/build/build.mjs), pressed in a
// browser by e2e/journeys/errors.spec.ts.
// THE MESSAGE NEVER LEAVES THE DEVICE: a failed JSON.parse quotes the text it could not read, which may be a list's name. So the
// message is taken out of the stack first, and only a line that names our own file is sent. The planted names below try to get past it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let n = 0;
/** the module fresh, as on a page just loaded: what it has told is forgotten */
async function page({ track, webdriver = false } = {}) {
  const sent = [];
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { webdriver } });
  const { ngTellError } = await import("../neural/src/errors.src.js?page=" + n++);
  return { sent, tell: (v) => ngTellError(v, track || ((name, props) => { sent.push([name, props]); })) };
}
const OURS = "https://bjjgraph.org/static/neural/app/neural.js?v=1.431.0", PLACE = `at Be.openDossier (${OURS}:12:3456)`;
/** an error as Chromium writes it: its name and message first, then a line a frame */
const failed = (frames, message = "x is not a function", name = "TypeError") => Object.assign(new Error(message), { name, stack: `${name}: ${message}\n${frames.map((f) => "    " + f).join("\n")}` });

test("a failure in our own file is told once: its kind and its place, and nothing more", async () => {
  const { sent, tell } = await page();
  tell({ error: failed([PLACE, `at ${OURS}:12:99`]) });
  assert.deepEqual(sent, [["neural_error_raised", { kind: "TypeError", at: PLACE }]]);
});

test("a refused promise is told the same way, and a failure inside the browser's own code names the line of ours that called it", async () => {
  const { sent, tell } = await page();
  tell({ reason: failed(["at JSON.parse (<anonymous>)", PLACE], "Unexpected end of JSON input", "SyntaxError") });
  assert.deepEqual(sent, [["neural_error_raised", { kind: "SyntaxError", at: PLACE }]]);
});

test("Firefox and Safari, whose stacks carry no message, are read as well", async () => {
  const { sent, tell } = await page();
  tell({ error: Object.assign(new TypeError("a.b is undefined"), { stack: `openDossier@${OURS}:12:3456\nend@${OURS}:12:99\n` }) });
  tell({ error: Object.assign(new SyntaxError("JSON Parse error"), { stack: `parse@[native code]\nread@${OURS}:7:8` }) });
  assert.deepEqual(sent.map(([, p]) => p.at), [`openDossier@${OURS}:12:3456`, `read@${OURS}:7:8`]);
});

test("nothing a visitor typed or saved is told: a name quoted in the message, on lines of its own, or written like a place of ours", async () => {
  const names = ["Mei Lin's sweeps", "Mei Lin\n    at Mei Lin\n", `Mei Lin\n    at Mei (${OURS}:1:1)\n    at Lin (${OURS}:2:2)`, `Mei Lin ${OURS}:1:1`];
  for (const name of names) {
    const { sent, tell } = await page();
    let real; try { JSON.parse(name); } catch (e) { real = e; }
    assert.match(real.message, /Mei Lin/, "premise: the browser quotes the text it could not read");
    for (const message of [real.message, name, `no list called "${name}"`]) tell({ error: failed(["at JSON.parse (<anonymous>)", PLACE], message, "SyntaxError") });
    assert.deepEqual(sent, [["neural_error_raised", { kind: "SyntaxError", at: PLACE }]], JSON.stringify(name));
  }
});

test("a failure in somebody else's file is not told, though ours called it: an extension, a player, the sign-in library, the page's own script", async () => {
  const { sent, tell } = await page();
  for (const url of ["chrome-extension://abcdef/content.js", "https://www.youtube.com/s/player/base.js", "https://cdn.jsdelivr.net/npm/supabase.js", "https://bjjgraph.org/postscript.js", "https://bjjgraph.org/Positions/Mount/Top"])
    tell({ error: failed([`at foreign (${url}:1:2)`, PLACE]) });
  assert.deepEqual(sent, []);
});

test("a file or an answer that did not arrive is not told: the visitor is offline or has left", async () => {
  const { sent, tell } = await page();
  for (const [message, name] of [["Failed to fetch", "TypeError"], ["Load failed", "TypeError"], ["NetworkError when attempting to fetch resource.", "TypeError"], [`Failed to fetch dynamically imported module: ${OURS}`, "TypeError"],
    ["Importing a module script failed.", "TypeError"], ["A network error occurred.", "NetworkError"], ["The operation was aborted.", "AbortError"]]) tell({ reason: failed([PLACE], message, name) });
  assert.deepEqual(sent, []);
});

test("the same failure once, and five on one page at most", async () => {
  const { sent, tell } = await page();
  for (let i = 0; i < 3; i++) tell({ error: failed([PLACE]) });
  assert.equal(sent.length, 1);
  for (let i = 0; i < 20; i++) tell({ error: failed([`at f${i} (${OURS}:1:${i})`]) });
  assert.equal(sent.length, 5);
});

test("only from the live site and its preview, and never from a browser under remote control", async () => {
  const at = (host) => failed([`at f (${host}/static/neural/app/reader.js?v=1.431.0:1:2)`]);
  const told = async (host, opts) => { const { sent, tell } = await page(opts); tell({ error: at(host) }); return sent.length; };
  for (const host of ["https://bjjgraph.org", "https://dev.bjjgraph.pages.dev", "https://1a2b3c4d.bjjgraph.pages.dev"]) assert.equal(await told(host), 1, host);
  for (const host of ["http://localhost:8133", "http://bjjgraph:8080", "https://bjjgraph.org.example.test", "https://notbjjgraph.org", "https://example.test"]) assert.equal(await told(host), 0, host);
  assert.equal(await told("https://bjjgraph.org", { webdriver: true }), 0, "remote control");
});

// THE ENTRY'S OWN LINES (neural/build/build.mjs), with the request for the file counted. A browser cannot show this one: Chromium keeps
// a module that failed to load and never asks again by itself, so there the journey stays green without the entry's memory.
function entry(ask) {
  const build = readFileSync(new URL("../neural/build/build.mjs", import.meta.url), "utf8");
  const lines = /^let __ngErrors\nfunction __ngFailed\([\s\S]*?^window\.addEventListener\("unhandledrejection", __ngFailed\)$/m.exec(build)?.[0];
  assert.ok(lines && lines.split("import(").length === 2, "premise: the entry's lines were found, with one request in them");
  const on = {};
  new Function("window", "Component", "ask", lines.replace("import(", "ask("))({ addEventListener: (k, f) => { on[k] = f; } }, class { _appAsset(f) { return "/app/" + f; } track() {} }, ask);
  return on;
}

test("the file is asked for once: what fails before it is there waits, and each is handed on in its order", async () => {
  const asked = [], got = []; let arrive;
  const on = entry((url) => { asked.push(url); return new Promise((r) => { arrive = r; }); });
  on.error("first"); on.unhandledrejection("second");
  assert.deepEqual([asked, got], [["/app/errors.js"], []]);
  arrive({ ngTellError: (v, track) => got.push([v, typeof track]) });
  await new Promise((r) => setTimeout(r, 0));
  on.error("third"); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual([asked.length, got], [1, [["first", "function"], ["second", "function"], ["third", "function"]]]);
});

test("when it cannot be fetched nothing is thrown, and it is not asked for again", async () => {
  let asked = 0, refused = 0; const heard = () => { refused++; };
  process.on("unhandledRejection", heard);
  try {
    const on = entry(() => { asked++; return Promise.reject(new TypeError("Failed to fetch")); });
    for (let i = 0; i < 3; i++) { on.error({}); await new Promise((r) => setTimeout(r, 5)); }
    assert.deepEqual([asked, refused], [1, 0]);
  } finally { process.off("unhandledRejection", heard); }
});

test("whatever is thrown, and whatever the library does, the listener itself is silent", async () => {
  const { sent, tell } = await page();
  for (const v of [undefined, null, {}, { error: null }, { reason: "a word" }, { reason: { stack: 7 } }, { error: failed([]) }, { error: { stack: PLACE } }]) assert.doesNotThrow(() => tell(v));
  assert.ok(sent.length <= 1);
  const broken = await page({ track() { throw Error("blocked"); } });
  assert.doesNotThrow(() => broken.tell({ error: failed([PLACE]) }));
});
