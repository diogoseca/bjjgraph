// THE SMALL FILE OF THE HAND'S WIN CHANCES: where the ways out of every finish lead.
//
// The first download carries every move and its outcomes, but the ways out of a finish are in that finish's own file, fetched
// when a player gets there. The sum (neural/src/hand-odds.src.js) needs all of them before the first hand. This writes them as
// one short text, read back by `ngOddsWays`:  half-guard/top,mount/bottom|bbtA bBb ...  The places by their authored name, then
// one word per finish in the graph file's order: t and b for the two sides of the place the finish comes from, a capital for a
// place of the list. 1,810 B for 287 finishes (24 Dec 2026), 667 B zipped; by name and number it was 5,491 and 2,018.
// Same input as the solver's data (scripts/regenerate_mdp_data.py): graph-data.json and submission-details/.
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const MOST = 32;   // the capitals and the six signs between Z and a, so no letter is ever a t or a b

export function handOddsWays(data) {
  const nodes = JSON.parse(readFileSync(resolve(data, "graph-data.json"), "utf8")).nodes, choices = new Map();
  for (const file of readdirSync(resolve(data, "submission-details")).filter(f => f.endsWith(".json")).sort())
    for (const [title, body] of Object.entries(JSON.parse(readFileSync(resolve(data, "submission-details", file), "utf8")))) {
      if (choices.has(title)) throw new Error("hand-odds: two files for one finish: " + title);
      choices.set(title, body.choices);
    }
  const count = new Map(), rows = [];
  for (const n of nodes) {
    if (n.ty !== "submissions") continue;
    const list = choices.get(n.t);
    // A finish without its ways would be worth nothing to whoever is caught in it: no build, rather than a wrong number.
    if (!list || !list.length || list.some(c => !/^[a-z0-9-]+\/(top|bottom)$/.test(c.to))) throw new Error("hand-odds: no readable way out of " + n.t);
    choices.delete(n.t);
    const row = list.map(({ to }) => to === n.fromPositionId + "/top" ? "t" : to === n.fromPositionId + "/bottom" ? "b" : to);
    for (const to of row) if (to.length > 1) count.set(to, (count.get(to) || 0) + 1);
    rows.push(row);
  }
  if (!rows.length || choices.size) throw new Error("hand-odds: " + rows.length + " finishes, " + choices.size + " files without one");
  // the most used places first; the name breaks a tie, so the same data writes the same text
  const names = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || (a < b ? -1 : 1));
  if (names.length > MOST) throw new Error("hand-odds: " + names.length + " places, letters for " + MOST);
  const letter = new Map(names.map((name, i) => [name, String.fromCharCode(65 + i)]));
  return { text: names.join(",") + "|" + rows.map(r => r.map(to => letter.get(to) || to).join("")).join(" "), finishes: rows.length, ways: rows.reduce((n, r) => n + r.length, 0) };
}
