// Runs tests/share_pictures_test.py (its header names what it pins and the mutants it kills), and asks the /l/<code> Function
// itself which picture a shared link's preview gets.
//
// MUTANTS (24 Dec 2026, each red in "a shared link shows..."): the picture of the first number although its name is unknown; the
// picture's address without the host; the generic picture overwritten when the manifest has none; the manifest's `pictures` not read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ngListEncodeOrdinals } from "../neural/src/lists-codec.src.js";

const root = fileURLToPath(new URL("../", import.meta.url));
test("share pictures: the layout, the keys, the archive, the deploy step and the workflow", () => {
  const result = spawnSync("python3", ["-B", "tests/share_pictures_test.py"], { cwd: root, encoding: "utf8", timeout: 240000 });
  const output = result.stdout + result.stderr;
  assert.equal(result.status, 0, output);
  const ran = output.match(/^Ran (\d+) tests? in /m);
  assert.ok(ran, "the Python suite reports how many tests ran");
  assert.ok(Number(ran[1]) >= 32, `${ran[1]} tests ran, fewer than the 32 it holds: a suite that read nothing is not a pass`);
  assert.doesNotMatch(output, /skipped=/, "no silently skipped fixtures");
  console.log(ran[0]);
});

test("a shared link shows the picture of the first technique its preview names, and the site's own when there is none", async () => {
  const { onRequest } = await import("../functions/l/[[path]].js");
  // the shell's marked tags, and a rewriter that holds each handler to the attribute it is given
  const preview = async (ordinals, manifest) => {
    const tags = { image: "generic.png", title: "generic", description: "generic", url: "generic" };
    globalThis.HTMLRewriter = class {
      on(selector, handler) { if (selector === "meta[data-share-og]") this.meta = handler; return this; }
      transform(shell) {
        for (const field of Object.keys(tags)) this.meta.element({ getAttribute: () => field, setAttribute: (_, v) => { tags[field] = v; } });
        return shell;
      }
    };
    const fetch = async (url) => new Response(new URL(url).pathname === "/l-manifest.json" ? JSON.stringify(manifest) : "<html></html>");
    const answer = await onRequest({ request: new Request(`https://dev.example/l/${ngListEncodeOrdinals(ordinals)}`), env: { ASSETS: { fetch } } });
    assert.match(answer.headers.get("x-share-og"), /^ok:/);
    assert.notEqual(tags.title, "generic", "the preview names its techniques");
    return tags.image;
  };
  const names = { 5: "Mount Top", 9: "Armbar" }, pictures = { 5: "5-top", 9: "9" };
  assert.equal(await preview([5, 9], { v: 1, names, pictures }), "https://dev.example/static/og/5-top.jpg");
  assert.equal(await preview([9], { v: 1, names, pictures }), "https://dev.example/static/og/9.jpg");
  assert.equal(await preview([3, 9], { v: 1, names, pictures: { ...pictures, 3: "3" } }), "https://dev.example/static/og/9.jpg", "a number the manifest does not name is no first technique");
  assert.equal(await preview([5, 9], { v: 1, names, pictures: { 9: "9" } }), "generic.png", "the first technique has none: not the second's");
  assert.equal(await preview([5], { v: 1, names }), "generic.png", "a deploy without pictures");
});
