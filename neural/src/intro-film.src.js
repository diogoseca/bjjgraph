// "THE FILM", one of the introduction's three tellings (v1.430.0): app/intro-film.js, fetched only for its group. The first two steps play
// by themselves between two dark bars, with captions; then the bars open and the controls are the player's; the needle swings in the
// middle of the picture; the end has credits, with what the player really did. Everything the three share is intro.src.js, handed in as `T`.
const WORDS = {
  1: ["This is jiu-jitsu", "Dots are positions and moves. Lines connect them."],
  2: ["You start here, on top", "Pulses out are your moves. Pulses in lead here."],
  3: ["Every technique has two sides", "Top or bottom, attack or defend. Pick yours."],
  4: ["Your turn", "The left number says how often it works."],
  5: ["Stop in the green, and it works", "", "Let it swing"],
  6: ["Your first roll", "", "Keep playing"],
};
const CSS = `.ngf-bar{position:absolute;left:0;right:0;background:#07080c;pointer-events:auto;transform:scaleY(0);transition:transform .7s cubic-bezier(.3,.85,.35,1)}.ngf-shut .ngf-bar{transform:none}.ngi-calm .ngf-bar{transition:none}
.ngf-top{top:0;height:13%;transform-origin:50% 0}.ngf-low{bottom:0;height:31%;transform-origin:50% 100%}.ngf-line{position:absolute;left:0;bottom:0;height:2px;width:100%;background:#e2c877;transform-origin:0 50%}
.ngf-cap{position:absolute;left:28px;right:28px;top:calc(69% + 26px);text-align:center}.ngf-cap h2{font-size:25px;line-height:31px}.ngf-cap p{margin-top:8px!important;font-size:17.5px;line-height:26px}
.ngf-go{margin-top:16px;height:46px;padding:0 24px;border:1.5px solid rgba(242,243,247,.55);border-radius:23px;background:none;color:#f2f3f7;font-size:16px;font-weight:700}
.ngf-turn{position:absolute;left:0;right:0;margin:0 auto;width:max-content;max-width:calc(100vw - 48px);text-align:center}.ngf-turn h2{font-size:32px;line-height:38px}.ngf-turn p{margin-top:6px!important;font-size:17px;line-height:25px;color:#e6e8f0!important}
.ngf-end{position:absolute;inset:0;background:#07080c;pointer-events:auto;overflow:auto;text-align:center;padding:15vh 24px 24px}.ngf-end h2{font-size:31px;line-height:38px}
.ngf-end dl{margin:30px 0 0;display:grid;grid-template-columns:1fr 1fr;gap:13px 18px;font-size:16.5px;line-height:23px}.ngf-end dt{text-align:right;color:#a4aabc}.ngf-end dd{margin:0;text-align:left;font-weight:700}
.ngf-end button{display:block;margin:6px auto 0;height:48px;padding:0 24px;border:0;border-radius:24px;background:none;color:#d6dae6;font-size:16px;font-weight:700}.ngf-end .ngf-play{margin-top:38px;background:#f2f3f7;color:#0c0d12}
.ngf-pick{top:calc(69% + 14px)}.ngf-pick p{margin-top:6px!important;font-size:16px;line-height:24px}.ngf-pick .ngf-go{margin-top:12px}
@media (min-width:700px){.ngf-top{height:12%}.ngf-low{height:24%}.ngf-cap{top:calc(76% + 30px)}.ngf-cap h2{font-size:34px;line-height:42px}.ngf-cap p{font-size:20px;line-height:29px}.ngf-cap .ngf-go{margin-top:14px}.ngf-turn h2{font-size:44px;line-height:52px}.ngf-turn p{font-size:20px;line-height:30px}
.ngf-end h2{font-size:44px;line-height:52px}.ngf-end dl{font-size:20px;line-height:28px;gap:14px 26px}}
@media (min-width:700px) and (max-height:719px){.ngf-low{height:31%}.ngf-cap{top:calc(69% + 20px)}}`;

