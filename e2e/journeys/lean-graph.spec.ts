import { expect, test, type Page } from "@playwright/test"
import { handNumbersIn } from "../dsl"
import { pressStart } from "../front-page"

/**
 * THE APP FETCHES THE LEAN GRAPH, AND THE FULL ONE ONLY WHERE THAT ONE DOES NOT COME (v1.438.1).
 *
 * Two files say the same graph: `app/graph-data.json`, with nothing said twice, for this app; and `graph-data.json`, what it always was, for whatever
 * else reads it. The payload gate weighs the full one apart from the first download (KEPT in scripts/check_payload_budget.py), which is only honest
 * while nobody downloads it: test 1 counts what an ordinary visit asks for, on the front page and on a place's own page, to the first hand and its
 * numbers. Test 2 takes the lean file away (a deploy half through): the full one is asked for once, and the same map stands with the same win chances,
 * because the hand's sum was built from the graph under both hashes.
 *
 * No DSL here on purpose: it answers for the two files itself, and what is asked of the server is the claim.
 *
 * NOT COVERED: that the lean file gives the full one back, node by node (scripts/check_lean_graph.mjs, in CI and at every deploy); that the study's worker
 * reads the lean one (tests/game_study_sources.test.mjs, and gameplan-study-live.spec.ts in a browser).
 * MUTANTS (tests/artifacts/neural_app_mutants.mjs): lean-full-first -> 1, lean-no-way-back -> 2. The hand's sum bound to one hash alone, either
 * one: tests/lean_graph.test.mjs.
 */
type W = any
const LEAN = "/static/neural/app/graph-data.json", FULL = "/static/neural/graph-data.json"

async function visit(page: Page, path: string, lean = true) {
  const asked: string[] = []
  // the page's own requests and its workers': every one passes here
  page.on("request", (r) => { const p = new URL(r.url()).pathname; if (p.endsWith("/graph-data.json")) asked.push(p) })
  await page.addInitScript(() => { (window as W).__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] } })
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (!/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return /fonts\.(googleapis|gstatic)\.com/.test(u) ? r.fulfill({ status: 200, contentType: "text/css", body: "" }) : r.abort()
    return !lean && new URL(u).pathname === LEAN ? r.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html><title>404</title>" }) : r.continue()
  })
  await page.goto(path, { waitUntil: "domcontentloaded" })
  if (path === "/") await pressStart(page)
  await expect.poll(() => page.evaluate(() => (window as W).__neural?._gameValueGraph?.status), { message: "the app knows which file it has", timeout: 60_000 }).toBe("verified")
  if (path === "/") { await page.locator("[data-tech]").first().waitFor({ state: "attached", timeout: 60_000 }); await handNumbersIn(page, "the win chances of the hand come with the graph the app has") }
  return { asked, says: await page.evaluate(() => {
    const a = (window as W).__neural, cards = [...document.querySelectorAll('[data-choice-group="you"] [data-tech]')] as HTMLElement[]
    return { nodes: a.nodes.length, pairs: a.nodes.filter((n: W) => Array.isArray(n.s) && n.s.length === 2).length, strengths: a.nodes.map((n: W) => n.s.map((v: number) => v + 0).join()).join(";"), guessed: a.nodes.filter((n: W) => "sa" in n).length,
      hand: cards.map((c) => c.dataset.tech + " " + (c.querySelector("[data-choice-win]")?.textContent || "").trim()) }
  }) }
}

test("an ordinary visit asks for the lean graph once and never for the full one, on the front page and on a place's own page", async ({ page, browser }) => {
  const front = await visit(page, "/"); expect(front.asked, "the front page asks for the lean graph, once, and for no other").toEqual([LEAN])
  expect(front.says.nodes).toBeGreaterThan(2800); expect(front.says.pairs, "every node has its two sides").toBe(front.says.nodes); expect(front.says.guessed, "and none is left as the file said it").toBe(0)
  expect(front.says.hand.length, "a hand is dealt").toBeGreaterThan(1); expect(front.says.hand.filter((c: string) => / [1-9]\d?%?$/.test(c)).length, `with its win chances: ${front.says.hand}`).toBe(front.says.hand.length)
  const other = await browser.newPage(); try { expect((await visit(other, "/Positions/Mount/Top")).asked, "and so does a place's own page").toEqual([LEAN]) } finally { await other.close() }
})

test("where the lean graph does not come the full one is asked for once, and the same map and the same win chances stand", async ({ page, browser }) => {
  const without = await visit(page, "/", false); expect(without.asked, "the lean graph, and then the full one, once each").toEqual([LEAN, FULL])
  const other = await browser.newPage(); try { const ordinary = await visit(other, "/"); expect(without.says).toEqual(ordinary.says); expect(without.says.hand.length, "a hand is dealt").toBeGreaterThan(1); for (const c of without.says.hand) expect(c, "with its win chance").toMatch(/ [1-9]\d?%?$/) } finally { await other.close() }
})
