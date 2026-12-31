// THE FILM, the one telling of the introduction (v1.430.0; one of three until v1.436.5): app/intro-film.js, fetched for both groups that have a
// story. It plays by itself between two dark bars, with captions; the bars open for the player's turn, and with the last words, what came of the move,
// they are in the game, where the roll has brought them (v1.435.9). IT ASKS FOR A PRESS ONLY WHERE THERE IS SOMETHING TO CHOOSE (v1.436.5): the move,
// and the side in the group `pick`; in `watch` the film says which side is theirs. When it begins, the steps, the camera and what is held back
// is intro.src.js, handed in as `T`.
const WORDS = {
  1: ["This is jiu-jitsu", "Dots are positions and moves. Lines connect them."],
  2: ["You start here", "Pulses out: your moves. Pulses in: ways to get here."],   // (not "on top": the side comes next)
  watch: ["Every technique has two sides", "Top and bottom can both attack. You start on top."],   // (of both: the bottom does not only defend. From closed guard it has the upper hand, and many pull guard for it)
  pick: ["Every technique has two sides", "Top or bottom? Tap yours."],
  4: ["Your turn", "Choose by Win %. It counts what comes after."],
  5: ["Every move has a chance of success", "Yours grows as you learn."],   // (`techniqueBonus` and `positionBonus` in `moveChance`)
};
/** Step 4's two arrows: a number of the first card, what it says, and where its words begin, in px from the card's edge. */
const MARKS = [[".ngodds", "How often this move works", 0, 116], ["[data-choice-win]", "How often you win the whole roll", 128, 140]];
const CSS = `.ngf-bar{position:absolute;left:0;right:0;background:#07080c;pointer-events:auto;transform:scaleY(0);transition:transform .7s cubic-bezier(.3,.85,.35,1)}.ngf-shut .ngf-bar{transform:none}.ngi-calm .ngf-bar{transition:none}
.ngf-top{top:0;height:13%;transform-origin:50% 0}.ngf-low{bottom:0;height:31%;transform-origin:50% 100%}
.ngf-steps{position:absolute;left:12px;right:12px;bottom:calc(8px + env(safe-area-inset-bottom));display:flex;gap:5px;z-index:9}.ngf-steps i{flex:1;height:4px;border-radius:2px;overflow:hidden;background:rgba(226,200,119,.28)}.ngf-steps b{display:block;height:100%;background:linear-gradient(90deg,#c6a24c,#f0d88f);transform-origin:0 50%;transform:scaleX(0)}
.ngf-steps .ngf-wait b{transform:none!important;animation:ngfWait 2.4s ease-in-out infinite}@keyframes ngfWait{0%,to{opacity:.1}50%{opacity:.7}}.ngi-calm .ngf-steps .ngf-wait b{animation:none;opacity:.4}
.ngf-cap{position:absolute;left:24px;right:24px;top:calc(69% + 26px);text-align:center}.ngf-cap h2{font-size:25px;line-height:31px}.ngf-cap p{margin-top:8px!important;font-size:17.5px;line-height:26px}
.ngf-turn{position:absolute;left:0;right:0;margin:0 auto;width:max-content;max-width:calc(100vw - 48px);text-align:center}.ngf-turn h2{font-size:32px;line-height:38px}.ngf-turn p{margin-top:6px!important;font-size:17px;line-height:25px;color:#e6e8f0!important}
.ngf-pick{top:calc(69% + 8px)}.ngf-pick p{font-size:17px}
.ngf-marks{position:absolute;left:0;top:0;isolation:isolate}.ngf-marks p:before{content:"";position:absolute;inset:-3px -9px;z-index:-1;background:#1a1a2e;filter:blur(6px);border-radius:12px}.ngf-marks p{position:absolute;color:#f2f3f7!important;font-size:14px;line-height:18px;font-weight:600;text-wrap:balance}.ngf-marks svg{position:absolute;overflow:visible;fill:none;stroke:#e2c877;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
[data-choice-group]>div:first-child,[data-hand-close]{visibility:hidden!important}
@media (min-width:700px){.ngf-top{height:12%}.ngf-low{height:24%}.ngf-cap{top:calc(76% + 30px)}.ngf-cap h2{font-size:34px;line-height:42px}.ngf-cap p{font-size:20px;line-height:29px}.ngf-turn h2{font-size:44px;line-height:52px}.ngf-turn p{font-size:20px;line-height:30px}.ngf-pick{top:calc(76% + 14px)}}
.ngf-tight{max-width:calc(100vw - 24px)}.ngf-turn.ngf-tight h2{font-size:26px;line-height:30px}.ngf-turn.ngf-tight p{margin-top:4px!important;font-size:15.5px;line-height:22px}
@media (min-width:700px) and (max-height:719px){.ngf-low{height:31%}.ngf-cap{top:calc(69% + 20px)}}
@media (max-width:699px) and (max-height:719px){.ngf-cap{top:calc(69% + 8px)}.ngf-cap h2{font-size:min(25px,5.8vw);line-height:1.2}.ngf-cap p{margin-top:6px!important;line-height:24px}}
@media (max-height:539px){.ngf-cap h2{font-size:min(25px,5.8vw,5.4vh);line-height:1.2}.ngf-cap p{margin-top:.6vh!important;font-size:min(17px,4.4vh);line-height:1.25}.ngf-pick{top:69%}#ng-intro .ngf-pick .ngi-side{margin-top:1.4vh}}
@media (min-width:560px) and (max-height:539px){.ngf-cap{top:calc(69% + 18px)}.ngf-cap h2{font-size:min(28px,3.2vw)}.ngf-cap p{margin-top:4px!important;font-size:min(17px,2.6vw);line-height:1.4}.ngf-pick{display:grid;grid-template-columns:auto auto;justify-content:center;align-items:center;column-gap:16px;left:12px;right:12px}.ngf-pick div{grid-area:1/2/3}#ng-intro .ngf-pick .ngi-side{margin-top:0}}
.ngf-near:before{inset:0 -30px -26px}.ngf-over{left:14px;right:auto;margin:0;text-align:left;max-width:calc(100vw - 118px)}.ngf-over:before{inset:-8px -20px -6px}`;

