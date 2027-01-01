// Historical NON-KILL, not coverage (H147): the desktop late-film control's former 400ms target
// passed with its film already present at first publication. H145 killed it; H147 did not, on
// the same app/spec bytes. Target the existing 2.6s past-ceiling journey (as on the phone), keeping
// the published-answer assertion. The original 400ms positive journey and its claims stay intact.
// D-326 / CI 48be3a910 / D-332 controls on the served neural.js. Run after the positive journeys, under the
// shared FIFO lock. NEURAL_MUTANT_APP must be the neural.js served by NEURAL_MUTANT_CONFIG's private
// server; NEURAL_MUTANT_ONLY optionally selects controls by name. No rebuild, capture, source or
// baseline change is made, and the original bytes are restored after every control.
// NON-KILLS, not coverage (H139 / ORCH-377): noahead-exchange-1440 and -390 both pass on green
// unmutated baselines. Reading-view exchanges use frameExecution; these journeys do not exercise
// the map-view `ahead` prediction. Keep their receipts and report both limits in the counts.
// A ROW THAT MATCHES NOTHING, OR IS RED AT SOMEBODY ELSE'S WORDS, IS NO CONTROL (v1.424.3). 87 of 282 rows matched nothing in the bundle of
// the day, most of them because the minifier had renamed a local. Now a row's locals stand for any name (_minified_edit.mjs), and
// tests/neural_app_mutants.test.mjs builds the bundle and fails when a row does not match exactly one place. And a claim is looked for in
// what the failing assertion says itself (`ownWords`): Playwright prints the source lines around it too, where its neighbours' messages stand.
// Removed then, each because its claim is gone:
//   d355-flight-lift-ungated: recorded as surviving since PR #320 (dual-pair.spec.ts says so where it no longer sees it); the lift itself is
//     d355-flight-lift-lost's, flight-lift-fixed-margin's and flight-lift-tracking-lost's.
//   concept-fit-reveal-lost: a Principle's clip plays over the drawer since v1.281.0, no portrait grows inside it; the theater's rules are
//     video-viewer.spec.ts's. (Its target had come to match the opening's own transitionend, another thing altogether.)
//   tap-unsuppress-lost-roll, tap-unsuppress-lost-index: their journeys went with v1.294.0 (one press on the bare map closes the page whole);
//     what that press does is map-press-closes-page.spec.ts's.
// Removed after every row was run on GitHub (24 Dec 2026), each because no journey sees it:
//   noahead-exchange-1440, noahead-exchange-390: recorded non-kills since D-350b; a reading-view exchange frames through the reader's
//     frameExecution, and no journey runs a map-view one.
//   ask-fit-late: a recorded non-kill since v1.253.0: the tease spans the choices row, and no authored question is long enough to wrap there.
//   noprelift-url-arrival, d355-flight-lift-lost, flight-lift-fixed-margin, flight-lift-tracking-lost: a page's arrival was the flight they
//     broke, and v1.422.0's opening frames the place itself and lifts nothing. All 24 cases of camera-continuity stay green under each, and so do
//     pane-camera, dual-pair and landing-reveal under the three of the lift. The claim they stood for is open-lands-low-page's now.
//   noride-roll-start: the same; open-lands-low-roll has its claim, noride-restart its edit.
// Removed when the hand came with its win chances: winbarf-off-publishes-late (a study that asked a solver and published its number seconds
//   later): no number comes late any more, and a study's hand is never worked out (hand-odds.src.js `begin`; tests/hand_odds_app.test.mjs).
//   slowclear: its journey went with the map view (v1.253.0); a band that shrinks under the node is camera_motion.test.mjs's, "THE LIFT".
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { Script } from 'node:vm'
import { edit } from './_minified_edit.mjs'

