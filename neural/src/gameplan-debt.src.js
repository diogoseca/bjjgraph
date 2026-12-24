// Eager memory evidence. This is the single review/debt implementation used by
// the host before the study planner loads and by the deferred planner itself.
function ngGameplanValidCell(c) {
  return Array.isArray(c) && c.length >= 3 && c.every(Number.isFinite);
}
export function ngGameplanReviewed(srs, day) {
  const seen = new Set();
  for (const cards of Object.values(srs || {})) {
    for (const [qh, c] of Object.entries(cards || {})) {
      if (ngGameplanValidCell(c) && c[2] === day) seen.add(qh);
    }
  }
  return [...seen];
}
export function ngGameplanDebt({ srs = {}, day, decks = {} }) {
  const all = new Set(), candidates = [];
  for (const [key, cards] of Object.entries(srs)) {
    const questions = [], dates = [];
    for (const [qh, c] of Object.entries(cards || {})) {
      if (ngGameplanValidCell(c) && c[0] <= day && c[2] < day) {
        all.add(qh);
        // A removed copy must not hide an available shared copy in another deck.
        if (decks[key] && decks[key].exact && !decks[key].questions.includes(qh)) continue;
        questions.push(qh); dates.push(c[0]);
      }
    }
    if (questions.length && Object.hasOwn(decks, key)) {
      candidates.push({ key, questions: questions.sort(), dueDay: Math.min(...dates) });
    }
  }
  candidates.sort((a, b) => a.dueDay - b.dueDay || b.questions.length - a.questions.length || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const covered = new Set(), rows = [];
  for (const r of candidates) {
    const questions = r.questions.filter((q) => !covered.has(q));
    if (!questions.length) continue;
    questions.forEach((q) => covered.add(q));
    rows.push({ ...r, questions, kind: "due", count: questions.length, pending: 0 });
  }
  return { rows, questions: [...all].sort(), count: all.size, blocked: [...all].filter((q) => !covered.has(q)) };
}

// WHAT HAS BEEN SHOWN STAYS (v1.424.4): the plan `next`, its price in, behind the place the page is already showing: `plan`'s
// visits up to that one (`shown`, its index), their rows and moves as they stand. The other places come in `next`'s order until
// the day asks as much as `next` did. A deck and a move have one place each (`ngPracticeItems`), so leaving out the places shown
// asks nothing twice. Called by app.src.jsx `_practiceValueLanded`; pinned by tests/plan_first_price.test.mjs
export function ngGameplanKeep(plan, next, shown) {
  const all = (p) => p.due.concat(p.fresh), own = (x) => x.visit <= shown, size = (rows, moves) => rows.reduce((n, r) => n + r.count, moves.length);
  const moves = next.moves || [], R = all(plan).filter(own), M = (plan.moves || []).filter(own), visits = plan.visits.slice(0, shown + 1), most = size(all(next), moves);
  next.visits.forEach((v, i) => {
    if (visits.some((o) => o.seat === v.seat) || size(R, M) >= most) return;
    const at = (x) => x.visit === i, put = (x) => ({ ...x, visit: visits.length });
    R.push(...all(next).filter(at).map(put)); M.push(...moves.filter(at).map(put)); visits.push(v);
  });
  return { ...next, visits, queue: R.map((r) => r.key), due: R.filter((r) => r.kind === "due"), fresh: R.filter((r) => r.kind !== "due"), ...(next.moves && { moves: M }) };
}
