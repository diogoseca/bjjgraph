// WHAT IS INSIDE A CLOSED SECTION, in one line under its head (v1.438.0, the look `new`; sections-look.src.js). Read from the section's own text as it
// stands on the page, never written by hand: figures where it is a table of them ("Retention 78% · Advancement 70%"), else how many things it names and
// their names ("7 mistakes · …"), else its first sentence. The names are what the text sets off itself, tried in this order: a table's first cells, its
// sub-headings, its list, paragraphs that open with a bold name. One line on the page: the stylesheet cuts it, so the count comes first.
// Pinned by e2e/journeys/section-looks.spec.ts, 8.
const NOUNS = { mistakes: "mistakes", training: "drills", principles: "principles", "principle-links": "principles", variations: "variations", options: "moves", related: "links", setup: "steps", escapes: "ways out", safety: "risks", aka: "names" };
const MOST = 170;   // characters: more than any screen shows
const said = (el) => el.textContent.replace(/\s+/g, " ").trim();
/** A name as the line says it: without its number in front and the colon or stop behind it. */
const bare = (words) => words.replace(/^(Phase )?\d+[.):]\s*/i, "").replace(/[\s:.,;]+$/, "");
/** The bold name or link a block opens with, or "". */
const lead = (el) => { const b = el.querySelector("strong,b,a"), name = b && said(b); return name && said(el).indexOf(name) < 12 ? name : ""; };

/** `bodies`: the text of every tile of one kind (Training's phases are several). */
export function sectionLine(type, bodies) {
  const all = (selector) => bodies.flatMap((b) => [...b.querySelectorAll(selector)]), names = (list) => [...new Set(list.map(bare).filter(Boolean))];
  // figures: the first table that has them (a move's own page and its hub's both bring the same one), each name once, two rows of one name added up (a move
  // that may end well in two places)
  const tables = all("tbody").map((t) => [...t.children].map((tr) => [...tr.children].map(said)).filter((c) => c.length > 1)), rows = tables.flat();
  for (const table of tables) {
    const sums = {}; for (const [name, ...c] of table) { const n = name.replace(/ (Rate|Probability)$/i, ""), v = c.at(-1); if (/^\d[\d.,]*\s*%?$/.test(v)) sums[n] = sums[n] ? parseFloat(sums[n]) + parseFloat(v) + "%" : v; }
    const four = Object.entries(sums).slice(0, 4); if (four[1]) return four.map((f) => f.join(" ")).join(" \u00b7 ");
  }
  const found = [
    () => rows.map((c) => c[0]),
    () => all("h3:not(.ng-section-source-title)").map(said),
    () => all("li").filter((li) => !li.parentElement.closest("li")).map((li) => lead(li) || said(li)),
    () => all("p").map(lead),
    () => type === "aka" ? all("strong").map(said) : type === "principle-links" ? all(".ng-rp-name").map(said) : [],
  ].map((ask) => names(ask())).find((n) => n.length > 1);
  if (found) return (found.length + " " + (NOUNS[type] || "points") + " \u00b7 " + found.join(", ")).slice(0, MOST);
  // (a section's own question, "What is Mount?", is its title said again)
  const first = all("p").map(said).find((t) => t.length > 24 && !t.endsWith("?")) || said(bodies[0]);
  return (/^.*?[.!?](?=\s|$)/.exec(first)?.[0] || first).slice(0, MOST);
}
