// "THE MAP IS THE WAY", one of the introduction's three tellings (v1.430.0): app/intro-map.js, fetched only for its group. The words stand
// over the map and the camera flies from place to place; the first moves are name tags at their own ends of the lines. Everything the
// three share is intro.src.js, handed in as `T`.
const WORDS = {
  1: ["Jiu-jitsu on one map", "Dots are positions and moves. Lines connect them.", "Tap the bright dot"],
  2: ["You are here", "Pulses out are your moves. Pulses in lead here.", "Tap it to go on"],
  3: ["Every technique has two sides", "Top or bottom, attack or defend. Pick yours."],
  4: ["Pick your first move", "The number says how often it works."],
  5: ["The needle decides", "Stop in the green and the move works.", "Tap the needle"],
  6: ["This is yours now", "Your belt grows with the questions you get right.", "Keep playing"],
};
const CSS = `.ngm-w{position:absolute;width:max-content}.ngm-w>div{padding:22px 26px}.ngm-w>div:before{inset:-6px!important}
.ngm-w h2{font-size:36px;line-height:41px;letter-spacing:-.02em;max-width:calc(100vw - 52px)}.ngm-w p{margin-top:9px!important;font-size:17px;line-height:25px;max-width:290px;color:#dfe3ee!important}.ngm-w .ngm-go{margin-top:12px!important;font-size:16px;line-height:22px;font-weight:600;color:#e2c877!important}
.ngm-w button{height:46px;margin-top:14px;padding:0 22px;border:0;border-radius:23px;background:#e2c877;color:#1a1608;font-size:16px;font-weight:700}.ngm-w button+button{background:none;color:#e3e6f0;padding:0 16px}.ngm-w .ngi-side.ngi-side{background:none;color:#f2f3f7;box-shadow:inset 0 0 0 1.5px #e2c877}
.ngm-tag{position:absolute;left:0;top:0;height:44px;padding:0;border:0;background:none;color:#f2f3f7;font-size:15px;font-weight:600;line-height:44px;white-space:nowrap;text-align:center}.ngm-tag span{position:relative;display:block;border-radius:22px;background:#171a2d;box-shadow:inset 0 0 0 1.5px var(--c)}
.ngm-tag i{position:absolute;left:50%;top:50%;height:1.5px;background:var(--c);opacity:.75;transform-origin:0 50%;animation:ngiCame .5s ease-out both}.ngm-tag b{margin-left:8px;font-weight:700;color:#8fe3b2;font-variant-numeric:tabular-nums}
.ngm-hit{position:absolute;left:0;top:0;padding:0;border:0;background:none;border-radius:50%}.ngm-hit i{position:absolute;inset:0;border-radius:50%;border:2px solid #e2c877;animation:ngmP 1.8s ease-out infinite}.ngi-calm .ngm-hit i{animation:none}@keyframes ngmP{0%{transform:scale(.45);opacity:0}30%{opacity:1}100%{transform:scale(1);opacity:0}}
@media (min-width:700px){.ngm-w h2{font-size:58px;line-height:64px;max-width:560px}.ngm-w p{font-size:20px;line-height:30px;max-width:400px}.ngm-w .ngm-go{font-size:18px}.ngm-tag{font-size:16px}}`;

