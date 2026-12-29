import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE PLACE AFTER A PAGE OF IDEAS COMES, WHATEVER THE BROWSER SAYS OF A ROW THAT IS OUT OF THE PAGE (v1.435.6).
 *
 * The layout that seats a place puts two rows of the index in the page's order (v1.435.0): the video's and the question's. A page of ideas or of a system has no
 * question, so its row is out of the page then, and for a node that is out of the page the browser names either order, as it likes (compareDocumentPosition: "implementation
 * specific", steady for one pair). At one of the two the row was to be moved, the move threw (moveBefore takes no node from outside the page) and the opening broke off in the
 * middle: the old article stayed, under the old address. Found as a journey that went red by turns. It takes win chances that are there in the very pass that seats the
 * place, as they are on the tests' clock: by a real clock 0 of 72 presses and steps met it (three pages of ideas and systems, a place not seen yet and one just seen, two sizes).
 *
 * So the browser's answer is given here, each of the two in its own test; for rows that stand in the page the answer is the browser's own. Mutant row: index-row-out-of-the-page.
 */
type W = any
const MOUNT = "/Positions/Mount/Top", PLACE = "/Positions/Half-Guard/Lockdown"

for (const [kind, ideas] of [["an idea", "/Principles/Frames"], ["a system", "/Systems/10th-Planet-Half-Guard-Bottom-System"]] as const) for (const [name, order] of [["before", 2], ["after", 4]] as const)
  test(`from the page of ${kind} a link brings its place, the row that is out of the page named ${name} the other`, async ({ page }) => {
    const j = journey(page)
    await j.boot(MOUNT)
    const place = (path: string, what: string) => expect.poll(() => page.evaluate(() => { const r = (window as W).__neural._reader; return [location.pathname, r?.path, r?.root.dataset.readerReady] }), what).toEqual([path, path, "true"])
    const open = (path: string) => page.evaluate((path) => { void (window as W).__neural._readArticle(path, true, true).catch(() => {}) }, path)   // (what a link of the article calls)
    await place(MOUNT, "premise: a place is up")
    await open(ideas)
    await place(ideas, `premise: the page of ${kind} is up`)
    await page.evaluate((order) => {
      const w = window as W, own = Node.prototype.compareDocumentPosition
      w.__out = 0
      Node.prototype.compareDocumentPosition = function (other: Node) { const n = own.call(this, other); if (!(n & Node.DOCUMENT_POSITION_DISCONNECTED)) return n; w.__out++; return 1 | 32 | order }
    }, order)
    await open(PLACE)
    await place(PLACE, "the place comes")
    await j.readerLayoutSettled()
    const rows = () => page.evaluate(() => {
      const a = (window as W).__neural, all = [...document.querySelectorAll<HTMLElement>(".ng-reader-toc .ng-reader-toc-row")], at = (type: string) => all.findIndex((e) => e.dataset.tocType === type)
      return { video: at("videos") >= 0, question: at("card") >= 0, inOrder: at("videos") < at("card") === !!a._fold() }
    })
    await expect.poll(rows, "and its index has both rows, in the page's order").toEqual({ video: true, question: true, inOrder: true })
  })