export function tell(T) {
  const { root, app: a, phone } = T, style = T.style(CSS), make = (cls, html) => T.el("div", cls, html);
  const top = make("ngf-bar ngf-top", ""), low = make("ngf-bar ngf-low", ""), steps = make("ngf-steps", "<i><b></b></i>".repeat(6)); steps.setAttribute("aria-hidden", "true"); root.prepend(top, low); root.append(steps); T.undo.push(() => style.remove());
  let cap = null, marks = null;
  const bars = (shut) => { void root.offsetWidth; root.classList.toggle("ngf-shut", shut); return T.nap(shut ? 620 : 500); };
  const clear = async () => { const c = [cap, marks].filter(Boolean); cap = marks = null; if (!c.length) return; for (const e of c) e.classList.add("ngi-out"); await T.nap(240); for (const e of c) e.remove(); };
  /** One caption, by its words; `cls` is where it stands. The words come one after the other, buttons last. A LINE BREAKS BETWEEN ITS SENTENCES AND
   *  NOWHERE ELSE: each is a box of its own, and where a place's long name makes one wider than the screen the line is written smaller. */
  const put = (w, cls, two = "") => {
    cap = make(cls, `<h2 class="ngi-in">${w.t}</h2>${w.b && `<p class="ngi-in ngi-in2">${w.b.replace(/([.?!]) /g, "$1\n").split("\n").map((s) => `<span>${s}</span>`).join(" ")}</p>`}${two}`);
    cap.setAttribute("data-words", ""); root.append(cap); T.tellAloud(w);
    const p = cap.querySelector("p"), k = p && cap.clientWidth / Math.max(...[...p.children].map((s) => s.offsetWidth)); if (p && k < 1) p.style.fontSize = parseFloat(getComputedStyle(p).fontSize) * k * 0.99 + "px";
    return cap;
  };
  const caption = async (w, two) => { await clear(); return put(w, two ? "ngf-cap ngf-pick" : "ngf-cap", two); };
  const cards = () => T.parts("hand").flatMap((p) => [...p.querySelectorAll("[data-tech]")]).map((c) => c.getBoundingClientRect()).filter((r) => r.width && r.left < innerWidth && r.right > 0);
  /** Under the hand's cards, on the map's own ground, so that no symbol stands behind a letter. `pointed`: the arrows stand between the two, and
   *  where a short phone (390 x 631) has no room for both, the words are smaller. */
  const turn = (w, pointed = false) => {
    const e = put(w, "ngf-turn ngi-ground"), foot = Math.max(innerHeight * 0.2, ...cards().map((r) => r.bottom)), last = (m) => innerHeight - e.offsetHeight - m;
    const tight = pointed && foot + 74 > last(24); e.classList.toggle("ngf-tight", tight); if (pointed) point(foot, last(tight ? 12 : 24)); if (tight && !marks) e.classList.remove("ngf-tight");
    let y = Math.min(last(tight && marks ? 12 : 24), foot + (marks ? marks.foot + (tight ? 10 : 22) : phone ? 30 : 40));
    // A LOW WINDOW: the words lie on no card, for its numbers are what they speak of. Smaller first, then the title alone; and where not even that has room under the cards (a phone
    // held sideways), over them, beside Skip, where the page's own head is away: the cards stay where they are in every case, for they are the game's too. (Their dark ground
    // begins at the words here, `ngf-near`: its soft edge, 14 px over them elsewhere, lay on the numbers)
    const p = e.querySelector("p"), under = () => (y = (foot + innerHeight - e.offsetHeight) / 2) >= foot + 12;
    if (y < foot + 14) { e.classList.add("ngf-tight", "ngf-near"); if (!under()) { p?.remove(); if (!under()) { e.classList.add("ngf-over"); if (p) e.append(p); if (p?.offsetHeight > 30) p.remove(); y = 10; } } }
    e.style.top = y + "px";
  };
  /** TWO THIN ARROWS AT THE FIRST CARD'S NUMBERS, their words under it. They go with the row when it is moved. None at a number the card has not (a study has
   *  no Win %), and none where the window has no room for them between the cards and the words (`last`).
   *  THE WIN CHANCE COMES FROM A WORKER OF ITS OWN, and on a slow device after these words, which send the player to it (v1.436.13; until then its arrow never
   *  came). Its arrow comes as soon as it is there, on a sheet of its own inside the first, with which it goes: the room was kept, and nothing that stands moves. Not once a card is picked (the hand
   *  is gone, so `number` finds none) or the step is over (`marks`). The app writes a card's numbers anew as a whole: each is looked for again, never kept. */
  const point = (foot, last) => {
    const card = () => (a._optionCards || []).find((c) => c.opt === T.firstCard())?.card, up = 16, tall = 36;
    const number = ([q]) => { const e = card()?.querySelector(q); return /\d/.test(e?.textContent) ? e : null; };
    const sheet = (which, on) => {
      const here = make("ngf-marks ngi-in ngi-in2", which.map(() => '<svg width="9"><path/></svg>').join("") + which.map((m) => `<p>${m[1]}</p>`).join("")), lines = here.querySelectorAll("svg"), says = here.querySelectorAll("p");
      on.append(here);
      const lay = () => {
        const at = which.map(number); if (!here.isConnected || !at.every(Boolean)) return; const x0 = card().getBoundingClientRect().left;
        at.forEach((e, i) => {
          const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(), y = b.bottom + 1, h = foot + up - 2 - y, [, , x, w] = which[i];
          lines[i].style.cssText = `left:${b.left + b.width / 2 - 4.5}px;top:${y}px;height:${h}px`; lines[i].firstChild.setAttribute("d", `M4.5 0V${h}M.5 5L4.5 0l4 5`);
          says[i].style.cssText = `left:${x0 + x}px;top:${foot + up}px;width:${w}px`;
        });
      };
      lay(); addEventListener("scroll", lay, true); T.undo.push(() => removeEventListener("scroll", lay, true)); return here;
    };
    const now = MARKS.filter(number), late = MARKS.filter((m) => !number(m) && card()?.querySelector(m[0]));
    if (T.dumb || !now.length || foot + up + tall + 8 > last) return;
    const first = marks = sheet(now, root); first.setAttribute("data-marks", ""); first.foot = up + tall; if (!late.length) return;
    const eye = new MutationObserver(() => { if (marks !== first) eye.disconnect(); else if (late.every(number)) { eye.disconnect(); sheet(late, first); } });
    eye.observe(card(), { childList: true, characterData: true, subtree: true }); T.undo.push(() => eye.disconnect());
  };
  const edge = innerHeight * (phone || innerHeight < 720 ? 0.69 : 0.76);   // where the lower bar begins
  // the place in the middle; on a narrow phone as far left of it as its name, 134 px right of the dot, needs to be whole
  const mid = [Math.min(innerWidth * 0.5, innerWidth - 194), innerHeight * (phone ? 0.4 : 0.44)];
  return {
    frame: { l: 0, r: innerWidth, t: innerHeight * 0.13, b: edge }, low: edge + 26,
    spot: () => ({ at: mid, vw: a.graphW * (phone ? 0.13 : 0.3) }),
    /** One mark for each step, over the bar and where it is open: those passed are full, the present one is as far as its time, those to come are empty. */
    marks(k, full, waits) { [...steps.children].forEach((e, i) => { e.classList.toggle("ngf-wait", waits && i === k - 1); e.firstChild.style.transform = `scaleX(${i < k - 1 ? 1 : i > k - 1 ? 0 : full})`; }); },
    async say(n) {
      // the end is the game: no screen, and nothing to press away. (Told aloud by the reader's own line, which outlives the story's)
      if (n === 6) {
        if (!a.endZoom && !T.caught) T.back();
        steps.classList.add("ngi-out"); if (!T.out) await Promise.all([clear(), bars(false)]);   // (who has pressed a way out is in the game already)
        return a._reader?.say("The introduction is over. The game is yours.");
      }
      const w = T.line(WORDS[n] || WORDS[T.group]), wait = (ms, soon) => { T.takes(ms); return T.press(soon || T.nap(ms, true)); };
      // a caption stays as long as it takes to read it twice, and a press anywhere goes on at once
      if (n === 1) { await bars(true); await caption(w); await wait(4200); clear(); }
      if (n === 2) { await bars(true); await caption(w); await wait(5200, Promise.all([T.nap(5200, true), T.lights()])); await clear(); }
      if (n === 3) {
        T.both(...mid); await Promise.all([bars(true), T.rest()]);
        if (T.asks) await T.pick(await caption(w, T.sides()), clear); else { await caption(w); await wait(6050, T.blink()); await Promise.all([clear(), T.undot()]); }
      }
      if (n === 4) turn(w, true);
      if (n === 5) { await bars(true); await caption(w); T.takes(4050, 4500); await T.press(T.nap(4050, true)); await clear(); }
    },
    /** The player's turn: one flight to the app's own framing of the place, the bars open, and then the cards, once. */
    async hand(ready) { T.home(); await Promise.all([bars(false), T.rest()]); await ready(); T.show("hand"); },
    // between the player's turns the film runs on: the bars are shut, and what happens is told on the lower one
    picked() { bars(true); return clear(); },
    /** What came of it. Who is caught has the ways out before them, on the page the game goes on with, and may press one at once. */
    async after(w) {
      if (T.caught) { T.back(); await Promise.all([bars(false), T.rest()]); T.show("hand"); turn(w); T.ask(true); } else { T.home(); await bars(true); await caption(w); }   // (where the app has just flown it: it stays there)
      T.takes(3200); await T.press(T.nap(3200, true), T.caught);
    },
  };
}
