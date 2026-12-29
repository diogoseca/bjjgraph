import { test, expect } from '@playwright/test'
import { journey } from '../dsl'

// Mutation coverage: shared fixed-red threat palette and hidden threat odds fail the first journey.
// An initial-render-only red override survives because the live refresh restores the score color.
// THREAT CARDS PRINT WIN CHANCE (v1.207.0, owner 2026-09-29): your win chance if they try that move.
// While you apply a submission their moves are their escapes, valued by the engine's escape probes
// (v1.207.6). Mutant, recorded 2026-09-29: requesting no probes on a submission (the v1.207.2 rule)
// turns the first journey red on its poll ("—" forever). While you DEFEND, the finish card is the
// decision you are in and prints V(s), the legend's number (it printed EDGE's -100 before v1.207.0).

test('submission choices distinguish switching attacks, finishing, and opponent threats', async ({page})=>{
  const errors:string[]=[]; page.on('pageerror', e=>errors.push(e.message))
  const j=journey(page)
  // THE ROLL'S LENGTH AND ITS OPPONENT ARE HELD (v1.436.0). They were drawn at random, and the two threats' win chances hang on them. Until
  // v1.436.0 the two lay 7 to 11 points apart in every draw; since then it is 0.01 to 2.4, in one draw of three with the same number printed.
  // Two chances less than half a point apart may print 72 and 73 in ONE colour, and rightly: the bar's colour is the exact chance's.
  // Twelve moves against the middle opponent: 75.5 and 73.2. Held BEFORE the page opens: its own address draws the roll at once, and a
  // length set after that leaves the drawn roll's numbers on the cards until the new sum is in (7 of 20 red).
  await page.addInitScript(()=>{(window as any).__NEURAL_RIG={'max-moves':[.99,.99,.99,.99],'ai-skill':[.5,.5,.5,.5]}})
  await j.boot('/Submissions/Triangle-Choke/from-Triangle-Control/Attacker')
  await j.advance(4000)
  const own=page.locator('[data-choice-group="you"]')
  await expect(own.locator('[data-choice-action="finish"]')).toHaveCount(1)
  await expect(own).toContainText('Attack Kimura')
  await expect(own).toContainText('Attack Americana')
  await expect(own).toContainText('Attack straight arm lock')
  await expect(own).toContainText('Take the back')
  const threats=page.locator('[data-choice-group="opponent"] [data-opponent-threat]')
  await expect(threats.locator('.ngodds')).toHaveCount(2)
  // STALE SPEC (v1.230.0, feat/video-cards, U8; red on that branch's own build, H132): a threat card labels its number
  // by its action ("Escape %", "Submit %") and its Win value is digits, the sentence and the % in its title.
  await expect(threats.first().locator('[data-immediate-label]')).toHaveText('Escape')
  await expect.poll(()=>threats.locator('[data-threat-win]').allTextContents(),{timeout:45_000}).toEqual([expect.stringMatching(/^\d+$/),expect.stringMatching(/^\d+$/)])
  for (const title of await threats.locator('[data-threat-win]').evaluateAll(es=>es.map(e=>e.getAttribute('title')))) expect(title).toMatch(/you win \d+%/)
  // STALE SPEC (v1.230.0, feat/video-cards, U8): a threat card carries no EDGE points (.ngedge); the two threats are told
  // apart by their Win value and that number's own colour (until v1.436.4 their lower edge's too: it is one red now, threats-step-back.spec.ts).
  const marks=await threats.evaluateAll(cards=>cards.map(card=>({points:card.querySelector('[data-threat-win]')?.textContent,color:(card.querySelector('[data-threat-win]') as HTMLElement).style.color,odds:card.querySelector('.ngodds')?.textContent})))
  expect(await page.evaluate(()=>{const a=(window as any).__neural;return [a.maxMoves,Math.round(a.aiSkill*1000)]}),'premise: the held roll is the one that is read').toEqual([12,130])
  expect(marks[0].points).not.toBe(marks[1].points)
  expect(marks[0].color).not.toBe(marks[1].color)
  await page.evaluate(()=>{const a=(window as any).__neural,bonus=a.stateBonus;try{a.stateBonus=()=>0.3;a.refreshOptionOdds()}finally{a.stateBonus=bonus}})
  expect(await threats.locator('.ngodds').allTextContents()).toEqual(marks.map(m=>m.odds))
  await page.evaluate(()=>(window as any).__neural.refreshOptionOdds())
  await page.screenshot({path:'/tmp/submission-triangle-options.png'})
  const before=await page.evaluate(()=>{const a=(window as any).__neural;return [a.currentPos,a.playerRole,a.moveCount]})
  const threat=page.locator('[data-choice-group="opponent"] [data-opponent-threat]').filter({hasText:'Posture up'})
  // STALE SPEC (v1.230.0, feat/video-cards): Inspect and its option sheet are retired, and a threat card is the
  // opponent's move, inert (card-click-contract:103): a click opens no preview and plays nothing.
  await threat.scrollIntoViewIfNeeded();await threat.click()
  await expect(page.locator('[data-choice-preview], [data-choice-go]'),'a threat opens no preview and offers no go').toHaveCount(0)
  await page.keyboard.press('Enter')
  expect(await page.evaluate(()=>{const a=(window as any).__neural;return [a.currentPos,a.playerRole,a.moveCount]})).toEqual(before)
  const kimura=own.locator('[data-tech="Kimura from Triangle Control"]')
  await kimura.scrollIntoViewIfNeeded();await kimura.click() // deterministic entry
  await j.advance(3000)
  await expect.poll(()=>page.evaluate(()=>(window as any).__neural.nodes[(window as any).__neural.currentPos].t)).toBe('Kimura from Triangle Control')
  await expect(own.locator('[data-choice-action="finish"]')).toHaveCount(1)
  await j.rig('resolve',[0]);await j.rig('outcome',[0])
  await j.handTakesPress() // the submission's hand has only just come, and the page's clock is slower than this one
  await own.locator('[data-choice-action="finish"]').click()
  await j.advance(8000)
  expect(await j.lastOutcome()).toBe('win')
  expect(errors).toEqual([])
})