export function tell(T) {
  const { root, app: a, phone } = T, style = T.style(CSS), items = new Set(), W = innerWidth, H = innerHeight, near = a.graphW * (phone ? 0.15 : 0.36);
  T.undo.push(() => style.remove());
  // the rings and the name tags are pinned to the map by their transform: `x`, `y` in its own measure, `dx`, `dy` in pixels from there. (So
  // they come by what is INSIDE them: `ngi-in` on a pinned thing is a transform of its own, and flew it in from the screen's corner.)
  const place = () => {
    const s = a.W / a.cam.vw, o = a.canvas.getBoundingClientRect();
    for (const i of items) i.e.style.transform = `translate(${((i.x - a.cam.cx) * s + a.W / 2 + o.left + i.dx).toFixed(1)}px,${((i.y - a.cam.cy) * s + a.H / 2 + o.top + i.dy).toFixed(1)}px)`;
  };
  T.over("draw", (was) => (...x) => { const r = was.apply(a, x); place(); return r; });
  let word = null;   // (a name tag lies over the words' dark ground, which would grey it)
  const ly = (n) => (a._LY ? a._LY(n) : n.y), pin = (e, n, dx, dy, more) => { const it = { e, x: n.x, y: ly(n), dx, dy, ...more }; if (more?.tag && word) word.after(e); else root.prepend(e); items.add(it); place(); return it; };
  /** The words, at `x`, `y` of the screen, whole on it, and they stay there whatever the camera does; `btns`: what stands under them instead of a line. */
  const write = (w, x, y, btns = [], two = "") => {
    const e = word = T.el("div", "ngm-w", `<div class="ngi-ground"><h2 class="ngi-in">${w.t}</h2>${w.b && `<p class="ngi-in ngi-in2">${w.b}</p>`}${btns.length ? `<div class="ngi-in ngi-in3">${btns.map((b) => `<button type="button">${b}</button>`).join("")}</div>` : w.go && `<p class="ngm-go ngi-in ngi-in3">${w.go}</p>`}${two}</div>`);
    e.setAttribute("data-words", ""); T.tellAloud(w); root.prepend(e);
    e.style.left = Math.max(0, Math.min(W - e.offsetWidth, x)) + "px"; e.style.top = Math.max(0, Math.min(H - 10 - e.offsetHeight, y)) + "px"; return e;
  };
  const leave = async () => { const e = word; word = null; if (!e) return; e.removeAttribute("data-words"); e.firstElementChild.classList.add("ngi-out"); T.nap(240).then(() => e.remove()); };
  /** The thing the words speak of is the button: a ring round it. */
  const hit = async (n, r, w) => { const e = T.el("button", "ngm-hit", "<i></i>"); e.type = "button"; e.setAttribute("aria-label", w.go); e.style.width = e.style.height = 2 * r + "px"; const it = pin(e, n, -r, -r); await T.press(e); items.delete(it); e.remove(); leave(); };
  const side = (at, up, low) => (phone ? [20, H * at + low] : [70, H * at + up]);   // the words' place when the camera has the dot at `at` of the height
  /** A move as a name tag at `n`, with the very number its card prints, and still the last one where the app gives its sums up on a slow
   *  device and the card goes back to a dash: the words speak of it. Pressing the tag plays the card. */
  const tag = (o, n, dx, dy, w0) => {
    const k = a._mapColor(a.nodes[o.idx]), name = label(o), b = T.el("button", "ngm-tag", `<span class="ngi-in">${a.escHTML(name)}<b></b></span>`), X = -dx - w0 / 2, Y = -dy - 22; b.type = "button"; b.style.width = w0 + "px"; b.style.setProperty("--c", `rgb(${k.r | 0},${k.g | 0},${k.b | 0})`);
    if (n.idx === o.idx && (Math.abs(dy + 22) > 4 || Math.abs(X) > w0 / 2 - 8)) b.insertAdjacentHTML("afterbegin", `<i style="width:${Math.hypot(X, Y).toFixed(0)}px;transform:rotate(${Math.atan2(Y, X).toFixed(4)}rad)"></i>`);   // stepped aside from its dot: a thin line keeps them together
    const read = () => { const p = T.works(o); if (/\d/.test(p)) { b.querySelector("b").textContent = p + "%"; b.setAttribute("aria-label", name + ", works " + p + " percent"); } if (b.isConnected) T.nap(400, true).then(read); };
    b.onclick = () => { const f = a._optPick; if (f) { untag(); a.setPaused(false); f(o); } };   // (gone with the press: the camera sets off for the needle at once, and would carry it along)
    pin(b, n, dx, dy, { tag: true }); read();
  };
  const untag = () => { for (const i of [...items]) if (i.tag) { items.delete(i); i.e.remove(); } };
  const ink = document.createElement("canvas").getContext("2d"); ink.font = (phone ? "600 15px " : "600 16px ") + getComputedStyle(root).fontFamily;
  const broad = (o) => Math.ceil(ink.measureText(label(o) + "99%").width) + 44;   // a tag's width: its name, its number and the room round them
  const label = (o) => a.choiceLabel(o).replace(/^Attack /, ""), join = ["Keep playing", "Create account"];
  /** The moves people try most from here, each name at the free spot nearest to its dot: none on another, none on the words, none off the
   *  screen. The view opens until the best of them are in it; one tried less than 3 times in 100 gets no name, however near it lies. (`_way` is
   *  how often a move is tried and works, so it is divided by how often it works.) */
  const choose = (c, at) => {
    const every = a._optList.filter((o) => !o.threat).map((o) => ({ o, n: a.nodes[o.idx], w: Math.round(a._way(c.idx, o.idx) * 1e4 / (a.nodes[o.idx].cal?.successRate || 100)) })).sort((p, q) => q.w - p.w), often = every.filter((q) => q.w >= 3);
    const want = phone ? 5 : 7, all = often[2] ? often : every, most = all.slice(0, want).reduce((s, q) => s + q.w, 0);   // (a table without shares: there is still a choice)
    const on = (b, B) => B.some((k) => b.l < k.r + 8 && k.l < b.r + 8 && b.t < k.b + 7 && k.t < b.b + 7); let best = [], vw = near, sum = 0;
    const spots = [0, 0.55, -0.55, 1.1, -1.1].flatMap((kx) => [...Array(11)].map((_, i) => [kx, 52 * (i - 5)]));
    for (let f = 1; f < 12 && sum < most; f *= 1.12) {
      let w = 0; const s = a.W / (near * f), P = [], B = [{ l: 0, r: phone ? W : 470, t: 0, b: phone ? 212 : 420 }, ...(phone ? [] : [{ l: 0, r: 630, t: 0, b: 215 }, { l: W - 90, r: W, t: 0, b: 60 }]), { l: at[0] - 30, r: at[0] + (phone ? 150 : 190), t: at[1] - 30, b: at[1] + 34 }];
      for (const q of all) {
        const x = at[0] + (q.n.x - c.x) * s, y = at[1] + (ly(q.n) - ly(c)) * s, w0 = broad(q.o); if (P.length >= want || y > H - 20 || y < (phone ? 190 : 20) || x < 8 || x > W - 8) continue;
        let to = null;
        for (const [kx, ky] of spots) {
          const l = Math.max(10, Math.min(W - w0 - 10, x - w0 / 2 + kx * w0)), t = y - 22 + ky, b = { l, r: l + w0, t, b: t + 44, d: Math.hypot(l + w0 / 2 - x, ky) }; if (b.b > H - 14 || b.t < 14 || to?.d <= b.d || on(b, B)) continue;
          to = b;
        }
        if (to) { B.push(to); P.push([q.o, q.n, to.l - x, to.t - y, w0]); w += q.w; }
      }
      if (w > sum) { best = P; vw = near * f; sum = w; }
    }
    return { best, vw };
  };
  return {
    ownNeedle: true, frame: phone ? { l: 0, r: W, t: 20, b: H * 0.72 } : { l: W * 0.3, r: W, t: 0, b: H },
    spot: () => ({ at: phone ? [W * 0.5, H * 0.36] : [W * 0.62, H * 0.45], vw: near }),
    async say(n) {
      const w = T.line(WORDS[n]), c = T.here();
      if (n === 1) { write(w, phone ? 8 : 60, H * (phone ? 0.73 : 0.36)); await hit(c, 34, w); }
      if (n === 2) { write(w, ...side(phone ? 0.36 : 0.45, -110, 78)); await hit(c, phone ? 46 : 64, w); }
      if (n === 3) {
        T.both(phone ? [W * 0.5, H * 0.3] : [W * 0.62, H * 0.4], phone ? 52 : 64); await T.nap(700); await T.rest();
        await T.pick([...write(w, ...side(phone ? 0.3 : 0.4, -110, 110), [], T.sides()).querySelectorAll("button")], T.orbs("ngm-hit"), leave); T.home(); T.show("hand"); await T.nap(500);
      }
      if (n === 4) {
        T.hush("hand"); T.bare = true; const at = phone ? [W * 0.5, H * 0.52] : [W * 0.62, H * 0.5];
        const { best, vw } = choose(c, at); T.onto(c, at, vw); await T.nap(500); await T.rest(); write(w, phone ? 0 : 50, phone ? 44 : 120); for (const q of best) tag(...q); root.querySelector(".ngm-tag")?.focus({ preventScroll: true });   // the cards are away, and their digits with them: Tab goes on from here
      }
      if (n === 5) { const q = a.nodes[a._sweep.idx], R = phone ? 84 : 112; T.onto(q, phone ? [W / 2, H * 0.34] : [W * 0.66, H * 0.47], a.W * 22 / R); await T.nap(700); await T.rest(); write(w, phone ? 14 : 60, phone ? H * 0.34 + R + 34 : H * 0.47 - 120); await hit(q, R + 22, w); }
      if (n === 6) { T.hush("hand", "land"); T.bare = true; T.wide(); await T.nap(900); await T.rest(); const [go, more] = write(w, phone ? 8 : 60, H * (phone ? 0.68 : 0.34), join).querySelectorAll("button"); more.onclick = () => T.join(go); go.focus({ preventScroll: true }); await T.press(go); }
    },
    picked() { leave(); T.bare = false; untag(); },
    // inside a submission there is one way on: its own name tag stands under the place
    async again() { const c = T.here(), o = a._optList.find((q) => !q.threat); T.hush("hand"); T.onto(c, phone ? [W * 0.5, H * 0.36] : [W * 0.62, H * 0.42], near); await T.rest(); write(T.line(["Now finish it", "One press, and the needle comes."]), ...side(phone ? 0.36 : 0.42, -110, 128)); tag(o, c, -75, 52, 150); },
    async after(w) { const c = T.here(); T.into(); await T.nap(700); await T.rest(); w.go = T.line(["", "", "Tap to go on"]).go; write(w, ...side(phone ? 0.36 : 0.45, -20, 78)); await hit(c, 46, w); },
  };
}