export function tell(T) {
  const { root, app: a, phone } = T, style = T.style(CSS), make = (cls, html) => T.el("div", cls, html);
  const top = make("ngf-bar ngf-top", ""), low = make("ngf-bar ngf-low", '<i class="ngf-line"></i>'); root.prepend(top, low); T.undo.push(() => style.remove());
  let cap = null;
  const bars = (shut) => { void root.offsetWidth; root.classList.toggle("ngf-shut", shut); return T.nap(shut ? 620 : 500); };
  const far = (n) => { low.firstChild.style.transform = `scaleX(${n / 6})`; };   // how far the film has come
  const clear = async () => { const c = cap; cap = null; if (!c) return; c.classList.add("ngi-out"); await T.nap(240); c.remove(); };
  /** One caption, by its words; `cls` is where it stands. The words come one after the other, the button last. */
  const put = (w, cls, two = "") => {
    cap = make(cls, `<h2 class="ngi-in">${w.t}</h2>${w.b && `<p class="ngi-in ngi-in2">${w.b}</p>`}${w.go && `<button type="button" class="ngf-go ngi-in ngi-in3">${w.go}</button>`}${two}`);
    cap.setAttribute("data-words", ""); root.append(cap); T.tellAloud(w); return cap;
  };
  const caption = async (w, two) => { await clear(); return put(w, two ? "ngf-cap ngf-pick" : "ngf-cap", two); };
  /** Under the hand's cards, on the map's own ground, so that no symbol stands behind a letter. */
  const turn = (w) => {
    const e = put(w, "ngf-turn ngi-ground"), h = e.offsetHeight, cards = T.parts("hand").flatMap((p) => [...p.querySelectorAll("[data-tech]")]).map((c) => c.getBoundingClientRect()).filter((r) => r.width && r.left < innerWidth);
    e.style.top = Math.min(innerHeight - h - 24, Math.max(innerHeight * 0.2, ...cards.map((r) => r.bottom)) + (phone ? 30 : 40)) + "px";
  };
  const edge = innerHeight * (phone || innerHeight < 720 ? 0.69 : 0.76);   // where the lower bar begins
  return {
    frame: { l: 0, r: innerWidth, t: innerHeight * 0.13, b: edge }, low: edge + 26,
    spot: () => ({ at: [innerWidth * 0.5, innerHeight * (phone ? 0.4 : 0.44)], vw: a.graphW * (phone ? 0.13 : 0.3) }),
    async say(n) {
      const w = T.line(WORDS[n]); far(n);
      // a caption stays as long as it takes to read it twice, and a press anywhere goes on at once
      if (n === 1) { await bars(true); await caption(w); await T.press(null, T.nap(4200, true)); }
      if (n === 2) { await bars(true); await caption(w); await T.press(null, Promise.all([T.nap(5200, true), T.lights()])); await clear(); }
      if (n === 3) { T.both([innerWidth * 0.5, innerHeight * (phone ? 0.4 : 0.44)], phone ? 52 : 64); await bars(true); await T.pick([...(await caption(w, T.sides("ngf-go"))).querySelectorAll("button")], [], clear); T.home(); await bars(false); T.show("hand"); await T.nap(350); }
      if (n === 4) { T.home(); await bars(false); turn(w); }
      if (n === 5) { await bars(true); await caption(w); await T.press(cap.querySelector("button")); await clear(); }
      if (n === 6) await credits(w);
    },
    // between the player's turns the film runs on: the bars are shut, and what happens is told on the lower one
    picked() { clear(); bars(true); },
    async again() { await bars(false); turn(T.line(["Finish it", "Tap " + T.firstMove() + ", and the needle comes."])); },
    async after(w) { T.into(); await bars(true); await caption(w); await T.press(null, T.nap(3200, true)); },
  };
  async function credits(w) {
    await clear(); await bars(false);
    const rows = [["You started in", a.posFamily(a.nodes[T.seat].t)], ["Your side", T.side], ["Your move", T.taken],
      ["The needle", T.hit == null ? "" : T.hit ? "in the green" : "past the green"], ["Your belt", a.beltWorn().id]].filter((r) => r[1]);
    const e = make("ngf-end ngi-in", `<h2 class="ngi-in">${w.t}</h2><dl>${rows.map((r, i) => r.map((x, j) => `<d${j ? "d" : "t"} class="ngi-in" style="animation-delay:${0.2 + i * 0.16}s">${a.escHTML(x)}</d${j ? "d" : "t"}>`).join("")).join("")}</dl><button type="button" class="ngf-play ngi-in ngi-in3">${w.go}</button><button type="button" class="ngi-in ngi-in3">Create account</button>`);
    e.setAttribute("data-words", ""); root.append(e); T.tellAloud({ t: w.t, b: rows.map((r) => r.join(": ")).join(". ") });
    const [play, join] = e.querySelectorAll("button"); play.focus({ preventScroll: true });
    join.onclick = () => T.join(play);
    await T.press(play);
  }
}