test('triangle defender sees escape actions and can preview the opponent finish without executing it',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
  const j=journey(page)
  await j.boot('/Submissions/Triangle-Choke/from-Triangle-Control/Defender')
  await j.advance(4000)
  const own=page.locator('[data-choice-group="you"]')
  await expect(own).toContainText('Posture up')
  await expect(own).toContainText('Stack escape')
  await expect(own.locator('[data-choice-action="finish"]')).toHaveCount(0)
  await expect(page.locator('[data-choice-group="opponent"] [data-choice-action="finish"]')).toHaveCount(1)
  const finish=page.locator('[data-choice-group="opponent"] [data-choice-action="finish"]')
  // the state's own Win % (`currentWinView`, the film's seat row's; read off the Win/Lose bar's label until WINBAR3 retired it)
  const stateWin=()=>page.evaluate(()=>String((window as any).__neural.currentWinView().text))
  await expect.poll(stateWin,{timeout:45_000}).toMatch(/%$/)
  const vs=await stateWin()
  // STALE SPEC (v1.230.0, feat/video-cards, U8; red on that branch's own build, H132): a threat card labels its number
  // by its action ("Escape %", "Submit %") and its Win value is digits, the sentence and the % in its title.
  await expect(finish.locator('[data-threat-win]')).toHaveText(vs!.replace(/%$/,''))
  await expect(finish.locator('[data-threat-win]')).toHaveAttribute('title',new RegExp('You are defending this now.*'+vs!.replace('%','')+'%'))
  await expect(finish.locator('[data-immediate-label]')).toHaveText('Submit')
  const finishOdds=await finish.locator('.ngodds').textContent()
  await page.evaluate(()=>(window as any).__neural.refreshEscapeOdds())
  await expect(finish.locator('.ngodds')).toHaveText(finishOdds!)
  // The hand is laid down sorted by win chance, not in the order dealt, so an escape's key is
  // its CURRENT place in the tray, read off the tray.
  const key=String((await own.locator('.ngchoice-title').allTextContents()).findIndex(t=>t.trim()==='Posture up')+1)
  expect(key,'Posture up is in the tray').not.toBe('0')
  // INSPECT IS SHIFT+DIGIT, THE DIGIT PLAYS (v1.218.1, owner 2026-10-05: an escape is "a choice i just
  // chose, not to inspect but to move"). This spec pinned the old preview-first escape: a plain
  // digit opened the preview and only its go button played the escape. Inverted on the owner's rule.
  // The escape inspects in the ONE option sheet (v1.220.0): its play button reads "Posture up ⏎", and
  // the sheet closes to opacity 0 (Playwright counts that as visible), so "closed" is `_detailCtx`.
  const inspecting=()=>page.evaluate(()=>!!(window as any).__neural._detailCtx)
  // STALE SPEC (v1.230.0, feat/video-cards): Inspect is retired, so Shift+Digit is inert (roll-execution: "shifted digits
  // are inert, plain digits commit"); the plain digit still plays the escape.
  await page.keyboard.press('Shift+Digit'+key)
  expect(await inspecting(),'Shift+Digit inspects nothing').toBe(false)
  await expect(page.locator('[data-choice-preview], [data-executing-tech]'),'...and plays nothing').toHaveCount(0)
  await j.rig('escape',[0])
  await page.keyboard.press(key)
  expect(await inspecting(),'the plain digit plays the escape: nothing inspects').toBe(false)
  await expect(page.locator('[data-executing-tech="Posture up"]'),'...and the chosen escape stays on the table').toHaveCount(1)
  await j.advance(4000)
  const landed=await page.evaluate(()=>{const a=(window as any).__neural;return {role:a.playerRole,position:a.nodes[a.currentPos].posId,history:a.rollLog.map((r:any)=>r.key)}})
  expect(landed.role).toBe('top')
  expect(landed.position).toBe('open-guard')
  expect(landed.history).toContain('Triangle Choke from Triangle Control|Defender')
  expect(errors).toEqual([])
})

// A late response must not put the player back into a submission they already left.
test('a slow submission payload holds its choices and cannot overwrite a later landing',async({page})=>{
  const j=journey(page), pattern='**/submission-details/*.json'
  await j.boot('/Submissions/Triangle-Choke/from-Triangle-Control/Defender',{payloads:{[pattern]:{never:true}}})
  await j.advance(4000)
  await expect(page.getByRole('status').filter({hasText:'Loading submission choices'})).toBeVisible()
  await expect(page.locator('[data-choice-group]')).toHaveCount(0)
  await page.evaluate(()=>{const a=(window as any).__neural;const n=a.nodes.find((n:any)=>n.ty==='positions'&&n.posId==='mount'&&n.role==='top');a.rollFromPosition(n.idx,true,'top')})
  await j.advance(2000)
  await j.releasePayload(pattern)
  await expect(page.locator('[data-choice-group="you"]')).toBeVisible()
  await j.advance(2000)
  expect(await page.evaluate(()=>{const a=(window as any).__neural;return a.nodes[a.currentPos].posId})).toBe('mount')
})