const root = resolve(import.meta.dirname, '../..')
// [name, spec, grep, [[minified target, replacement]...], claim: words of the failing assertion's own message, css edits?]
// A target's locals are whatever the minifier calls them (_minified_edit.mjs); a stylesheet's targets are its bytes.
export const controls = [
  // BACK AND FORWARD KEEP THE APP (v1.435.8, `_step`). The router's own line, which asks: without it the case "a router that asks nobody".
  ['back-both-answer', 'back-keeps-app.spec.ts', 'computer Back and Forward between two places',
    [['p(this._reader?.cache.get(this._reader.path)))),!0}', 'p(this._reader?.cache.get(this._reader.path)))),!1}']], 'nothing goes away, no second answer'],
  ['back-router-late-page', 'back-keeps-app.spec.ts', 'a step the router is still fetching',
    [['h=this._routed||(this._routed=', 'h=0||(this._routed=']], "the last entry's page, with its own head"],
  ['back-story', 'introduction.spec.ts', 'Back while a story stands',
    [['.test(location.pathname)||!!document.getElementById("ng-intro")', '.test(location.pathname)']], 'a new app answers a step out of a story'],
  ['back-story-stays', 'introduction.spec.ts', 'Back while a story stands, onto a page that is slow',
    [['&&this._endStory?.()', '&&0']], "the story is over, the entry's address stands"],
  ['back-story-writes', 'introduction.spec.ts', 'Back while a story stands, onto a page that is slow',
    [['t.__ngDestroyed||t._routed||(', 't.__ngDestroyed||(']], "the entry's address stands", null, 'intro.js'],
  ['back-map-mark-unread', 'back-keeps-app.spec.ts', 'computer a page closed to the bare map',
    [['let l=history.state?.ngMap,h=this._routed', 'let l=0,h=this._routed']], 'Forward'],
  ['back-map-stays-lit', 'back-keeps-app.spec.ts', 'from a page of ideas Back',
    [['(l||h)&&(this._leaveRollForReference(),this.setDeckOpen(!1),this.clearFocus())', '(l||h)&&(this._leaveRollForReference(),this.setDeckOpen(!1))']], 'the map alone, nothing lit'],
  ['back-session-kept', 'back-keeps-app.spec.ts', 'a practice card open in the drawer',
    [['(l||h)&&(this._leaveRollForReference(),this.setDeckOpen(!1),', '(l||h)&&(this.setDeckOpen(!1),']], "the drawer opened again leaves the address the map's"],
  // (a step handed to the router: what the player left is over then, not when the router's page has come)
  ['back-left-game-runs-on', 'back-keeps-app.spec.ts', 'the game that was left, phone (caught|a move under way)',
    [['(l||h)&&(this._leaveRollForReference(),', 'l&&(this._leaveRollForReference(),']], 'the game that was left does nothing more'],
  ['back-left-load-goes-on', 'back-keeps-app.spec.ts', 'the game that was left, computer a page still loading',
    [['h){this._dropReading();return}', 'h)return;']], 'the entry gone back to is still it'],
  ['back-left-opening', 'back-keeps-app.spec.ts', 'the front page left in the middle of its opening',
    [['(l||h)&&(this._leaveRollForReference(),', 'l&&(this._leaveRollForReference(),']], 'no game begins on the page that was left'],
  // (two ends stop the walk, the drawer's close and the roll's: without both, as when the hand-over came before them)
  ['back-left-walk', 'back-keeps-app.spec.ts', 'practice, and Back onto',
    [['(l||h)&&(this._leaveRollForReference(),', 'l&&(this._leaveRollForReference(),']], 'the walk has nothing to go to'],
  ['back-dialog-stays', 'back-keeps-app.spec.ts', 'what stands over the page',
    [['this.closePlayConfirm(),this.closeModalIfOpen(),this._legalPushNext', 'this.closePlayConfirm(),this._legalPushNext']], 'the dialog goes with the step'],
  ['back-question-stays', 'back-keeps-app.spec.ts', 'what stands over the page',
    [['this.closePlayConfirm(),this.closeModalIfOpen(),this._legalPushNext', 'this.closeModalIfOpen(),this._legalPushNext']], 'the sheet goes with the step'],
  ['back-drawer-stays', 'back-keeps-app.spec.ts', 'nor does it stay over the closed map',
    [['(l||h)&&(this._leaveRollForReference(),this.setDeckOpen(!1),', '(l||h)&&(this._leaveRollForReference(),']], 'the drawer does not stay over the map'],
  // (a drawer that holds a roll, shut before the roll is left, lets it go on for an instant: a lesson and a challenge won by nobody. First the call as
  // it stood, for a page this app opens itself; then the order where the step ends the roll, for the closed map and the router's pages)
  ['back-drawer-wins-a-lesson', 'back-keeps-app.spec.ts', 'the drawer open over a roll that runs, and Back onto a place',
    [['this.closeModalIfOpen(),this._legalPushNext', 'this.closeModalIfOpen(),this.setDeckOpen(!1),this._legalPushNext']], 'the roll does not go on'],
  ['back-drawer-shut-before-the-roll', 'back-keeps-app.spec.ts', 'the drawer open over a roll that runs, and Back onto the closed map',
    [['(l||h)&&(this._leaveRollForReference(),this.setDeckOpen(!1),', '(l||h)&&(this.setDeckOpen(!1),this._leaveRollForReference(),']], 'the roll does not go on'],
  ['back-legal-entry', 'back-keeps-app.spec.ts', "a legal page.s box goes",
    [['this.closeModalIfOpen(),this._legalPushNext=!1;', 'this.closeModalIfOpen();']], "a roll's next landing adds no entry"],
  ['back-answered-twice', 'back-keeps-app.spec.ts', "today.s router: the app.s answer",
    [['"popstate",()=>{o||this._step(),o=!1}', '"popstate",()=>{this._step(),o=!1}']], 'one answer, and the roll filed'],
  ['back-older-router-unheard', 'back-keeps-app.spec.ts', 'a router that asks nobody',
    [['"popstate",()=>{o||this._step(),o=!1}', '"popstate",()=>{o=!1}']], 'one answer, and the roll filed'],
  ['back-router-files', 'map-press-closes-page.spec.ts', '390x631.*a roll played, then Back onto a category',
    [['this._writeUrl(),this._closeRoll();let l=history.state', 'this._writeUrl();let l=history.state'], ['(l||h)&&(this._leaveRollForReference(),', 'l&&(this._leaveRollForReference(),']], "the new app's Last rolls holds the roll, once"],   // (the second: the end of what was left files it too)
  ['back-shelf', 'map-press-closes-page.spec.ts', '390x631.*a roll played, then Back onto a category',
    [['=this._pastRolls&&this._pastRolls.length?{owner:this._progressOwner', '=0&&this._pastRolls.length?{owner:this._progressOwner']], "the new app's Last rolls holds the roll, once"],
  // (what a step leaves lit, begun, scrolled and in the head, and what it adds)
  ['back-lights-stay', 'back-keeps-app.spec.ts', 'from the page of (an idea|a system), (Back|a link) onto a place',
    [['this._leaveRollForReference(),this.setDeckOpen(!1),(this._conceptId||this._systemId)&&this.clearFocus()', 'this._leaveRollForReference(),this.setDeckOpen(!1)']], 'nothing of it stays lit'],
  ['back-settings-roll', 'ruleset-switch.spec.ts', 'Back with Settings still open',
    [['this._giMoved=!1,this.closePlayConfirm()', 'this.closePlayConfirm()']], 'no roll begun on the way out'],
  ['back-place-kept', 'back-keeps-app.spec.ts', 'a page comes back at its top',
    [['(d&&(d.path=null),this._readArticle(', '(this._readArticle(']], 'from the closed map'],
  ['back-head-stale', 'back-keeps-app.spec.ts', 'computer Back and Forward between two places',
    [['p(this._reader?.cache.get(this._reader.path))', 'p()']], "the head is the entry's own"],
  ['back-map-head', 'back-keeps-app.spec.ts', 'computer a page closed to the bare map',
    [['this._ownHead(),d?.page(f).then(p,()=>{}))', 'this._ownHead(),d?.page(f).then(()=>p(),()=>{}))']], 'its description, its shared address and its data'],
  ['back-not-said', 'back-keeps-app.spec.ts', 'computer Back and Forward between two places',
    [['this._ownHead(m),this._reader?.say(document.title)', 'this._ownHead(m)']], 'its title is said aloud'],
  ['back-head-arrival', 'back-keeps-app.spec.ts', 'computer Back and Forward between two places',
    [['r.cache.forEach(l=>{l.head=o(document)}),', '']], "the arrival's own again"],
  ['back-head-map', 'back-keeps-app.spec.ts', 'computer a page closed to the bare map',
    [['this._closePage(),this._ownHead(),d?.page(f).then(p,()=>{}))', 'this._closePage(),d?.page(f))']], "the canonical link is the site's root"],
  // (a question taken up earlier in the tab: the page a step brings, and a video that comes late over it; the hold is the reader's, v1.435.1)
  ['back-goes-after-its-question', 'back-keeps-app.spec.ts', 'after a question was taken up, Back and Forward',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', 'R&&et&&'], ['&&it.dataset.readerPending!==""?', '?']], 'the page stands at its top', null, 'reader.js'],
  ['back-untouched-page-held', 'back-keeps-app.spec.ts', 'its video 1.5 s late: nothing touched, the moves put away',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', 'R&&et&&']], 'the page keeps its top', null, 'reader.js'],
  ['back-pressed-question-not-held', 'back-keeps-app.spec.ts', 'its video 1.5 s late: a question',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', '0&&R&&et&&t.scrollTop&&']], 'the question stands where it was pressed', null, 'reader.js'],
  // (the section an address asks for: held at all; over an open question; while a card is still being built; let go by each kind of input, and for good)
  ['section-not-held', 'back-keeps-app.spec.ts', 'a section.s address at .*(a step or a link to a section|a section stands)',
    [['let v=this.anchor(s.hash);v&&', 'let v=this.anchor(s.hash);0&&v&&']], 'the section stands', null, 'reader.js'],
  ['section-gives-way-to-a-question', 'back-keeps-app.spec.ts', "a section.s address at .*, (the moves, an open question|an open question) and the video",
    [['?.offsetWidth&&(d=this.', '?.offsetWidth&&(!this.app._landQ||this.app._landAsk)&&(d=this.']], 'the section stands where its link brought it', null, 'reader.js'],
  ['section-let-go-while-a-card-is-built', 'back-keeps-app.spec.ts', 'a section.s address at .*the moves and the video come in',
    [['?.offsetWidth&&(d=this.', '?.offsetWidth&&this.app._landEl?.dataset.readerPending!==""&&(d=this.']], 'no pass took it from there', null, 'reader.js'],
  ['section-held-over-the-next-page', 'back-keeps-app.spec.ts', 'the page a step brings after a section nobody touched',
    [['this.root.scrollTop=this.h=this.T=0', 'this.root.scrollTop=this.h=0']], 'the next page stands at its top', null, 'reader.js'],
  ['section-held-against-a-wheel', 'back-keeps-app.spec.ts', 'a wheel whose scroll a pass of the layout comes before',
    [['["wheel","pointerdown","keydown"]', '["pointerdown","keydown"]']], "the player's own scroll stands", null, 'reader.js'],
  ['section-held-against-a-press', 'back-keeps-app.spec.ts', 'a press on the (article.s card|map) ends',
    [['["wheel","pointerdown","keydown"]', '["wheel","keydown"]']], 'nothing scrolls the page after it', null, 'reader.js'],
  ['section-held-against-a-key', 'back-keeps-app.spec.ts', 'a key ends a section',
    [['["wheel","pointerdown","keydown"]', '["wheel","pointerdown"]']], 'nothing scrolls the page after it', null, 'reader.js'],
  ['section-held-against-the-bar', 'back-keeps-app.spec.ts', 'the bar ends a section',
    [['.scrollTop!==this.', '.scrollTop===!this.']], 'nothing scrolls the page after it', null, 'reader.js'],
  ['section-comes-back-with-the-pane', 'back-keeps-app.spec.ts', 'a key ends a section',
    [['{this.T&&(this.T=this.B=0)}', '{this.T=0}']], 'nor as the pane opens', null, 'reader.js'],
  ['back-listener-a-step', 'page-listeners.spec.ts', 'twelve steps the app answers',
    [['this._writeUrl(),this._closeRoll();let l=history.state', 'this._writeUrl(),this._on(document,"click",()=>{}),this._closeRoll();let l=history.state']], 'the same listeners at the same places'],
  // THE VERDICT ENDS THE EXCHANGE (v1.433.0): the cards of the place you land in come as the needle stops, and the light travels on over them.
  // (What is asked for ahead: tests/artifacts/landing_file_mutants.mjs. The introduction's words: intro_journey_mutants.mjs, `works-overwritten`.)
  ['verdict-cards-after-the-light', 'cards-at-the-verdict.spec.ts', '390x631 a move that lands',
    [['()=>this._lineGoes()),this.enterLand(!1)', '()=>this._lineGoes()),this.after(3,()=>this.enterLand(!1))']], 's from the verdict to a card that takes a press'],
  ['verdict-no-light', 'cards-at-the-verdict.spec.ts', '390x631 a move that lands',
    [['this._reducedMotion()||(this.ripples=[', '1||(this.ripples=[']], "s from the verdict to the light's arrival"],
  ['verdict-light-put-out-by-the-landing', 'cards-at-the-verdict.spec.ts', '390x631 a move that lands',
    [['(this.ripples||[]).filter(n=>n.k).concat(', '[].concat(']], "s from the verdict to the light's arrival"],
  ['verdict-line-gone-with-the-landing', 'cards-at-the-verdict.spec.ts', '390x631 a move that lands',
    [['!this._evExecution&&!(this.now-this._chainSaidAt<=1)&&this._hideLine()', '!(this.now-this._chainSaidAt<=1)&&this._hideLine()']], "the verdict's line stands while the cards come"],
  // (a landing whose hand waits for its win chances runs twice: what the second run took from the first)
  ['verdict-line-gone-with-the-wait', 'cards-at-the-verdict.spec.ts', 'the hand waits for its win chances',
    [['let t=this._execution;t&&', 'let t=this._execution||this._evExecution;t&&'], ['this._evExecution===t&&this._lineGoes()', 'this._lineGoes()']], 'the line stands while the hand waits'],
  ['verdict-wait-as-short-as-any', 'cards-at-the-verdict.spec.ts', 'a sum that takes 2.5 s',
    [['+(this._evExecution?.ms||0)', '']], 'no card comes with a dash'],
  ['verdict-a-held-finger-plays', 'cards-at-the-verdict.spec.ts', 'a finger that was down before the cards came',
    [['w<(this._handNew||0)&&S.detail&&v(S.target)', 'w<0&&S.detail&&v(S.target)']], 'a finger that was down before the hand stood plays no card of it'],
  ['verdict-the-cards-deaf-for-longer', 'cards-at-the-verdict.spec.ts', 'a finger that was down before the cards came',
    [['(this._handNew=performance.now()+', '(this._handNew=performance.now()+600+']], 'for 0.4 s and no longer'],
  ['verdict-a-key-waits-too', 'cards-at-the-verdict.spec.ts', 'a finger that was down before the cards came',
    [['w<(this._handNew||0)&&S.detail&&v(S.target)', 'w<(this._handNew||0)&&S.type==="click"&&v(S.target)']], 'a key plays at once'],
  ['verdict-a-film-opens-unseen', 'cards-at-the-verdict.spec.ts', "a press on a card.s film button",
    [['w<(this._handNew||0)&&S.detail&&v(S.target)', 'w<(this._handNew||0)&&S.detail&&v(S.target)&&!S.target.closest("[data-choice-watch]")']], 'nobody can have aimed at it yet'],
  ['verdict-the-film-button-dead', 'cards-at-the-verdict.spec.ts', "a press on a card.s film button",
    [['w<(this._handNew||0)&&S.detail&&v(S.target)', '(w<(this._handNew||0)||S.target.closest("[data-choice-watch]"))&&S.detail&&v(S.target)']], '0.4 s after the cards came the film opens'],
  ['verdict-the-question-clock-after-the-light', 'cards-at-the-verdict.spec.ts', 'a question that comes with the cards',
    [['_clockGate(){return!this._landAsk&&', '_clockGate(){return!this._evExecution&&!this._landAsk&&']], "s from the verdict to the question's running clock"],
  ['verdict-the-clock-of-a-question-not-reached', 'cards-at-the-verdict.spec.ts', 'the page with its question under the video',
    [['&&(!this._landQ||!!this._landQ.seen)}', '}']], 'a question nobody has seen has no clock'],
  ['verdict-a-press-without-a-pointer-refused', 'cards-at-the-verdict.spec.ts', 'a press of assistive software',
    [['w=S.type==="pointerdown"?(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp:void 0', 'w=S.type==="pointerdown"?(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp:w']], 'Answer for Points opens the question'],
  ['verdict-a-held-press-never-ends', 'cards-at-the-verdict.spec.ts', 'also after a press that began while the hand was still coming',
    [['w=S.type==="pointerdown"?(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp:void 0', 'w=S.type==="pointerdown"?(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp:w<0?w:void 0']], 'the next press has nothing to do with it'],
  ['verdict-not-said-aloud', 'cards-at-the-verdict.spec.ts', 'a screen reader hears once',
    [['this._reader?.say(i.t+" landed"),', '']], 'heard, once'],
  ['verdict-line-never-goes', 'cards-at-the-verdict.spec.ts', '390x631 a move that lands',
    [['()=>this._lineGoes())', '()=>0)']], 'the line stays until after the light has come, and then goes'],
  ['verdict-light-left-at-a-press', 'cards-at-the-verdict.spec.ts', '390x631 three quick presses',
    [['for(let t of this.ripples||[]){', 'for(let t of []){']], 'the last light runs home, it is not cut off'],
  ['verdict-light-cut-at-a-press', 'cards-at-the-verdict.spec.ts', '390x631 three quick presses',
    [['=(t.t0+t.dur-this.now)/.3', '=(t.t0+t.dur-this.now)/.001']], 'the last light runs home, it is not cut off'],
  ['verdict-light-late-at-a-press', 'cards-at-the-verdict.spec.ts', '390x631 three quick presses',
    [['=(t.t0+t.dur-this.now)/.3', '=(t.t0+t.dur-this.now)/.45']], 'before the next light sets out'],
  ['verdict-line-left-elsewhere', 'cards-at-the-verdict.spec.ts', 'elsewhere while the light travels',
    [[',this._lineGoes()}_cancelTimer(', '}_cancelTimer(']], 'another place: no light under way, no line'],
  ['verdict-light-under-reduced-motion', 'cards-at-the-verdict.spec.ts', 'reduced motion',
    [['this._reducedMotion()||(this.ripples=[', '0||(this.ripples=[']], 'lights on their way'],
  ['verdict-a-hand-after-the-last-move', 'cards-at-the-verdict.spec.ts', "the round.s last move",
    [['if(!this._studyRoll&&this.moveCount+1>=this.maxMoves)', 'if(0)']], 'no card to press'],
  ['verdict-capstone-line-over-the-move', 'content-capstone.spec.ts', 'a capstone.s move that lands',
    [['this._beltTest&&!this._evExecution&&', 'this._beltTest&&']], 'what the move did is said, not how many are left'],
  // LATE FILM (v1.430.13): a landing's film is there when you arrive, what the landing shows stands still from its first frame, and no article stands
  // under another place's name. (The stylesheet's half of the held film, `--held` of reading.css, by hand: gone → "before the hand". What is
  // asked for on the way, over every dealt move: tests/artifacts/landing_file_mutants.mjs.)
  ['late-request-inherited', 'late-film.spec.ts', '390x631 the same place twice',
    [['return;this._readerWas=this._readerQueued,this._readerQueued=null,this._prefetchLandDeck(this.currentPos)', 'return;this._prefetchLandDeck(this.currentPos)']], 'the second landing shows its film'],
  ['late-hand-held-again-in-the-same-place', 'late-film.spec.ts', '390x631 an article that never comes',
    [['&&(t.at||t.t0)}', '&&0}']], 'the second landing there does not wait for it again'],
  ['late-row-mark-left-on-the-opened-card', 'late-film.spec.ts', '390x631, every frame .* the question late$',
    [['e.style.animation="none",e.removeAttribute("data-land-ask");', 'e.style.animation="none",e.toggleAttribute("data-land-row",!!e.getAttribute("data-land-ask")),e.removeAttribute("data-land-ask");']], "the opened card's edge is as thin below as above",
    [['.ng-landcard[data-land-ask=row]{', '.ng-landcard:is([data-land-row],[data-land-ask=row]){']]],
  ['late-film-over-another-article', 'late-film.spec.ts', '390x631 a move.s landing whose article opens',
    [['=t?.pub&&t!==this.', '=t?.pub&&1!==this.']], "over another place's article the landing's film is folded away", null, 'reader.js'],
  ['late-suggestion-held-while-a-deck-comes-in', 'winbar-retired.spec.ts', '390x631, by touch a roll, a hand dealt while a deck comes in',
    [['this.refreshChoiceValues(1)', 'this.refreshChoiceValues(0)']], 'its suggested card says so before its first frame'],
  ['late-file-asked-on-arrival', 'late-film.spec.ts', '390x631 the file of the place you land in',
    [['_askOnTheWay(t,e){', '_askOnTheWay(t,e){return;']], 'asked for before the landing'],
  ['late-film-before-the-hand', 'late-film.spec.ts', '390x631, every frame .* the question in time',
    [['this._handCloseEl,t.mediaHome])', 'this._handCloseEl])']], 'no frame shows the film before the hand'],
  ['late-line-fitted-after-the-film', 'late-film.spec.ts', '390x631 a question.s line just built .*right under the moves',
    [['_.clientWidth!==_._fitW&&h._fitAskLine(_,_._fitW=_.clientWidth)}return', '!h.isMobile()&&_.clientWidth!==_._fitW&&h._fitAskLine(_,_._fitW=_.clientWidth)}return']], 'the pass that places the film has the line at its one row', null, 'reader.js'],
  ['late-row-an-empty-card', 'late-film.spec.ts', '390x631, every frame .* the question late$',
    // (v1.435.0, this row and the next two: the film stands over the question, so what moves for a wrong row is the row itself)
    [['this._landAsk&&!this._landQ&&(o||', '!1&&this._landAsk&&!this._landQ&&(o||']], "and the question's row in its own, in one size"],
  // (v1.435.0: the next two matter where the question stands right under the moves, in a live catch and a story, and are asked there: elsewhere every page
  // has the 16px step by itself, and the film stands between the cards and the link)
  ['late-row-without-a-decks-step', 'late-film.spec.ts', '390x631, every frame .* the question late, right under the moves$',
    [['"data-land-ask","row"),C.classList.add("ng-land-deck"),(this.__ngRoot||document.body).classList.add("ng-has-land-deck")', '"data-land-ask","row")']], 'every frame shows it in the same place'],
  ['late-row-link-over-the-cards', 'late-film.spec.ts', '390x844, every frame .* the question late, right under the moves$', [], 'Answer for Points takes no press from the choices',
    [['[data-land-ask=row] [data-land-ask-go]{position:relative;margin:-5px -6px -23px;padding:5px 6px 23px}', '']]],
  ['late-row-grows-to-two-lines', 'late-film.spec.ts', '390x844, every frame .* the question late$',
    [['&&!t.closest("[data-land-ask=row]")?2:1', '?2:1']], "and the question's row in its own, in one size"],
  ['late-row-gone-with-nothing-to-ask', 'late-film.spec.ts', '390x631, every frame .* with nothing left to ask',
    [['(o||m&&(!this.flashcards', '(m&&(!this.flashcards']], "and the question's row in its own, in one size"],
  ['late-pin-measures-a-folded-film', 'late-film.spec.ts', '390x631 a landing held in its film.s first layout',
    [['&&!(s()>t.mh)', '&&!(s()>(t.mh??=s()))']], 'every pass after it shows the same film in the same place', null, 'reader.js'],
  ['late-question-waits-again', 'late-film.spec.ts', '390x631 a question that stands .*put away',
    [['&&(this._filmHold.card=', '&&!1&&(this._filmHold.card=']], 'it was on the screen in every frame'],
  ['late-film-told-by-the-article', 'late-film.spec.ts', '390x631 a move.s landing whose article opens after',
    [['=t?.pub&&t!==this.', '=!1&&t?.pub&&t!==this.']], 'its film is shown over the last place\'s article', null, 'reader.js'],
  ['late-film-not-asked-again', 'late-film.spec.ts', '390x631 a film of the place you left',
    [['t<0&&this.syncMedia()', '!1&&t<0&&this.syncMedia()']], 'the film does not show', null, 'reader.js'],
  ['late-article-of-the-last-place', 'article-own-place.spec.ts', '390x631 a move.s landing',
    [['of[this.articleEl,this.contents])', 'of[this.contents])']], 'no frame shows the last place\'s article', null, 'reader.js'],
  ['late-index-of-the-last-place', 'article-own-place.spec.ts', '1440x900 a move.s landing',
    [['of[this.articleEl,this.contents])', 'of[this.articleEl])']], 'nor its index', null, 'reader.js'],
  ['late-article-one-frame-without-the-card', 'article-own-place.spec.ts', '390x631 with the card put away',
    [['this._reader?.turn(),requestAnimationFrame(', 'requestAnimationFrame(']], 'no frame shows the last place\'s article'],
  // OPENC (v1.422.0): the opening comes once and turns about its place. (What needs no browser: those in the header of
  // tests/camera_opening.test.mjs. By hand, in reader.js: the first article's line without its opacity 0 → WORDS.)
  ['open-board-not-held', 'opening-once.spec.ts', 'the front page, phone a slow reader',
    [['t.still=this._boardWhole(t)?', 't.still=t.mounted?']], 'ONCE'],
  ['open-rows-shown-unplaced', 'opening-rows-wait.spec.ts', 'W1 the reader arrives 4.2 s in.*390',
    [['t.still=this._boardWhole(t)?', 't.still=t.mounted?']], 'no part of the board shows'],
  // RETIRED (v1.435.0): open-question-not-waited. The board waits up to 0.8 s for a slow question, whose coming moved the film and the article under it.
  // The question stands under the film now, below the first screen, and nothing a player sees at the opening moves for it. UNGUARDED: the wait itself.
  ['open-glide-as-long-as-the-zoom', 'opening-once.spec.ts', 'the front page, phone the hand, the film and the article come once',
    [['let T=r((i-t.pick)/qi),O=n+T*(g.l-n),N=Math.exp(o+(O-o)*Tr((i-t.pick)/us,', 'let T=r((i-t.pick)/us),O=n+T*(g.l-n),N=Math.exp(o+(O-o)*Tr((i-t.pick)/us,']], 'TURN'],
  ['open-named-at-the-end', 'opening-once.spec.ts', 'place.s own page, phone the hand, the film and the article come once',
    [['t.url&&(t.pick=i,this._arriveLabelT=i+qi)', 't.url&&(t.pick=i,this._arriveLabelT=i+2.4)']], 'SOON'],   // (2.4: the whole zoom)
  ['open-film-asked-late', 'opening-once.spec.ts', 'place.s own page, phone EARLY',
    [['this._refPage=!1,this.ngContentFor(this.nodes[e.idx]))', 'this._refPage=!1)']], 'did not wait for the reader'],
  ['open-reduced-motion-flies', 'opening-once.spec.ts', 'place.s own page, phone reduced motion',
    [['if(this._reducedMotion()){if(t.restart?', 'if(this._reducedMotion()&&t.restart){if(t.restart?']], 'CALM'],
  ['open-moves-named-in-the-glide', 'opening-once.spec.ts', 'a submission.s own page, computer Attacker',
    [['r&&(G=[]),t.textBaseline', 't.textBaseline']], 'QUIET: until the map names the place it writes no other name'],
  ['open-submission-landing-ends-it', 'opening-once.spec.ts', 'a submission.s own page, phone late choices',
    [['x&&(x.mine=!0),this.enterLand(t,e,s)', 'this.enterLand(t,e,s)']], 'the opening is still on'],
  // (v1.422.0, the reader's second look) an answer to a question nobody has seen; the section's focus, asked for while its heading was hidden
  // (two conditions hold these since v1.435.0: behind the board the question is also under the window, where no letter answers it; one alone survives)
  ['open-answered-unseen-front', 'opening-once.spec.ts', 'the front page: UNSEEN',
    [['||this.wrapRef?.current?.dataset?.ngOpen==="faint"||', '||'], ['this._landQ&&!this._landQ.seen&&!this._landView(0,1)?.up', '!1']], 'nothing is graded and nothing is stored'],
  ['open-answered-unseen-place', 'opening-once.spec.ts', 'place.s own page: UNSEEN',
    [['||this.wrapRef?.current?.dataset?.ngOpen==="faint"||', '||'], ['this._landQ&&!this._landQ.seen&&!this._landView(0,1)?.up', '!1']], 'nothing is graded and nothing is stored'],
  ['open-focus-not-asked-again', 'opening-once.spec.ts', 'its article in before the board',
    [['try{this._reader?.anchor(location.hash)}catch{}', ';']], 'the section named in the address has it'],
  ['open-hand-x-alone', 'opening-once.spec.ts', "a place.s own page, computer the hand, the film",
    [['[data-ng-open] [data-hand-close]{visibility:hidden!important}', '']], 'WITH IT'],
  // SHELL (v1.425.0): the outline a page shows until its app can draw, and the map that takes over from it. (By hand, in the served
  // prescript.js: the rule kept without data-variant, the picture hung from the middle, no reduced motion, no spa-preserve; each red in "the outline".)
  ['open-late-choices-push', 'opening-once.spec.ts', "a submission's own page, phone READ: choices that come while the article is being read",
    [['this._reader?.root.scrollTop&&(this._reader.late=1),', '']], 'READ: px down and across'],
  // v1.430.15: who has not scrolled reads nothing yet, wherever the article stands before the reader's first pass
  ['open-late-choices-before-the-first-pass', 'opening-once.spec.ts', "a submission's own page, .* FIRST: choices that come before the reader has placed anything",
    [['this._reader?.root.scrollTop&&(this._reader.late=1),', 'this._reader&&(this._reader.late=1),']], 'FIRST: px the page has scrolled by itself'],
  ['ask-line-whole-grid', 'tease-width.spec.ts', "over a submission.s few moves the tease has the page.s edges",
    [['u&&(a=Math.min(a,(a+f.offsetLeft+f.offsetWidth-u.offsetLeft)/2)),', '']], "under the moves the tease ends on the grid's right edge", null, 'reader.js'],
  ['open-late-choices-one-column', 'opening-once.spec.ts', "a submission's own page, computer READ: choices that come while the article is being read",
    [['this.evened?-l:0', '0']], 'READ: px down and across', null, 'reader.js'],
  ['open-late-choices-held-at-once', 'opening-once.spec.ts', "a submission's own page, phone SEEN: choices that come after a scroll of a few pixels",
    [['x(e).top<innerHeight/3', '!0']], 'SEEN: the hand', null, 'reader.js'],
  ['outline-not-handed-on', 'opening-once.spec.ts', 'the outline, the front page, phone',
    [[',m<1&&!this._reducedMotion()){t.lineCap', ',!1){t.lineCap']], 'as bright'],
  ['outline-covered-by-the-app', 'opening-once.spec.ts', 'the outline, the front page, phone',
    [['style="position:fixed;inset:0;overflow:hidden;font-family:', 'style="position:fixed;inset:0;background:#1a1a2e;overflow:hidden;font-family:']], 'without covering them'],
  ['outline-late-frame-jumps', 'opening-once.spec.ts', "the outline, a place.s own page, computer",
    [['Math.min(.25,.02+(t.at-t.t0)/1.3)', '.25']], 'no dot takes a step'],
  ['outline-fades-by-frames', 'opening-once.spec.ts', "a place.s own page, phone, 5 frames a second",
    [['Math.max(0,Math.min(.25,t))/1.3', 'Math.max(0,Math.min(.05,t))/1.3']], 'BY THE CLOCK'],
  ['outline-says-words', 'opening-once.spec.ts', 'the outline, the front page, phone',
    [['opacity:0;pointer-events:none;">Loading the graph', 'pointer-events:none;">Loading the graph']], 'QUIET'],
  ['outline-words-at-once', 'opening-once.spec.ts', 'CALM: reduced motion: the page.s colour alone',
    [], 'WORDS: not at once', [['animation:ngSaid 0s 1s forwards', 'animation:ngSaid 0s 0s forwards']]],
  ['outline-no-words-in-high-contrast', 'opening-once.spec.ts', 'high contrast: the outline is faint',
    [], 'after a second they stand', [['(prefers-reduced-motion:reduce),(forced-colors:active){.ng-loading', '(prefers-reduced-motion:reduce){.ng-loading']]],
  ['outline-in-reduced-motion', 'opening-once.spec.ts', 'CALM: reduced motion: the page.s colour alone',
    [[',m<1&&!this._reducedMotion()){t.lineCap', ',m<1){t.lineCap']], 'the app draws no outline either'],
  ['outline-under-a-failed-map', 'opening-once.spec.ts', 'LEAVES: a map whose frames fail',
    [[',this.wrapRef.current.style.background="#1a1a2e"', '']], 'nothing of the outline'],
  // MAPL1 (v1.417.0): the lights that show direction, on their own layer over the map. (What needs no browser: the 25 in the header
  // of tests/map_lights.test.mjs.)
  ['lights-layer-a-control', 'map-lights.spec.ts', 'the names stand',
    [['l===this._wayG?.canvas||', '']], 'the place is named'],
  ['lights-layer-takes-press', 'map-lights.spec.ts', 'the names stand',
    [['t.style.pointerEvents="none",this.canvas.after(t)', 'this.canvas.after(t)']], 'what a press at the place meets'],
  ['lights-wake-the-map', 'map-lights.spec.ts', '390x691: the lights run while the map sleeps',
    [['(this._wayRaf=requestAnimationFrame(Sn))', '(this._wayRaf=requestAnimationFrame(P=>{Sn(P),this.requestFrame("lights")}))']], 'the map falls asleep, lights or not'],
  ['lights-no-loop', 'map-lights.spec.ts', '390x691: the lights run while the map sleeps',
    [['(this._wayRaf=requestAnimationFrame(Sn))', '0']], 'pictures in 2 s'],
  ['lights-whole-line', 'map-lights.spec.ts', '1280x800 /Positions/Open-Guard/Bottom: within',
    [['Jt*Math.min(1,((xt<0?is.l:e)-F)/xt,((vt<0?0:tt)-H)/vt)-j,', 'Jt-j,']], 'ways on which no light was seen to run'],
  ['lights-too-few', 'map-lights.spec.ts', '390x691 /Positions/Open-Guard/Bottom: within',
    [['/(2.5+12*', '/(.7+12*']], 'ways on which no light was seen to run'],
  // (v1.434.1: of more than twelve ways in only the busiest from each 15 degrees carries lights)
  ['lights-on-every-way-in', 'map-lights.spec.ts', '390x691 /Positions/Side-Control/Top: from every direction',
    [['N.filter(tt=>tt.k<0)[12]', 'N.filter(tt=>tt.k<0)[9999]']], 'lights in at once'],
  ['lights-in-nowhere', 'map-lights.spec.ts', '390x691 /Positions/Side-Control/Top: from every direction',
    [['!tt[Z=Math.floor(', 'tt[Z=Math.floor(']], 'directions with a way in and no light from there'],
  // THE PLACE A MOVE LEAVES, AND THE LANDING UNDER ITS CARD (v1.430.12): the glow comes back as the light arrives; every arrowhead at once
  // while a card lies over the place (`still` is a local of the drawing, so the frame it was so in is noted, and asked)
  ['glow-back-while-it-is-decided', 'camera-continuity.spec.ts', '1440px camera continuity.*every move of a hand',
    [['H&&!this._replay&&this._exchangeAt()!==P&&(z=0)', '!1&&H&&P&&(z=0)']], 'and the place left behind is out'],
  ['arrowheads-at-once-under-a-card', 'roll-motions.spec.ts', "1280x800.*a landing's moves are lit as one",
    [['tt=Math.min(tt,it.t):Fe=!0)', 'tt=Math.min(tt,it.t):(Fe=!0,this._under=this.now))'],
      ['=Z?0:Math.max(0,Math.min(1,(this.now-Math.max(this._wayT||0,', '=this._under===this.now?1:Z?0:Math.max(0,Math.min(1,(this.now-Math.max(this._wayT||0,']],
    'no arrowhead on a line whose light travels'],
  ['lights-touch-unheard', 'map-lights.spec.ts', '390x691: the lights run while the map sleeps',
    [['this._touchT=this.now,this.requestFrame("input")', 'this.requestFrame("input")']], 'a key: they run again'],
  ['lights-focus-unheard', 'map-lights.spec.ts', '390x691: the lights run while the map sleeps',
    [['"focus",s=>{s.target===window&&(this._winBlur=!1,t())}', '"focus",s=>{s.target===window&&(this._winBlur=!1)}']], 'the window in front again: they run'],
  ['lights-over-names', 'map-lights.spec.ts', 'the names stand',
    [['&&!J.some(kt=>fe>kt.l-Z&&fe<kt.r+Z&&ks>kt.t-Z&&ks<kt.b+Z)&&', '&&']], 'pixels of a light on a name'],
  ['lights-while-travelling', 'map-lights.spec.ts', '390x691: while a move travels',
    [['F===this.focusIdx&&!this.activeMove&&', 'F===this.focusIdx&&']], 'a light or an arrowhead while the move travels'],
  ['map-number-press-goes-on', 'edge-line.spec.ts', '1280x800: a number pressed',
    [['if(this._updateHover(_,1))l=1;else if(f>=0){', 'this._updateHover(_,1);if(f>=0){']], 'the press did nothing else'],
  // EDGE1 (v1.428.0): the dots out of sight, one line of marks along every edge of the map. (What needs no browser: those in the
  // header of tests/edge_line.test.mjs.) The `edge-*` rows aim at edge-line.js, the late file.
  ['edge-press-unheard', 'edge-line.spec.ts', '1280x800: a number pressed',
    [['s&&i&&t._edgeShow(s)', 's&&i&&0']], 'twice as much map', null, 'edge-line.js'],
  ['edge-touch-unheard', 'edge-line.spec.ts', '390x691: a finger on a number, a roll in play',
    [['lt.call(t,o)||!!E(o)', 'lt.call(t,o)']], 'twice as much map', null, 'edge-line.js'],
  ['edge-touch-heard-too-late', 'edge-line.spec.ts', '390x691: a finger on the first number',
    [['t._mapDown(o))},!0)', 't._mapDown(o))},!1)']], 'twice as much map', null, 'edge-line.js'],
  ['edge-second-tap-forgotten', 'edge-line.spec.ts', '390x691: a second quick tap where the first number',
    [['i=C&&o.timeStamp-C.timeStamp<500&&', 'i=0&&']], 'SECOND TAP', null, 'edge-line.js'],
  ['edge-click-goes-on', 'edge-line.spec.ts', "390x691: a finger on the number beside the hand.s switch",
    [['R&&o.detail&&(', '0&&(']], "SWITCH: the number's press leaves it", null, 'edge-line.js'],
  // (guarded twice since v1.436.11: a press the map takes keeps its click in any case, so both go here)
  ['edge-click-beside-goes-on', 'edge-line.spec.ts', "390x691: a finger just beside the number beside the hand.s switch",
    [['j=i||E(t._pickAt(o.clientX,o.clientY)[0])', 'j=i||!t._pickAt(o.clientX,o.clientY)[1]&&E(t._pickAt(o.clientX,o.clientY)[0])'], ['(R=j||!t._mapWaits(o),o.stopPropagation()', '(R=j,o.stopPropagation()']], "SWITCH: the number's press leaves it", null, 'edge-line.js'],
  ['edge-under-a-button', 'edge-line.spec.ts', '390x691 /Positions/Side-Control/Top: one line',
    [[':l>12&&N(e)', ':0']], 'a number under', null, 'edge-line.js'],
  ['edge-not-packed-on-the-way', 'edge-line.spec.ts', '1280x800 /Positions/Side-Control/Top: one line',
    [['ot(d,e);for(let u of d){let{', 'for(let u of d)u.u=u.s;for(let u of d){let{']], 'two marks touch', null, 'edge-line.js'],
  ['edge-under-the-drawer', 'edge-line.spec.ts', "1280x800, the drawer open: the map's left edge",
    [['B=t._paneLayout(!0).left', 'B=0']], 'one line, beside the drawer', null, 'edge-line.js'],
  // (v1.434.1: only the ways out have a mark. Every linked dot out of sight, as until then)
  ['edge-ways-in-marked', 'edge-line.spec.ts', '1280x800 /Positions/Side-Control/Top: one line',
    [['U(c)&&d&&(M.ty==="positions"||!t._way(e,r))?', 'U(c)?']], 'a mark for a dot without a card', null, 'edge-line.js'],
  ['edge-marks-on-the-first-moves-line', 'edge-line.spec.ts', '390x691, a newcomer: no mark stands on the line',
    [[':l>12&&N(e)}', ':l>12&&!e.el.matches(".ng-start-line")&&N(e)}']], 'no mark on the line, and none touches it', null, 'edge-line.js'],
  ['edge-slides-under-reduced-motion', 'edge-line.spec.ts', '390x691, reduced motion: a mark never slides',
    [['(t._reducedMotion()?1:1-Math.exp(-14*', '(0?1:1-Math.exp(-14*']], 'px between two frames of one camera', null, 'edge-line.js'],
  // THE MAP STANDS STILL WHILE THE PAGE SLIDES OVER IT (v1.437.1; `rest` in edge-line.src.js). (The same without a browser: the tests "the page scrolled" in tests/edge_line.test.mjs, whose header holds more of them)
  ['still-edges-read-live', 'map-stands-still.spec.ts', '390x691 /Positions/Side-Control/Top: every dot',
    [['t._readerEl?.contains(e.el)?(S=Math.min(S,e.l),W=Math.max(W,e.r),M=Math.min(M,e.t-11))', 't._readerEl?.contains(e.el)?(S=Math.min(S,e.l),W=Math.max(W,e.r),M=Math.min(M,e.t-t._readerEl.scrollTop-11))']], 'a dot pushed', null, 'edge-line.js'],
  ['still-names-read-live', 'map-stands-still.spec.ts', '1440x900 /Transitions/Knee-Slice-Pass: every dot',
    [['.call(t,...o,{...r,blocks:r.blocks.filter(l=>!l.now)}', '.call(t,...o,{...r,blocks:r.blocks.filter(l=>!l.now).map(l=>t._readerEl?.contains(l.el)?{...l,t:l.t-t._readerEl.scrollTop,b:l.b-t._readerEl.scrollTop}:l)}']], 'written where it did not stand', null, 'edge-line.js'],
  ['still-the-hands-close-left-behind', 'map-stands-still.spec.ts', '390x691 /Positions/Side-Control/Top: every dot',
    [['&&i.el!==t._handCloseEl&&', '&&']], 'written where it did not stand', null, 'edge-line.js'],
  // (no name in pieces: `cut`)
  ['still-a-name-in-pieces', 'map-stands-still.spec.ts', '1440x900 /Positions/Ashi-Garami/Outside-Ashi-Garami/Top: at every step of a scroll',
    [['f=r.has(e.g)?0:1', 'f=1']], ': in pieces', null, 'edge-line.js'],
  ['still-the-star-of-a-name-that-went', 'map-stands-still.spec.ts', '390x691 /Positions/Side-Control/Top: at every step of a scroll',
    [['E?o.map(r=>({...r,alpha:', '0?o.map(r=>({...r,alpha:']], ': half there', null, 'edge-line.js'],
  ['still-renewed-only-at-the-top', 'map-stands-still.spec.ts', '1440x900: what changes the page while it is scrolled',
    [['{S=U();let r=new Set(', '{S=globalThis.__kept||(globalThis.__kept=U());let r=new Set(']], 'the moves put away, at', null, 'edge-line.js'],
  ['still-a-press-under-the-card', 'map-stands-still.spec.ts', '390x691: a dot in sight',
    [['&&Math.sqrt(n[1])*y>t._nodeHalfW(s,y,t._nodeK,t._lodK,1)?', '&&0?']], 'a press finds no dot that is under it', null, 'edge-line.js'],
  ['still-only-after-a-press', 'map-stands-still.spec.ts', 'a page that comes scrolled',
    [['t.scrollTop&&this.app._ensureBeltArt?.()', '0']], 'there without a press', null, 'reader.js'],
  // (while a move is played the page is asked as it is, as its camera asks it)
  ['still-a-played-move-asks-the-top', 'roll-execution.spec.ts', 'at 390x631 a pick with the reader scrolled 0-290px',
    [['if(r&&!t._execution)for(', 'if(r)for(']], 'the pick paints the executing pair on screen', null, 'edge-line.js'],
  // WHAT YOU CAN PLAY FROM HERE IS WHAT IS LIT (v1.427.1, `_plays`): every listed move lit again, dealt or not. (Seven more of the source,
  // on every half: the header of tests/lit_moves.test.mjs.)
  ['lit-the-whole-list', 'lit-moves.spec.ts', '390x631 Triangle Escape Position, bottom: the lines lit',
    [['a=this._dealt(t,this.nodes[t].role)', 'a=this.adj[t].filter(h=>this._edgeW.get(t*this.nodes.length+h))']], 'the lines lit and the cards in the hand are the same moves'],
  // D10-N1: a genuinely held deck manifest lands while Watch is open. Suppress only that backfill;
  // the new question-presence claim must fail, rather than passing on an already-mounted card.
  // VID1 (v1.283.0): Watch is the theater, so the suppression keys on `_filmTheater` (WAS `_choiceWatch`, a field VID1
  // deleted: left as it was, this control mutated nothing and could only survive).
  ['watch-backfill-lost', 'coldstart-backfill.spec.ts', 'a payload arriving behind Watch',
    [['this.refreshOptionOdds(),this._landBackfill(),this._refreshChallengeEvidence()',
      'this.refreshOptionOdds(),this._filmTheater||this._landBackfill(),this._refreshChallengeEvidence()']],
    'the newly backfilled question exists behind Watch'],
  // D-326: the notice keeps showing while the move executes.
  ['reward-hold-lost', 'roll-execution.spec.ts', 'reward notice yields',
    [['this.holdChallengeReward&&this.holdChallengeReward(),', ''], ['showNextChallengeReward(){if(this._execution||', 'showNextChallengeReward(){if(']],
    'the showing notice yields to the executing move'],
  // A calm reading catch's lease window: an escape picked inside it re-zooms again.
  ['calm-catch-window-lost', 'camera-continuity.spec.ts', '1440px camera continuity.*an escape: the catch keeps its own framing',
    [['this._execution?.calmHeld&&(', '!1&&(']], 'the catch keeps its framing through the escape'],
  // D-332 D2-B1: the window re-read every frame (the 105c5f110 code) instead of the pick's latch.
  ['calm-catch-latch-lost', 'camera-continuity.spec.ts', '1440px camera continuity.*an escape picked just inside',
    [['this._execution?.calmHeld&&(', 'this._execution&&this._calmCatchHeld()&&(']],
    'an escape picked inside the window keeps the catch framing to the landing'],
  // The intro's handover starts a fresh roll over a board staged during it (a shared-list read).
  ['intro-overrides-stage', 'defending-arrivals.spec.ts', 'a shared list link opens its defending item',
    [['this._refPage||this._staged!=null||this.startRoll(e,!0)', 'this._refPage||this.startRoll(e,!0)']], 'the other read role must be a reachable drawn canvas half'],
  // D-338: a saved Focus is read again by the layer seam (its reading* overrides hide the card).
  ['d338-saved-focus-layer-read', 'reading-mode.spec.ts', 'reading perspectives and Back retain canonical content without gameplay$',
    [['let t=vt[e];return!t||this.get(t,!0)!==!1', 'let t=vt[e];return!t||this.get(this.get("readingFocus",!1)?"reading"+t.slice(4):t,!0)!==!1']],
    'a saved Focus no longer hides the question'],
  // RETIRED (v1.237.0, PR #320's review): reading-band-lift-restored (the follow-cam lifts the node against the
  // reading band's edge again: two rest framings). pane-layout:131 stopped seeing it when that journey's first landing
  // became the directed arrival, which never flies. Classified a REAL GAP, not an equivalent: the active lift's soft
  // clamp is not exactly zero at rest. The same mutation, made in the source, is killed by tests/camera_motion.test.mjs
  // "in the reading view the follow-cam engages no lift at rest", which drives updateCamera on the reader's band.
  // H46 (2026-10-21): landcard-modes:349 now waits for the defender's question before its press; the arrows must
  // still be what pages it (the defense mode dropped from the landing card's arrow branch).
  ['defense-arrows-lost', 'landcard-modes.spec.ts', 'the generic defending card pages its own deck with the same arrows',
    [['["land","attempt","defense"].includes(this._landMode)&&this._landPage!=null&&(r.key==="ArrowLeft"', '["land","attempt"].includes(this._landMode)&&this._landPage!=null&&(r.key==="ArrowLeft"']], 'arrows page the defender deck'],
  // D-352 (Delta 6): S1, a landing laid out with the article put away is live, so showing the article
  // mid-load publishes it pinned instead of holding it; and N1, the hand's half of D-351's hold.
  // d352-book-rehold RETIRED in v1.253.0 (#354's review, finding 2): the article-away hold it removed and its journey went with U114 a.
  ['d351-hand-hold-removed', 'article-sections.spec.ts', 'D-351: an exchange whose article lands late',
    [['h?.toggleAttribute("data-reader-pending",a>0);return l&&a<=0', 'h?.toggleAttribute("data-reader-pending",!1);return l&&a<=0']], 'the new hand is shown once, at its final place'],
  // D-354 (Delta 8, B1): parts the reader adopted follow the pane's slide in the same frame.
  ['d354-pane-follow-lag', 'pane-keyboard.spec.ts', 'D-354: the landing deck and its arrows follow the pane',
    [[',this.uiShift!==s&&this._reader?.layoutNow()', '']], 'the card and its arrows follow the pane in the same frame'],
  // D-354 (H95, H97): REAL BREAK from D-351. A hand the reader held starts what waits for the first hand when it publishes (its Win chance
  // then, the belt's drawing now: the win chances come with the hand).
  ['d354-held-hand-asks-nobody', 'article-sections.spec.ts', 'D-354: a hand the reader held has its win chances',
    [['return l&&a<=0&&this._afterFirstHand(),this._readerAway&&', 'return this._readerAway&&']], 'what waits for the first hand starts in the frame the held hand publishes'],
  // RETIRED (D-368, layout C): d354-play-film-left-home; the game film never enters the Videos slot.
  // D-354 N3: the film's only remover ends the reader's media-home observation.
  ['d354-removed-film-observed', 'defending-landing.spec.ts', 'D-354 N3: a removed film',
    [['._ngRO.disconnect(),this._reader?.resize.unobserve(this._landFilmEl);try{', '._ngRO.disconnect();try{']], 'the removed film is no longer observed by the reader'],
  // THE BOARD NEVER LIES OVER THE NAMED PLACE (camera-continuity's ZERO overlap). Since v1.422.0 the opening itself puts the place where the
  // band is, on a page's own address and on the front page alike: here it lands 90 px lower, on the rows.
  ['open-lands-low-page', 'camera-continuity.spec.ts', '1440px camera continuity.*URL arrival: from the intro to the staged board at 720px',
    [['let x={x:g.x,y:g.y,w:Math.exp(g.l)},', 'let x={x:g.x,y:g.y-90*Math.exp(g.l)/this.W,w:Math.exp(g.l)},']], 'ZERO overlap URL arrival @'],
  ['open-lands-low-roll', 'camera-continuity.spec.ts', '390px camera continuity.*roll start: the intro and the staged arrival',
    [['let x={x:g.x,y:g.y,w:Math.exp(g.l)},', 'let x={x:g.x,y:g.y-90*Math.exp(g.l)/this.W,w:Math.exp(g.l)},']], 'ZERO overlap roll start @'],
  // The ride: the board comes up with its place. A first opening's board stands still since v1.422.0, so it is a restart's.
  ['noride-restart', 'opening-camera.spec.ts', 'a restart \\(Book on\\) breathes out',
    [['this._openStamp(String(Math.round(r*1e4)/1e4),o.toFixed(2)+"px")', 'this._openStamp(String(Math.round(r*1e4)/1e4),"0px")']], 'TRAVEL: the name never jumps'],
  // ...and its breath out holds the old article where it sat, read against the settled board before the restart (v1.425.1).
  ['restart-article-not-held', 'opening-camera.spec.ts', 'a restart \\(Book on\\) breathes out',
    [['Math.abs(t.artOff-d)>.25?', 'Math.abs(t.artOff-d)>1e9?']], 'HOLD-ARTICLE: the fading article stays where it sat'],
  // THE MAP'S GOLD: the size at which a move's inside is full, and the one below which there is none. A thousandth of a pixel late is
  // red: the search for each size (`HALVINGS`) is finer than that (v1.425.1).
  ['gold-inside-full-a-hair-late', 'map-gold.spec.ts', "the map's gold 1440x900 dpr 2 by the ink: the orb",
    [['inFrom:2.4,inFull:3.2}', 'inFrom:2.4,inFull:3.201}']], 'the inside is gold when and only when the questions are answered'],
  ['gold-inside-from-the-smallest', 'map-gold.spec.ts', "the map's gold 1440x900 dpr 2 by the ink: the orb",
    [['inFrom:2.4,inFull:3.2}', 'inFrom:1.4,inFull:3.2}']], "at rs 2.4 px or less the centre is the orb's own colour"],
  // (v1.439.0: the rest of the map steps back, and a mark with its ball)
  ['gold-full-on-what-steps-back', 'map-gold.spec.ts', "the map's gold 1440x900 dpr 1 by the ink, on the map as it comes",
    [['t.strokeStyle=this.rgba(Ht.gold,Ht.goldA*J),t.stroke()}', 't.strokeStyle=this.rgba(Ht.gold,Ht.goldA),t.stroke()}']], 'what steps back: its mark at full gold'],
  // D-433 (2026-10-26): migrate only the phone ordering/short-band premises.
  // U16's account, card spacing, scrolled input, handoff and restoration controls remain.
  // Run at 1cf59ba38 (answerpts round 2): all six killed at the claims named here.
  ['d370-band-186-in-catch', 'defending-landing.spec.ts', 'D-433: at 390x631 the smaller live band',
    [['this.W<=640?this._phoneCatch()?i<700?80:144:186:Math.max(144,', 'this.W<=640?186:Math.max(144,']], 'D-433 short live catch uses the smaller band'],
  // RETIRED (v1.242.0): u16-account-hidden. Its claim, U16 b's account kept visible on the map during a
  // phone catch, went with the corner chip: owner U46 b put the account in the drawer as the badge, so no
  // account sits on the map to hide; D-433 now claims the same reserve against a raised share cue (SIDE-R2 M6).
  // Run 2 of the table at 110bbb1f4 left it NOT KILLED for exactly that reason.
  ['u16-card-compacted', 'defending-landing.spec.ts', 'D-433: at 390x631 the smaller live band', [],
    'D-433 short live catch uses the smaller band', [['.ng-landcard.ng-land-deck{min-height:236px;padding:11px 12px 18px!important}',
      '.ng-landcard.ng-land-deck{min-height:236px;padding:11px 12px 18px!important}[data-phone-catch] .ng-landcard.ng-land-deck{padding-top:8px!important}']]],
  ['u16-scrolled-answer-inert', 'defending-landing.spec.ts', 'D-433: in a catch at 390x631',
    [["_mcAnswer(e,t,s,i,n,r,o){", "_mcAnswer(e,t,s,i,n,r,o){if(this._reader?.root.scrollTop>0&&this._mc?.surface===\"panic\")return;"]], 'the scrolled escape answer receives its real mouse click'],
  ['u16-band-restoration-lost', 'defending-landing.spec.ts', 'D-433: at 390x631 the smaller live band',
    // (v1.435.0: the page's usual band is `_fold`'s, so that is what must end with the catch; the 186 px are a story's alone)
    [['return this.H>500&&!this._caught()}', 'return this.H>500&&!(this._c0||=this._caught())}']], 'the result transition restores the usual band'],
  ['u16-band-ends-at-pick', 'defending-landing.spec.ts', 'D-433: at 390x631 the smaller live band',
    [['_phoneCatch(){return this.isMobile()&&this._caught()}', '_phoneCatch(){return this.isMobile()&&this._landMode==="defense"&&this._caught()}']],
    'at the pick the small band holds'],
  ['d370-calm-landing-concedes', 'defending-landing.spec.ts', 'U16 b: a calm phone defender',
    [['_phoneCatch(){return this.isMobile()&&this._caught()}', '_phoneCatch(){return this.isMobile()&&this._landMode==="defense"&&this._layerOn("card")}']],
    'a calm phone defender keeps the usual band'],
  // D-370 (2), D-325: a published question never moves for its film; the hold waits for the node's content chunk.
  // v1.253.0: retargeted, and they name the assertion they turn red. (v1.435.0: a late film comes in over the question, so the answers are what moves.)
  ['d370-late-film-unheld-390', 'reading-media-placement.spec.ts', '390px a film chunk landing after 2.6s',
    [['o&&!o.done&&a<=0&&!this._readerPin&&this._filmPending()', '!1']], 'the published answers never move'],
  ['d370-late-film-unheld-1440', 'reading-media-placement.spec.ts', '1440px a film chunk landing after 2.6s',
    [['o&&!o.done&&a<=0&&!this._readerPin&&this._filmPending()', '!1']], 'the published answers never move'],
  // U47 d (owner, 2026-10-27): a landing asks with its question alone; "Answer for Points", or a tap on the
  // question, shows today's card for the rest of the landing. Each control dies at one covered-card claim.
  ['u47-arrives-shown', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(390\\)',
    [['i||(this._landAsk=!this.deckShown&&!this._landOptedIn(),this._landPage=null', 'i||(this._landAsk=!1,this._landPage=null']], 'the arriving question offers Answer for Points'],   // APTS-R4: the first assertion an arriving shown card fails; the claim used to match only through the code frame
  ['u47-asking-clock-runs', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(1440\\)',
    // (two conditions hold it since v1.432.0: a question that asks is not `seen` either, `_landView`; one alone survives)
    [['_clockGate(){return!this._landAsk&&', '_clockGate(){return '], ['s.answered||this._landAsk||this._readerIntent&&!e||', 's.answered||this._readerIntent&&!e||']], 'an arriving question has no running clock'],
  ['u47-asking-pages', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(1440\\)',
    [['_landPageTo(e){let t=this._landEl;if(!t||this._landAsk||', '_landPageTo(e){let t=this._landEl;if(!t||']], 'an asking question cannot grade, page or charge time'],
  ['u47-reveal-keeps-answers-inert', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(390\\)',
    [['i.inert=!1,this.fx("land_q_taken_up"', 'this.fx("land_q_taken_up"']], "Answer for Points shows today's card, with no reveal control inside it"],
  // U34 a's per-card cover, reintroduced at paging: the shown card must stay shown.
  ['u47-paging-asks-again', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(1440\\)',
    [['this._landPage=n,this._offTick(),this._armPagedLandClock(),this._readStop()', 'this._landPage=n,this._landAsk=!0,this._offTick(),this._armPagedLandClock(),this._readStop()']], 'the shown card stays shown across paging, with its own window'],
  ['fold-clock-late-on-a-turned-page', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(1440\\)',
    [['this._landPage=n,this._offTick(),', 'this._landPage=n,']], 'its clock begins with the press'],
  ['u47-question-tap-dead', 'covered-card.spec.ts', 'U47 d tapping the question itself shows the card.*\\(390\\)',
    [['u.append(b," ",x),u.addEventListener("click",()=>this._landReveal());', 'u.append(b," ",x);']], 'a tap on the question shows the card'],
  // U52 b: the phone's two-line cut is _fitAskLine's (the CSS clamp is gone).
  // VIDEO3's desktop one-line control lives in video_theater_mutants.json.
  ['u47-phone-trim-lost', 'covered-card.spec.ts', 'U47 d a long question is cut.*390x844',
    [['t.textContent=s;let i=(this.isMobile()&&innerHeight>=700&&!e.closest("[data-land-ask=row]")?2:1)', 't.textContent=s;return;let i=(this.isMobile()&&innerHeight>=700&&!e.closest("[data-land-ask=row]")?2:1)']], 'U47 d: a long question is cut to two lines on a phone'],
  ['u47-desktop-offer-lost', 'covered-card.spec.ts', 'U47 d a long question is cut.*1440x900',
    [['u.append(b," ",x),u.addEventListener("click",()=>this._landReveal())', 'u.append(b," ",...this.isMobile()?[x]:[]),u.addEventListener("click",()=>this._landReveal())']], "Answer for Points ends the question's line"],
  ['u47-reveal-keeps-asking-face', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(390\\)',
    [['this._landTakenAt=performance.now(),this._landOptIn(),e.style.animation="none",e.removeAttribute("data-land-ask");', 'this._landTakenAt=performance.now(),this._landOptIn(),e.style.animation="none";']], "Answer for Points shows today's card, with no reveal control inside it"],
  // U52 b: the take-up lays the reader out at once (the card leaves the quiet line's width); deferred, the first
  // queued layout moves the answers that already painted.
  ['u52b-take-up-layout-deferred', 'reading-navigation.spec.ts', 'the first queued reader layout cannot move a published answer',
    [['this._armPagedLandClock()),this._updateLandDeck(),this._reader?.layoutNow(),this._dockLandCard(t)', 'this._armPagedLandClock()),this._updateLandDeck(),this._dockLandCard(t)']], 'the first queued layout moves no published answer'],
  // APTS-R4 (1): a short phone trims the asking line to ONE line, so the link is on screen at arrival at 390x631.
  ['u52b-short-phone-two-lines', 'covered-card.spec.ts', 'U52 b at 390x631 Answer for Points is on screen at arrival \\(short question\\)',
    [['let i=(this.isMobile()&&innerHeight>=700&&!t.closest("[data-land-ask=row]")?2:1)*parseFloat(', 'let i=2*parseFloat(']], 'U52 b at 390x631 Answer for Points is on screen and hit-testable at arrival'],
  // U52 b (a) and (b): after one take-up in this tab, and with the pane open, a landing shows its card directly.
  ['u52b-opt-in-forgotten', 'covered-card.spec.ts', 'U52 b after one take-up, later landings show the full card',
    [['i||(this._landAsk=!this.deckShown&&!this._landOptedIn(),', 'i||(this._landAsk=!this.deckShown,']], 'U52 b after one take-up, later landings show the full card'],
  ['u52b-pane-asks', 'covered-card.spec.ts', 'U52 b a landing rendered with the pane open shows the full card',
    [['i||(this._landAsk=!this.deckShown&&!this._landOptedIn(),', 'i||(this._landAsk=!this._landOptedIn(),']], 'U52 b a landing rendered with the pane open shows the full card'],
  // APTS-R4 (5): polish — no entry fade replayed at take-up; focus kept on the next asking landing; the arrow is
  // not part of the link's accessible name.
  ['u52b-take-up-replays-entry', 'covered-card.spec.ts', 'U47 d tapping the question itself shows the card.*\\(390\\)',
    [['this._landOptIn(),e.style.animation="none",e.removeAttribute("data-land-ask")', 'this._landOptIn(),e.removeAttribute("data-land-ask")']], "the take-up does not replay the card's entry on the question just tapped"],
  ['u52b-focus-dropped', 'covered-card.spec.ts', 'U52 b a landing rendered with the pane open shows the full card; focus survives',
    [['E(120)}c&&this._landQ&&!this._defenseDrillOpened', '}c&&this._landQ&&!this._defenseDrillOpened']], 'keyboard focus moves to Answer for Points, not the page'],
  ['u52b-arrow-in-name', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(1440\\)', [],
    'the accessible name is "Answer for Points", without the arrow', [['content:" \\2192"/""', 'content:" \\2192"']]],
  ['u47-asking-answers-laid-out', 'covered-card.spec.ts', 'U35 D-433.*1440x900', [],
    'U47 d the asking card collapses its answer block', [['[data-land-ask] [data-land-count],[data-land-ask] [data-land-q]>[inert]{display:none!important}', '[data-land-ask] [data-land-count]{display:none!important}']]],
  ['u47-reveal-scroll-writer', 'covered-card.spec.ts', 'U35 D-433.*390x844',
    [['let s=t.querySelector("[data-land-q]");s.firstElementChild.textContent=e.card.q;let i=s.lastElementChild;i.inert=!1,', 'let s=t.querySelector("[data-land-q]");s.firstElementChild.textContent=e.card.q;let i=s.lastElementChild;i.inert=!1,t.scrollIntoView(),']], 'D-433 no automatic scroll writer through Answer for Points'],
  // U47 d: a reading gesture (a phone scrolls the reader to reach it) must not decline an asking question.
  ['u47-reading-declines-asking', 'covered-card.spec.ts', 'U47 d tapping the question itself shows the card.*\\(390\\)',
    [['(t&&this._landAsk||(s.answered=!0', '((s.answered=!0']], 'U47 d: scrolling to an asking question does not decline it'],
  // The covered-card branch's "a covered invitation is free to pass" silenced the cold-start funnel's
  // question_ignored mark; restoring dev's pending question is what coldstart-funnel pins.
  ['u47-asking-ignore-silent', 'coldstart-funnel.spec.ts', 'ignoring the landing question is measured',
    [['if(!n.paged&&!r){this._landPending=!0;let', 'if(!n.paged&&!r){this._landPending=!this._landAsk;let']], 'beat "land_q_ignored" emitted'],
  // U47 d review (2026-10-28): the fix list's controls, each killed at the claim its fix added.
  ['u47-double-tap-answers', 'covered-card.spec.ts', 'U47 d a double tap on Answer for Points grades nothing \\(touch, 180 ms\\)',
    [['_landTapGuard(t){return(t==="land"||t==="panic")&&', '_landTapGuard(t){return!1&&(t==="land"||t==="panic")&&']], 'a double tap on Answer for Points grades nothing'],
  ['u47-double-click-answers', 'covered-card.spec.ts', 'U47 d a double click on Answer for Points grades nothing \\(390 landing\\)',
    [['_landTapGuard(t){return(t==="land"||t==="panic")&&', '_landTapGuard(t){return!1&&(t==="land"||t==="panic")&&']], 'a double click on Answer for Points grades nothing'],
  ['u47-catch-double-click-answers', 'covered-card.spec.ts', "U47 d a double click on the catch's Answer for Points",
    [['_landTapGuard(t){return(t==="land"||t==="panic")&&', '_landTapGuard(t){return!1&&(t==="land"||t==="panic")&&']], "a double click on the catch's Answer for Points grades nothing"],
  // The review's repro: every "reading" decline exempted while asking, so a link spared the question.
  ['u47-link-spares-asking', 'covered-card.spec.ts', 'U47 d following an article link declines an asking question',
    [['_declineLandQ(t,e){let s=this._landQ;this._disarmLandClock(),!(!s||s.answered||!this._landPending)&&(e&&this._landAsk||(s.answered=!0', '_declineLandQ(t,e){let s=this._landQ;this._disarmLandClock(),!(!s||s.answered||!this._landPending)&&(t==="reading"&&this._landAsk||(s.answered=!0']], 'following an article link declines the asking question (reason reading), as on dev'],
  // The branch's reveal that played a reading arrival ("as it already works" says it must not).
  ['u47-arrival-plays-on-take-up', 'reading-contract.spec.ts', '1366px a real landing-card answer starts the dormant game once',
    [['this._readerIntent?this._reader&&(this._reader.interacting=!1):(', '!1?this._reader&&(this._reader.interacting=!1):(']], 'Answer for Points leaves a reading arrival dormant, with no clock'],
  ['u47-take-up-unmeasured', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(1440\\)',
    [['this.fx("land_q_taken_up",{deckKey:t.key||null,mode:this._landMode||"land"}),', '']], 'land_q_taken_up fires once per take-up'],
  ['u47-asking-letters-answer', 'covered-card.spec.ts', 'U47 d a landing asks with its question alone.*\\(390\\)',
    [['&&!(a.inert||["land","panic"].includes(o.surface)&&this._landHidden(!0))){if(u||o.spent)', '&&!(["land","panic"].includes(o.surface)&&this._landHidden(!0))){if(u||o.spent)']], 'an asking question cannot grade, page or charge time'],
  ['u47-hover-latch-lost', 'landing-card.spec.ts', 'no clock before Answer for Points',
    [['["pointerdown","pointermove","keydown"]', '["pointerdown","keydown"]']], 'one hover engages'],
  ['u36-motion-listener-lost', 'defending-landing.spec.ts', 'reduced motion keeps a static cue',
    [['this._motionQuery?.addEventListener("change",this._motionChanged)', 'void 0']], 'the media-change listener acted, with no frame pumped'],
  ['u35-watch-in-question', 'covered-card.spec.ts', 'U35 every question builder segregates technique media',
    [['if(c.appendChild(p),this._landQ=d', 'if(c.appendChild(p),c.insertAdjacentHTML("beforeend","<button data-choice-watch>Watch technique</button>"),this._landQ=d']], 'U35 question surfaces contain no media/watch controls'],
  // REAL BREAK inherited from bfdfad39d: a reading arrival has intent=true and a live hand. Restoring that
  // gate leaves plain digits dead although the same card plays by mouse (H138 video-cards cross).
  ['reading-intent-blocks-digit', 'submission-choices.spec.ts', 'triangle defender',
    [['if(d&&!this._reader?.interacting)', 'if(d&&!this._reader?.intent&&!this._reader?.interacting)']],
    '...and the chosen escape stays on the table'],
  // U109 b (owner, 2026-11-09): the no-video card's ask is the Feedback form about the shown move, reported as a video.
  ['film-suggest-unwired', 'film-suggest.spec.ts', 'about that move at 1440',
    [['a.querySelector("[data-film-suggest]")?.addEventListener', 'a.querySelector("[data-film-suggest-off]")?.addEventListener']],
    'Suggest a video opens Feedback'],
  ['film-suggest-node-lost', 'film-suggest.spec.ts', 'about that move at 1440',
    [['f.stopPropagation(),this.openFeedback(a,o._ngMediaRole)});let d=o.querySelector(".ng-cliprow")', 'f.stopPropagation(),this.openFeedback()});let d=o.querySelector(".ng-cliprow")']],
    'the form says which video is shown, and asks for the link and the second'],
  ['film-suggest-kind-lost', 'film-suggest.spec.ts', 'about that move at 1440',
    [['...e&&{kind:"video",seat:t}}),this.closeModal(', '}),this.closeModal(']], 'a video suggestion about the shown move'],
  // #346's review (v1.252.1). Finding 1: the Previous arrow's home beside the index, by its rule and by the attribute the app sets.
  // Both RETIRED in v1.263.1 with their targets (CARDWIDTH: Previous sits in the face's left lane, inside the grid, so the right-lane
  // rule and its flag are gone). Their claim, Previous never over the index, keeps a control: Previous pushed back out past the lane.
  // TOCR1 (owner, 2026-12-17): the index moved to the RIGHT margin. cardwidth-prev-over-index (Previous pushed 32px out past its left
  // lane, '[data-land-prev] lies right of the index at the top') is RETIRED with its subject: Previous no longer stands on the index's
  // side. Its mirror (Next pushed 32px out past its right lane) was run against a green control and NOT KILLED: the question's card is
  // the grid's left half at 1440x900 (268-676, the film's home beside it), so Next stands at 676-720, 496px short of the index (1216),
  // and no lane push reaches it (deck-arrows-index.spec.ts records the blind spot). What stands beside the index on the right is the
  // column's right edge: the film's More videos arrow ends 12px short of it. Pushed 32px out, over the index:
  ['tocr1-film-next-over-index', 'toc-right.spec.ts', '1440x900: the list stands', [],
    'is clear of the list and answers its own point', [['.ng-current-card [data-film-next]{right:0}', '.ng-current-card [data-film-next]{right:-32px}']]],
  // CARDWIDTH (owner, 2026-11-12, v1.263.1): the arrows' stylesheet half. Each target abuts the face, its glyph rides to its lane's
  // middle, and the targets stand beside the face (never up in the Moves band).
  // WIDTH4: on a phone the phone rule places the arrows, so the abutment rows run where the stylesheet's own rule does (1440).
  ['cardwidth-arrow-gap-back', 'card-section.spec.ts', 'section spans.*1440x900', [],
    'Previous abuts the face', [['.ng-landnav [data-land-prev]{right:100%}', '.ng-landnav [data-land-prev]{right:calc(100% + 8px)}']]],
  // WIDTH5: on a phone the phone rule rides the glyph now, so this row runs where the base rule does (768, outside).
  ['cardwidth-glyph-in-target', 'card-section.spec.ts', 'section spans.*768x1024', [],
    "Previous's glyph stands 16px from the face", [['.ng-landnav svg{translate:6px}', '.ng-landnav svg{translate:0}']]],
  // WIDTH2 (U152 b): at 768 the arrows stand outside the face; the same two rules hold there.
  ['cardwidth-next-glyph-in-target', 'card-section.spec.ts', 'section spans.*768x1024', [],
    "Next's glyph stands 16px from the face", [['.ng-landnav [data-land-next] svg{translate:-6px}', '.ng-landnav [data-land-next] svg{translate:6px}']]],
  ['cardwidth-b-gap-back', 'card-section.spec.ts', 'section spans.*768x1024', [],
    'Previous abuts the face', [['.ng-landnav [data-land-prev]{right:100%}', '.ng-landnav [data-land-prev]{right:calc(100% + 8px)}']]],
  // The two strict inequalities landcard-deck.spec.ts relaxed to >= / <= (the targets abut the face now) still fail on a target over it.
  ['cardwidth-next-over-face', 'landcard-deck.spec.ts', '1440px chevrons are clickable', [],
    "Next stands beside the face, never over it", [['.ng-landnav [data-land-next]{left:100%}', '.ng-landnav [data-land-next]{left:calc(100% - 8px)}']]],
  ['cardwidth-prev-over-face', 'landcard-deck.spec.ts', '1440px chevrons are clickable', [],
    "Previous in the face's left lane", [['.ng-landnav [data-land-prev]{right:100%}', '.ng-landnav [data-land-prev]{right:calc(100% - 8px)}']]],
  // WIDTH4 (p5, owner 2026-11-12 18:18): on a phone the arrows stand inside the face's own 36px side padding; an asking line keeps its own.
  ['width4-padding-lost', 'card-section.spec.ts', 'at its edges \\(390x631', [],
    'runs under neither arrow', [['[data-landcard].ng-landcard.ng-land-deck:not([data-land-ask]){padding-left:44px!important;padding-right:44px!important}', '[data-landcard].ng-landcard.ng-land-deck:not([data-land-ask]){padding-left:12px!important;padding-right:12px!important}']]],
  ['width4-arrows-outside-on-phone', 'card-section.spec.ts', 'at its edges \\(390x844', [],
    'Previous is on screen', [['.ng-landnav [data-land-prev]{right:auto;left:-12px}', '.ng-landnav [data-land-prev]{}']]],
  // The phone/tablet switch at 600px, the stylesheet's half (the reader's is cardwidth-b-starts-early, article_sections_mutants.mjs). Since v1.436.12
  // the card at 599 is 12px from the window's edge, so an arrow outside it is off the screen, as at 390; until then it stood in a margin of 51px.
  ['width4-switch-media-early', 'card-section.spec.ts', 'at its edges \\(599x760', [],
    'Previous is on screen', [['@media(max-width:599px){[data-landcard]', '@media(max-width:589px){[data-landcard]']]],
  // WIDTH5 (the owner's U154 e, 13 Nov 2026): each phone glyph in the middle of the free space on its side inside the face. Each row moves
  // one glyph 4px, or puts back the lane's 6px ride p5 shipped with (the build he saw), at one phone size each.
  ['width5-glyph-4px', 'card-section.spec.ts', 'at its edges \\(390x631', [],
    "Previous's glyph is centred in the free space on its side", [['.ng-landnav svg{translate:12.5px}', '.ng-landnav svg{translate:8.5px}']]],
  ['width5-next-glyph-4px', 'card-section.spec.ts', 'at its edges \\(360x740', [],
    "Next's glyph is centred in the free space on its side", [['.ng-landnav [data-land-next] svg{translate:-12.5px}', '.ng-landnav [data-land-next] svg{translate:-8.5px}']]],
  ['width5-glyph-as-he-saw-it', 'card-section.spec.ts', 'at its edges \\(574x760', [],
    "Previous's glyph is centred in the free space on its side", [['.ng-landnav svg{translate:12.5px}.ng-landnav [data-land-next] svg{translate:-12.5px}', '']]],
  ['width5-glyph-4px-844', 'card-section.spec.ts', 'at its edges \\(390x844', [],
    "Next's glyph is centred in the free space on its side", [['.ng-landnav [data-land-next] svg{translate:-12.5px}', '.ng-landnav [data-land-next] svg{translate:-16.5px}']]],
  ['width4-asking-padded', 'article-order.spec.ts', 'U90 at 390x844 the question line', [],
    'the line starts at the label', [['[data-landcard].ng-landcard.ng-land-deck:not([data-land-ask]){', '[data-landcard].ng-landcard.ng-land-deck{']]],
  ['cardwidth-arrows-in-moves-band', 'card-section.spec.ts', 'section spans.*1440x900', [],
    'Previous stands beside the face, not above it', [['.ng-landnav button{position:absolute;top:calc(var(--guide-y,50%) - 22px)}', '.ng-landnav button{position:absolute;top:-60px}']]],
  // Finding 4: the video suggestion names its half.
  ['video-suggestion-seat-lost', 'film-suggest.spec.ts', 'about that move at 1440',
    [['...e&&{kind:"video",seat:t}}),this.closeModal(', '...e&&{kind:"video"}}),this.closeModal(']], 'a video suggestion about the shown move'],
  // v1.253.0 (owner, 2026-11-09): a deck boundary's arrow stays, disabled, so a press there never reaches the map.
  ['deck-end-arrow-hidden', 'deck-boundary.spec.ts', 'past either end',
    [['o.hidden=l.hidden=!!this._landAsk,o.setAttribute("aria-disabled",this._landPage===0),l.setAttribute("aria-disabled",this._landPage===i-1)', 'o.hidden=!!this._landAsk||this._landPage===0,l.hidden=!!this._landAsk||this._landPage===i-1,o.setAttribute("aria-disabled",this._landPage===0),l.setAttribute("aria-disabled",this._landPage===i-1)']],
    'a press where Previous stands on the first card keeps the question card and the film'],
  // v1.253.0: the film's seat row prints the win bar's own number. WINBAR3 (v1.415.0) retired the bar: the claim is now the
  // suggested card's Win % (the other print of the same V(s)); same mutation, its target unmoved.
  ['seat-win-unwired', 'state-win.spec.ts', 'seat row prints',
    [['currentWinView(){let t=this._handNumbers();return{text:t&&!this._odds.busy()?t.best.value:"\\u2014"', 'currentWinView(){return{text:"\\u2014"']], "the seat row prints the suggested card's Win %"],
  // BGCLOSE (v1.294.0) RETIRED land-away-unrestored with its subject (v1.253.0, #354's review, finding 1: a landing the background
  // tap took away comes back from its index row): one press on the map closes the whole page; restoreLanding is gone.
  // v1.253.0 (U114 a): with the shelf retired, nothing reserves the bottom where no chrome falls under the grid.
  ['reader-reserve-shelf-floor', 'reader-fold.spec.ts', '1440x900',
    [['_readerReserve(e){let t=0', '_readerReserve(e){let t=12']], 'the reader runs to the fold'],
  // U104 (owner, 2026-11-06): a card with no video has nothing to dismiss.
  // U104 (v1.252.0): an asking card is fitted inside the pass that measures it, or a pane slide reads a wrapped line.
  ['film-suggest-which-lost', 'film-suggest.spec.ts', 'about that move at 390',
    [['We only show a video that teaches exactly this move. Paste its link', 'Paste its link']], 'the form says which video is shown'],
  ['film-none-full-size', 'film-suggest.spec.ts', 'about that move at 1440', [], 'a low strip',
    [['.ng-film-none{aspect-ratio:auto;', '.ng-film-none{']]],
  ['film-none-close-back', 'film-suggest.spec.ts', 'about that move at 1440',
    [['if(e.length){let m=document.createElement("button");m.type="button",m.setAttribute("data-film-close","1")', 'if(1){let m=document.createElement("button");m.type="button",m.setAttribute("data-film-close","1")']],
    'nothing to dismiss: no ✕'],
  // v1.254.0 (owner, 2026-11-10): the legend's key shows on the map alone (`_mapAlone`, read from the screen every frame). PR #513's L2
  // re-ran every legend row on the fixed build (v1.395.0 had pointed them at titles and claims that no longer existed) and retargeted it.
  ['key-shows-over-article', 'legend-search.spec.ts', 'a Principle',
    [['this._landEl,this._landFilmEl,this._reader?.articleEl,s]', 'this._landEl,this._landFilmEl,null,s]']],
    'an article on screen is a node revealed: the key stays away on a page'],
  ['key-never-away', 'legend-search.spec.ts', 'on a node.s page the key is away',
    [['n.toggleAttribute("data-away",!this._mapAlone())', 'n.toggleAttribute("data-away",!1)']], 'a node revealed: the key is away'],
  ['key-never-shown', 'legend-search.spec.ts', 'the legend shows at the bottom right.*1440, by mouse',
    [['n.toggleAttribute("data-away",!this._mapAlone())', 'n.toggleAttribute("data-away",!0)']], 'it shows on arrival, the key on the map alone'],
  // RETIRED by PR #513's L2: key-away-sticks ("the key comes back when the map is alone again"). Since UXLAB #35 the key is gone for
  // the visit past its 3 s, so free roam no longer brings it back, and inside its 3 s no journey leaves the map alone and returns.
  ['key-away-css-lost', 'legend-search.spec.ts', 'on a node.s page the key is away', [], 'a node revealed: the key is away',
    [['.ng-legendkey[data-away]{opacity:0!important;visibility:hidden;transition:opacity .3s ease,visibility 0s .3s!important}', '']]],
  // UXLAB #9/#35 (v1.395.0) and PR #513's M3: the KEY goes after its 3 s, for the visit (`data-gone`); the win bar kept WINBAR1's and
  // OFF1's rules until WINBAR3 retired it; the legend stands at the bottom right, above a share cue in that corner. WINBAR3 (v1.415.0)
  // rewrote the legend's writer without the bar, and the minifier renamed its locals (the alone l/o -> r, gone l -> a, the cue
  // a -> o): key-never-away, key-never-shown, key-gone-never-set, key-gone-cleared-in-roam, legend-right-lost and legend-cue-unread
  // retargeted on the v1.415.0 bundle, the same mutations.
  ['key-gone-never-set', 'legend-search.spec.ts', 'the legend shows at the bottom right.*1440, by mouse',
    [['n.toggleAttribute("data-gone",o)', 'n.toggleAttribute("data-gone",!1)']], 'past 3 s the key is hidden'],
  ['key-gone-css-lost', 'legend-search.spec.ts', 'the legend shows at the bottom right.*1440, by mouse', [], 'past 3 s the key is hidden',
    [['.ng-legendkey[data-gone]{opacity:0!important;visibility:hidden;transition:opacity .6s ease-in,visibility 0s .6s!important}', '']]],
  ['key-gone-cleared-in-roam', 'legend-search.spec.ts', 'the legend shows at the bottom right.*1440, by mouse',
    [['n.toggleAttribute("data-gone",o)', 'n.toggleAttribute("data-gone",o&&!this._roam)']], 'the map alone does not bring the key back'],
  ['legend-right-lost', 'legend-search.spec.ts', 'the legend shows at the bottom right.*1440, by mouse',
    [['this.H-r.top+12:30)+"px"', 'this.H-r.top+12:0)+"px"']], 'the legend stands 38px from the right, 30px from the bottom'],
  ['key-align-lost', 'legend-search.spec.ts', 'the legend shows at the bottom right.*1440, by mouse',
    [['class="ng-legendkey" style="display:flex;flex-direction:column;align-items:flex-end;', 'class="ng-legendkey" style="display:flex;flex-direction:column;']],
    'right-aligned'],
  ['legend-cue-unread', 'legend-search.spec.ts', 'a shared link, 1440x900',
    [['(r.height?this.H-r.top+12:30)', '(30)']], 'the legend stands 12px above the share cue, clear of it'],
  // WINBAR3 (v1.415.0, the owner, 2026-12-22: "Retire the bar entirely: with your rule it would never show a number anyway. The
  // Win % on each move card stays"): the bar, its away, its fade and its answer (`_winbarShown`) are gone, and so is every target
  // these rows mutated. RETIRED with their code: winbar-hidden-with-key, winbar-hidden-with-key-fold, winbar-hidden-with-key-sidebar
  // (PR #513's M3, the bar put away with the key); bar-never-away, bar-away-sticks, bar-away-css-lost (v1.254.0's step-aside);
  // winbar-under-shown, winbar-reserve-bar-back, winbar-away-everywhere, winbar-away-on-map-alone, winbar-paint-skips-away
  // (WINBAR1/2); winprac-practice-shown, -drawer-shown, -pill-shown, -article-shown, -look-shown, -roll-moved, -roll-never-under
  // (WINPRAC). Their claims went with the bar, each named in its spec's header; "there is no bar" is winbar-retired.spec.ts's, in
  // every state they covered, and the rows below put the bar back and take the Win % off the cards.
  // The bar's element back in the template (unstyled: a box with "Win" and "Lose" beside the key), red at the state's first read.
  ['winbar3-bar-back', 'winbar-retired.spec.ts', 'a roll, a number due.*\\(1440\\)',
    [['<div ref="{{ legendRef }}" class="ng-legendkey"', '<div class="ng-winbar" style="display:flex;gap:8px;"><span data-legend-win>Win</span><span>Lose</span></div><div ref="{{ legendRef }}" class="ng-legendkey"']],
    'a roll, a number due: there is no win bar'],
  // ...and in the state v1.415.0 had dropped from the spec without naming it (WINBAR-F, v1.416.1): the card and the moves put away.
  ['winbarf-bar-back-put-away', 'winbar-retired.spec.ts', 'its card and its moves put away.*\\(1440\\)',
    [['<div ref="{{ legendRef }}" class="ng-legendkey"', '<div class="ng-winbar" style="display:flex;gap:8px;"><span data-legend-win>Win</span><span>Lose</span></div><div ref="{{ legendRef }}" class="ng-legendkey"']],
    'a landing, its card and moves put away: there is no win bar'],
  // the two older tests the opening made red now and then (v1.422.0): what each of them would still catch
  ['film-close-unheard', 'land-layers.spec.ts', 'the article survives minimizing the question, videos and moves',
    [['f.stopPropagation(),this.setLayer("film",!1,"x")', 'f.stopPropagation()']], 'all three parts minimized'],
  ['defender-reel-from-the-attacker', 'defending-landing.spec.ts', 'each Knee Slice Pass half mounts its own clips',
    [['e.perspectives?e.perspectives[s]:null;return s==="defender"', 'e.perspectives?e.perspectives.attacker:null;return s==="defender"']], 'RvIIpXaPyJM'],
  // WINBAR-F (the independent reader of PR #576, finding 1): the retired Feedback control's saved "off" read again, in its two shapes:
  // the toast hidden while it is off (as the reader's `ng-reader-no-feedback` did until v1.253.0), and nothing said at all.
  ['winbarf-feedback-hidden', 'land-layers.spec.ts', 'for the retired controls strands nobody',
    [['a&&(a.style.opacity=+!!(e||t))}_evStepBelowControls', 'a&&(a.style.opacity=+!!(e||t),a.style.visibility=this.get("landFeedback",!0)?"":"hidden")}_evStepBelowControls']],
    "the move's toast is on screen"],
  ['winbarf-feedback-unsaid', 'land-layers.spec.ts', 'for the retired controls strands nobody',
    [['i!==this._execution&&!this._replay)return;this._replay||(this._evExecution=i||null)', 'i!==this._execution&&!this._replay||!this.get("landFeedback",!0))return;this._replay||(this._evExecution=i||null)']],
    "the move's toast is on screen"],
  // The Win % off every own move card (its slot dropped from the card's stats, as an Off study has it).
  ['winbar3-win-off-cards', 'winbar-retired.spec.ts', 'a roll, a number due.*\\(1440\\)',
    [['+(this._studyRoll?"":e("Win",t.value,"data-choice-win",t.stale))', '+""']],
    'a landing: every move card gets its Win %'],
  // THE HAND COMES SORTED (hand-sorted.spec.ts): laid down as dealt; sorted once more when its numbers change or come; a landing that waits
  // for ever, and one that waits for nothing.
  ['hand-laid-as-dealt', 'hand-sorted.spec.ts', 'every hand of a roll.*\\(computer\\)',
    [['a&&(e=a.order,r||(s=a.danger))', 'a&&0']], 'SORTED'],
  ['hand-sorts-itself-late', 'hand-sorted.spec.ts', 'the file comes after the hand.*\\(computer\\)',
    [['this._readHand(),this.paintChoiceValues(),this._afterFirstHand()', 'this._readHand(),this.paintChoiceValues(),this.sortChoiceValues(),this._afterFirstHand()']], 'STILL, a late file'],
  ['hand-sorts-itself-after-an-answer', 'hand-sorted.spec.ts', 'an answer changes the numbers',
    [['this._readHand(),this.paintChoiceValues(),this._afterFirstHand()', 'this._readHand(),this.paintChoiceValues(),this.sortChoiceValues(),this._afterFirstHand()']], 'ANSWER: no card moves'],
  ['hand-waits-for-ever', 'hand-sorted.spec.ts', 'the file comes after the hand.*\\(computer\\)',
    [['this.fx("hand_odds_late",{})}l()}', 'this.fx("hand_odds_late",{})}}']], 'the first hand comes'],
  ['escapes-keep-the-old-ruleset', 'ruleset-switch.spec.ts', 'caught in a finish at the switch',
    [['this._defendSub==null&&this._handFrame!==(', 'this._handFrame!==(']], 'the numbers follow the ruleset'],
  ['hand-never-waits', 'hand-sorted.spec.ts', 'the file comes after the hand.*\\(computer\\)',
    [['this._oddsGo||!this._oddsLoad||s())return!1', 'this._oddsGo||!this._oddsLoad||s()||1)return!1']], 'LATE: the landing waited for the file'],
  // THE BELT LESSONS COME IN A LATER FILE (v1.429.0, late-panels.spec.ts): landed and not drawn; drawn only once the mouse has left the
  // place it pressed (`_afterPress` is no such mutant: it waits for the search's list, which is hidden here); no word that they are coming; a failed load kept as the answer for good.
  ['late-lessons-not-drawn', 'late-panels.spec.ts', '1440x900 the belt lessons on a slow line',
    [['&&this._practiceCorridor()};this._panePress?(this._paneOwed||(this._paneOwed=[])).push(e):e()', '&&this._practiceCorridor()};0']], 'drawn the moment they land'],
  ['late-lessons-wait-for-the-pointer', 'late-panels.spec.ts', '1440x900 the belt lessons on a slow line',
    [['&&this._practiceCorridor()};this._panePress?(this._paneOwed||(this._paneOwed=[])).push(e):e()', '&&this._practiceCorridor()};this.drillListRef.current.addEventListener("pointerleave",e,{once:!0})']], 'drawn the moment they land'],
  ['late-lessons-without-a-word', 'late-panels.spec.ts', '390x631 the belt lessons on a slow line',
    [['t.corridor.append(s,t.support),e||', 't.corridor.append(t.support),e||']], 'the place says that they are coming'],
  ['late-lessons-failure-kept', 'late-panels.spec.ts', "390x631 the belt lessons' file does not come",
    [['this._corridorLoad=null,this._corridorTries=t+1', 'this._corridorTries=t+1']], 'Retry asks again, and they are drawn'],
  // The state's own Win % never there (`currentWinView`): the film's seat row prints "—".
  ['winbar3-view-unpublished', 'winbar-retired.spec.ts', 'a roll, a number due.*\\(1440\\)',
    [['currentWinView(){let t=this._handNumbers();return{text:t&&!this._odds.busy()?t.best.value:"\\u2014"', 'currentWinView(){return{text:"\\u2014"']],
    "a landing: the state's own Win % (the film's seat row's) is the suggested card's"],
  // The state's own Win % kept from the first hand that had one: stale after a move.
  ['winbar3-view-sticks', 'winbar-retired.spec.ts', 'a move to the next place.*\\(1440\\)',
    [['currentWinView(){let t=this._handNumbers();', 'currentWinView(){let t=this._wv||=this._handNumbers();']],
    "the next decision: the state's own Win % (the film's seat row's) is the suggested card's"],
  // OFF5 (opponent-off), replacing the two bar rows of its header: a study with a Win % for the state, and Normal's state without.
  ['winbar3-off-view-published', 'opponent-off.spec.ts', 'at 1440x900: Off: every move lands',
    [['currentWinView(){let t=this._handNumbers();return{text:t&&', 'currentWinView(){let t=this._handNumbers();return{text:this._studyRoll?"55%":t&&']],
    "the state's own Win % is blank"],
  ['winbar3-normal-view-unpublished', 'opponent-off.spec.ts', 'OFF5: Normal control: at the moment Off shows no Win %.*1440x900',
    [['currentWinView(){let t=this._handNumbers();return{text:t&&', 'currentWinView(){let t=this._handNumbers();return{text:t&&this._studyRoll&&']],
    'the state gets its Win %'],
  // esc-leaves-roll's R2, retargeted: `_bareMap` without the line that blanks the left roll's Win % (the bar's line until WINBAR3).
  ['winbar3-baremap-keeps-view', 'esc-leaves-roll.spec.ts', '1440x900 Esc at your turn, its Win % worked out',
    [['this.holdChallengeReward?.(),this._handOdds=null,this._combo=0', 'this.holdChallengeReward?.(),this._combo=0']],
    "no win bar, and the state's Win % blank"],
  // WINBAR3: map-sleeps' windows open on `restsFor` (asleep, no deadline of the map's own inside the window, the page's hand
  // settled) where they waited for the bar's fade (`barRests`); its header's M14, built alone from source on v1.390.0, is a row
  // here now: every attribute record counts (the filter on records that change nothing gone). Red at the test's FIRST premise, not
  // at its window (run on v1.415.0): the map it keeps awake never sleeps through the quiet second that premise waits for, on dev's
  // spec too since that wait opened the test (9 Dec). Its claim is that premise's words; MF, the window's own kill, is a reader row.
  ['map-sleeps-m14-every-record', 'map-sleeps.spec.ts', 'an article and its index on screen',
    [['this._mo=new MutationObserver(i=>{i.some(s)&&this.requestFrame("dom")})', 'this._mo=new MutationObserver(i=>{i.length&&this.requestFrame("dom")})']],
    "premise: the page's hand settles, the map asleep through a quiet second"],
  // map-sleeps' MK (built alone from source on v1.390.0), a row since WINBAR3 rewrote the legend's writer: the key's 3 s as the bare
  // subtraction, no `_within`, so no deadline wakes the sleeping map when they end.
  ['map-sleeps-mk-key-no-deadline', 'map-sleeps.spec.ts', "the legend's key goes 3 s after its first frame",
    [['let o=!this._within(this._legendAt,3);', 'let o=!(this.now-this._legendAt<3);']], 'the key is gone 3 s after its first frame, on a map asleep when they end'],
  // WINBAR-F (finding 2): a map that wakes itself for ever, slowly. By a deadline of its own 2 s on, asked for by every frame: no
  // window opens on it, red at the long window's opening. And by a plain timer every 4.5 s, which no deadline shows: red inside it.
  ['map-sleeps-self-waker-2s', 'map-sleeps.spec.ts', 'asleep at rest, and the sleeping map is the map',
    [['this.now<(this._cssT||0)&&this._live("css");', 'this.now<(this._cssT||0)&&this._live("css"),this._due(this.now+2);']],
    'with no wake of its own inside the next 5000 ms'],
  ['map-sleeps-self-waker-timer', 'map-sleeps.spec.ts', 'asleep at rest, and the sleeping map is the map',
    [['this._calm=0,this._zz=this.lastT,this.requestFrame("boot")', 'this._calm=0,this._zz=this.lastT,setInterval(()=>this.requestFrame("timer"),4500),this.requestFrame("boot")']],
    'a frame was drawn at rest'],
  // map-sleeps' M10 (no timer for any deadline), killed at `barRests` until WINBAR3 (the bar's fade was a deadline too); re-run
  // with that wait gone, at the label's own deadline.
  ['winbar3-m10-no-deadline-timer', 'map-sleeps.spec.ts', "due: the pointer's label goes half a second",
    [['this._zzTo=setTimeout(', 'this._zzTo=(()=>0)(']], 'the name goes'],
  // a dealt move's name that had to go waits half a second with no deadline of its own: nothing wakes the sleeping map to write it again
  ['map-sleeps-names-no-return', 'map-sleeps.spec.ts', 'due: a name that had to go comes back half a second later',
    [['for(let p of d.values())this._before(p+.5);', '']], 'the names are back'],
  // the hover's pulse and the roll's, held to the browser's own frames (`browserFrames`): one that skips frames, one that stops short,
  // one that begins 0.3 s late with the map awake (so in its right place from then on: only its first frame tells).
  ...[['hover', 'hoverpulse: a resting mouse sends a pulse'], ['roll', 'rollpulse: over a roll']].flatMap(([k, title]) => [
    ['map-sleeps-pulse-skips-' + k, 'map-sleeps.spec.ts', title, [['this._live("hoverpulse")', 'this._due(this.now+.05,"hoverpulse")']], 'its whole way, on every frame the browser drew'],
    ['map-sleeps-pulse-short-' + k, 'map-sleeps.spec.ts', title, [['%2.6<1.1?', '%2.6<.98?']], 'its whole way, on every frame the browser drew'],
    ['map-sleeps-pulse-late-' + k, 'map-sleeps.spec.ts', title, [['$=Q?N<0?1:-1:H>=0&&H%2.6<1.1?H%2.6/1.1:-1;if(this._lastHoverPulse={path:D,k:Q?null:$},Q||($>=0?this._live("hoverpulse")', '$=Q?N<0?1:-1:H%2.6>.3&&H%2.6<1.1?H%2.6/1.1:-1;if(this._lastHoverPulse={path:D,k:Q?null:$},Q||(H>=0&&H%2.6<1.1?this._live("hoverpulse")']], 'its whole way, on every frame the browser drew'],
  ]),
  // map-sleeps' J1: every 1 px move on the lit node a new rest, its pulses counted from there.
  ['map-sleeps-jitter-new-rest', 'map-sleeps.spec.ts', 'a 1 px jitter on the node is no new rest', 
    [['d.pt!=null&&(d.idx===h||d.star&&d.p===h)&&s(h)?d.pt:this.now', 'd.pt!=null&&this.now-d.pt<3&&(d.idx===h||d.star&&d.p===h)&&s(h)?d.pt:this.now']], 'a jitter is no new rest: no pulse starts after the third'],
  // the drawer's slide, there in one frame: opened, closed by its key, closed by a press on the map (`recordSlide`).
  ['map-sleeps-drawer-opens-at-once', 'map-sleeps.spec.ts', 'the drawer opened at rest', [['+(e-s)*(1-Math.exp(-t/.4))', '+(e-s)*(e?1:1-Math.exp(-t/.4))']], 'no frame of the slide jumps ({"n"'],
  ...[['key', 'the drawer opened at rest'], ['press', 'a press on the bare map beside the open drawer']].map(([k, title]) =>
    ['map-sleeps-drawer-shuts-at-once-' + k, 'map-sleeps.spec.ts', title, [['+(e-s)*(1-Math.exp(-t/.4))', '+(e-s)*(e?1-Math.exp(-t/.4):1)']], 'no frame of the slide back jumps ({"n"']),
  // map-sleeps' M11 (built alone from source on v1.388.0): a travel past its edge's tension no longer keeps the map awake.
  ['map-sleeps-m11-travel', 'map-sleeps.spec.ts', 'travel: a pulse sent from outside any frame', [['t>0&&this._live("travel");', '']], 'a pulse in flight on a sleeping map (frozen where it was drawn)'],
  // v1.254.0: the search icon beside the drawer button: its own press path (§6.1), hidden with the drawer open, one seam with "/".
  ['search-icon-capture', 'legend-search.spec.ts', 'search icon.*1440x900',
    [['querySelectorAll(".ng-logo,.ng-search,[data-map-you] button"))o.addEventListener', 'querySelectorAll(".ng-logo,[data-map-you] button"))o.addEventListener']], 'a press opens the drawer'],
  ['search-icon-over-drawer', 'legend-search.spec.ts', 'search icon.*390x631',
    [['querySelectorAll(".ng-logo,.ng-search,[data-map-you]")||[])r.style.visibility', 'querySelectorAll(".ng-logo,[data-map-you]")||[])r.style.visibility']], 'a press opens the drawer'],
  ['search-no-focus', 'legend-search.spec.ts', 'search icon.*390x631',
    [['this.explorerSearchRef.current?.focus(),this.fx("search_open"', 'this.fx("search_open"']], 'a press opens the drawer'],
  ['slash-own-path', 'legend-search.spec.ts', 'search icon.*1440x900',
    [['this.openSearchPane("key")', '(this.openPane("explore"),this.explorerSearchRef.current.focus())']], 'takes the same seam'],
  ['search-phone-seat-lost', 'legend-search.spec.ts', 'search icon.*390x631', [], "in the drawer button's column",
    [['.ng-search{top:62px!important;left:10px!important}', '']]],
  // v1.254.1: the search modal is retired; its journeys' claims run on the drawer's search, by real input.
  ['drawer-search-doubles', 'seat-word-and-search.spec.ts', "drawer.s search names each site once",
    [['if(!a.rep||!this.rsAllows(a))continue;let o=this._rankKey(a)', 'if(!this.rsAllows(a))continue;let o=this._rankKey(a)']], 'every row names a different site'],
  ['alias-readers-dropped', 'alias-search.spec.ts', "delayed aliases refresh the drawer",
    [['for(let s of t)this._afterPress(s)', 'for(let s of t);']], 'a family alias finds its site'],
  ['alias-retry-dead', 'alias-search.spec.ts', 'explicit Retry recovers',
    [['{this._aliasesFailed=!1,t()}', '{t()}']], 'Kosoto Gari'],
  // v1.440.2: a list somebody is looking at stands still
  ['list-curriculum-under-a-press', 'list-stands-still.spec.ts', 'the curriculum comes: the row opens',
    [['this._afterPress(()=>{this.deckShown&&this._renderPaneBody()},!0),this._refreshChallengeEvidence()', 'this.deckShown&&this._renderPaneBody(),this._refreshChallengeEvidence()']], 'the press still opens its row'],
  ['list-failure-under-a-press', 'list-stands-still.spec.ts', 'the Systems do not come: the row opens',
    [['this._systemsError=!0,this._afterPress(()=>{this.deckShown&&this._viewMode==="explore"&&this._renderPaneBody()},!0)', 'this._systemsError=!0,this.deckShown&&this._viewMode==="explore"&&this._renderPaneBody()']], 'the press still opens its row'],
  ['list-failure-waits-for-the-mouse', 'list-stands-still.spec.ts', '1440: neither comes',
    [['s&&!e&&!this._paneHoverTouch&&s.matches(":hover")', 's&&!this._paneHoverTouch&&s.matches(":hover")']], 'that some are missing'],
  ['list-line-over-the-rows-names', 'list-stands-still.spec.ts', '390: the other names land',
    [['if(d.length){let k=document.createElement("span"),S=this._aliasesFailed||this._systemsError;', 'if(!1){let k=document.createElement("span"),S=this._aliasesFailed||this._systemsError;']], 'every row stands where it stood'],
  ['list-line-over-the-rows-systems', 'list-stands-still.spec.ts', '1440: the Systems land',
    [['if(d.length){let k=document.createElement("span"),S=this._aliasesFailed||this._systemsError;', 'if(!1){let k=document.createElement("span"),S=this._aliasesFailed||this._systemsError;']], 'every row stands where it stood'],
  ['list-heading-grows', 'list-stands-still.spec.ts', '390: neither comes',
    [['margin:-9px 0 -9px auto;font-size:12px', 'margin:0 0 0 auto;font-size:12px']], 'the failure moves no row'],
  ['list-heading-takes-two-lines', 'list-stands-still.spec.ts', '320: neither comes',
    [['"Some missing "', '"Some results missing "'], ['font-size:12px;white-space:nowrap;color:#9aa6bd', 'font-size:12px;color:#9aa6bd']], 'the failure moves no row'],
  ['list-heading-in-the-way-of-the-keys', 'list-stands-still.spec.ts', '1440: files are on their way: the keys',
    [['.setAttribute("data-search-late","")', '.setAttribute("data-search-more","")']], '↓ from the box goes to the first row'],
  ['list-retry-names-only', 'list-stands-still.spec.ts', '390: neither comes',
    [['this._aliasesFailed=!1,this._systemsError&&this._ensureSystems(!0),a()', 'this._aliasesFailed=!1,a()']], 'one press brings both'],
  // v1.255.1: the dossier is retired; its close's one live line (the landing card's suppression lifted unless the tray holds it)
  // moved into _tapBackground. NOT KILLED, recorded (both rows): EQUIVALENT, as expected: only _suppressTray and the fresh-card
  // rule suppress the card, both while _traySup is true, when this line does not run. Kept as the record, not as coverage.
  // v1.255.2: the Google button writes the sign-in intent its SIGNED_IN counts (tests/save_echo.test.mjs pins the counting rule).
  ['google-intent-unwritten', 'signin-intent.spec.ts', 'Continue with Google writes the sign-in intent',
    [['this._signinIntent("google",t),this.track("neural_signin_started"', 'this.track("neural_signin_started"']], 'the Google button writes the intent'],
  // #360's review (E1, E5): Log in writes its intent too, and an attempt that fails in place removes it, either way.
  ['email-intent-unwritten', 'signin-intent.spec.ts', 'Log in with an email writes the sign-in intent',
    [['this._signinIntent("email",t),this.track("neural_signin_started"', 'this.track("neural_signin_started"']], 'Log in writes the intent'],
  ['email-failure-keeps-intent', 'signin-intent.spec.ts', 'fails in place leaves no intent',
    [['catch(p){this._signinAbandoned(),a(p&&p.message||"Sign-in failed', 'catch(p){a(p&&p.message||"Sign-in failed']], 'a failed attempt leaves no intent (email)'],
  ['google-failure-keeps-intent', 'signin-intent.spec.ts', 'fails in place leaves no intent',
    [['catch(f){this._signinAbandoned(),a(f&&f.message||"Google sign-in failed.', 'catch(f){a(f&&f.message||"Google sign-in failed.']], 'a failed attempt leaves no intent (Google)'],
  // WINBAR1 (owner, 2026-11-11: "the win-lose bar shouldn't show for such screens"): the reserve no longer counts the bar; its one
  // surviving row (the bar's 41px back as a floor) is retargeted to the renamed article-edge.spec.ts (winbar-fold.spec.ts until
  // WINBAR3, which retired the bar and its other rows: see the WINBAR3 note above).
  ['winbar-reserve-floor', 'article-edge.spec.ts', '390x631',
    [['_readerReserve(t){let e=0;', '_readerReserve(t){let e=41;']], "the column's bottom is the viewport's bottom"],
  // OFF1's FOLD at 390x631 (opponent-off "Off: every move lands"), read by a retrying poll since PR #532 (15 Dec 2026): the move %
  // under the fold must still fail it (the claim), and a move % that never lays out must fail the poll rather than pass it.
  ['off-fold-odds-below', 'opponent-off.spec.ts', 'at 390x631: Off: every move lands',
    [["t.immediate,'class=\"ngodds\"',t.immediateStale", "t.immediate,'class=\"ngodds\" style=\"position:relative;top:700px\"',t.immediateStale"]],
    'the move % is on screen at 390x631'],
  ['off-fold-odds-unlaid', 'opponent-off.spec.ts', 'at 390x631: Off: every move lands',
    [["t.immediate,'class=\"ngodds\"',t.immediateStale", "t.immediate,'class=\"ngodds\" style=\"display:none\"',t.immediateStale"]],
    'the move % has a box'],
  // PR #532 (16 Dec 2026, study-story:26's CI red): `_practiceAppend` no longer paints a session not drawn yet (its opener draws
  // it right after); the guard taken out (dev's code before: the paint into a page not there, which threw) must fail the pin.
  ['practice-append-undrawn', 'gameplan-learning-loop.spec.ts', 'a deck shown and left, then owed',
    [["this._practiceRows(t),t.goal&&this._paintGameplanProgress(t)", "this._practiceRows(t),this._paintGameplanProgress(t)"]],
    'Master the game draws its page'],
  // PR #532's re-check, L3 (16 Dec 2026): the wrong fix for the same fault, a session engaged and not drawn yet returning before
  // the append, still draws a page and its corridor; the pin must fail at the plan it lacks.
  ['practice-append-undrawn-bare', 'gameplan-learning-loop.spec.ts', 'a deck shown and left, then owed',
    [["a=this._deckState?.[r]?.revealed||this.practiceToday().done!==t.started,o=(n?n.due", "a=this._deckState?.[r]?.revealed||this.practiceToday().done!==t.started;if(a&&!t.goal)return;let o=(n?n.due"]],
    'the session holds the plan'],
  // SIDE2 (v1.409.0, 17 Dec 2026; the owner: "settings make no sense, it should go straight to settings"): the badge's menu is gone,
  // the cog opens Settings on General, the badge on Account, the card says what you know, a last line holds Feedback · Terms ·
  // Privacy · GitHub. One row per new claim (the brief's six, two of them in halves) and two for what the prototype left out.
  // foot-signout-order is not here: Settings' presentation is the deferred ES module app/settings-ui.js, which this runner's
  // Script check refuses; its unit (tests/settings_presentation.test.mjs, BJJ_SETTINGS_UI_SOURCE) and a one-off e2e run kill it.
  ['foot-tabs', 'sidebar-foot.spec.ts', 'the checklist, guest, 1440x900 by mouse',
    [['openYou:t=>this._footPress(t,"account"),openCog:t=>this._footPress(t)', 'openYou:t=>this._footPress(t),openCog:t=>this._footPress(t,"account")']],
    'the cog opened General'],
  ['foot-tabs-badge', 'sidebar-foot.spec.ts', 'the checklist, guest, 1440x900 by mouse',
    [['openYou:t=>this._footPress(t,"account")', 'openYou:t=>this._footPress(t)']], 'the badge opened Account'],
  // the card reads N alone; Account's "of M" walks every seat of the ruleset, and only Account may ask for it
  ['foot-total', 'sidebar-foot.spec.ts', 'the card counts what you know without the corpus total',
    [['s=this._movesKnown(),i=!!this._progressStorageError', 's=this._movesKnownLine()?.known,i=!!this._progressStorageError']], 'no corpus walk'],
  // gh-at-boot (`updateAccountUI` asking for the star count at boot) is RETIRED (round 1 on PR #554): `_refreshGhChip` now waits
  // for the person's first press, so a call at boot asks nothing and the mutant changes nothing. first-press and
  // first-press-ask below take the rule.
  // the star count waits for the person's first press on the page (`_refreshGhChip`'s gate, `_firstPress`; round 1 on PR #554)
  ['first-press', 'footer-feedback.spec.ts', 'the star count waits for the first press',
    [['if(this._pressed){this._ghTried=!0;try{fetch(', 'if(!0){this._ghTried=!0;try{fetch(']], '/Positions: no request before a press'],
  ['first-press-ask', 'footer-feedback.spec.ts', 'the star count waits for the first press',
    [['(this._pressed=!0,this.deckShown&&this._refreshGhChip())', '(this._pressed=!0)']], '/Positions: the first press, the sidebar up, asks once'],
  // WHAT A PRESS IS (round 2 on PR #554): an activation, a trusted click under the map's own tap travel (`_firstPress`). gh-at-boot,
  // retired above, is equivalent at boot only: first-press-shut is the same drop of the sidebar's condition at a later press.
  ['first-press-shut', 'footer-feedback.spec.ts', 'what a press is, 1440x900 by mouse',
    [['(this._pressed=!0,this.deckShown&&this._refreshGhChip())', '(this._pressed=!0,this._refreshGhChip())']], '/: a tap on the map, the sidebar shut, asks nothing'],
  ['press-trusted', 'footer-feedback.spec.ts', 'what a press is, 390x631 by touch',
    [['if(this._pressed||!t.isTrusted)return;let e=this._pressAt;', 'if(this._pressed)return;let e=this._pressAt;']], "a script's click: no request"],
  ['press-click', 'footer-feedback.spec.ts', 'what a press is, 390x631 by touch',
    [['this._on(window,"click",a=>this._firstPress(a),!0),', '']], 'a tap on a control, the sidebar up: asks once'],
  ['press-drag', 'footer-feedback.spec.ts', 'what a press is, 1440x900 by mouse',
    [['!(t.detail&&e&&Math.abs(t.clientX-e[0])+Math.abs(t.clientY-e[1])>=5)&&', '!0&&']], 'a drag of the map: no request'],
  // focus goes back to the opener after a KEY press only (`_modalBack`, set when the click's detail is 0): kept after a tap too,
  // then never handed back
  ['foot-focus', 'sidebar.spec.ts', 'a finger on the badge opens Settings on Account',
    [['_footPress(t,e){this._modalBack=t.detail?null:t.currentTarget,', '_footPress(t,e){this._modalBack=t.currentTarget,']],
    "a tap's Settings hands no focus back to the badge"],
  // a page opened inside the app is a page view (v1.430.16): `_writeUrl`'s rule, and `_trackExplore`'s mark for a place
  ['page-view-article-unsaid', 'page-views.spec.ts', 'a system opened from the drawer',
    [['(this._chosen||!e.ngNode)&&window', 'this._chosen&&window']],
    'a system: one page view'],
  ['page-view-place-unsaid', 'page-views.spec.ts', 'a node pressed on the map',
    [['(this._chosen||!e.ngNode)&&window', '!e.ngNode&&window']],
    'a node on the map: one page view'],
  ['page-view-before-the-address', 'page-views.spec.ts', 'an article opened from the search',
    [['return e&&history[s?"replaceState":"pushState"]({...history.state,...o?{}:{ngMap:void 0},...e},"",t),e&&!s&&!a&&!e.ngMap&&(this._chosen||!e.ngNode)&&window.posthog?.__loaded&&this.track("$pageview"),!0}', 'return e&&!s&&!a&&!e.ngMap&&(this._chosen||!e.ngNode)&&window.posthog?.__loaded&&this.track("$pageview"),e&&history[s?"replaceState":"pushState"]({...history.state,...o?{}:{ngMap:void 0},...e},"",t),!0}']],
    'a search result: one page view'],
  ['page-view-said-twice', 'page-views.spec.ts', 'a link in the text',
    [['this._chosen=!0,queueMicrotask(', 'this.track("$pageview"),this._chosen=!0,queueMicrotask(']],
    'a link in the text: one page view'],
  ['page-view-first-page-too', 'page-views.spec.ts', 'the first page is the library',
    [['e&&!s&&!a&&!e.ngMap&&(this._chosen||!e.ngNode)&&window', '!s&&!e?.ngMap&&(this._chosen||!e?.ngNode)&&window']],
    'none of ours for the first page'],
  // two guards keep a roll's moves silent (they replace, and nobody marked them): this takes both
  ['page-view-of-a-roll', 'page-views.spec.ts', 'a roll of three moves',
    [['!s&&!a&&!e.ngMap&&(this._chosen||!e.ngNode)&&window', '!a&&!e.ngMap&&window']],
    'the addresses of the roll are no page views'],
  ['page-view-of-a-roll-begun', 'page-views.spec.ts', 'a roll begun at another place',
    [['(this._chosen||!e.ngNode)&&window', 'window']],
    'a roll begun is no page view'],
  // a failure on a visitor's device is told (v1.431.0): the entry's listeners and the start's own catch, then errors.js, which judges
  ['error-unheard', 'errors.spec.ts', 'a failure in the app.s own file',
    [['window.addEventListener("error",bn);', ';']], 'a failure in our file is one event'],
  ['error-promise-unheard', 'errors.spec.ts', 'a failure in the app.s own file',
    [['window.addEventListener("unhandledrejection",bn);', ';']], 'a refused promise is told as well'],
  ['error-start-unheard', 'errors.spec.ts', 'a start that breaks',
    [['{bn({error:n}),c.host.mountFailed(t)}', '{c.host.mountFailed(t)}']], 'a start that broke is one event'],
  ['error-message-told', 'errors.spec.ts', 'a failure in the app.s own file',
    [['{kind:e.name,', '{kind:e.message,']], 'its kind, its place, and what every event carries', null, 'errors.js'],
  ['error-told-each-time', 'errors.spec.ts', 'a failure in the app.s own file',
    [['t.has(r)||', '']], 'the same failure again is not told again', null, 'errors.js'],
  ['error-somebody-elses', 'errors.spec.ts', 'a failure in somebody else.s file',
    [['!n.test(r)||', '']], 'somebody else\'s failure', null, 'errors.js'],
  ['error-remote-control', 'errors.spec.ts', 'a browser under remote control',
    [['navigator.webdriver||', '']], 'a browser under remote control', null, 'errors.js'],
  ['error-any-address', 'errors.spec.ts', 'another address',
    [['/[/.]bjjgraph\\.(org|pages\\.dev)\\/static\\/neural\\/app\\//', '/\\/static\\/neural\\/app\\//']], 'a copy of the site elsewhere', null, 'errors.js'],
  // the ruleset switched in Settings with a hand on the table (v1.425.4)
  ['switch-keeps-the-hand', 'ruleset-switch.spec.ts', 'gi to no-gi at Mount',
    [['e&&(this._giMoved=!0,this._dealAgain())}_ownHand', 'e&&(this._giMoved=!0)}_ownHand']], 'the choke is off the table'],
  ['switch-ends-at-the-press', 'ruleset-switch.spec.ts', 'a guard no-gi does not have',
    [['e&&(this._giMoved=!0,this._dealAgain())}_ownHand', 'e&&(this._giMoved=!0,this._dealAgain(),this._seatGone())}_ownHand']], 'the press alone leaves the cards'],
  ['switch-gone-seat-stays', 'ruleset-switch.spec.ts', 'a guard no-gi does not have',
    [[',this._seatGone()}closeModalIfOpen', '}closeModalIfOpen']], 'one new roll'],
  ['switch-writes-a-lost-test', 'ruleset-switch.spec.ts', 'a belt test on such a guard',
    [['this.startRoll(void 0,!0),this.paused&&', 'this.endRound("lose",""),this.startRoll(void 0,!0),this.paused&&']], 'the same as New roll'],
  ['switch-takes-the-page', 'ruleset-switch.spec.ts', 'a page being read that needs the gi',
    [['this._staged===this.currentPos&&!this._played&&this.paused||this._leaveGoneSeat()', 'this._leaveGoneSeat()']], 'no new roll'],
  ['switch-clock-stands', 'ruleset-switch.spec.ts', 'a desktop reading had stopped the roll',
    [['this.paused&&(this.deckShown?this._paneAutoPaused=!0:this.setPaused(!1)),this._sayNotHere', 'this._sayNotHere']], 'the new roll deals a hand'],
  ['switch-ends-the-practice', 'ruleset-switch.spec.ts', 'a practice open in the drawer',
    [['this.startRoll(void 0,!0),this.paused&&', 'this.startRoll(),this.paused&&']], 'the practice is still open'],
  ['switch-ends-the-quiz', 'ruleset-switch.spec.ts', "a unit's quiz open in the drawer",
    [['this._studyShown();o||this._cancelCheckpoint()', 'this._studyShown();this._cancelCheckpoint()']], 'the quiz is where it was'],
  ['switch-asks-again', 'ruleset-switch.spec.ts', 'a page kept at such a guard, then played',
    [['this._giMoved&&(this._giMoved=!1,', 'this._giMoved&&(0,']], 'no new roll'],
  ['switch-film-hand-pressed', 'ruleset-switch.spec.ts', 'a film over the hand',
    [['this._traySup?"none":"auto"', '"auto"']], 'nor after the switch'],
  ['foot-focus-key', 'sidebar.spec.ts', 'keyboard: Tab walks the foot, every control once',
    [['this._modalBack?.focus({preventScroll:!0}),this._modalBack=null,this._seatGone()}closeModalIfOpen', 'this._modalBack=null,this._seatGone()}closeModalIfOpen']],
    'focus is back on the cog'],
  // the foot grew 24 px under the card for the last line (`--ng-you-pb` 12 -> 48: 36 in the design, and 12 of air above the line by the orchestrator's ruling); the map's player must follow it, not keep 12
  ['foot-pb', 'belt-avatar.spec.ts', 'the player opens the sidebar: on the foot avatar', [], 'on the very spot of the foot',
    [['bottom:calc(var(--ng-you-pb) - 8px);width:var(--ng-you-row)', 'bottom:calc(12px - 8px);width:var(--ng-you-row)']]],
  // ruling 5: a seat whose hand cannot be dealt is unknown, never 0 (both guards, the card's count and Account's total)
  ['foot-false-zero', 'sidebar-foot.spec.ts', 'a known seat whose hand fails to deal',
    [['if(!o)return null;for(let a of o)n.has(a)&&s++', 'if(!o)continue;for(let a of o)n.has(a)&&s++'], ['if(!n)return null;e[this._giMode]=i}', 'e[this._giMode]=i}']],
    'no moves row'],
  // ruling 5: a gi / no-gi flip in Settings with the drawer open repaints the card at once (`setGiMode` -> `_paintKnown`)
  ['foot-gi-repaint', 'sidebar-foot.spec.ts', 'the flip, made in Settings over the open drawer',
    [['this._refreshHistoryRows(),this._paintKnown();let s=this.explorerListRef', 'this._refreshHistoryRows();let s=this.explorerListRef']],
    "the card counts no-gi"],
  // CONTACT ON THE LAST LINE (v1.420.0): the word is there; the word GitHub back before the star leaves 3.5 px between two targets at 390
  // once a count stands there; and 6 px either side at 360 makes them meet
  ['last-contact', 'sidebar-foot.spec.ts', 'the checklist, guest, 390x631 by touch',
    [['<button type="button" data-last="contact">Contact</button>', '']], 'data-last="contact"'],
  ['last-word-github', 'sidebar-foot.spec.ts', "the last line's targets, 390x631.*guest",
    [['<span data-gh-label="1">', 'GitHub <span data-gh-label="1">']], 'all nine points of its target are its own'],
  ['last-side-360', 'sidebar-foot.spec.ts', "the last line's targets, 360x640.*guest", [], 'all nine points of its target are its own',
    [['.ng-last>:after{inset:0 -3px -12px}', '.ng-last>:after{inset:0 -6px -12px}']]],
  // the orchestrator's ruling on the last line's air: the line flush under the row again (the design's first cut), so it takes the
  // guest's Log in / Save's bottom 7.5 px; red at whichever target loses those points first (the line's words or the link)
  // (v1.418.0: a guest's link has the last line under it only with Master the game open, so the claim is read there)
  ['foot-air', 'guest-foot.spec.ts', '5\\. Master the game open: Log in, then Save.*1280x800 mouse', [],
    'all nine points of its 44 px target',
    [['max-width:260px;top:calc(100% + 12px);height:24', 'max-width:260px;top:100%;height:24']]],
  // the map's player steps aside for a surface that is arriving (its entry starts at opacity 0): read as absent again, the dock's
  // frame, which reads the bar at its entry's first frame, finds the corner free. (Its first row ran "the page closed (631)" and
  // SURVIVED: that test pumps 1.5 s of frames after the shut and a later one reads the bar opaque; see the test's header.)
  ['crowd-arrive', 'history-replay.spec.ts', "the player steps aside in the dock's own frame",
    [['l.display!=="none"&&(l.opacity!=="0"||h())', 'l.display!=="none"&&(l.opacity!=="0")']],
    "in the dock's own frame: the player stepped aside"],
  // ...and decides in the dock's own frame. crowd-dock (the dock's frame no longer asks: '(this._dockLandCard(h),this._paintMapYou())})}
  // _clearReplayBar' -> '(this._dockLandCard(h))})}_clearReplayBar') is no row here since the PR's e2e-full fixes: the reader's
  // layout pass asks too (crowd-reader, below), so either removed ALONE leaves this test green (each run by hand, 17 Dec 2026), and
  // the two TOGETHER turn it red at "in the dock's own frame: the player stepped aside" (by hand: the runner serves no mutated
  // reader.js). Two guards for one claim, pinned as a pair; crowd-reader alone is killed by card-section at 1024x768.
  // the independent reader of PR #554: Settings drawn again on every account report (a tab's return, a token refresh), which took a
  // goal half typed and its focus
  ['foot-who', 'sidebar-foot.spec.ts', 'the same account reported again leaves Settings as it is',
    [['i!==this._acctWho&&(this._acctWho=i,this.renderSettings())', '(this._acctWho=i,this.renderSettings())']],
    'the account reported again: the field is the same'],
  // ...and the card's "Not saving on this device" waiting for the next badge paint after a write the device refused
  ['foot-err-now', 'sidebar-foot.spec.ts', 'a write that fails says so on the card at once',
    [['return t!==!!this._progressStorageError&&this._paintBadge(),e}', 'return e}']],
    'the write refused: the card says so at once'],
  // the PR's e2e-full (the foot 36 px up): the crowd check blind to the card's arrows, which hang outside their nav's box
  // (RECORDED NON-KILL since v1.435.0: a question taken up is brought up clear of the foot at 1024x768, so no control of the foot comes near its arrows)
  ['crowd-arrows', 'card-section.spec.ts', 'its arrows tight in their lanes .1024x768.',
    [['...this._landSurfaces(),...this._landNavEl?.children||[],this._replayEl', '...this._landSurfaces(),this._replayEl']],
    "every point of Previous's target is Previous's"],
  // ...and the list not making room above a row whose menu fits neither above nor below clear of the hand (390x631)
  ['list-room', 'lists-menu.spec.ts', 'a row too high for its menu above it',
    [['a.scrollTop>=p&&n.bottom+p<=b.bottom&&(a.scrollTop-=p,n=e.getBoundingClientRect())', '!1']],
    'the menu covers no card of the hand'],
  // crowd-reader (the reader's pass not asking the player) is applied BY HAND: reader.js is its own artifact, which this runner
  // does not serve mutated; card-section 1024x768 red at "every point of Previous's target is Previous's" (the archive's v1.409.0)
  // index-crowd (the reading index reads a `data-crowd` control by its visibility alone, 0.2 s late) is BY HAND too, for the same
  // reason: reader-index-band red at "the pass its toggle asks for runs the band on". It leaves reading-media-placement's 390
  // case, where CI found it, green on the merged tree (5 of 5), so that case is not its pin.
  // FAULTS (v1.416.2), one row per claim of card-faults.spec.ts. F4 has none: its rule never played, so putting it back changes
  // nothing on screen, and the spec is green with it and without it (run on v1.415.0's own bundle).
  ['fault-miss-walks', 'card-faults.spec.ts', 'F1, 1440x900, mouse a wrong answer .*presses',
    [['s===!1?this._sessionSay(t):this._sessionAdvance=setTimeout(', 'this._sessionAdvance=setTimeout(']],
    'two seconds on, the card and its marks are still in front of the player'],
  ['fault-right-held', 'card-faults.spec.ts', 'F1, 1440x900, mouse a right answer',
    [['s===!1?this._sessionSay(t):this._sessionAdvance=setTimeout(', '!0?this._sessionSay(t):this._sessionAdvance=setTimeout(']], 'one walk of 520 ms armed'],
  ['fault-miss-graded-at-the-press', 'card-faults.spec.ts', 'F1, 1440x900, mouse a wrong answer .*presses',
    [['if(this._gradeKnowledge(s,e,!1,"mc",p,b,a.surface).status!=="applied")return;', 'this._late=()=>this._gradeKnowledge(s,e,!1,"mc",p,b,a.surface);'],
      ['_walkOn(t){let e=this._session,', '_walkOn(t){this._late&&this._late(),this._late=null;let e=this._session,']], 'the grade written, at the answer'],
  ['fault-miss-graded-twice', 'card-faults.spec.ts', 'F1, 1440x900, mouse a wrong answer .*presses',
    [['if(this._gradeKnowledge(s,e,!1,"mc",p,b,a.surface).status!=="applied")return;', 'if(this._late=()=>this._gradeKnowledge(s,e,!1,"mc",p,b+"again",a.surface),this._gradeKnowledge(s,e,!1,"mc",p,b,a.surface).status!=="applied")return;'],
      ['_walkOn(t){let e=this._session,', '_walkOn(t){this._late&&this._late(),this._late=null;let e=this._session,']], "and writes nothing: one grade, the answer's"],
  // the way on worked out at the press (fix round 1). The fault itself, put back: a step back forgets the missed card, and a finished
  // deck's last card has no way on of its own
  ['fault-way-on-lost-after-a-step-back', 'card-faults.spec.ts', 'F1, looking back, 1440x900, mouse a review ends on a miss, then ‹: › still leads to its end card',
    [['=()=>g(-1),', '=()=>{this._session&&(this._session.missed=null),g(-1)},'], [':r||t))return!1;', ':r))return!1;']], '› goes on to the end card'],
  ['fault-review-goes-round', 'card-faults.spec.ts', "a review's finished technique missed in mid-deck",
    [[':r||t))return!1;', ':r))return!1;']], 'and from the last card on to what is unfinished, never round'],
  ['fault-last-place-has-no-way-back', 'card-faults.spec.ts', "F1, looking back, 1440x900, mouse one early card passed, .*through ‹ and ›",
    [['e.querySelector(".mn").disabled=t.idx>=t.keys.length-1&&s[0]>=s[1]-1&&this._walkTo(t,t.keys[t.idx])<0&&!this._czOwed(t)', 'e.querySelector(".mn").disabled=t.idx>=t.keys.length-1&&s[0]>=s[1]-1']],
    '› is on while a place is unfinished'],
  ['fault-press-forgets-the-walk', 'card-faults.spec.ts', 'a miss that finishes a place, the next one finished already',
    [['e>0&&this._walkOn()||', '']], 'past the finished place, to the next unfinished'],
  ['fault-missed-card-forgotten', 'card-faults.spec.ts', "a review's finished technique missed in mid-deck",
    [['r&&r===this.cardKey(i.card())', '!1']], '› on it goes on to the next technique'],
  ['fault-way-on-never-spent', 'card-faults.spec.ts', "a review's finished technique missed in mid-deck",
    [['return r&&(e.missed[s]=0),e.moved=!0', 'return e.moved=!0']], 'the way on was taken: › steps to the next card'],
  ['fault-walk-crosses-sessions', 'card-faults.spec.ts', 'a miss held in one review leads nowhere in the next',
    [['r=e&&e.missed&&e.missed[s]', 'r=this._ms&&this._ms[s]'], ['(t.missed=t.missed||{})[i]=', '(this._ms=t.missed=this._ms||{})[i]=']],
    '› steps to the next card of the same technique'],
  ['fault-review-miss-redrawn', 'card-faults.spec.ts', 'F1, looking back, 1440x900, mouse a review ends on a miss, then nothing else: › still leads to its end card',
    [[':s!==!1&&this._listAgain();return}', ':this._listAgain();return}']], 'the miss stays, its answer shown'],
  // (dev's own order for a right answer: drawn once. A second end card, and the event sent for each)
  ['fault-end-card-twice', 'card-faults.spec.ts', 'F1, looking back, 1440x900, mouse a review ends on a miss, then nothing else: › still leads to its end card',
    [['this._walkTo(e,s)<0)this._listAgain();else', 'this._walkTo(e,s)<0)this._listAgain(),this.drillListRef.current.appendChild(this._sessionDoneCard(e));else']], '› goes on to the end card'],
  ['fault-end-event-twice', 'card-faults.spec.ts', 'F1, looking back, 1440x900, mouse a review ends on a miss, then nothing else: › still leads to its end card',
    [['this._walkTo(e,s)<0)this._listAgain();else', 'this._walkTo(e,s)<0)this._listAgain(),e.completionReported=!1,this.renderSession();else']], '› goes on to the end card'],
  ['fault-reduced-card-travels', 'card-faults.spec.ts', "F2 and F3, reduced motion a recall card's answer", [], 'nothing travels or scales',
    [['@keyframes ngCardIn{0%{opacity:0}}', '']]],
  ['fault-reduced-right-travels', 'card-faults.spec.ts', 'F2 and F3, reduced motion the right answer', [], 'nothing travels or scales',
    [['@keyframes ngRightIn{}', '']]],
  ['fault-right-blinks', 'card-faults.spec.ts', 'F2 and F3, motion as it is the right answer',
    [['ngRightIn .3s ease', 'ngCardIn .3s ease']], 'never less than whole while its emphasis plays'],
  ['fault-no-hold', 'card-faults.spec.ts', 'F6, 1440x900, mouse two quick presses on "Try again"',
    [['return!this._held(t?.dock?.lastChild,e)', 'return!0']], 'the same card, covered again, not graded'],
  // (one listener asks for every control of the bar since fix round 1, so the cloze's › no longer needs a hand mutant in gameplan.js)
  ['fault-clicks-act-in-the-hold', 'card-faults.spec.ts', 'F6, 1440x900, mouse › 140 ms after Show',
    [['this._barTakes(t,n)||n.stopPropagation()', '0']], '› in the hold wrote nothing'],
  ['fault-grades-act-in-the-hold', 'card-faults.spec.ts', "F6, 1440x900, mouse two quick presses on a recall card's Show .its right",
    [['this._barTakes(t,n)||n.stopPropagation()', '0']], 'the second press on Show wrote nothing'],
  ['fault-arrow-acts-in-the-hold', 'card-faults.spec.ts', 'F6, 1440x900, mouse the keys keep the same hold',
    [['!this._session.list&&this._barTakes(this._session,a)&&this._masterStep(', '!this._session.list&&this._masterStep(']],
    '→ and ⏎ inside the hold wrote nothing'],
  ['fault-hold-reads-the-clock', 'card-faults.spec.ts', 'F6, the page busy, 1440x900, mouse Show, then a second pointer press 131 ms on',
    [['||!!(s&&i)&&Math.abs(s-i)<400', '']], 'the second press, made in the hold, wrote nothing'],
  ['fault-key-hold-reads-the-clock', 'card-faults.spec.ts', 'F6, the page busy, 1440x900, mouse Show, then a second key press 131 ms on',
    [['||!!(s&&i)&&Math.abs(s-i)<400', '']], 'the second press, made in the hold, wrote nothing'],
  ['fault-hold-clock-ahead', 'card-faults.spec.ts', 'F6, the page busy, 1440x900, mouse a bar drawn by an event whose clock',
    [['Math.abs(s-i)<400', 's-i<400']], 'a press after the hold acts, whatever clock drew the bar'],
  ['fault-hold-too-long', 'card-faults.spec.ts', "F6, 1440x900, mouse two quick presses on a recall card's Show .its right",
    [['performance.now()-t?._at<400', 'performance.now()-t?._at<4e3']], 'a press after the hold acts, once'],
  ['fault-hold-too-long-keys', 'card-faults.spec.ts', 'F6, 1440x900, mouse the keys keep the same hold',
    [['let s=e?.timeStamp,i=t?._by;return performance.now()-t?._at<400||', 'let s=e?.timeStamp,i=t?._by;return performance.now()-t?._at<(e?.key==="Enter"?4e3:400)||']], '⏎ after the hold shows it'],   // (⏎'s alone: Space's own hold stays, or "Try again" is what it drops)
  ['fault-late-press-dropped', 'card-faults.spec.ts', 'F6, the page busy, 1440x900, mouse Show, then a second pointer press 520 ms on',
    [['Math.abs(s-i)<400', 'Math.abs(s-i)<4e3']], 'a press made after the hold acts, once'],
  ['fault-key-measured-when-gone', 'card-faults.spec.ts', "F5: once the legend's key is gone",
    [['o||n.toggleAttribute("data-away",!this._mapAlone())', 'n.toggleAttribute("data-away",!this._mapAlone())']], 'the key gone: nothing is measured for it'],
  // FAULTS-2 (v1.416.3), one row at least per claim of card-faults-2.spec.ts, and G3's in card-faults.spec.ts
  ['fault2-hold-not-asked', 'card-faults-2.spec.ts', "G0, 1440x900, mouse a press on the first card's place while the hand is held",
    [['return this._onHand(t)||this._landTapGuard("land")', 'return this._landTapGuard("land")']], 'the roll is still on, at its place and address'],
  ['fault2-hold-not-asked-touch', 'card-faults-2.spec.ts', "G0, 390x631, touch a press on the first card's place while the hand is held",
    [['return this._onHand(t)||this._landTapGuard("land")', 'return this._landTapGuard("land")']], 'the roll is still on, at its place and address'],
  ['fault2-hold-never-lifts', 'map-press-keeps-lit.spec.ts', "a System: the place's hand held as long as it can be",
    [['let d=performance.now()-(i.at||(i.at=performance.now()));d<800?(a=801-d,', 'let d=performance.now()-(i.at||(i.at=performance.now()));d<1/0?(a=801,']], 'premise: the hold ended by itself: the hand is dealt and shown'],
  // (v1.424.5: a press made inside the hold leaves the map deaf for good. It lived in map-press-keeps-lit, whose case presses nothing
  // inside the hold; the test whose press begins there is the one that can see it)
  ['fault2-map-deaf-after-a-hold', 'card-faults-2.spec.ts', 'G0, 1440x900, mouse a press begun while the hand is held and ended after it',
    [['return this._onHand(t)||this._landTapGuard("land")', 'return this._deaf||=this._onHand(t)||this._landTapGuard("land")']], 'control: a press on the bare map after the hold closes the page'],
  ['fault2-press-down-not-judged', 'card-faults-2.spec.ts', 'G0, 1440x900, mouse a press begun while the hand is held and ended after it',
    [['p.size===0&&this._mapWaits(_)&&(a=!0),p.set(', 'p.set(']], 'the roll is still on, at its place and address'],
  ['fault2-lift-not-judged', 'card-faults-2.spec.ts', 'G0, 1440x900, mouse a press begun before the hand is dealt',
    [['&&!a&&!d&&!this._mapWaits(_)){', '&&!a&&!d){']], 'the roll is still on, at its place and address'],
  ['fault2-finger-plays-the-hidden-card', 'card-faults-2.spec.ts', 'G0, 390x631, touch a press begun while the hand is held and ended after it',
    [['(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp', 'S.timeStamp']], 'and no card was played by it'],
  ['fault2-enter-refused', 'card-faults-2.spec.ts', 'G0, 390x631, touch while the hand is held a drag still pans',
    [['w<(this._handNew||0)&&S.detail&&v(S.target)', 'w<(this._handNew||0)&&S.type==="click"&&v(S.target)']], 'Enter on a card then plays it'],
  ['fault2-take-up-not-asked', 'card-faults-2.spec.ts', 'G2, 1440x900, mouse a double click on Answer for Points',
    [['return this._onHand(t)||this._landTapGuard("land")', 'return this._onHand(t)']], 'the question is still open, the page and the address as they were'],
  ['fault2-close-not-guarded', 'card-faults-2.spec.ts', "G2, 1440x900, mouse the card's own X waits as the map does",
    [['!this._landTapGuard("land")&&!this._landFold()&&this.setLayer("card",!1,"x")', '!this._landFold()&&this.setLayer("card",!1,"x")']], 'the question is still open, the page and the address as they were'],
  ['fault2-held-press-not-asked', 'card-faults-2.spec.ts', 'G2, 1440x900, mouse a press begun inside the guard',
    [['return this._onHand(t)||this._landTapGuard("land")', 'return this._onHand(t)']], 'the question is still open, the page and the address as they were'],
  ['fault2-hand-waits-too', 'card-faults-2.spec.ts', 'G2, 1440x900, mouse only the map waits',
    [['(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp', 'this._landTapGuard("land")?-1:S.timeStamp']], 'the move is played'],
  // THE HAND'S PLACE, NOT THE MAP (v1.430.1). Two rows went with the rule they broke, a map that takes no press while the hand's mark is on:
  // fault2-map-deaf-with-no-hand and fault2-map-deaf-while-a-hand-stands. What such a mark can still cost is a press on the row's own strip: fault2-cards-not-asked.
  ['fault2-whole-map-waits', 'card-faults-2.spec.ts', 'G0, while the cards come, 390x631, touch a press beside the hand and the question while they are held',
    [['return this._onHand(t)||this._landTapGuard("land")', 'return this._handHeld()||this._landTapGuard("land")']], 'a press beside the hand closes the page at once'],
  ['fault2-whole-map-waits-for-the-sum', 'card-faults-2.spec.ts', "G0, while the cards come, 1280x800, mouse the landing still waits for its win chances: a press beside",
    [['return this._onHand(t)||this._landTapGuard("land")', 'return!!this._waitingSubmission||this._landTapGuard("land")']], "a press beside the hand's place closes the page at once"],
  ['fault2-empty-table-not-asked', 'card-faults-2.spec.ts', 'G0, while the cards come, 1280x800, mouse the landing still waits for its win chances, the table empty',
    [[':this._cardsComing()&&s&&i?.at===window.innerWidth+"x"+window.innerHeight?[i]:[])', ':[])']], 'a press while waiting: the roll is still on, at its place and address'],
  ['fault2-empty-table-not-asked-touch', 'card-faults-2.spec.ts', 'G0, while the cards come, 390x631, touch the landing still waits for its win chances, the table empty',
    [[':this._cardsComing()&&s&&i?.at===window.innerWidth+"x"+window.innerHeight?[i]:[])', ':[])']], 'a press while waiting: the roll is still on, at its place and address'],
  ['fault2-box-of-the-empty-row', 'card-faults-2.spec.ts', 'G0, while the cards come, 1280x800, mouse the landing still waits for its win chances, the table empty',
    [[':this._cardsComing()&&s&&i?.at===window.innerWidth+"x"+window.innerHeight?[i]:[])', ':this._cardsComing()?[this.optionsRef.current.getBoundingClientRect()]:[])']], 'a press while waiting: the roll is still on, at its place and address'],
  ['fault2-old-box-kept', 'card-faults-2.spec.ts', 'G0, while the cards come, 1280x800, mouse the landing waits, and the window has changed its size',
    [[':this._cardsComing()&&s&&i?.at===window.innerWidth+"x"+window.innerHeight?[i]:[])', ':this._cardsComing()&&s&&i?[i]:[])']], 'after a resize the old box takes no press away from the map'],
  ['fault2-old-box-kept-touch', 'card-faults-2.spec.ts', 'G0, while the cards come, 390x631, touch the landing waits, and the window has changed its size',
    [[':this._cardsComing()&&s&&i?.at===window.innerWidth+"x"+window.innerHeight?[i]:[])', ':this._cardsComing()&&s&&i?[i]:[])']], 'after a resize the old box takes no press away from the map'],
  // ...AND ITS QUESTION'S, WHILE THEY ARE HELD; AND ONLY A WAIT THAT LAYS CARDS BY ITSELF HAS SUCH A PLACE
  // (At 1280x800 retired in v1.435.0, for the question lies under the first screen there; back since v1.439.0: 46 px of it look out, and the press meets a ball there)
  ['fault2-only-the-row-asked', 'card-faults-2.spec.ts', 'G0, while the cards come, 1280x800, mouse the question is held with the hand',
    [['[...document.querySelectorAll("[data-reader-pending]")].filter(', '[this.optionsRef.current].filter(']], "a press on the held question's place: the roll is still on, at its place and address"],
  ['fault2-only-the-row-asked-touch', 'card-faults-2.spec.ts', 'G0, while the cards come, 390x631, touch the question is held with the hand',
    [['[...document.querySelectorAll("[data-reader-pending]")].filter(', '[this.optionsRef.current].filter(']], "a press on the held question's place: the roll is still on, at its place and address"],
  ['fault2-hand-put-away-still-asked', 'card-faults-2.spec.ts', 'G0, while the cards come, 1280x800, mouse the hand put away with its cross',
    [[':this._cardsComing()&&s&&i?.at===window.innerWidth+"x"+window.innerHeight?[i]:[])', ':this._cardsComing()&&i?.at===window.innerWidth+"x"+window.innerHeight?[i]:[])']], 'with the hand put away the press closes the page'],
  // Retry is let through twice, by its cause (no cards are coming) and as a button that was there when the press began: with either one alone
  // it still works, so a row takes both away. The second one alone has no journey that sees it.
  ['fault2-retry-swallowed', 'card-faults-2.spec.ts', 'G0, while the cards come, 1280x800, mouse the choices of a finish could not load',
    [['return!!this._waitingSubmission&&!this._waitingSubmission.failed', 'return!!this._waitingSubmission'], ['(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp', 'this._handHeld()||this._cardsComing()?-1:S.timeStamp']], 'Retry takes the press'],
  ['fault2-retry-swallowed-touch', 'card-faults-2.spec.ts', 'G0, while the cards come, 390x631, touch the choices of a finish could not load',
    [['return!!this._waitingSubmission&&!this._waitingSubmission.failed', 'return!!this._waitingSubmission'], ['(this._handHeld()||this._cardsComing())&&!(v(S.target)&&S.target.closest("button,a"))?-1:S.timeStamp', 'this._handHeld()||this._cardsComing()?-1:S.timeStamp']], 'Retry takes the press'],
  ['fault2-failed-choices-wait', 'card-faults-2.spec.ts', 'G0, while the cards come, 1280x800, mouse beside choices that could not load',
    [['return!!this._waitingSubmission&&!this._waitingSubmission.failed', 'return!!this._waitingSubmission']], 'no hand comes by itself, and the press closes the page'],
  ['fault2-cards-not-asked', 'card-faults-2.spec.ts', 'G0, 1440x900, mouse a Principle opened while the hand is held',
    [['return!!(t?.hasAttribute("data-reader-pending")&&t.querySelector("[data-tech]"))', 'return!!t?.hasAttribute("data-reader-pending")']], 'a press on a place opens it'],
  ['fault2-pane-scroll-not-counted', 'card-faults-2.spec.ts', 'G0, while the cards come, 390x631, touch the landing still waits for its win chances, the pane was scrolled',
    [['i=e?.contains(t)?e.scrollTop:0', 'i=0']], "above the next hand's place the map takes the press"],
  // AHEAD (v1.430.1): the first roll's length and opponent, first-hand-ahead.spec.ts
  ['ahead-not-drawn', 'first-hand-ahead.spec.ts', 'the first roll plays with the pair',
    [['_drawAhead(){', '_drawAhead(){return;']], 'the length and the opponent are drawn while no roll has begun'],
  ['ahead-drawn-again', 'first-hand-ahead.spec.ts', 'the first roll plays with the pair',
    [['_takeAhead(){let t=this._ahead;return this._ahead=null,t}', '_takeAhead(){return this._ahead=null,null}']], 'the first roll plays with the pair drawn ahead'],
  ['ahead-kept-for-good', 'first-hand-ahead.spec.ts', 'the first roll plays with the pair',
    [['_takeAhead(){let t=this._ahead;return this._ahead=null,t}', '_takeAhead(){return this._ahead}']], 'the next roll draws its own'],
  ['fault2-back-by-the-old-rule', 'card-faults.spec.ts', "G3, 1440x900, mouse on the session's first card",
    [['s=this._focusedMini()?.at?.(),i=e&&e.querySelector(".mp");!s||!i||t.czOpen!=null||(i.disabled=!this._masterBack(t)', 's=this._focusedMini()?.at?.(),i=e&&e.querySelector(".mp");!s||!i||t.czOpen!=null||(i.disabled=t.idx<=0&&s[0]<=0']], '‹ is on where ← steps'],
  ['fault2-back-always-on', 'card-faults.spec.ts', 'G3, 1440x900, mouse at every ask of a walk',
    [['_masterBack(t){return ', '_masterBack(t){return!0||']], '‹ off, and ← does nothing'],
  ['fault2-back-forgets-the-moves', 'card-faults.spec.ts', "G3, 390x631, touch on the session's first card",
    [['!!this._gameplanRuntime?.ngClozeStep?.(this,t,-1,1)||', '']], '‹ is on where ← steps'],
  // the reader's three findings on PR #580
  ['fault2-moves-passed-no-way', 'card-faults.spec.ts', 'the moves passed, 1440x900, mouse every card answered, the last one wrong',
    [['this._walkTo(t,t.keys[t.idx])<0&&!this._czOwed(t)', 'this._walkTo(t,t.keys[t.idx])<0']], "› is on while a place's moves are owed"],
  ['fault2-moves-passed-not-led-to', 'card-faults.spec.ts', 'the moves passed, 1440x900, mouse every card answered, the last one wrong',
    [['else if(!this._czOwed(t,1))return!1;', 'else return!1;']], '› leads to the moves passed'],
  ['fault2-moves-owed-for-ever', 'card-faults.spec.ts', 'the moves passed, 1440x900, mouse every card answered, the last one wrong',
    [['return t.practice&&this._gameplanRuntime?.ngClozeOwed(this,t,e)}', 'return t.practice&&(!e||this._gameplanRuntime?.ngClozeOwed(this,t,e))}']], "nothing owed anywhere: › is off at the session's end"],
  ['small-day-held-by-the-other-ruleset', 'card-faults.spec.ts', 'gi changed to no-gi in mid-session',
    [['t.plan.moves.some(o=>this._moveOwed(o))', 't.plan.moves.some(o=>this.moves?.[o.key]?.[o.move]?.[2]!==this._epochDay())']], 'the end card comes, once'],
  ['fault2-last-answer-forgotten', 'card-faults.spec.ts', 'the moves passed, 1440x900, mouse every card answered, the last one right, in mid-session',
    [['(s===!1||t.live?.complete)&&', 's===!1&&']], '› leads to the moves passed'],
  ['fault2-review-takes-the-second-press', 'card-faults.spec.ts', 'a review drawn again under the finger, 390x631 a quick second press on the last answer does not take "Close',
    [['this._held(t,e)&&e.stopPropagation()', '0']], 'what the answer asked for, and nothing more'],
  ['fault2-review-holds-as-it-opens', 'card-faults.spec.ts', 'a review as it opens holds nothing',
    [['this.frameNodes(this._sessionNodes),this.renderSession(),this.deckReady=!0', 'this.frameNodes(this._sessionNodes),this._listAgain(),this.deckReady=!0']], 'the press was taken'],
  ['fault2-counts-wait', 'card-faults.spec.ts', "a review's counts, 390x631, touch a technique finished",
    [['this._session!==t)return;this._sessionSay(t);', 'this._session!==t)return;(t.plan||t.review)&&this._paintGameplanProgress(t);']], 'one number, whichever is read'],
  ['fault2-pop-left-of-its-number', 'card-faults-2.spec.ts', 'G4, 1440x900, mouse a hand of 3', [], 'stays inside its own card',
    [['.ng-hitpop{display:flex;', '.ng-hitpop{margin-left:-104px;display:flex;']]],
  ['fault2-pop-over-its-number', 'card-faults-2.spec.ts', 'G4, 390x631, touch a hand of 6',
    [['p.top-g*1.35', 'p.top-g*.6']], 'does not cover the number'],
  ['fault2-take-up-stays-put', 'card-faults-2.spec.ts', 'G1 390x631, Mount Top',
    [['i.getBoundingClientRect().bottom>a&&(n.scrollTop', '!1&&(n.scrollTop']], "each answer's four corners are on the screen"],
  ['fault2-take-up-after-the-paint', 'card-faults-2.spec.ts', 'G1 390x631, Mount Top',
    [['&&(n.scrollTop+=Math.min(o.bottom-a+8,o.top-r.top-6))', '&&requestAnimationFrame(()=>requestAnimationFrame(()=>{n.scrollTop+=Math.min(o.bottom-a+8,o.top-r.top-6)}))']], 'the answers stand where they were first painted'],
  // RETIRED (v1.435.0): fault2-take-up-by-the-700-line, fault2-tall-phone-scrolls, fault2-computer-scrolls. They held the window's height at which the pane
  // went to an opened card (phones under 844 px, no computer). The question is under the first screen in every window now, so the pane goes to it in every
  // window, and there is no such height left to get wrong. That it goes, and only as far as it must: fold-answers-under-the-window, fault2-take-up-stays-put,
  // fault2-scrolls-with-all-in-view. A live catch keeps the old height: fold-catch-scrolled-on-a-computer.
  ['fault2-high-card-from-its-end', 'card-faults-2.spec.ts', 'G1 390x430, Guillotine Control Top',
    [['Math.min(o.bottom-a+8,o.top-r.top-6)', 'o.bottom-a+8']], "the card's top is at the pane's top"],
  ['fault2-scrolls-with-all-in-view', 'covered-card.spec.ts', 'U35 D-433 the asking question .*390x631',
    [['i.getBoundingClientRect().bottom>a&&(n.scrollTop', '(n.scrollTop']], 'no automatic scroll writer through Answer for Points'],
  // GUEST-PANEL (v1.418.0): a guest's foot of the sidebar (`_paintBadgeCta`, helmet.html `[data-guest]`) and the list door (`_listDoor`,
  // `_listBack`). One row per claim a player can see; who is a guest, which tab reopens the menu and what it waits for are rules, their
  // mutants in tests/list_door.test.mjs. NOT ROWS, equivalent in a browser: the account's own half of `guest` (a definite guest is never
  // signed in, so `ngAuthIsGuest` answers it alone), and the wait for the first pull (the fixture's pull lands first).
  ['guest-foot-join', 'guest-foot.spec.ts', '1\\. the button with Log in beside it.*390x631 touch',
    [['openJoin:()=>this._saveLineSave()', 'openJoin:()=>this.openAuth("login")']], 'the account form'],
  ['guest-foot-link-under', 'guest-foot.spec.ts', '1\\. the button with Log in beside it.*390x631 touch', [], 'Log in beside it, on its right',
    [['right:8px;top:-41px', 'right:72px;top:-41px']]],
  ['guest-foot-goal-under', 'guest-foot.spec.ts', '1\\. the button with Log in beside it.*1280x800 mouse', [], 'all nine points of its box are its own',
    [['z-index:1;left:70px;right:56px', 'z-index:1;left:44px;right:56px']]],
  ['guest-foot-links', 'guest-foot.spec.ts', '1\\. the button with Log in beside it.*1280x800 mouse', [], "to the button row's right edge",
    [['[data-guest] .ng-last{max-width:none}', '']]],
  ['guest-foot-avatar', 'guest-foot.spec.ts', '1\\. the button with Log in beside it.*390x631 touch', [], "a guest's avatar is quiet",
    [['[data-guest] .ng-you-av .ng-badge-av{background:#262d44', '[data-guest] .ng-you-av .ng-badge-av{background-color:#262d44']]],
  ['guest-foot-kept', 'guest-foot.spec.ts', '2\\. where the cards are kept.*390x631 touch',
    [['?"Kept in this browser only":""', '?"":""']], 'kept here, the link still Log in, and no save line'],
  ['guest-foot-refused', 'guest-foot.spec.ts', '2\\. where the cards are kept.*1280x800 mouse',
    [['return t!==!!this._progressStorageError&&this._paintBadge(),e}', 'return t!==!!this._progressStorageError&&this._paintKnown(),e}']], 'a refused write, said at once in amber'],
  // the belt's line over the badge again, where v1.401.0 to v1.416 had it with no belt row on screen: its ask and its place, both
  ['guest-foot-belt-line', 'guest-foot.spec.ts', '2\\. where the cards are kept.*390x631 touch',
    [['this._paintGoal(),!e.size)return;', 'this._paintGoal(),this._placeBeltLine(),!e.size)return;'],
      ['.find(s=>s.getClientRects().length);if(!t)return;let e=this._saveLineFor("belt"', '.find(s=>s.getClientRects().length)||this.accountRef.current.firstElementChild;if(!t)return;let e=this._saveLineFor("belt"']],
    'kept here, the link still Log in, and no save line'],
  // the number is in before Master the game opens: only the layout's own ask finds the row on screen
  ['save-line-shown', 'save-lines.spec.ts', 'belt \\(390x631 touch\\): his first number',
    [['(o.style.display=r?"flex":"none"),s&&this._placeBeltLine();', '(o.style.display=r?"flex":"none");']], 'data-save-line="belt"'],
  ['guest-foot-practice', 'guest-foot.spec.ts', '3\\. Master the game open.*390x631 touch',
    [['a=this.user||this._progressLocalOnly,o=!a&&!e&&', 'a=this.user||this._progressLocalOnly,o=!a&&']], 'no button, and the slab its full self'],
  ['guest-foot-signed-button', 'guest-foot.spec.ts', '4\\. signed in.*390x631 touch', [], 'every part of the signed-in foot',
    [['.ng-acctwrap:not([data-guest])>.ng-join{display:none}', '']]],
  ['guest-foot-signed-moved', 'guest-foot.spec.ts', '4\\. signed in.*1280x800 mouse', [], 'every part of the signed-in foot',
    [['[data-guest] .ng-goal-line{font-size:14px', '.ng-goal .ng-goal-line{font-size:14px']]],
  ['list-door-star', 'list-door.spec.ts', '1\\. no list on the device.*390x631 touch',
    [['if(t.innerHTML="",this._listDoor()){', 'if(t.innerHTML="",!1){']], 'the star: the door is up'],
  ['list-door-row', 'list-door.spec.ts', '1\\. no list on the device.*390x631 touch', [], 'the star: the door',
    [['[data-list-door]{width:auto;padding:14px;white-space:nowrap}', '[data-list-door]{padding:14px}']]],
  ['list-door-plus', 'list-door.spec.ts', '1\\. no list on the device.*1280x800 mouse',
    [['if(this._listDoor()){this.openListPicker("","lists-head",o);return}', '']], 'the +: the door is up'],
  ['list-door-not-now', 'list-door.spec.ts', '1\\. no list on the device.*390x631 touch',
    [['l.addEventListener("click",()=>this.closeListPicker()),o.focus();return}', 'l.addEventListener("click",()=>{this.closeListPicker(),this.set("listDoor",1)}),o.focus();return}']], "every key of the browser's storage as it was, byte for byte"],
  ['list-door-forgets', 'list-door.spec.ts', '2\\. logged in from the door by email.*1280x800 mouse',
    [['this.closeListPicker(),this.openAuth("create",e)', 'this.closeListPicker(),this.openAuth("create")']], 'signed in'],
  ['list-door-google', 'list-door.spec.ts', '3\\. through Google.*390x631 touch',
    [['===(i.page||"/")||r&&h==="/",', '===(i.page||"/"),']], 'back from Google'],
  ['list-door-holder', 'list-door.spec.ts', '4\\. a device that holds a list.*390x631 touch',
    [['!!window.__SUPABASE_URL&&!this.listsArray().length&&', '!!window.__SUPABASE_URL&&']], "today's menu, its one list"],
  ['list-door-received', 'list-door.spec.ts', '5\\. a class received.*1280x800 mouse',
    [['this._listDoor()?this.openListPicker(t.code,"shared-save",a):this._saveClass()', 'this._saveClass()']], 'Save on a received class: the door is up'],
  ['list-door-decks', 'list-door.spec.ts', '6\\. the decks land.*from the map \\(390x631 touch',
    [['&&!(e&&!s==!i&&this._pickHeld())&&this.closeListPicker()', '&&this.closeListPicker()']], 'the same menu is still there'],
  ['list-door-decks-mid', 'list-door.spec.ts', '6\\. the decks land.*from the drawer \\(1280x800 mouse',
    [['if(!t||t.isConnected)return!0;let e=this._pickAnchor=', 'if(t&&t.isConnected)return!0;let e=this._pickAnchor=']], 'the same menu is still there'],
  ['list-door-seat-id', 'list-door.spec.ts', '6\\. the decks land.*from the map \\(1280x800 mouse',
    [['this.siteIdOf(s.getAttribute("data-list-add")||s.getAttribute("data-shared-save"))===t', '(s.getAttribute("data-list-add")||s.getAttribute("data-shared-save"))===t']], 'it hangs from the star on the map'],
  ['list-door-middle', 'list-door.spec.ts', '7\\. back from Google at the front door.*390x631 touch',
    [['bottom:i/2,width:0}', 'bottom:i/2}']], 'as far from the left edge as from the right'],
  // a received class whose Save asked for the account (v1.418.2): the note without the class, by email and by Google
  ['class-kept-note-email', 'list-door.spec.ts', '5\\. a class received.*390x631 touch',
    [['this.openListPicker(t.code,"shared-save",a)', 'this.openListPicker("","shared-save",a)']], 'logged in by email: kept'],
  ['class-kept-note-google', 'list-door.spec.ts', '8\\. a class received.*1280x800 mouse',
    [['this.openListPicker(t.code,"shared-save",a)', 'this.openListPicker("","shared-save",a)']], 'back from Google: kept'],
  ['class-kept-second-copy', 'list-door.spec.ts', '5\\. a class received.*1280x800 mouse',
    [['let[e,s]=this._classHeld(t);', 'let e=null,s=null;']], 'no second copy'],
  ['class-kept-no-pull', 'list-door.spec.ts', '9\\. a class received.*390x631 touch',
    [['if(o&&(a._pulled||i.get(t)&&(l||r--<=0)))', 'if(o)']], 'the pull failed: nothing is kept'],
  ['list-door-rebuilt', 'list-door.spec.ts', '11\\. a door opened.*390x631 touch',
    [['this._pickAnchor=this._starOf(this._pickNode,t)', 'null']], 'the same door is still there'],
  ['list-door-rebuilt-says', 'list-door.spec.ts', '11\\. a door opened.*1280x800 mouse',
    [['e.setAttribute("aria-expanded","true"),this._placeListPicker(this._pickEl,e)', 'this._placeListPicker(this._pickEl,e)']], 'now says that its menu is open'],
  ['list-door-rebuilt-moves', 'list-door.spec.ts', '11\\. a door opened.*390x631 touch',
    [['e.setAttribute("aria-expanded","true"),this._placeListPicker(this._pickEl,e)', 'e.setAttribute("aria-expanded","true")']], 'the door stands beside it'],
  ['class-kept-refused', 'list-door.spec.ts', '12\\. a class received.*390x631 touch',
    [['localStorage.setItem(Ee,localStorage.getItem(Ee).replace(\'"\'+t.code+\'"\',"0"))', 'void 0']], 'a class refused is not kept'],
  ['list-door-save-rebuilt', 'list-door.spec.ts', '13\\. a class received.*390x631 touch',
    [['"[data-list-add],[data-shared-save]"', '"[data-list-add]"']], 'the same door is still there'],
  // v1.424.5: a guest's tab whose browser holds a session since, and a class asked for at the door by a tab that has gone on
  ['class-kept-by-a-guest-tab', 'list-door.spec.ts', '14\\. a class open in two tabs',
    [['this._auth()?.isAuthenticated?.()&&this._persistNow().status==="saved"', '!1']], "loaded again, once a guest's copy has joined the account: still one"],
  ['class-kept-on-its-page-alone', 'list-door.spec.ts', '15\\. a class received.*390x631 touch',
    [['?this._keepClass(i.list):o&&i.list&&n&&', '?location.pathname.startsWith("/l/")&&this._keepClass(i.list):o&&i.list&&n&&']], 'signed in on another page'],
  // a class kept once, the last two ways: an account's Save before its lists are read, and an answer that takes back another tab's
  ['class-kept-before-the-lists', 'list-door.spec.ts', "16\\. Save on an account's page.*390x631 touch",
    [['!this._pulled&&!this._progressLocalOnly', '!1']], 'the press is seen to be taken'],
  ['class-kept-unseen', 'list-door.spec.ts', "16\\. Save on an account's page.*1280x800 mouse",
    [['.forEach(r=>this._paintSharedSave(r))', '']], 'the press is seen to be taken'],
  ['class-save-rebuilt', 'list-door.spec.ts', "16\\. Save on an account's page.*1280x800 mouse",
    [['document.querySelectorAll("[data-shared-save]").forEach(r=>this._paintSharedSave(r))', 'this._refreshListSurfaces()']], 'the focus stays on the button pressed'],
  // a list of the drawer's lands late and builds it again: the button that had the focus has it again (`_keepsFocus`)
  ['class-focus-lost-late', 'list-door.spec.ts', "18\\. a list of the drawer's lands late.*390x631 touch",
    [['n>=0&&!s.isConnected&&document.activeElement===document.body', '!1']], 'concepts.json landed: the focus is on the new copy'],
  ['class-answer-forgotten', 'list-door.spec.ts', '17\\. one class kept in one tab',
    [['_classHeld(t){this._flushSave();', '_classHeld(t){']], 'kept already: not offered again'],
  ['form-link-area', 'list-door.spec.ts', '10\\. the sign-in form.*390x631',
    [['font-weight:600;padding:16px 8px;margin:-16px -8px;', 'font-weight:600;']], '44 px tall, 8 px past the words'],
  ['form-link-area-moves', 'list-door.spec.ts', '10\\. the sign-in form.*320x568',
    [['padding:16px 8px;margin:-16px -8px;', 'padding:16px 8px;margin:-16px 0;']], 'nothing drawn moves for it'],
  ['form-link-area-greedy', 'list-door.spec.ts', '10\\. the sign-in form.*1280x800',
    [['padding:16px 8px;margin:-16px -8px;', 'padding:40px 8px 16px;margin:-40px -8px -16px;position:relative;']], 'every other control keeps its own'],
  // THE WAITS OF v1.424.7: the journeys that no longer stand still for a file they forbid (dsl.ts, boot()), and restart-notice's polls, which
  // move the game's clock without a pause between two looks. One row for each claim such a wait stands before.
  ['wait-intro-goes-on-after-esc', 'esc-leaves-roll.spec.ts', '1440x900 Esc at the intro, before the start is picked',
    [['_bareMap(){this.introDone=!0,', '_bareMap(){']], 'before the start is picked: nothing arrives late'],
  ['wait-intro-goes-on-after-a-press', 'esc-leaves-roll.spec.ts', '390x631 a press on the bare map at the intro, before the start is picked',
    [['_bareMap(){this.introDone=!0,', '_bareMap(){']], 'before the start is picked: nothing arrives late'],
  ['wait-first-deal-ends-the-session', 'early-presses.spec.ts', 'mouse 1440x900 Master the game opened before the first roll is dealt',
    [['this._staged!=null||this.startRoll(e,!0)', 'this._staged!=null||this.startRoll(e)']], 'Master the game is still open after the first roll is dealt'],
  ['wait-unweighted-draw-spends-the-opening', 'coldstart-late-payload.spec.ts', 'a slow link does not latch the newcomer',
    [['S?"1":"owed"', '"1"']], 'a draw that could not be weighted must not spend the first impression'],
  ['wait-owed-opening-forgotten', 'coldstart-late-payload.spec.ts', 'the first progress save does not spend',
    [['this._firstImpressionOwed()||!this._returningVisitor()', '!this._returningVisitor()']], 'the opening they were owed is finally given'],
  // the restart that never comes, at each of the three polls that wait for it. (The clock not given back is no mutant here: in test mode the
  // harness moves the clock and `resumeTimers` returns at once.)
  ['wait-restart-never-comes', 'restart-notice.spec.ts', "390x631 touch, the clock held during the round's end the drawer opened while the verdict is up",
    [['this.after(.8,()=>{this.endZoom=!1,this.startRoll()})', 'this.after(.8,()=>{this.endZoom=!1})']], 'the new roll lands'],
  ['wait-own-restart-never-lands', 'restart-notice.spec.ts', "1440x900 mouse, the clock held during the round's end with the drawer open while the verdict is up",
    [['this.after(.8,()=>{this.endZoom=!1,this.startRoll()})', 'this.after(.8,()=>{this.endZoom=!1})']], "the round's own restart lands"],
  ['wait-countdown-leads-nowhere', 'restart-notice.spec.ts', "1440x900 mouse, the clock held during the round's end with the drawer open while the countdown is up",
    [['this.after(.8,()=>{this.endZoom=!1,this.startRoll()})', 'this.after(.8,()=>{this.endZoom=!1})']], 'the countdown goes on to its new roll'],
  ['wait-held-board-stays-away', 'restart-notice.spec.ts', "390x631 touch, the clock held during the round's end the drawer opened while the verdict is up",
    [['this.endZoom&&this._endBoard(!t))}resetRoll(', '0)}resetRoll(']], 'the article is back'],
  // A COVERED MAP IS NOT DRAWN (map-covered.spec.ts)
  ['covered-map-drawn', 'map-covered.spec.ts', 'under a box over the whole page is not drawn',
    [['this._bare||!this._mapCovered()?(', '1?(']], 'STILL: pictures drawn under the cover'],
  ['covered-box-forgotten', 'map-covered.spec.ts', 'under a box over the whole page is not drawn',
    [['this.modalRef?.current?.style.display==="flex"||!!this._playConfirmClose', '!!this._playConfirmClose']], 'STILL: pictures drawn under the cover'],
  ['covered-sheet-forgotten', 'map-covered.spec.ts', 'under the sheet before a place is played is not drawn',
    [['==="flex"||!!this._playConfirmClose}', '==="flex"}']], 'STILL: pictures drawn under the cover'],
  ['covered-panel-beside', 'map-covered.spec.ts', 'a computer.s open panel covers nothing',
    [['||!!this._playConfirmClose}resize()', '||!!this._playConfirmClose||!!this.deckShown}resize()']], 'BESIDE'],
  ['covered-lights-run', 'map-covered.spec.ts', 'under a box over the whole page is not drawn',
    [['&&!this._mapCovered()&&(this._wayRaf=', '&&(this._wayRaf=']], 'STILL: pictures of the lights under the cover'],
  ['covered-drawn-for-ever', 'map-covered.spec.ts', 'under a box over the whole page is not drawn',
    [['(this._bare=!1,this.draw()', '(this.draw()']], 'STILL: pictures drawn under the cover'],
  ['covered-size-left-blank', 'map-covered.spec.ts', 'under a box over the whole page a canvas made blank',
    [['this._bare=!0,this.requestFrame("resize")', 'this.requestFrame("resize")']], 'PAINTED: a new size'],
  ['covered-context-left-blank', 'map-covered.spec.ts', 'under a box over the whole page a canvas made blank',
    [['{this._bare=!0,this.requestFrame("context")}', '{this.requestFrame("context")}']], 'PAINTED: a context that came back'],
  ['covered-arrival-fades-in', 'map-covered.spec.ts', 'a page that opens with its box',
    [['this.alpha=this._mapCovered()?1:Math.min(', 'this.alpha=Math.min(']], 'STILL: pictures behind the box'],
  ['covered-arrival-flies-in', 'map-covered.spec.ts', 'a page that opens with its box',
    [['this._legalHold?this.graphW*2.3:s<1.6?', 's<1.6?']], 'PAINTED: the map behind the box'],
  ['covered-lift-stale', 'map-covered.spec.ts', 'the opening.s flight ends where it would have',
    [['this._paintMapYield()):this._liftNow()', 'this._paintMapYield()):0']], 'ALL THE SAME: the lift of a pair'],
  // WHAT IS LIT, AND THE MAP COVERED WHILE THE HAND CHANGES (`_plays` with `_mapCovered`)
  ['lit-the-whole-list-after-a-box', 'map-covered.spec.ts', 'a move landed under a box',
    [['a=this._dealt(t,this.nodes[t].role)', 'a=this.adj[t].filter(h=>this._edgeW.get(t*this.nodes.length+h))']], 'LIT: the lines lit are the cards of the new hand'],
  // THE RESULT'S WORDS (v1.428.2): no name while the roll's result stands
  ['result-name-through-the-words', 'result-words.spec.ts', '390x691 a finish', [['(this.endZoom||this.deckShown&&this.isMobile())', '(this.deckShown&&this.isMobile())']], 'WORDS: nothing of the map'],
  // THE OTHER SIDE OF THE PLACE A ROLL BEGINS AT (v1.430.2): other-side-press.spec.ts; the states no press is made in, in hover_light.test.mjs
  ['other-side-leaves', 'other-side-press.spec.ts', '1280x800, mouse a roll begins at the Top',
    [['&&!this._played||this._otherSide(t))', '&&!this._played)']], 'a resting mouse lights the other orb'],
  ['other-side-leaves-touch', 'other-side-press.spec.ts', '390x631, touch a roll begins at the Bottom',
    [['&&!this._played||this._otherSide(t))', '&&!this._played)']], 'one press reads the other side'],
  ['other-side-asks-the-clock', 'other-side-press.spec.ts', '390x631, touch the whole drawn disc',
    [['!this._rollMoved()&&t===this.nodes[this.currentPos]?.pi', '!this._played&&t===this.nodes[this.currentPos]?.pi']], 'presses on the disc leaves the roll'],
  ['other-side-from-the-top-only', 'other-side-press.spec.ts', '1440x900, mouse a roll begins at the Bottom',
    [['t===this.nodes[this.currentPos]?.pi', 't===this.nodes[this.currentPos]?.pi&&!this.nodes[t].rep']], 'a resting mouse lights the other orb'],
  ['other-side-own-orb-too', 'other-side-press.spec.ts', '1280x800, mouse the orb you stand on leaves the roll',
    [['t===this.nodes[this.currentPos]?.pi', '(t===this.currentPos||t===this.nodes[this.currentPos]?.pi)']], 'the orb you stand on: the bare map'],
  ['other-side-after-a-miss', 'other-side-press.spec.ts', '390x631, touch the orb you stand on leaves the roll',
    [['return(this.rollLog||[]).length>1||!!this._rollActed||!!this._lastOutcome', 'return(this.rollLog||[]).length>1||!!this._lastOutcome']], 'something was played: the other orb leaves'],
  // THE SPACE ABOVE THE MOVES (v1.432.0, v1.435.0): fold.spec.ts; the map's share, which needs no browser, in fold_mutants.mjs. The rows of the draw,
  // its event and the picks nobody was shown went with them
  ['fold-catch-under-a-large-map', 'fold.spec.ts', 'a live catch has its question under the map.*1280x800',
    [['return this.H>500&&!this._caught()}', 'return this.H>500}']], 'the catch\'s own page is the one it always had'],
  // THE CATCH'S PAGE IS ITS OWN TO ITS END: its question put away, on a computer and on a phone; and no exception where nothing was asked
  ['fold-catch-ends-with-its-question', 'fold.spec.ts', 'a question put away in a live catch.*1440x900',
    [['(this._caughtQ||this._layerOn("card"))', 'this._layerOn("card")']], "the escapes, the map's share and the page stand as they did"],
  ['fold-catch-ends-with-its-question-phone', 'fold.spec.ts', 'a question put away in a live catch.*390x844',
    [['(this._caughtQ||this._layerOn("card"))', 'this._layerOn("card")']], "the escapes, the map's share and the page stand as they did"],
  ['fold-escapes-take-the-questions-room', 'fold.spec.ts', 'a question put away in a live catch.*390x631',
    [['h._layerOn("card")||(k=H+(this.caughtY??k-H))', '0']], "the escapes, the map's share and the page stand as they did", null, 'reader.js'],
  ['fold-escapes-left-under-a-missed-card', 'fold.spec.ts', 'a question missed in a live catch.*390x631',
    [['h._caught?.()&&(ot?this.caughtY=k-H', 'h._caught?.()&&(h._landEl?this.caughtY=k-H']], 'the escapes stand where they stood before the question was opened', null, 'reader.js'],
  ['fold-catch-without-a-question', 'fold.spec.ts', 'caught with the questions put away before it',
    [['(this._caughtQ||this._layerOn("card"))', '!0']], "the map's share"],
  // THE FOCUS STAYS IN THE QUESTION AS THE ORDER CHANGES: moved without moveBefore; not given back where there is none; the pane left where Chrome's took it
  ['fold-question-taken-out-to-move', 'fold.spec.ts', 'the focus stays in the question as the order changes, at 1440x900',
    [['a=s.moveBefore;a?', 'a=0;a?']], 'told once, as it was given', null, 'reader.js'],
  ['fold-focus-not-given-back', 'fold.spec.ts', 'in a browser without moveBefore, at 390x844',
    [['a?r.scrollTop=o:n.focus({preventScroll:!0})', 'a&&(r.scrollTop=o)']], 'has the focus, in the low window and back in the high one', null, 'reader.js'],
  ['fold-pane-follows-the-focus', 'fold.spec.ts', 'the focus stays in the question as the order changes, at 390x844',
    [['a?r.scrollTop=o:n.focus(', 'a?0:n.focus(']], 'the page is scrolled no other way than without a focus', null, 'reader.js'],
  ['fold-story-on-a-large-map', 'fold.spec.ts', 'a story keeps the question under the moves',
    [['this.over("_fold",o=>()=>!!this.own&&o.call(t))', '0']], 'the map\'s share under a story', null, 'intro.js'],
  ['fold-move-film-unmarked', 'fold.spec.ts', 'whatever opens a film carries data-film-play',
    [['r.dataset.choiceWatch=r.dataset.filmPlay=""', 'r.dataset.choiceWatch=""']], 'whatever opens a film is marked, and nothing else'],
  ['fold-close-marked-as-opening', 'fold.spec.ts', 'whatever opens a film carries data-film-play',
    [['.type="button",n.className="ngClipX"', '.type="button",n.dataset.filmPlay="",n.className="ngClipX"']], 'closing a film is not opening one'],
  ['fold-question-in-the-moves-band', 'fold.spec.ts', '1280x800 the map, the moves and the video.s edge',
    [['M,$?null:N,z,Tt)', 'M,N,z,Tt)']], 'the video looks out', null, 'reader.js'],
  ['fold-band-keeps-the-questions-room', 'fold.spec.ts', 'Tab, a screen reader and the index.*1440x900',
    [['$&&N?._askPadding!=null&&(N.style.paddingBottom=N._askPadding),', '']], 'the video looks out as before', null, 'reader.js'],
  ['fold-video-in-its-column', 'fold.spec.ts', '1280x800 the map, the moves and the video.s edge',
    [['$&&z&&W&&(yt=!1,Z=F)', '0']], 'the video is as wide as the page\'s box', null, 'reader.js'],
  ['fold-steps-of-today', 'fold.spec.ts', 'a question put away: its message',
    [['x=U||$?16:', 'x=U?16:']], 'with no question the video looks out as far', null, 'reader.js'],
  ['fold-question-on-the-video', 'fold.spec.ts', '1280x800 the map, the moves and the video.s edge',
    [['v+=gt};C&&W&&(at(),(ot||k(I("card")).height)&&', 'v+=gt};C&&W&&(at(),v-=gt,0&&']], 'the question comes after the video', null, 'reader.js'],
  ['fold-article-under-the-open-question', 'fold.spec.ts', '1280x800 a question taken up',
    [[':0);bt=P-k,k=P}}', ':0);bt=0*P}}']], 'the article beside it stays where it was', null, 'reader.js'],
  ['fold-line-without-its-width', 'fold.spec.ts', '1280x800 the map, the moves and the video.s edge',
    [['$&&tt){l(M,"width",Tt,"important");', '$&&tt){']], "the asking line has its place's whole width", null, 'reader.js'],
  ['fold-clock-of-an-unseen-question', 'fold.spec.ts', 'a question below the window.*1280x800',
    [['&&(!this._landQ||!!this._landQ.seen)', '']], '17 seconds on'],
  ['fold-clock-at-the-edge', 'fold.spec.ts', 'a question below the window.*390x631',
    [['up:i.top<a-60', 'up:i.top<a']], 'its edge alone starts no clock'],
  // WHAT IS BEING READ STANDS STILL (v1.435.0): the video over the text and the question changes its height with the width, and comes late
  ['fold-line-held-from-the-top-alone', 'article-dashboard.spec.ts', 'at 1152x900 opening Explore keeps the line at the reader.s top .30',
    [['<(C?innerHeight/3:c)', '<c']], 'keeps its place', null, 'reader.js'],
  ['fold-open-question-not-held', 'pane-layout.spec.ts', '1440px pane moves film, card, article',
    [['(ht||at||S(e).top<', '(ht||S(e).top<']], 'card keeps its vertical dock', null, 'reader.js'],
  ['fold-late-video-over-an-open-question', 'coldstart-backfill.spec.ts', 'a late dossier preserves both the unanswered question',
    [['&&h._landFilmEl)&&(ht||at||', '&&0)&&(ht||at||']], 'the question stands where it was', null, 'reader.js'],
  // v1.435.1: only a card that is out is held, and one somebody has had before them: taken up (the press says so at once), answered, or on a page that was scrolled
  ['fold-new-page-goes-after-its-question', 'fold.spec.ts', 'after a question was taken up, a page not seen',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', 'R&&et&&'], ['&&it.dataset.readerPending!==""?', '?']], 'the page stands at its top', null, 'reader.js'],
  ['fold-known-page-goes-after-its-question', 'fold.spec.ts', 'after a question was taken up, a page seen before',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', 'R&&et&&'], ['&&it.dataset.readerPending!==""?', '?']], 'the page stands at its top', null, 'reader.js'],
  ['fold-a-card-being-built-held', 'fold.spec.ts', 'a page scrolled a little stays there',
    [['&&it.dataset.readerPending!==""?', '?']], 'the page stands where it was', null, 'reader.js'],
  ['fold-a-card-being-built-flashes', 'fold.spec.ts', 'a page scrolled a little never goes further down',
    [['&&it.dataset.readerPending!==""?', '?']], 'no pass took the page further down', null, 'reader.js'],
  ['fold-an-untouched-page-held', 'fold.spec.ts', 'on a page come to by a link, nothing touched',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', 'R&&et&&']], 'the page keeps its top', null, 'reader.js'],
  ['fold-only-a-seen-question-held', 'fold.spec.ts', 'on a page come to by a link, a question scrolled to and answered',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', 'R&&et&&et.seen&&']], 'the question stands where it was pressed', null, 'reader.js'],
  ['fold-only-a-scrolled-page-held', 'fold.spec.ts', 'on a page come to by a link, a question taken up at the top',
    [['R&&et&&(et.seen||et.answered||t.scrollTop)&&', 'R&&et&&t.scrollTop&&']], 'the question stands where it was pressed', null, 'reader.js'],
  ['fold-a-press-not-counted', 'fold.spec.ts', 'on a page come to by a link, a question taken up at the top',
    [['(et.seen||et.answered||', '(et.answered||']], 'the question stands where it was pressed', null, 'reader.js'],
  ['fold-an-answer-not-counted', 'fold.spec.ts', 'on a page come to by a link, a question answered at the top',
    [['et.answered||t.scrollTop', 't.scrollTop']], 'the question stands where it was pressed', null, 'reader.js'],
  ['fold-a-scroll-not-counted', 'fold.spec.ts', 'on a page come to by a link, a question scrolled to and read',
    [['et.answered||t.scrollTop', 'et.answered']], 'the question stands where it was read', null, 'reader.js'],
  ['fold-taken-up-question-never-seen', 'fold.spec.ts', 'on a page come to by a link, a question taken up at the top',
    [['._landAsk=!1,e.seen=!0,', '._landAsk=!1,']], 'the question stands where it was pressed', null],
  // a question taken up scrolls into view, and the article's text can then lie under a second click
  ['fold-article-link-under-a-double-click', 'card-faults-2.spec.ts', 'G2, 1440x900, mouse a double click with the article beside the card',
    [['t._landTapGuard("land")&&(i.preventDefault(),i.stopPropagation())', '0&&(i.preventDefault(),i.stopPropagation())']], 'the question is still open, the page and the address as they were', null, 'reader.js'],
  // a live catch keeps the page it had, and its take-up scrolls nothing on a computer
  ['fold-catch-scrolled-on-a-computer', 'covered-card.spec.ts', 'U35 D-433.*1440x900',
    [['if(n&&(!this._defensePressure||this.isMobile()&&innerHeight<844))', 'if(n)']], 'no automatic scroll writer through Answer for Points'],
  // the question's edge looks out at the foot until a landing's video is in: held there, the new place came scrolled down by the video's height
  ['fold-edge-held-for-a-late-video', 'fold.spec.ts', 'scrolled back from lets the video in',
    [['<innerHeight-60', '<innerHeight']], 'the page stays at its top', null, 'reader.js'],
  // a page without a video shows 46px of its question's card at arrival, its text cut off: at 44 the clock ran for a question nobody could read
  ['fold-clock-at-the-46-px', 'fold.spec.ts', 'a question below the window.*1280x800',
    [['up:i.top<a-60', 'up:i.top<a-44']], 'nor do 50 px of it'],
  ['fold-clock-at-its-last-edge', 'fold.spec.ts', 'a question below the window.*1280x800',
    [['i.top<a-60&&i.bottom>s+60', 'i.top<a-60']], 'nor does its last edge start one'],
  ['fold-letter-for-an-unseen-question', 'fold.spec.ts', 'a letter answers no question.*1280x800',
    [['||this._landQ&&!this._landQ.seen&&!this._landView(0,1)?.up', '']], 'a wrong letter'],
  ['fold-letter-dead-while-reading', 'fold.spec.ts', 'a letter answers no question.*390x631',
    [['&&!this._landView(0,1)?.up', '']], 'a letter answers it only where it can be seen'],
  ['fold-band-follows-the-bars', 'fold.spec.ts', 'the line being read.*390x631',
    [['Math.abs(this.H-this._foldH)>xi.bars', 'this.H!==this._foldH']], 'the window 60 px higher'],
  ['fold-band-of-another-width', 'fold.spec.ts', 'the line being read.*390x631',
    [['this._foldW!==this.W||', '!this._foldW||']], 'a window of 410x691'],
  ['fold-band-of-another-height', 'fold.spec.ts', 'the line being read.*390x631',
    [['||Math.abs(this.H-this._foldH)>xi.bars', '']], 'a window of 410x831'],
  ['fold-band-kept-on-a-computer', 'fold.spec.ts', 'the line being read.*1280x800',
    [['this.W>640||this._foldW', 'this._foldW']], 'a window of 1300x890'],
  ['fold-answers-under-the-window', 'fold.spec.ts', 'a question taken up at the window.s lower edge.*1280x800',
    [['i.getBoundingClientRect().bottom>a&&(n.scrollTop', 'this.isMobile()&&i.getBoundingClientRect().bottom>a&&(n.scrollTop']], 'every answer shows'],
  ['fold-line-on-the-labels-edge', 'fold.spec.ts', 'a hand narrower than the page.*1440x900',
    [['$?p.center-z/2:', '']], "it begins at the video's edge", null, 'reader.js'],
  ['fold-question-met-before-the-video', 'fold.spec.ts', 'Tab, a screen reader and the index.*390x631',
    [['h._landStackEl,h._landNavEl])m&&m.parentElement===i&&', 'h._landStackEl,h._landNavEl])!1&&m.parentElement===i&&']], 'as they stand', null, 'reader.js'],
  // (v1.435.8: a row of the index that is out of the page has no order)
  ['index-row-out-of-the-page', 'index-row.spec.ts', 'from the page of (an idea|a system) a link brings its place',
    [['if(Nt?.isConnected&&Lt?.isConnected&&R!==ke(Nt,Lt)', 'if(Nt&&Lt&&R!==ke(Nt,Lt)']], 'the place comes', null, 'reader.js'],
  ['fold-index-in-the-old-order', 'fold.spec.ts', 'Tab, a screen reader and the index.*1440x900',
    [['&&ke(n,Pt,Nt,C),h._landNavEl&&', '&&ke(n,Pt,Nt,!1),h._landNavEl&&']], 'as they stand', null, 'reader.js'],
  ['fold-paging-jumps-to-the-question', 'fold.spec.ts', 'the paging keys turn the pages.*390x631',
    [['?Math.min(o,n+c):Math.max(o,Math.min(a,n+c))', '?o:Math.max(o,Math.min(a,n+c))']], 'a page at a time', null, 'reader.js'],
  ['fold-paging-stuck-at-the-question', 'fold.spec.ts', 'the paging keys turn the pages.*1280x800',
    [['.offsetHeight+12-a),y=o>h?h:0', '.offsetHeight+12-a),y=h']], 'from there PageUp goes on up', null, 'reader.js'],
  // THE LINE ABOVE THE CARDS (v1.434.0; first-line.spec.ts): whose it is, where it stands, what it says
  ['first-line-after-the-first-move', 'first-line.spec.ts', '1440x900 a new device reads one line',
    [['||s.commit||s.escape||', '||s.escape||']], "the next visit is today's page", null, 'reader.js'],
  ['first-line-for-an-account', 'first-line.spec.ts', 'a device that holds an account',
    [['/owner:account:/.test(', '/owner:nobody:/.test(']], 'the page as it was', null, 'reader.js'],
  ['first-line-in-a-roll', 'first-line.spec.ts', 'not in a roll, and not in the one',
    [['return!r._readerIntent||s.commit', 'return s.commit']], "the front page's roll has no line", null, 'reader.js'],
  ['first-line-in-a-catch', 'first-line.spec.ts', 'not in a live catch',
    [['&&!s._defensePressure&&!s._studyRoll&&Se(', '&&!s._studyRoll&&Se(']], 'a live catch has no line', null, 'reader.js'],
  ['first-line-in-a-study', 'first-line.spec.ts', 'not in a study',
    [['&&!s._studyRoll&&Se(', '&&Se(']], 'a study has no line', null, 'reader.js'],
  ['first-line-in-a-story', 'first-line.spec.ts', 'not in a story: watch',
    [['&&!document.getElementById("ng-intro")', '']], 'neither the line nor its badge', null, 'reader.js'],
  ['first-line-old-badge', 'first-line.spec.ts', '1440x900 a new device reads one line',
    [['this._startHere?"Start here":"Suggested"', '"Suggested"']], 'one badge, its new word'],
  ['first-line-card-named-the-old-way', 'first-line.spec.ts', '1440x900 a new device reads one line',
    [['(i.recommended?t+". ":"")', '(i.recommended?"Suggested. ":"")']], "the card's own name says it"],
  ['first-line-other-side', 'first-line.spec.ts', '1440x900 a new device reads one line',
    [['"You are on the bottom. ":"You are on top. "', '"You are on top. ":"You are on the bottom. "']], 'the words', null, 'reader.js'],
  ['first-line-on-top-while-standing', 'first-line.spec.ts', '1440x900 a page without a side',
    [['.ty!=="positions"||Oe.test(n.t)?"":', '.ty!=="positions"?"":']], 'Standing-Position', null, 'reader.js'],
  ['first-line-taps-with-a-mouse', 'first-line.spec.ts', '1440x900 a new device reads one line',
    [['?"Tap":"Click")+" a move', '?"Click":"Tap")+" a move']], 'the words', null, 'reader.js'],
  ['first-line-on-the-title', 'first-line.spec.ts', '390x631 a new device reads one line',
    [['G+10-S(et).height', 'G+30-S(et).height']], "over the row's title", null, 'reader.js'],
  ['first-line-on-the-map', 'first-line.spec.ts', '390x631 a new device reads one line',
    [['G+10-S(et).height', 'G-10-S(et).height']], "under the map's share", null, 'reader.js'],
  ['first-line-inside-the-row', 'first-line.spec.ts', '1440x900 a new device reads one line',
    [['a.nextSibling!==e&&e.before(a),a}', 'a.parentNode!==e&&e.prepend(a),a}']], "over the row's title", null, 'reader.js'],
  ['first-line-a-frame-after-the-cards', 'first-line.spec.ts', '1440x900 from the press to the next hand',
    [['?.remove(),this.leaveReading()', ',this.leaveReading()']], 'no line and no Start here once the cards are gone', null, 'reader.js'],
  // (v1.439.0: its second row reaches over the end of the map's share, and a place is framed down to that end)
  ['first-line-the-framing-does-not-ask', 'first-line.spec.ts', '360x572 a narrow phone',
    [['l.bottom-ut(t,...it(e).slice(0,2),rt())', 'l.bottom']], "the place's whole name, its side's word too, ends above the line", null, 'place-view.js'],
  // the reader asked for something of its own before it is there (opening-rows-wait.spec.ts, W4)
  ['reader-asked-before-it-is-there', 'opening-rows-wait.spec.ts', 'W4 the reader is refused.*1440, /\\)',
    [['if(this._reader?.interacting){this._declineLandQ', 'if(this._reader.interacting){this._declineLandQ']], 'the page stands without its reader'],
  // the opponent's threats do not look like your moves (threats-step-back.spec.ts); the stylesheet's rows first
  ['threat-no-veil', 'threats-step-back.spec.ts', 'computer one move of yours', [], 'its strongest text stands back', [['background:#12141f73;pointer-events:none', 'pointer-events:none']]],
  ['threat-veil-too-thick', 'threats-step-back.spec.ts', 'phone one move of yours', [], 'its weakest text', [['#12141f73', '#12141f99']]],
  ['threat-numbers-keep-their-colour', 'threats-step-back.spec.ts', 'computer one move of yours', [], 'its weakest text', [[':is(span:not(.ng-choice-shape),strong){color:#eef1f6!important}', ':is(span:not(.ng-choice-shape)){color:#eef1f6!important}']]],
  ['threat-back-too-loud', 'threats-step-back.spec.ts', 'computer moves put away', [], "the shape on a card's back is as faint as it was", [[':is(span:not(.ng-choice-shape),strong)', ':is(span,strong)']]],
  ['threat-edge-of-yours', 'threats-step-back.spec.ts', 'phone one move of yours', [], 'its lower edge is red', [['.ng-choice-card[data-opponent-threat] .ngbar{background:#ef8585}', '']]],
  ['threat-veil-on-yours', 'threats-step-back.spec.ts', 'computer caught', [], 'yours,: at its full strength', [['.ng-choice-card[data-opponent-threat]:not(:hover,:focus-within,[data-revealed]):after', '.ng-choice-card:not(:hover,:focus-within,[data-revealed]):after']]],
  ['threat-never-clear', 'threats-step-back.spec.ts', 'phone one move of yours', [], 'CLEAR: the threat under the pointer', [['[data-opponent-threat]:not(:hover,:focus-within,[data-revealed]):after', '[data-opponent-threat]:not(:focus-within,[data-revealed]):after']]],
  ['threat-veil-deaf-to-the-keyboard', 'threats-step-back.spec.ts', 'computer one move of yours', [], "CLEAR: the threat with the keyboard's focus", [['[data-opponent-threat]:not(:hover,:focus-within,[data-revealed]):after', '[data-opponent-threat]:not(:hover,[data-revealed]):after']]],
  ['threat-press-plays', 'threats-step-back.spec.ts', 'computer one move of yours', [['!t||t.threat||this._filmTheater', '!t||this._filmTheater'], ['s||r.threat||this._againGo', 's||this._againGo']], 'NOTHING: a press on a threat'],
  ['one-move-says-sorted', 'threats-step-back.spec.ts', 'phone one move of yours', [['r[1]?"Sorted by win chance":""', '"Sorted by win chance"']], 'ONE: the line above your one move'],
  ['one-move-says-shown', 'threats-step-back.spec.ts', 'phone one move of yours', [['this._choiceDealt.size>1?"":"none"', 'this._choiceDealt.size>0?"":"none"']], 'ONE: the line above your one move'],
  ['one-move-in-the-plural', 'threats-step-back.spec.ts', 'phone one move of yours', [['e[1]?"Your moves":"Your move"', '"Your moves"']], 'ONE: the line above your one move'],
  ['one-move-no-way-back', 'threats-step-back.spec.ts', 'computer moves put away', [['this._hideMoves()||this._choiceDealt.size>1', 'this._choiceDealt.size>1']], 'ONE: with moves put away'],
  // the index begins with the moves and goes up with the page; the air before the opponent's threats (index-beside-moves.spec.ts)
  ['index-from-the-top', 'index-beside-moves.spec.ts', 'LEVEL 1440x900', [['y=E+j+10,', 'y=0,']], 'the index begins with the row', null, 'reader.js'],
  ['index-over-the-legend', 'index-beside-moves.spec.ts', 'LEVEL 1440x900', [['class="ng-legend"', 'class="ng-legend" data-map-foot="1"']], "it ends 12 px over the window's foot"],
  ['index-past-the-search', 'index-beside-moves.spec.ts', 'UP: .*own pass', [['Math.max(0,Math.round(L-t.scrollTop))', 'Math.round(L-t.scrollTop)']], 'it stands under the search', null, 'reader.js'],
  ['index-short-once-up', 'index-beside-moves.spec.ts', 'UP: .*own pass', [['"--up":L,transform:"translateY("+S+"px)","max-height":Math.max(44,B-x-S)', '"--up":L,transform:"translateY("+S+"px)","max-height":Math.max(44,B-x-L)']], 'under the search every entry is seen', null, 'reader.js'],
  ['index-tied-to-another-way', 'index-beside-moves.spec.ts', 'UP: .*tied to its scroll', [['"--up":L,', '"--up":L-40,']], 'no frame parts it from the row', null, 'reader.js'],
  ['index-only-beside-a-row', 'index-beside-moves.spec.ts', 'NONE: with the moves put away', [['y=E+j+10,I&&X(', 'this.app._handShown()&&(y=E+j+10),I&&X(']], 'its title is level with the message', null, 'reader.js'],
  ['index-moves-the-notice-at-rest', 'index-beside-moves.spec.ts', 'NOTICE', [['n.hidden||x+S>192?', 'n.hidden?']], 'where it stands without an index', null, 'reader.js'],
  ['index-under-the-notice', 'index-beside-moves.spec.ts', 'NOTICE', [['n.hidden||x+S>192?', '!0?']], 'the two do not touch', null, 'reader.js'],
  // the second press of two on one spot of the index (v1.436.10): the map's half, another entry's half, only where the index stood, only for 0.6 s
  ['index-twice-to-the-map', 'index-beside-moves.spec.ts', '1440x900, mouse.*the second meets the map', [['||this._reader?.indexLeft(t)}', '}']], 'ms after the first the second did nothing'],
  ['index-twice-to-an-entry', 'index-beside-moves.spec.ts', '1440x520, mouse.*the second meets another entry', [['if(this.indexLeft(h)&&b!=w.link&&', 'if(!1&&b!=w.link&&']], 'ms after the first the second did nothing', null, 'reader.js'],
  ['index-twice-takes-the-whole-map', 'index-beside-moves.spec.ts', 'a press on the map elsewhere closes the page', [['t.timeStamp-e.t<600&&t.clientX>=i.left&&t.clientX<=i.right&&t.clientY>=i.top&&t.clientY<=i.bottom', 't.timeStamp-e.t<600']], '300 ms after a press in the index', null, 'reader.js'],
  ['index-twice-for-good', 'index-beside-moves.spec.ts', '1440x900, mouse.*the second meets the map', [['t.timeStamp-e.t<600', 't.timeStamp-e.t<6e5']], '700 ms after it a press there closes the page', null, 'reader.js'],
  ['threats-air-as-before', 'index-beside-moves.spec.ts', 'AIR 1440: a place', [['display:flex;gap:18px;align-items:flex-end;', 'display:flex;gap:12px;align-items:flex-end;']], '18 px between yours and theirs'],
  ['threats-air-as-before-on-a-phone', 'index-beside-moves.spec.ts', 'AIR 390: a place', [], '18 px between yours and theirs', [['.ng-optionrow{padding-top:10px!important;', '.ng-optionrow{gap:9px!important;padding-top:10px!important;']]],
  // v1.436.12: from 521 to 599px the column under the row of moves is as wide as the row, and its text as wide as its card
  ['phone-column-kept-at-496', 'stacked-width.spec.ts', 'under 600px the video, the question and every section',
    [['h.width<1024&&(Q?496:600)', 'h.width<1024&&496']], 'the video begins where the row does', null, 'reader.js'],
  ['phone-column-text-kept-at-46ch', 'stacked-width.spec.ts', 'under 600px the video, the question and every section',
    [['.ng-section-body article{max-width:none}', '.ng-section-body article{}']], "every section's text has 14px on both sides", null, 'reading.css'],
  // ...and who gets as far as an article's sections is counted once a visit (`seeSection`)
  ['section-seen-every-time', 'section-seen.spec.ts', "390x691 a place's sections count once a visit",
    [['He||(He=!0,this.app.track("neural_section_seen",{node_type:t}))', 'this.app.track("neural_section_seen",{node_type:t})']], 'once a visit', null, 'reader.js'],
  ['section-seen-under-the-screen', 'section-seen.spec.ts', "390x691 a place's sections count once a visit",
    [['{root:this.root,rootMargin:"0px 0px -60px"}', '{root:this.root,rootMargin:"0px 0px 4000px"}']], 'nothing while they are', null, 'reader.js'],
  ['section-seen-of-places-only', 'section-seen.spec.ts', 'a page of ideas, whose sections are in view at once',
    [['Submissions|Principles|Learning|Systems)\\//.exec', 'Submissions)\\//.exec']], 'one, by its own kind', null, 'reader.js'],
  // v1.438.0: how an article's sections close (`dress`, `pressHead`, `jumpRow`, `relook`, sections-look.src.js), the test between two ways, and the two
  // older faults that came with it. Who is drawn and what is sent: tests/sections_draw.test.mjs, whose rules each have a broken copy of their own
  ['looks-word-stays-in-the-bar', 'section-looks.spec.ts', 'accordion, 390x664 1\\. the address',
    [['.replace(/([?&])sections=[^&]*(&|$)/,(l,a,c)=>c&&a)', '']], 'the rest of the address stays', null, 'reader.js'],
  ['looks-no-room-at-the-end', 'section-looks.spec.ts', "accordion, 390x664 2b\\. at the page's very end",
    [['let l=Math.ceil(o());if(l<1)return;', 'let l=Math.ceil(o());return;']], 'its head stands still', null, 'reader.js'],
  ['looks-room-never-given-back', 'section-looks.spec.ts', "accordion, 390x664 2b\\. at the page's very end",
    [['e=this.room?.offsetHeight;if(!e)return;', 'e=this.room?.offsetHeight;return;']], 'given back once one has scrolled up', null, 'reader.js'],
  ['looks-a-search-is-a-choice', 'section-looks.spec.ts', 'accordion, 390x664 5\\. closed text',
    [['()=>{this.found.add(t.type),this.sync()', '()=>{this.toggleSection(t.type,!0),this.sync()']], 'a search is no choice', null, 'reader.js'],
  ['looks-question-too-near', 'section-looks.spec.ts', 'accordion, 390x664 6\\. the moves and the question',
    [['!this.folds||this.gameSections[1].card.hidden?6:', '1?6:']], 'as far from the first section', null, 'reader.js'],
  ['looks-new-starts-all-open', 'section-looks.spec.ts', 'new, 390x664 7\\. what starts open',
    [['this.tail=this.lines&&innerWidth<=640', 'this.tail=!1']], 'is looked up', null, 'reader.js'],
  ['looks-new-closes-the-risks', 'section-looks.spec.ts', 'new, 390x664 7\\. what starts open',
    [['|overview|principles|safety)$/', '|overview|principles)$/']], 'the injury risks', null, 'reader.js'],
  ['looks-new-says-nothing', 'section-looks.spec.ts', 'new, 1440x900 8\\. a closed head says',
    [['e.sum.textContent=e.control?"":', 'e.sum.textContent=1?"":']], 'its head says what is inside', null, 'reader.js'],
  ['looks-new-says-it-when-open', 'section-looks.spec.ts', 'new, 1440x900 8\\. a closed head says',
    [['(e.sum.hidden=i||!e.sum.textContent)', '(e.sum.hidden=!e.sum.textContent)']], 'its text is there to read', null, 'reader.js'],
  ['looks-row-opens-nothing', 'section-looks.spec.ts', 'new, 390x664 9\\. on a phone a row',
    [['this.shown(e)||(this.toggleSection(e.type,!0),this.layoutNow()),', '']], 'a press on its name opens it', null, 'reader.js'],
  ['looks-row-covers-the-head', 'section-looks.spec.ts', 'new, 390x664 9\\. on a phone a row',
    [['S(e.card).top-S(this.jump).bottom-6', 'S(e.card).top-S(this.root).top']], 'right under the row', null, 'reader.js'],
  ['looks-row-lights-the-first', 'section-looks.spec.ts', 'new, 390x664 9\\. on a phone a row',
    [['S(i.card).top<=t).pop()?.chip', 'S(i.card).top<=t).shift()?.chip']], 'the one being read is lit', null, 'reader.js'],
  ['looks-settings-page-waits', 'section-looks.spec.ts', 'dashboard, 390x664 10\\.',
    [['this._reader?.relook(),', '']], 'at once, behind the dashboard', null, 'settings-ui.js'],
  ['looks-settings-loses-the-place', 'section-looks.spec.ts', 'dashboard, 390x664 10\\.',
    [['l&&(t.scrollTop+=S(l.card).top-n,', 'l&&(']], 'stays where it stood', null, 'reader.js'],
  ['looks-settings-box-reads-the-store', 'section-looks.spec.ts', 'dashboard, 390x664 10\\.',
    [['this._reader?.shown?.({type:c})??', '']], 'a box says what the page shows', null, 'settings-ui.js'],
  ['looks-a-cross-turned', 'section-looks.spec.ts', 'original and new, 390x664 12\\.',
    [[':not([data-collapsed=true])>[data-fold] .ng-section-x{transform:', '.ng-section-x{transform:']], "none of today's crosses is turned", null, 'reading.css'],
  ['looks-an-arrow-stands', 'section-looks.spec.ts', 'original and new, 1440x900 12\\.',
    [[':not([data-collapsed=true])>[data-fold] .ng-section-x{transform:rotate(180deg)}', '']], 'the arrow is turned where a section is open', null, 'reading.css'],
  ['looks-a-place-behind-the-row', 'section-looks.spec.ts', 'original and new, 390x664 13\\.',
    [['-6-(this.articleEl.contains(t)&&this.jump?.offsetHeight||0)', '-6']], 'an address that names #common-offensive-mistakes', null, 'reader.js'],
  ['looks-the-browsers-place-behind-the-row', 'section-looks.spec.ts', 'original and new, 390x664 13\\.',
    [['[data-sections=new]{scroll-padding-top:50px}', '']], 'scrolled to by the browser itself', null, 'reading.css'],
  ['looks-settings-row-comes-later', 'section-looks.spec.ts', 'the front page, 390x664 14\\.',
    [['n.appendChild(l);let O=s("div","ng-set-arts")', 'setTimeout(()=>n.appendChild(l),400);let O=s("div","ng-set-arts")']], 'the row stands with the boxes, from the first', null, 'settings-ui.js'],
  ['looks-settings-row-never-says', 'section-looks.spec.ts', 'the front page, 390x664 14\\.',
    [['w=o.look();', 'w=0;']], 'and says what one has', null, 'settings-ui.js'],
  ['looks-settings-drawn-twice', 'section-looks.spec.ts', 'the front page, 390x664 18\\.',
    [['n.appendChild(l);let O=s("div","ng-set-arts")', 'n.appendChild(l),this._z||(this._z=1,setTimeout(()=>this.renderSettings(),12));let O=s("div","ng-set-arts")']], 'drawn once, and it stands', null, 'settings-ui.js'],
  ['looks-word-lost-with-the-front-page', 'section-looks.spec.ts', 'the front page, 390x664 14\\.',
    [['localStorage.bjj_sections_asked=', '']], "left before the reader's file was there"],
  ['looks-word-beats-a-later-choice', 'section-looks.spec.ts', 'the front page, 390x664 16\\.',
    [['&&+o[1]>this.chosen()', '']], "the later choice stands on that tab's next page", null, 'reader.js'],
  ['looks-word-for-whoever-comes', 'section-looks.spec.ts', 'the front page, 390x664 17\\.',
    [['o[3]===(t._progressOwner?.id||"")&&', '']], "the second one's own look", null, 'reader.js'],
  ['looks-a-result-twice', 'section-looks.spec.ts', 'original and new, 390x664 15\\.',
    [['c[m]=c[m]?parseFloat(c[m])+parseFloat(d)+"%":d', 'c[m]=d']], '/Transitions/Knee-Extraction', null, 'reader.js'],
  ['looks-both-tables-added-up', 'section-looks.spec.ts', 'original and new, 390x664 15\\.',
    [['o=i.flat();for(let a of i){', 'o=i.flat();for(let a of[o]){']], '/Transitions/Knee-Extraction', null, 'reader.js'],
  ['sections-drawn-a-second-late', 'section-draw.spec.ts', '390x691 1\\. new',
    [['this.root.scrollTop>0&&e(),', '']], 'as they came, before that second', null, 'reader.js'],
  ['sections-drawn-lower-on-a-phone', 'section-draw.spec.ts', '390x691 2\\. what the draw waits for',
    [['this.seeing.observe(this.jump?.offsetHeight?this.jump:this.body)', 'this.seeing.observe(this.body)']], 'one height', null, 'reader.js'],
  ['strip-wheel-is-the-maps', 'strip-wheel.spec.ts', '1440x900.*scrolls the page down',
    [['d.target!==r.canvas||A(0)!==r.canvas||d.ctrlKey||', '1||']], "the page has gone the wheel's way", null, 'reader.js'],
  ['strip-wheel-on-a-touch-screen', 'strip-wheel.spec.ts', '390x631, a touch screen .*handed to the canvas',
    [['||A(0)!==r.canvas||', '||']], "a touch screen's map is pulled smaller", null, 'reader.js'],
  ['strip-wheel-beside-the-cards', 'strip-wheel.spec.ts', '1440x900.*beside the cards',
    [['||!A(-17)||!A(17)||(', '||(']], 'the map is pulled smaller', null, 'reader.js'],
  ['index-bright-in-his-turn', 'opponent-turn-chain.spec.ts', 'S4 the article steps back',
    [['for(let s of[this._readerTocEl,...', 'for(let s of[...']], 'and its list of contents with it'],
  ['reading-in-his-turn-is-faint', 'opponent-turn-chain.spec.ts', 'S4 whoever reads in his turn',
    [['this.app.setPaused(!0),this.app._chainArticle(!1),', 'this.app.setPaused(!0),']], 'the game waits, and what is read is there to be read', null, 'reader.js'],
  ['his-turn-goes-on-bright', 'opponent-turn-chain.spec.ts', 'S4 whoever reads in his turn',
    [['this._chainOpen()&&this._chainArticle(!0)', '0']], 'the game goes on'],
  ['focus-in-his-turn-is-faint', 'opponent-turn-chain.spec.ts', 'S4 whoever reads in his turn',
    [[':is(.ng-reader-article,.ng-reader-head,.ng-reader-toc):has(:focus-visible){opacity:1!important}', '']], 'the row in focus, and its list', null, 'reading.css'],
  // v1.436.13: every answer to a card's question counts, right or wrong, the first or a later one (`installReader`)
  ['answer-only-the-right-ones', 'answer-given.spec.ts', "a roll's question with options",
    [['F.status==="applied"&&w(!!A)', 'F.status==="applied"&&A&&w(!!A)']], 'a wrong answer is an answer', null, 'reader.js'],
  ['answer-only-the-first', 'answer-given.spec.ts', 'the study deck',
    [['F.status==="applied"&&w(!!A)', 'F.status==="applied"&&(!A||F.effects.firstCredit)&&w(!!A)']], 'right again: no second credit, but a second answer', null, 'reader.js'],
  ['answer-of-one-question-twice', 'answer-given.spec.ts', 'the study deck',
    [['F.status==="applied"&&w(!!A)', 'w(!!A)']], 'one question answered twice is one answer', null, 'reader.js'],
  ['answer-before-the-reader-lost', 'answer-given.spec.ts', "an answer given before the reader's file",
    [['for(let p of Object.values(r._knowledgeAttempts||{}))w(p.correct);', '']], 'told late, not lost', null, 'reader.js'],
  ['answer-without-the-marks', 'answer-given.spec.ts', "the introduction's marks",
    [['w=p=>r.track("neural_answer_given"', 'w=p=>Object.getPrototypeOf(r).track.call(r,"neural_answer_given"']], 'the marks', null, 'reader.js'],
  // v1.436.11 (issue 583): on a touch screen the reading column takes the finger itself, and what shows between its cards is still the map's.
  ['touchscroll-lets-the-finger-through', 'touch-scroll.spec.ts', 'the article of a position takes the finger itself',
    [['!!p._onMap&&!!this.coarse?.matches', '!1']], 'a position: no scroller lets the finger through', null, 'reader.js'],
  ['touchscroll-ground-dead', 'touch-scroll.spec.ts', 'a finger on the map between the cards drags',
    [['if(!v&&!this._onMap(_.target)){for(let S of', 'if(!v){for(let S of']], 'the map went with the finger, across'],
  ['touchscroll-ground-pans-the-article', 'touch-scroll.spec.ts', 'a finger on the map between the cards drags',
    [['overflow:clip;touch-action:none', 'overflow:clip']], 'the article has not moved', null, 'reading.css'],
  // what the column's parts hear, the column does not: heard there, a press or the wheel on the ground is reading too...
  ['touchscroll-ground-is-reading', 'touch-scroll.spec.ts', 'in a roll a finger on the map between the cards',
    [['this.articleEl])for(let i of["wheel"', 'this.articleEl,this.root])for(let i of["wheel"']], 'nobody has begun to read', null, 'reader.js'],
  ['touchscroll-wheel-is-reading', 'touch-scroll.spec.ts', 'the wheel over the map between the cards',
    [['this.articleEl])for(let i of["wheel"', 'this.articleEl,this.root])for(let i of["wheel"']], 'the map is pulled smaller', null, 'reader.js'],
  // ...and a column that answers a press itself, by a listener or as a tab stop, keeps the finger that came down beside the star or Search
  ['touchscroll-column-hears-the-click', 'touch-scroll.spec.ts', 'beside a control over the map, 390x691',
    [['this.articleEl])I(s,"click"', 'this.articleEl,this.root])I(s,"click"']], 'fingers are', null, 'reader.js'],
  ['touchscroll-column-is-a-tab-stop', 'touch-scroll.spec.ts', 'beside a control over the map, 768x1024',
    [['ot?t.removeAttribute("tabindex"):t.tabIndex=-1', '0']], 'fingers are', null, 'reader.js'],
  // (the star does not hang on that: its place on the ground is nearer than the column. Without the place no finger finds the star at all)
  ['touchscroll-ends-a-roll-beside-the-star', 'touch-scroll.spec.ts', 'a finger 6 px right of the star opens it',
    [['s=e.hasAttribute("data-takes-touch")?[', 's=!1?[']], 'the roll goes on where it was', null, 'reader.js'],
  ['touchscroll-ends-a-roll-beside-search', 'touch-scroll.spec.ts', 'a finger 6 px below Search opens it',
    [['ot?t.removeAttribute("tabindex"):t.tabIndex=-1', '0']], 'the roll goes on where it was', null, 'reader.js'],
  ['touchscroll-ground-takes-the-keyboard', 'touch-scroll.spec.ts', 'a tap on a place between the cards',
    [['ot?t.removeAttribute("tabindex"):t.tabIndex=-1', '0']], 'the column has not taken the keyboard', null, 'reader.js'],
  // (a story keeps every press to itself at the window: the column may be no tab stop then either, or it has the keys when the story is over)
  ['touchscroll-keyboard-after-a-story', 'introduction.spec.ts', 'on a phone pick: a newcomer goes from the landing',
    [['ot?t.removeAttribute("tabindex"):t.tabIndex=-1', '0']], "the keys are the page's, as after a Skip", null, 'reader.js'],
  // the star stands on the map, under the column: it has its place on the ground, over itself, wherever it goes and only while it is there
  ['touchscroll-star-not-handed-on', 'seat-star.spec.ts', "390x631 touch, a fresh visitor a press on the seat's star opens the list menu",
    [['this.starDown===i&&i.click()', '0']], 'still open two seconds after the press', null, 'reader.js'],
  ['touchscroll-star-place-astray', 'touch-scroll.spec.ts', "nothing lies under the column's ground but the map and its stars",
    [[';border-radius:${i.style.borderRadius};transform:${i.style.transform}`', ';border-radius:${i.style.borderRadius}`']], 'a control a finger can no longer reach', null, 'reader.js'],
  ['touchscroll-star-place-waits-for-a-frame', 'touch-scroll.spec.ts', 'the star has its place as soon as the column takes the finger',
    [['ot&&this.stars(),', '']], 'the column has just taken the finger', null, 'reader.js'],
  ['touchscroll-star-place-goes-with-the-column', 'touch-scroll.spec.ts', 'the star has its place as soon as the column takes the finger',
    [['`top:${-parseFloat(e.style.top)}px;', '`top:-72px;']], 'the column has gone down, the star has not', null, 'reader.js'],
  // ...and it is a control to Safari, which would lose some of its taps otherwise
  ['touchscroll-star-place-no-control', 'touch-scroll.spec.ts', "the star's place is a control to Safari",
    [['{role:"button","data-star-for"', '{"data-star-for"']], 'Safari sends its click at once', null, 'reader.js'],
  // ...the pointer over that place is over the star: a hovered pair keeps it
  ['touchscroll-star-lost-under-the-mouse', 'touch-scroll.spec.ts', 'a mouse goes from a pair to its star',
    [['closest?.("[data-seat-star],[data-star-for]")', 'closest?.("[data-seat-star]")']], 'its star is still there under the mouse'],
  // ...only the star that was pressed is clicked, and none that a roll has taken away from under the finger
  ['touchscroll-star-not-the-pressed-one', 'touch-scroll.spec.ts', 'a star that comes under a finger which pressed a place',
    [['this.starDown===i&&i.click()', 'i.click()']], 'the star has not been clicked', null, 'reader.js'],
  ['touchscroll-star-gone', 'touch-scroll.spec.ts', 'a star taken off the page while the finger lies on it',
    [['s.includes(i.star)||i.remove()', '0']], 'no menu came for a star that is gone', null, 'reader.js'],
  // ...and not where the map takes no press just then: the second tap of two on an index entry, the index gone from under it
  ['touchscroll-star-where-the-map-waits', 'touch-scroll.spec.ts', 'the second tap of two on an entry does not reach a star',
    [['this.starDown=!t._mapWaits?.(s)&&s.target.star', 'this.starDown=s.target.star']], '300 ms after the first the second did nothing', null, 'reader.js'],
  // a place in the finger's reach beside a control has the whole press, the click too
  ['touchscroll-place-and-search-both', 'touch-beside-control.spec.ts', 'a place 6 px beside Search takes its own tap',
    [['(R=j||!t._mapWaits(o),o.stopPropagation()', '(R=j,o.stopPropagation()']], 'the place is opened, and only it', null, 'edge-line.js'],
  // ...but not while the map takes no press: the click is all that tap can do then
  ['touchscroll-place-while-the-map-waits', 'touch-beside-control.spec.ts', 'a place 6 px beside Search leaves the tap to Search',
    [['(R=j||!t._mapWaits(o),o.stopPropagation()', '(R=1,o.stopPropagation()']], 'the search opens, and the place does not', null, 'edge-line.js'],
  // before its first layout the ground has no size: the column itself would lie over the map
  ['touchscroll-column-before-its-ground', 'touch-scroll.spec.ts', 'the column takes the finger only once its ground is there, at /Positions/Mount',
    [['"data-reader":"",tabindex:"-1"}),this.ground', '"data-reader":"","data-takes-touch":"",tabindex:"-1"}),this.ground']], 'the column never took the finger with no ground under it', null, 'reader.js'],
  ['touchscroll-ground-scrolls-away', 'touch-scroll.spec.ts', 'on a tablet far down the article',
    [['display:block;position:sticky;top:0', 'display:block;position:relative;top:0']], "bare map is seen inside the column's box", null, 'reading.css'],
  // THE FRONT PAGE WAITS (v1.437.0): what ends the clock, the one roll, the way back, the flight, and no dead page without its file
  ['opening-clock-goes-on', 'front-page-waits.spec.ts', 'ENDS 390x631 a drag of the map',
    [['v=()=>{g=!0,b()};u.onfinish', 'v=()=>{};u.onfinish']], 'no roll begins', null, 'opening.js'],
  // v1.440.0, no button: when the count runs, what ends it and what does not, and a bottom that catches nothing
  ['opening-count-over-a-coming-map', 'front-page-waits.spec.ts', 'CLOCK: five seconds',
    [['!g&&c!=null&&t.alpha===1', '!g&&c!=null']], 'no count over a map that is still coming up', null, 'opening.js'],
  ['opening-count-of-eight', 'front-page-waits.spec.ts', 'CLOCK: five seconds',
    [['duration:5*1e3', 'duration:8*1e3'], ['Math.ceil(5-', 'Math.ceil(8-']], 'every second in its turn', null, 'opening.js'],
  ['opening-count-comes-back', 'front-page-waits.spec.ts', 'ENDS 1440x900 a key',
    [['v=()=>{g=!0,b()};u.onfinish', 'v=()=>{g=!0,b(),setTimeout(()=>{g=!1,u.currentTime=0,b()},1600)};u.onfinish']], '...and it does not come back', null, 'opening.js'],
  ['opening-count-again-after-back', 'front-page-waits.spec.ts', '390x631 START:',
    [['g||(_=!0,v(),y())', 'g||(_=!0,v(),y(),g=!1)']], 'Back: no count', null, 'opening.js'],
  ['opening-moving-mouse-ends-it', 'front-page-waits.spec.ts', 'NO ACT: a mouse that only moves',
    [['["pointerdown","touchstart","wheel"', '["pointermove","pointerdown","touchstart","wheel"']], 'the count goes on under the mouse', null, 'opening.js'],
  ['opening-count-catches-a-press', 'front-page-waits.spec.ts', '390x631 LOOK:',
    [['#ng-open div{position:absolute;', '#ng-open div{pointer-events:auto;position:absolute;']], 'NOTHING AT THE BOTTOM CATCHES A PRESS', null, 'opening.js'],
  // ...and an early act: the map goes on to its rest, with nothing else of a close, unless a hand has moved it
  ['opening-early-act-stops-the-map', 'front-page-waits.spec.ts', 'AN EARLY ACT:',
    [['if(d&&!S){let{vw:', 'if(0){let{vw:']], 'after a key the map comes to its rest', null, 'opening.js'],
  // ...and the sidebar opened over the front page that a practice left behind: the mark of its second entry stays
  ['opening-sidebar-takes-the-mark', 'front-page-waits.spec.ts', 'ITS WAY OUT:',
    [['{ngMap:globalThis.history?.state?.ngMap||!0}', '{ngMap:!0}']], 'two entries of the front page at the most'],
  ['opening-early-act-takes-the-map-from-the-hand', 'front-page-waits.spec.ts', 'AN EARLY ACT:',
    [['<.5&&(L.call(t),N())', '<1e9&&(L.call(t),N())']], 'a hand moved it: it stays where the hand left it', null, 'opening.js'],
  ['opening-clock-deaf-to-keys', 'front-page-waits.spec.ts', 'ENDS 1440x900 a key',
    [['"touchstart","wheel","keydown","focusin"]', '"touchstart","wheel","focusin"]']], 'no roll begins', null, 'opening.js'],
  ['opening-clock-beside-a-drawer', 'front-page-waits.spec.ts', 'ENDS 390x631 the drawer',
    [['t.deckOpen||t.modalRef.current?.style.display==="flex"', '0']], 'no roll begins', null, 'opening.js'],
  ['opening-clock-out-of-sight', 'front-page-waits.spec.ts', 'OUT OF SIGHT it stands still',
    [['e&&!document.hidden?u.play():u.pause()', 'e?u.play():u.pause()']], 'out of sight the clock stands', null, 'opening.js'],
  ['opening-flight-from-the-middle', 'front-page-waits.spec.ts', '1440x900 START:',
    [['{by:"clock",x:e+(t.camTarget._paneFraction||0)*o,y:n}', '{by:"clock"}']], 'FLIGHT: no jump', null, 'opening.js'],
  // ...and the front page after every way back, and what a page at rest asks for
  ['opening-reader-keeps-the-clock', 'front-page-waits.spec.ts', 'A PAGE ASKED FOR AND NOT YET THERE as the count runs out',
    [['H=()=>{t._dropReading(),t._readerIntent=t._refPage=!1,t._reader?.leaveReading()}', 'H=()=>{t._refPage=!1}']], 'the hand comes', null, 'opening.js'],
  ['opening-framed-as-a-page-of-ideas', 'front-page-waits.spec.ts', 'WAY BACK 390x631 a dot, Back:',
    [['t._readerIntent=t._refPage=!1', 't._readerIntent=!1']], 'framed as a place, not as a page of ideas', null, 'opening.js'],
  ['opening-practice-keeps-the-front-page', 'front-page-waits.spec.ts', 'WAY BACK 390x631 a practice, Esc:',
    [['return h(!1,!0)', 'return h(!1)']], 'the opening stands again', null, 'opening.js'],
  ['opening-practice-takes-the-entry', 'front-page-waits.spec.ts', 'WAY BACK 390x631 a practice, Back:',
    [['o&&!(s&&history.state?.ngMap!==2)', 'o']], 'the opening stands again', null, 'opening.js'],
  ['opening-two-steps-off-the-site', 'front-page-waits.spec.ts', 'ITS WAY OUT:',
    [['A&&history.state?.ngMap===!0&&history.back()', '0']], 'one Back leaves the site', null, 'opening.js'],
  ['opening-clock-outlives-its-app', 'front-page-waits.spec.ts', 'MOUNTED ANEW UNDER A RUNNING CLOCK:',
    [['()=>{O=l=_=0,clearTimeout(T),u.cancel()}', '()=>{}']], "the old one's end ends nothing here", null, 'opening.js'],
  ['opening-clock-deaf-to-a-set-focus', 'front-page-waits.spec.ts', 'FOCUS set on Search',
    [['"keydown","focusin"]', '"keydown"]']], 'no roll begins', null, 'opening.js'],
  // ...and the map that stands still (v1.440.1): the small lights back over it, and a page at rest that comes back by a timer
  ['opening-lights-back', 'front-page-waits.spec.ts', 'NOTHING MOVES BUT THE COUNT:',
    [['</style><div>', '</style><span data-lit style="position:absolute;width:6px;height:6px;background:#b0caff;opacity:0"></span><div>'],
      ['if(clearTimeout(M),!b)return;', 'if(clearTimeout(M),!b)return;document.querySelector("[data-lit]").animate({translate:["90px 200px","240px 330px"],opacity:[0,1,1,0]},2400);']],
    'under the count nothing moves but the ring', null, 'opening.js'],
  ['opening-at-rest-by-a-timer', 'front-page-waits.spec.ts', 'NOTHING MOVES BUT THE COUNT:',
    [['(!f||r)&&(M=setTimeout(', '(M=setTimeout(']], 'after a key nothing comes back by a timer', null, 'opening.js'],
  // A place framed with its own moves (v1.439.0). Which framing names what, on every side of both rulesets, is tests/place_view.test.mjs, without a browser;
  // these aim at place-view.js, the late file, and at what the page does with it.
  ['place-name-stays-under-the-index', 'article-sections.spec.ts', 'current node stays where it is framed',
    [['A&&(o.fillText=(', '!1&&(o.fillText=(']], '1366px reading:', null, 'edge-line.js'],
  ['place-framed-at-every-reckoning', 'place-view.spec.ts', '1440x900 FRAMED ONCE:',
    [['if(x?.key!==r){let i=nt(e);', 'if(!0){let i=nt(e);']], 'ONE RECKONING: none after the first', null, 'place-view.js'],
  ['place-framed-by-a-late-file', 'place-view.spec.ts', '390x691 FILE:',
    [['G=t.focusIdx,Y=t.camTarget&&G>=0?G:-1', 'G=t.focusIdx,Y=-1']], 'LATE: the map stands', null, 'place-view.js'],
  ['place-marks-without-a-hand', 'place-view.spec.ts', '390x691 HAND:',
    [['t._unmarked?.()', '!1']], 'NO MARKS at rest', null, 'edge-line.js'],
  ['place-marks-stay-at-the-next', 'place-view.spec.ts', '390x691 HAND:',
    [['Y=-1,t._mapHand=0;', 'Y=-1;']], 'GONE at the next place', null, 'place-view.js'],
  ['place-dim-for-ever', 'place-view.spec.ts', '390x691 LOOK AROUND:',
    [['&&c>t._paneLayout().left&&c<t.W&&h>0&&h<t.H', '']], 'FULL again', null, 'place-view.js'],
  ['place-dim-from-afar', 'place-view.spec.ts', '1440x900 FROM AFAR:',
    [['return I.vw<t.graphW*.6&&', 'return ']], 'FULL from afar', null, 'place-view.js'],
  ['place-pointed-at-stays-dim', 'place-view.spec.ts', '1440x900 PRESS:',
    [['[t._hover?.idx,...t.pulse?.path||[],', '[...t.pulse?.path||[],']], 'POINTED AT: full', null, 'place-view.js'],
  ['place-pressed-stays-dim', 'place-view.spec.ts', '390x691 PRESS:',
    [['M&&!i.out.has(M.idx)&&(I[M.idx]=1)', 'M&&0']], 'PRESSED: full', null, 'place-view.js'],
  // (the reader's findings: the hand on a move's page, the drawer, the exchange, a file that comes late)
  ['place-balls-of-the-hand-dim', 'place-view.spec.ts', '1440x900 THE HAND: on the page of a move, from the other side',
    [['let v=nt(l);i.out=new Set(v.length||t.optionIdxs.length?v:', 'let v=nt(l);i.out=new Set(l.ty==="positions"?v:']], 'a dim ball among them', null, 'place-view.js'],
  ['place-framed-for-names-nobody-writes', 'place-view.spec.ts', '390x691 THE HAND: on the page of a move of yours',
    [['let i=nt(e);if(!i.length)return;let u=t.isMobile()', 'let i=e.ty==="positions"?nt(e):Object.assign([...t.adj[e.idx]].filter(q=>t._way(e.idx,q)>0),{all:[]});if(!i.length)return;let u=t.isMobile()']], 'in the picture', null, 'place-view.js'],
  ['place-under-the-drawer', 'place-view.spec.ts', '1440x900 DRAWER at 1440x900',
    [['y=a?0:t.sbOffset()/2', 'y=0']], 'the drawer open: the place is whole', null, 'place-view.js'],
  ['place-map-flashes-between-two-places', 'place-view.spec.ts', '390x691 NO FLASH: .* \\(it works\\)',
    [['(a&&a.home!==o&&(', '(!1&&('], ['(t._mapHand||!t.camTarget||!m(t.camTarget))', '!0']], 'NO FLASH: the mean strength', null, 'place-view.js'],
  // (caught: the app dims the rest by itself from one frame to the next, and the strengths have to go over into that and out of it)
  ['place-catch-ends-in-the-light', 'place-view.spec.ts', '390x691 NO FLASH: caught, and out of it',
    [['r.K[w]=Math.min(1,r.K[w]*P)', 'r.K[w]=Math.min(1,r.K[w]*Math.max(1,P))']], 'NO FLASH (', null, 'place-view.js'],
  ['place-catch-begins-in-the-dark', 'place-view.spec.ts', '390x691 NO FLASH: caught, and out of it',
    [['r.K[w]=Math.min(1,r.K[w]*P)', 'r.K[w]=Math.min(r.K[w],r.K[w]*P)']], 'the map blinks dark', null, 'place-view.js'],
  ['place-late-file-takes-the-marks', 'place-view.spec.ts', '1440x900 FILE:',
    [['t._unmarked=()=>!t._mapHand&&t.focusIdx!==Y', 't._unmarked=()=>!t._mapHand']], 'LATE: names, marks and strengths', null, 'place-view.js'],
  ['place-late-file-dims', 'place-view.spec.ts', '390x691 FILE:',
    [['||!t._mapHand&&o===Y', '']], 'LATE: names, marks and strengths', null, 'place-view.js'],
  // (what its neighbours found, v1.439.0: the name on its way to where the place will stand, the pen its names are measured with, a film, the size of its letters)
  ['place-name-changes-sides-on-its-way', 'opening-camera.spec.ts', "390x844: a restart's one name from the pick to rest",
    [['X?X.left?s-n:e:void 0', 'void 0']], 'TRAVEL: the name never jumps', null, 'place-view.js'],
  ['place-names-measured-on-another-line', 'map-names.spec.ts', 'map names 1440x900 no two names closer than',
    [[',s.textBaseline="bottom";let I=t._planNames("view"', ';let I=t._planNames("view"']], 'every name is inked where it is published', null, 'place-view.js'],
  ['place-frames-a-film', 'history-replay.spec.ts', '390x631 by touch .* over a staged board',
    [['if(t._replay)return;', '']], 'it covers no control but the hand the film itself put away', null, 'place-view.js'],
  ['place-letters-by-the-lent-ball', 'phone-name-fit.spec.ts', 'the widest names a phone draws at 22.5px',
    [['n&&(e.r=n[1]);', '']], 'is drawn at 22.5px', null, 'place-view.js'],
  ['place-under-the-notice', 'opponent-turn-chain.spec.ts', 'the reward notice held through his turn shows 1.2 s after the hand',
    [['{right:"auto",left:t._paneLayout(!0).left+76+"px"}', '{}']], "the notice does not cover the seat's name", null, 'place-view.js'],
  ['opening-dead-without-its-file', 'front-page-waits.spec.ts', 'NO FILE: the roll starts by itself',
    [['this._introHold=l=>l<gr,import(this._appAsset(r?"intro.js":"opening.js"))', 'this._introHold=l=>!0,import(this._appAsset(r?"intro.js":"opening.js"))']], 'the hand comes'],
  // v1.437.3: from the pressed card to where it leads one picture, and the zoom turns once at most (`_shot`)
  ['exchange-camera-of-no-owner', 'exchange-camera.spec.ts', 'a roll at 390: countered, to a place',
    [['this.startExecution(t,e),this._shot={},', 'this.startExecution(t,e),']], 'three times the rest at most'],
  ['exchange-camera-as-wide-as-it-likes', 'exchange-camera.spec.ts', 'a roll at 390: countered, to a place',
    [['max:3,far', 'max:30,far']], 'three times the rest at most', null, 'reader.js'],
  // (each place has a width of its own, v1.439.0: the one it will have when the story is gone; and a picture begun at a wide one)
  ['exchange-camera-landing-as-wide-as-the-story-has-it', 'exchange-camera.spec.ts', 'pick at 390, Bottom: it works',
    [['if(!this.led||this.own)return;', 'return;']], 'the zoom turns at most once', null, 'intro.js'],
  // (a place really too high, by 40 px: the strip that is free once the words are gone reaches up to where a place may stand, and no further)
  ['exchange-camera-place-too-high', 'exchange-camera.spec.ts', 'pick at 390, Bottom: it works',
    [['cy:w.z.P.y-(w.y-o/2)/w.z.s', 'cy:w.z.P.y-(w.y-40-o/2)/w.z.s']], 'the strip', null, 'place-view.js'],
  ['exchange-camera-under-the-last-words-as-the-story-has-it', 'exchange-camera.spec.ts', 'watch at 390, Top: countered, to a place',
    [['if(!this.led||this.own)return;', 'if(!this.run)return;']], 'the zoom turns at most once', null, 'intro.js'],
  ['exchange-camera-in-to-its-limit-first', 'exchange-camera.spec.ts', 'watch at 1440, Top: countered, to a finish',
    [['far:.42', 'far:0']], '...and that turn goes in', null, 'reader.js'],
  ['exchange-camera-a-place-passed-through-raises-the-limit', 'exchange-camera.spec.ts', 'pick at 1166, Top: countered, to a place',
    [['t.w?0:s.rollCamTarget(', 's.rollCamTarget('], ['O=t.max||(t.max=', 'O=(t.max=']], 'three times the rest at most', null, 'reader.js'],
  ['exchange-camera-in-at-every-landing', 'exchange-camera.spec.ts', 'watch at 390, Top: countered, to a place',
    [['this.hold?void 0:n.apply(t,r)', 'n.apply(t,r)']], 'the zoom turns at most once', null, 'intro.js'],
  ['exchange-camera-flies-over-the-map', 'cards-at-the-verdict.spec.ts', '390x631.*three quick presses',
    [['1.02*Math.max(i||1/0,t.w,e.w)', '1/0']], 'three times what the roll does at most'],
  ['exchange-camera-holds-still-beside-the-drawer', 'roll-execution.spec.ts', 'pane true; reduced motion false',
    [['&&!h&&!d&&!a&&(r=null)', '&&!h&&!d&&(r=null)']], 'the move stands beside the drawer, not under it'],
  // (the new place's point with the old one's size: the size alone holds the old place, which harms nothing)
  ['exchange-camera-lift-of-another-place', 'exchange-camera.spec.ts', 'pick at 390, Bottom: countered, to a place',
    [['_=l?l.home:g?g.seg>=g.path.length-1?g.path[g.path.length-1]:-1:this.focusIdx', '_=this.focusIdx'], ['k=l?this.pairMid(x):this.camFocus', 'k=this.camFocus']], 'where the light goes never leaves the strip again'],
  ['exchange-camera-picture-not-kept', 'exchange-camera.spec.ts', 'pick at 1440, Top: countered, to a place',
    [[':t.end||a(t.views[c])', ':a(t.views[c])']], 'goes straight to where it will stand', null, 'reader.js'],
  ['exchange-camera-glides-with-less-motion', 'exchange-camera.spec.ts', 'less motion at 390: it works',
    [['||e._reducedMotion())return d', ')return d']], 'frames in a row in which the map moves', null, 'reader.js'],
  ['exchange-camera-scrolled-while-it-stands', 'exchange-camera.spec.ts', 'a move stopped in its middle at 390',
    [['!(t.end&&t.top!==o)?', '!0?']], 'px the map moved under a page that scrolls', null, 'reader.js'],
  ['exchange-camera-flies-home-with-less-motion', 'exchange-camera.spec.ts', 'less motion at 390: it works',
    [['snap||l)&&this._reducedMotion()', 'snap||l?.fast)&&this._reducedMotion()']], 'frames in a row in which the map moves'],
  ['exchange-camera-forgets-your-move', 'exchange-camera.spec.ts', 'your own move that missed stays in the picture.*at 390',
    [['t.ids=[...new Set([...e,...t.ids||[]])]', 't.ids=[...new Set(e)]']], 'px your place or your move lay out of the strip', null, 'reader.js'],
  ['exchange-camera-out-until-retry', 'exchange-camera.spec.ts', 'the choices of an attack do not load at 390',
    [['d&&this._shot&&(this._shotHome(n)', '!1&&this._shot&&(this._shotHome(n)']], 'four seconds later: it ends at the place'],
  ['exchange-camera-in-a-hurry', 'cards-at-the-verdict.spec.ts', '390x631.*three quick presses',
    [['.72*Math.hypot(this.camTarget.cx', '0*Math.hypot(this.camTarget.cx']], "the camera's longest way in 0.04 s"],
  ['exchange-camera-cuts-the-ring', 'exchange-camera.spec.ts', 'pick at 1440, Top: countered, to a place',
    [['for(let H of[b,A])', 'for(let H of[A])']], 'the ring of the chance is never cut off', null, 'reader.js'],
  // (the width of the way before, the width it begins at and the room beside a drawer that opens: tests/exchange_picture.test.mjs. A story's bars: tests/reader_handoff.test.mjs)
  // ...the introduction's steps: a clock one can trust, and Next (`count`, `takes`, `press`)
  ['steps-full-too-early', 'introduction-steps.spec.ts', '390x691.*full means it goes on',
    [['this.more=e}count()', 'this.more=0}count()']], 'ms between its full mark and its going on', null, 'intro.js'],
  ['steps-mark-late', 'introduction-steps.spec.ts', '390x691.*full means it goes on',
    [['this.due=this.clock()+t,', 'this.due=this.clock()+t*1.3,']], 'ms its mark still had to go when it went on', null, 'intro.js'],
  ['steps-not-an-even-clock', 'introduction-steps.spec.ts', '390x691.*full means it goes on',
    [['(l-this.full)*o/(o+i-t||1)', '(l-this.full)*Math.pow(o/(o+i-t||1),.25)']], 'it runs evenly', null, 'intro.js'],
  ['steps-two-at-one-press', 'introduction-steps.spec.ts', 'one press is one step',
    [['this.clock()-this.went>400&&this.go?.()', 'this.go?.()']], 'does not take the next words away', null, 'intro.js'],
  ['steps-next-by-a-click-alone', 'introduction-steps.spec.ts', 'right after a flick of the map',
    [['n.pointerType!=="mouse"&&', '!1&&']], 'a tap right after a flick goes on', null, 'intro.js'],
  ['steps-run-in-the-background', 'introduction-steps.spec.ts', 'a page in the background',
    [['sleep(t){if(t===!!this.gone)return;', 'sleep(t){return;']], '5 s later the same words stand', null, 'intro.js'],
  ['steps-next-at-a-choice', 'introduction-steps.spec.ts', '390x691.*where a choice stands',
    [['this.waits&&this.up("")', '0']], 'no Next where a side is to be picked', null, 'intro.js'],
  ['steps-wait-without-a-breath', 'introduction-steps.spec.ts', '390x691.*where a choice stands',
    [['animation:ngfWait', 'animation:0']], 'the mark breathes', null, 'intro-film.js'],
  ['steps-breathe-with-less-motion', 'introduction-steps.spec.ts', 'with less motion nothing breathes',
    [['.ngf-wait b{animation:none;', '.ngf-wait b{']], 'the mark that waits is lit, and stands', null, 'intro-film.js'],
  ['steps-cards-lie-still', 'introduction-steps.spec.ts', '390x691.*where a choice stands',
    [['this.glow=t&&!this.calm?', 'this.glow=0?']], 'every card shines', null, 'intro.js'],
  // a list is a list again (v1.437.2): each piece of its practice put back, one at a time, and the daily practice deaf to what it stored
  ['list-only-due-figure', 'list-is-a-list.spec.ts', '390x631 1: an own list offers no practice and no due figure \\(guest\\)',
    [['C.textContent=String(f.items.length),_.appendChild(C)}', 'C.textContent=String(f.items.length),_.appendChild(C);let q=document.createElement("span");q.textContent="3 due",_.appendChild(q)}']], 'the row is its name and how many techniques it holds'],
  ['list-only-menu-row', 'list-is-a-list.spec.ts', '390x631 1: an own list offers no practice and no due figure \\(guest\\)',
    [['items:[["rename","Rename"],["duplicate","Duplicate"]', 'items:[["practice","Practice this list"],["rename","Rename"],["duplicate","Duplicate"]']], 'its menu'],
  ['list-only-button-in-the-open-list', 'list-is-a-list.spec.ts', '390x631 1: an own list offers no practice and no due figure \\(guest\\)',
    [['for(let C of f.items)S.appendChild(this._listItemRow(C,d));', '{let q=document.createElement("button");q.textContent="Practice this list",S.appendChild(q);for(let C of f.items)S.appendChild(this._listItemRow(C,d))}']], 'open, it holds its techniques and nothing else'],
  ['list-only-dots-promise', 'list-is-a-list.spec.ts', '390x631 1: an own list offers no practice and no due figure \\(guest\\)',
    [['x.title="Rename, duplicate, share or delete"', 'x.title="Practice, rename, duplicate, share or delete"']], 'nothing in it promises a practice or a due card'],
  ['list-only-drill-on-a-received-class', 'list-is-a-list.spec.ts', '390x631 2: a class received by link',
    [['this.focusList("__shared")),i.appendChild(n);', 'this.focusList("__shared")),i.appendChild(n);let q=document.createElement("button");q.textContent="Drill these",i.appendChild(q);']], 'its two actions'],
  ['list-only-save-in-the-middle', 'list-is-a-list.spec.ts', '390x631 2: a class received by link',
    [['r.style.cssText="flex:none;margin-left:auto;pointer-events:auto;', 'r.style.cssText="flex:none;pointer-events:auto;']], "Save stands at the block's right edge"],
  ['list-only-old-answers-never-due', 'list-is-a-list.spec.ts', '3: a card answered in a list',
    [['decks:this._gameplanDecks(!0),srs:this.srs,', 'decks:this._gameplanDecks(!0),srs:Object.fromEntries(Object.entries(this.srs).map(([deck,rows])=>[deck,Object.fromEntries(Object.entries(rows).filter(([,row])=>row[1]>1))])),']], 'the daily practice asks it today'],
  // a System page's head in the reader, its old addresses, and a press on a course link in an article (system-pages-head.spec.ts)
  ['system-head-a-row', 'system-pages-head.spec.ts', '390x691 1: the head reads as one',
    [['.system-heading{display:block;margin:0;font-size:13px}', '']], 'the count stands under the tags', null, 'reading.css'],
  ['system-head-named-twice', 'system-pages-head.spec.ts', '390x691 1: the head reads as one',
    [['.ng-section-body h1{display:none}', '']], 'the title is read once', null, 'reading.css'],
  ['system-head-tags-touch', 'system-pages-head.spec.ts', '390x691 1: the head reads as one',
    [['margin-right:8px;border:1px solid #414c68', 'border:1px solid #414c68']], 'a gap between the tags', null, 'reading.css'],
  ['system-head-under-the-icon', 'system-pages-head.spec.ts', '390x691 1: the head reads as one',
    [['[data-reference] .ng-reader-head{padding-left:48px}', '']], 'no text lies under an icon', null, 'reading.css'],
  ['system-head-link-no-button', 'system-pages-head.spec.ts', '390x691 1: the head reads as one',
    [['background:var(--secondary);color:var(--light);', '']], 'the course link is a button', null, 'reading.css'],
  ['system-head-empty-card', 'system-pages-head.spec.ts', '1440x900 1: the head reads as one',
    [['if(R.matches("span:empty")){k.push(R);continue}', '']], 'no card is empty', null, 'reader.js'],
  ['system-head-places-lost', 'system-pages-head.spec.ts', '2: an old address',
    [['R.prepend(...k.splice(0))', 'k.splice(0)']], 'lands on the part after its place', null, 'reader.js'],
  ['system-head-lands-on-nothing', 'system-pages-head.spec.ts', '2: an old address',
    [['v(n).width?n:o.querySelector("[data-section-toggle]")', 'n']], 'lands on the', null, 'reader.js'],
  ['course-press-not-handed-on', 'system-pages-head.spec.ts', 'counted once, by mouse',
    [['this.app._onAffiliateClick(t),', '']], 'a press on the course link is counted, once', null, 'reader.js'],
  ['course-press-counted-twice', 'system-pages-head.spec.ts', 'counted once, by mouse',
    [['this.app._onAffiliateClick(t),t.stopPropagation(),', 'this.app._onAffiliateClick(t),']], 'a press on the course link is counted, once', null, 'reader.js'],
  ['course-press-middle-unheard', 'system-pages-head.spec.ts', 'counted once, by middle button',
    [['l.button===1&&this._onAffiliateClick(l)', '0']], 'a press on the course link is counted, once'],
  ['course-press-right-counted', 'system-pages-head.spec.ts', 'counted once, by middle button',
    [['l.button===1&&this._onAffiliateClick(l)', 'this._onAffiliateClick(l)']], 'the right button is no press'],
  // THE APP'S OWN COPY OF THE GRAPH (v1.438.1): asked for first and alone, the full one where it does not come
  ['lean-full-first', 'lean-graph.spec.ts', 'an ordinary visit asks for the lean graph once',
    [['(l&1?"":"app/")', '(l&1?"app/":"")']], 'the front page asks for the lean graph, once, and for no other'],
  ['lean-full-first-at-the-gate', 'payload-first-hand.spec.ts', 'a first-time visitor reaches a playable hand',   // (the one the deploy runs)
    [['(l&1?"":"app/")', '(l&1?"app/":"")']], 'a monolith payload is back on the boot path'],
  ['lean-no-way-back', 'lean-graph.spec.ts', 'where the lean graph does not come',
    [['(l&1?"":"app/")', '"app/"']], 'the app knows which file it has'],
  // a live catch is come to like any place, and its way out has a picture like any move (exchange-camera.spec.ts)
  ['catch-frames-its-ways-out', 'exchange-camera.spec.ts', 'a roll at 390: countered, to a finish',
    [['this._dangerSet=n?new Set(y):null,n||(this._calmCatchUntil=', 'this._dangerSet=n?new Set(y):null,n?this.frameNodes(y):(this._calmCatchUntil=']], 'never the whole map, three times the rest at most'],
  ['catch-light-left-on', 'exchange-camera.spec.ts', 'a roll at 390: countered, to a finish',
    [['this.nodes[t].pi:t,this.focusIdx=this.currentPos,this.pulse=null,', 'this.nodes[t].pi:t,this.focusIdx=this.currentPos,']], 'the zoom turns at most once'],
  ['catch-way-out-flies', 'exchange-camera.spec.ts', 'less motion at 390: caught',
    [['this._shot={},this._execution.to=g.res', 'this._execution.to=g.res']], 'out of it, frames in a row in which the map moves'],
  ['catch-way-out-keeps-a-look', 'exchange-camera.spec.ts', 'a roll at 390: countered, to a finish',
    [['n&&(this.releaseCamera(),this._shot={},', 'n&&(this._shot={},']], 'seconds the light was off the screen'],
  ['catch-way-out-lets-go-early', 'exchange-camera.spec.ts', 'less motion at 390: caught',
    [['this._shot||this.releaseCamera(),this.enterLand(', 'this.releaseCamera(),this.enterLand(']], 'out of it, frames in a row in which the map moves'],
  ['catch-way-out-of-another-place', 'exchange-camera.spec.ts', 'less motion at 390: caught',
    [['this._shot={},this._execution.to=g.res', 'this._shot={}']], 'frames in which the place the light goes to is off the screen'],
  ['catch-goes-along-with-the-words', 'exchange-camera.spec.ts', 'less motion at 390: caught',
    [['this._within(o.roomT,.1)', '!1']], 'out of it, '],
  ['catch-waits-asleep', 'exchange-camera.spec.ts', 'less motion at 390: caught',
    [['this._within(o.roomT,.1)', 'this.now-o.roomT<.1']], 'seconds until a map that waits wakes by itself'],
  // (the framing of any place knows nothing of the line at the top: every other place's goes, a catch's stays. That the app's old framing is no bar there: tests/place_view.test.mjs, CAUGHT)
  ['catch-line-not-known', 'exchange-camera.spec.ts', 'caught at 320x568',
    [['t._dangerSet&&a.el===t.evRef.current', '!1']], 'its name begins under the line', null, 'place-view.js'],
  // (a story holds the line back, and shows it when it is over: the framing is told of it all the same)
  ['catch-line-held-back-by-a-story', 'exchange-camera.spec.ts', 'pick at 390, Bottom: countered, to a finish',
    [['p.el!==t.evRef.current&&', '']], 'no word of the page lies over the name of the place, the story over', null, 'intro.js'],
  ['catch-veil-hides-the-name', 'exchange-camera.spec.ts', 'a roll at 390: countered, to a finish',
    [['||l.className==="ng-vignette"', '']], 'at rest its name stands beside it'],
]

/** What a failing assertion says itself: its own message where its author gave one, else Playwright's words for it (matcher, locator, values).
 *  Never the source lines printed under them: a claim standing there belongs to a neighbour that did not fail. */
export const ownWords = message => {
  const said = message.replace(/\u001b\[[0-9;]*m/g, '').split(/\n(?=[ >]*\d+ \|)/)[0]
  return said.split(/\n\s*(?=expect\()/)[0]
}
/** the app with a row's edits made, and the stylesheet with its own; throws when one matches nothing, or more than one place */
export const mutate = ([name, , , edits, , cssEdits, late], source, css) => {
  const css1 = (text, [from, to]) => {
    if (text.split(from).length !== 2) throw Error('the stylesheet target matches ' + (text.split(from).length - 1) + ' places: ' + from)
    return text.replace(from, () => to)
  }
  try {
    const mutant = edits.reduce(edit, source)
    // D-354: a mutant that does not parse never boots; its run waited out the 240s timeout, orphaned
    // the private server, and every later baseline read red on the busy port. Refuse it here instead.
    // (a late file is an ES module: its one closing `export {…}` is no part of a script)
    // (...and a late STYLESHEET, reading.css, is no script at all: v1.436.11)
    if (edits.length && !late?.endsWith('.css')) new Script(mutant.replace(/export\s*\{[^{}]*\};?\s*$/, ''))
    return { app: mutant, css: cssEdits ? cssEdits.reduce(css1, css) : null }
  } catch (e) { throw Error(name + ': ' + e.message) }
}

function run() {
  const app = process.env.NEURAL_MUTANT_APP, config = process.env.NEURAL_MUTANT_CONFIG, out = process.env.NEURAL_MUTANT_OUT
  if (!app || !config || !out) throw Error('Name the served app, private config and evidence directory')
  // a row's seventh word names the late file it aims at, served beside neural.js (v1.428.0)
  const files = new Map(), fileOf = late => {
    const path = late ? resolve(app, '..', late) : app
    if (!files.has(path)) files.set(path, readFileSync(path))
    return path
  }
  const putBack = () => { for (const [path, bytes] of files) writeFileSync(path, bytes) }
  const main = files.get(fileOf())
  // D-370: optional NEURAL_MUTANT_CSS, the served neural.css, for controls whose claim is an eager stylesheet rule.
  const cssPath = process.env.NEURAL_MUTANT_CSS, cssOriginal = cssPath ? readFileSync(cssPath) : null
  const only = process.env.NEURAL_MUTANT_ONLY ? new RegExp(process.env.NEURAL_MUTANT_ONLY) : null
  const hash = bytes => createHash('sha256').update(bytes).digest('hex')
  mkdirSync(out, { recursive: true })
  const receipt = { original: hash(main), results: [] }
  // D5-B2: a kill counts only against a GREEN unmutated baseline of the same spec and grep (once per pair).
  const baselines = new Map()
  const journeyFilter = spec => 'journeys/' + spec.replace(/\./g, '\\.') + '$'
  const baseline = (spec, grep) => {
    const key = spec + '\n' + grep
    if (!baselines.has(key)) {
      putBack()
      // H139: discarded baseline stdout left two URL-arrival reds without their assertion evidence.
      // Preserve the same unmutated run's log and JSON; a red baseline still cannot count as a kill.
      const report = resolve(out, 'baseline-' + baselines.size + '.json')
      const log = resolve(out, 'baseline-' + baselines.size + '.log')
      const run = spawnSync(resolve(root, 'node_modules/.bin/playwright'), ['test', '-c', config, journeyFilter(spec), '--grep', grep, '--output', resolve(out, 'baseline-' + baselines.size + '-results'), '--reporter=list,json'], { cwd: root, encoding: 'utf8', timeout: 240000, env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: report } })
      writeFileSync(log, (run.stdout || '') + (run.stderr || ''))
      baselines.set(key, { green: run.status === 0 && / passed /.test(run.stdout || ''), exit: run.status, report, log })
    }
    return baselines.get(key)
  }
  try {
    for (const [name, spec, grep, edits, claim, cssEdits, late] of controls.filter(([n]) => !only || only.test(n))) {
      const base = baseline(spec, grep)
      if (cssEdits && !cssOriginal) throw Error(name + ': a stylesheet control needs NEURAL_MUTANT_CSS')
      const target = fileOf(late), { app: mutant, css } = mutate([name, spec, grep, edits, claim, cssEdits, late], files.get(target).toString(), cssOriginal?.toString())
      if (css) writeFileSync(cssPath, css)
      writeFileSync(target, mutant)
      const report = resolve(out, name + '.json')
      const run = spawnSync(resolve(root, 'node_modules/.bin/playwright'), ['test', '-c', config, journeyFilter(spec), '--grep', grep, '--max-failures=1', '--output', resolve(out, name + '-results'), '--reporter=list,json'], {
        cwd: root, encoding: 'utf8', timeout: 240000, env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: report },
      })
      putBack()
      if (cssOriginal) writeFileSync(cssPath, cssOriginal)
      writeFileSync(resolve(out, name + '.log'), (run.stdout || '') + (run.stderr || ''))
      const failures = []
      const visit = suite => {
        for (const s of suite.specs || []) for (const t of s.tests) for (const r of t.results) if (r.status !== 'passed') failures.push(r)
        for (const child of suite.suites || []) visit(child)
      }
      try { visit(JSON.parse(readFileSync(report, 'utf8'))) } catch {}
      const errors = failures.flatMap(r => r.errors || [])
      const text = e => (e.message || '').replace(/\u001b\[[0-9;]*m/g, '')
      // A wait timeout is infrastructure/fixture failure, never a mutation kill.
      const killed = base.green && run.status === 1 && failures.length === 1 && failures[0].status === 'failed' && errors.length > 0 &&
        errors.every(e => /expect\(/.test(text(e)) && !/Test timeout|TimeoutError|page\.waitFor\w+:|locator\.\w+: Timeout/.test(text(e))) &&
        errors.some(e => ownWords(text(e)).includes(claim))
      receipt.results.push({ name, spec, claim, baseline: base, mutant: hash(mutant), exit: run.status, killed, errors: errors.map(e => ownWords(text(e))) })
      console.log(name + ': ' + (!base.green ? 'BASELINE RED, not counted' : killed ? 'killed at its claim' : 'NOT KILLED ' + (errors.length ? '(red, but at: ' + errors.map(e => ownWords(text(e)).slice(0, 200)).join(' | ') + ')' : run.status === 0 ? '(green)' : '(exit ' + run.status + ', no assertion)')))
    }
  } finally {
    putBack()
    if (cssOriginal) writeFileSync(cssPath, cssOriginal)
    receipt.restored = [...files].every(([path, bytes]) => hash(readFileSync(path)) === hash(bytes)) && (!cssOriginal || hash(readFileSync(cssPath)) === hash(cssOriginal))
    writeFileSync(resolve(out, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  }
  // none ran is no pass (24 Dec 2026: NEURAL_MUTANT_ONLY is a pattern, and a list with commas matched no control and ended green)
  if (!receipt.results.length) console.error('No control matched NEURAL_MUTANT_ONLY=' + process.env.NEURAL_MUTANT_ONLY)
  if (!receipt.restored || !receipt.results.length || receipt.results.some(r => !r.killed)) process.exitCode = 1
}
/** the rows whose journey Playwright does not list: such a row runs nothing, and says so to nobody (`slowclear`, from v1.253.0 to v1.424.3) */
export const unlisted = (rows, listing) => {
  const titles = []
  const visit = (suite, above) => {
    const path = suite.title && suite.title !== suite.file ? [...above, suite.title] : above
    for (const s of suite.specs || []) titles.push([s.file.split('/').pop(), [...path, s.title].join(' ')])
    for (const child of suite.suites || []) visit(child, path)
  }
  for (const suite of listing.suites || []) visit(suite, [])
  // (some journeys read the built site as they load: without source/public it lists none, and says why)
  if (titles.length < 1000) throw Error('Playwright lists ' + titles.length + ' tests: that is not the suite. ' + (listing.errors || []).slice(0, 2).map(e => String(e.message).slice(0, 200)).join(' | '))
  return rows.filter(([, spec, grep]) => !titles.some(([file, title]) => file === spec && new RegExp(grep, 'i').test(title)))
}
function listed() {
  const r = spawnSync(resolve(root, 'node_modules/.bin/playwright'), ['test', '-c', 'e2e/playwright.config.ts', '--list', '--reporter=json'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
  const gone = unlisted(controls, JSON.parse(r.stdout))
  for (const [name, spec, grep] of gone) console.error(name + ': no test of ' + spec + ' is called ' + grep)
  console.log(`browser controls: ${controls.length} rows, ${controls.length - gone.length} with a journey Playwright lists`)
  if (gone.length) process.exitCode = 1
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) process.argv[2] === '--listed' ? listed() : run()
