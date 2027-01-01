// THE BROKEN COPIES of the figure in the ball you stand on (v1.441.0): each is one claim undone in the source and must turn the named test of tests/figures.test.mjs red;
// the control, a change that changes nothing, must stay green. A row whose text is not found exactly once says so and counts as not run. All of them, or those whose name
// fits a pattern (four at a time, about a minute): node tests/artifacts/figures_mutants.mjs [pattern]
// The copy lies beside the source while it runs, for its own imports, and is taken away after. In the page itself: the `figure-` rows of neural_app_mutants.mjs.
import { readFileSync, writeFileSync, unlinkSync } from "node:fs"
import { spawn } from "node:child_process"
import { resolve } from "node:path"

process.chdir(resolve(import.meta.dirname, "../.."))
const SRC = { f: ["neural/src/figures.src.js", "FIGURES_FILE"], s: ["neural/src/figures-store.src.js", "FIGURES_STORE_FILE"], p: ["neural/src/place-view.src.js", "PLACE_VIEW_FILE"] };
const M = [
 ["control", "f", [["const PACE = 0.5", "const PACE = 0.50"]], null],
 // 1 nothing before a place
 ["any-node", "f", [['n && n.ty === "positions" && app.adj', "n && app.adj"]], "NOTHING IS ASKED FOR"],
 ["under-a-story", "f", [["!app._afterStory && ", ""]], "NOTHING IS ASKED FOR"],
 ["not-at-rest", "f", [["rested = 0; else if (!app._before((rested ||= now) + (app._firstHandDone ? 0.5 : 4))) fetchNext();", "rested = 0; fetchNext();"]], "NOTHING IS ASKED FOR"],
 ["wakes-under-a-move", "f", [["rested = 0; else if", "rested = now; if"]], "NOT WOKEN FOR NOTHING"],
 ["ring-with-the-still", "f", [["less() || S.grow < 1 || failed", "less() || failed"]], "NOTHING IS ASKED FOR"],
 ["list-at-every-place", "f", [["list ??=", "if (!p.seen && (p.seen = 1)) list ="]], "NOTHING IS ASKED FOR"],
 ["hurried", "f", [['priority: "low"', 'priority: "high"']], "NOTHING IS ASKED FOR"],
 ["follows-elsewhere", "f", [['redirect: "error"', 'redirect: "follow"']], "NOTHING IS ASKED FOR"],
 // 2 the ways to fail
 ["no-store-loud", "f", [['.catch(() => { failed.add("list"); list = new Map(); })', ""]], "EVERY WAY TO FAIL"],
 ["404-is-a-list", "f", [["if (!r.ok) throw new Error(r.status); ", ""]], "EVERY WAY TO FAIL"],
 ["grows-before-its-figure", "f", [["if (at?.still && ball !== at.n)", "if (at && ball !== at.n)"], ["const to = at?.still && at.n === ball ? 1 : 0", "const to = at && at.n === ball ? 1 : 0"]], "EVERY WAY TO FAIL"],
 ["asks-again", "f", [["failed.add(p.key + p.step); p.busy = false;", "p.busy = false;"]], "EVERY WAY TO FAIL"],
 ["any-version", "f", [['if (json.version !== 1) throw new Error("another version");', ""]], "EVERY WAY TO FAIL"],
 ["any-size", "f", [["signal.aborted || pic.width !== w || pic.height !== h", "signal.aborted"]], "EVERY WAY TO FAIL"],
 ["file-from-elsewhere", "f", [['if (typeof f !== "string" || !u.startsWith(base)) throw 0; ', ""]], "THE LIST"],
 ["any-weight", "f", [[" && p.columns * Math.ceil(p.sides / p.columns) * last.size ** 2 <= DOTS", ""]], "THE LIST"],
 // 3 the address
 ["any-address", "s", [["at.hostname && at.hostname === here.hostname || own && at.origin === new URL(own).origin", "true"]], "THE ADDRESS"],
 ["localhost-from-everywhere", "s", [["at.hostname && at.hostname === here.hostname", "/^(localhost|127)/.test(at.hostname) || at.hostname === here.hostname"]], "THE ADDRESS"],
 ["host-by-its-end", "s", [["at.hostname === here.hostname", "at.hostname.endsWith(here.hostname)"]], "THE ADDRESS"],
 ["not-empty", "s", [['NG_FIGURES = ""', 'NG_FIGURES = "https://x.example/"']], "THE ADDRESS"],
 ["file-always", "p", [["if (!store || app.nodes", "if (app.nodes"]], "THE FILE ITSELF"],
 ["file-at-once", "p", [['app.nodes[app.focusIdx]?.ty !== "positions" || app._afterStory ||', ""]], "THE FILE ITSELF"],
 ["file-before-the-hand", "p", [["!app._firstHandDone && app._before((stood ??= app.now) + 4)", "false"]], "THE FILE ITSELF"],
 // 4 less motion
 ["ring-in-less-motion", "f", [["p.ring || p.asked || less() ||", "p.ring || p.asked ||"], ["if (less()) { p.asked = false; return pic.close(); } ", ""]], "LESS MOTION"],
 ["ring-kept-in-less-motion", "f", [["if (at?.ring && less())", "if (false)"]], "LESS MOTION"],
 // 5 the finger
 ["turns-from-anywhere", "f", [["off(e.clientX, e.clientY) == null ||", ""]], "A FINGER ON THE BALL"],
 ["map-drags-too", "f", [["    e.stopPropagation();\n", ""]], "A FINGER ON THE BALL"],
 ["map-keeps-it", "f", [["app._cancelGraphInput(); ", ""]], "A FINGER ON THE BALL"],
 ["tap-taken", "f", [["h.moved >= TAP", "h.moved >= 0"]], "A FINGER ON THE BALL"],
 ["stops-dead", "f", [["Math.max(-most, Math.min(most, h.v)) : 0", "0 : 0"]], "A FINGER ON THE BALL"],
 ["thrown-after-a-rest", "f", [["performance.now() - h.t < 80", "true"]], "A FINGER ON THE BALL"],
 ["half-as-far", "f", [["px / width * sides / 2", "px / width * sides / 4"]], "A FINGER ON THE BALL"],
 ["other-button", "f", [["S.grow < 1 || e.button ||", "S.grow < 1 ||"]], "A FINGER ON THE BALL"],
 ["pinch-kept", "f", [["if (drag) app._mapDown(", "if (0) app._mapDown("]], "A FINGER ON THE BALL"],
 // 6 memory
 ["ring-kept", "f", [["at.ring?.close(); at = null;", "at = null;"]], "ONE RING AT MOST"],
 ["not-called-off", "f", [["at.stop.abort(); ", ""]], "ONE RING AT MOST"],
 ["opened-too-late-kept", "f", [["{ pic.close(); throw new Error(\"not the picture\"); }", "throw new Error(\"not the picture\");"]], "ONE RING AT MOST"],
 ["app-gone-kept", "f", [["() => { leave(); el.remove(); }", "() => {}"]], "ONE RING AT MOST"],
 // 7 unseen
 ["painted-covered", "f", [["S.seen = seen(x, y, R)", "S.seen = true"]], "NOTHING IS PAINTED"],
 ["painted-hidden", "f", [["if (document.hidden) { end(); rest(); }", ""], ["app._fr && !document.hidden &&", "app._fr &&"]], "NOTHING IS PAINTED"],
 ["only-the-middle", "f", [["[[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]", "[[0, 0]]"]], "NOTHING IS PAINTED"],
 // the ball
 ["at-once", "f", [["S.grow = less() ? to :", "S.grow = true ? to :"]], "THE BALL GROWS"],
 ["other-ball-under-it", "f", [["* e / k * (d < 0", "* 0 / k * (d < 0"]], "THE BALL GROWS"],
 ["camera-hears", "f", [["if (plain) app._LY = plain;", ""]], "THE BALL GROWS"],
 ["press-on-the-rim", "f", [["return d == null ? pick.call", "return true ? pick.call"]], "THE BALL GROWS"],
 ["name-cut", "f", [["slim = app.isMobile() && !fits(ball)", "slim = false"]], "THE PLACE'S NAME"],
 ["big-from-afar", "f", [["const near = () => Math.max(0, Math.min(1, (app.W / app.cam.vw - 1.2) / 0.3))", "const near = () => 1"]], "FROM AFAR"],
 ["in-a-catch", "f", [["!app._dangerSet && ", ""]], "NOT FOR A MAP"], ["in-a-film", "f", [["!app._replay && ", ""]], "NOT FOR A MAP"], ["at-the-end", "f", [[" && !app.endZoom", ""]], "NOT FOR A MAP"], ["on-a-lit-page", "f", [[" && !app._focusIdxSet?.size", ""]], "NOT FOR A MAP"], ["in-a-session", "f", [[" && !app._sessionNodes?.length", ""]], "NOT FOR A MAP"],
 // the turn
 ["no-fade", "f", [["side(i, 1 - f); if (f)", "side(i, 1); if (0)"]], "IT TURNS BY ITSELF"], ["fade-too-bright", "f", [["side(i, 1 - f)", "side(i, 1)"]], "IT TURNS BY ITSELF"], ["wakes-the-map", "f", [["raf = 0; if (!turns())", 'raf = 0; app.requestFrame("figure"); if (!turns())']], "IT TURNS BY ITSELF"], ["sixty-a-second", "f", [["paint(); go(!hold && Math.abs(v - own) > own / 4);", "paint(); go(!hold);"]], "IT TURNS BY ITSELF"],
];
const only = process.argv[2] && new RegExp(process.argv[2]), q = M.filter((m) => !only || only.test(m[0])), out = [];
const one = ([name, k, edits, pat]) => new Promise((ok) => {
  const [file, env] = SRC[k]; let s = readFileSync(file, "utf8"); for (const [a, b] of edits) { const n = s.split(a).length - 1; if (n !== 1) return ok([name, "NOT APPLIED x" + n + ": " + a.slice(0, 60)]); s = s.replace(a, () => b); }
  const to = `neural/src/_mut_${name}.mjs`; writeFileSync(to, s);
  const p = spawn("node", ["--test", ...(pat ? ["--test-name-pattern", pat] : []), "tests/figures.test.mjs"], { env: { ...process.env, [env]: to } }); let t = ""; p.stdout.on("data", (d) => t += d); p.stderr.on("data", (d) => t += d);
  const kill = setTimeout(() => p.kill("SIGKILL"), 60000);
  p.on("close", () => { clearTimeout(kill); unlinkSync(to); const red = [...t.matchAll(/^not ok \d+ - (.{0,40})/gm)].map((m) => m[1]), err = /error: (.{0,150})/.exec(t)?.[1]; ok([name, pat ? (red.length ? "red" : "ALIVE") : (red.length ? "CONTROL RED" : "control green"), red.join("|"), err]); });
});
const work = async () => { while (q.length) { const r = await one(q.shift()); out.push(r); console.log(r.join("  ·  ")); } }; await Promise.all([1, 2, 3, 4].map(work));
const bad = out.filter((r) => !/^(red|control green)$/.test(r[1])).map((r) => r[0]); console.log(`\n${out.length} run, ${out.filter((r) => r[1] === "red").length} red; not as it should be: ${bad.join(", ") || "none"}`); if (bad.length || !out.length) process.exitCode = 1;
