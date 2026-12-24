// "THE MAP IS THE WAY", one of the introduction's three tellings (v1.427.0): app/intro-map.js, fetched only for its group. The words are
// written on the map and the camera flies from one to the next; the first moves are name tags at their own ends of the lines. Everything
// the three share is intro.src.js, handed in as `T`.
const WORDS = {
  1: ["Jiu-jitsu on one map", "Dots are positions and moves. Lines connect them.", "Tap your place"],
  2: ["You are here", "Pulses out are your moves. Pulses in lead here.", "Tap it to go on"],
  3: ["What you know makes you better", "One question about this place.", "Ask me"],
  4: ["Pick your first move", "The number says how often it works."],
  5: ["The needle decides", "Stop in the green and the move works.", "Tap the needle"],
  6: ["This is yours now", "Your belt, and {done} of today\u2019s {goal} questions.", "Keep playing"],
};
const CSS = `.ngm-w{position:absolute;left:0;top:0;transform-origin:0 0;width:max-content}.ngm-w>div{padding:22px 26px}.ngm-w>div:before{inset:-6px!important}
.ngm-w h2{font-size:36px;line-height:41px;letter-spacing:-.02em;max-width:calc(100vw - 52px)}.ngm-w p{margin-top:9px!important;font-size:17px;line-height:25px;max-width:290px;color:#dfe3ee!important}.ngm-w .ngm-go{margin-top:12px!important;font-size:16px;line-height:22px;font-weight:600;color:#e2c877!important}
.ngm-w button{height:46px;margin-top:14px;padding:0 22px;border:0;border-radius:23px;background:#e2c877;color:#1a1608;font-size:16px;font-weight:700}.ngm-w button+button{background:none;color:#e3e6f0;padding:0 16px}
.ngm-tag{position:absolute;left:0;top:0;height:44px;padding:0;border:0;background:none;color:#f2f3f7;font-size:15px;font-weight:600;line-height:44px;white-space:nowrap;text-align:center}.ngm-tag span{position:relative;display:block;border-radius:22px;background:#171a2d;box-shadow:inset 0 0 0 1.5px var(--c)}
.ngm-tag i{position:absolute;left:50%;top:50%;height:1.5px;background:var(--c);opacity:.75;transform-origin:0 50%}.ngm-tag b{margin-left:8px;font-weight:700;color:#8fe3b2;font-variant-numeric:tabular-nums}
.ngm-hit{position:absolute;left:0;top:0;padding:0;border:0;background:none;border-radius:50%}.ngm-hit i{position:absolute;inset:0;border-radius:50%;border:2px solid #e2c877;animation:ngmP 1.8s ease-out infinite}.ngi-calm .ngm-hit i{animation:none}@keyframes ngmP{0%{transform:scale(.45);opacity:0}30%{opacity:1}100%{transform:scale(1);opacity:0}}
@media (min-width:700px){.ngm-w h2{font-size:58px;line-height:64px;max-width:560px}.ngm-w p{font-size:20px;line-height:30px;max-width:400px}.ngm-w .ngm-go{font-size:18px}.ngm-tag{font-size:16px}}`;

export function tell(T) {
  const { root, app: a, phone } = T, style = T.style(CSS), items = new Set(), W = innerWidth, H = innerHeight, near = a.graphW * (phone ? 0.15 : 0.36);
  T.undo.push(() => style.remove());
  // everything here is pinned to the map: `x`, `y` in its own measure, `dx`, `dy` in pixels from there, `s` the scale the words were written at
  const place = () => {
    const s = a.W / a.cam.vw, o = a.canvas.getBoundingClientRect();
    for (const i of items) {
      const k = i.s ? s / i.s : 1; i.e.style.transform = `translate(${((i.x - a.cam.cx) * s + a.W / 2 + o.left + i.dx * k).toFixed(1)}px,${((i.y - a.cam.cy) * s + a.H / 2 + o.top + i.dy * k).toFixed(1)}px) scale(${k.toFixed(4)})`;
      if (i.gone) i.e.style.opacity = Math.max(0, 1 - Math.abs(Math.log2(k)) * 1.1);
    }
  };
  T.over("draw", (was) => (...x) => { const r = was.apply(a, x); place(); return r; });
  let word = null;   // (a name tag lies over the words' dark ground, which would grey it)
  const ly = (n) => (a._LY ? a._LY(n) : n.y), pin = (e, n, dx, dy, more) => { const it = { e, x: n.x, y: ly(n), dx, dy, ...more }; if (more?.tag && word) word.e.after(e); else root.prepend(e); items.add(it); place(); return it; };
  /** The words on the map, `dx`, `dy` from node `n`; `btns`: what stands under them instead of a line. */
  const write = (w, n, dx, dy, btns = []) => {
    const e = T.el("div", "ngm-w", `<div class="ngi-ground"><h2 class="ngi-in">${w.t}</h2>${w.b && `<p class="ngi-in ngi-in2">${w.b}</p>`}${btns.length ? `<div class="ngi-in ngi-in3">${btns.map((b) => `<button type="button">${b}</button>`).join("")}</div>` : w.go && `<p class="ngm-go ngi-in ngi-in3">${w.go}</p>`}</div>`);
    e.setAttribute("data-words", ""); T.tellAloud(w); word = pin(e, n, dx, dy, { s: a.W / a.camTarget.vw });
    const over = e.getBoundingClientRect().bottom + 10 - H; if (over > 0) { word.dy -= over; place(); }   // a short screen: whole, and higher
    return word;
  };
  const leave = () => { const it = word; word = null; if (!it) return; it.gone = true; it.e.removeAttribute("data-words"); it.e.firstElementChild.classList.add("ngi-out"); T.nap(1600).then(() => { items.delete(it); it.e.remove(); }); };
  /** The thing the words speak of is the button: a ring round it. */
  const hit = async (n, r, w) => { const e = T.el("button", "ngm-hit", "<i></i>"); e.type = "button"; e.setAttribute("aria-label", w.go); e.style.width = e.style.height = 2 * r + "px"; const it = pin(e, n, -r, -r); await T.press(e); items.delete(it); e.remove(); leave(); };
  const side = (up, low) => (phone ? [20 - W * 0.5, low] : [-W * 0.62 + 70, up]);   // the words' place when the camera has the dot at `spot`
  /** A move as a name tag at `n`, with the very number its card prints, and still the last one where the app gives its sums up on a slow
   *  device and the card goes back to a dash: the words speak of it. Pressing the tag plays the card. */
  const tag = (o, n, dx, dy, w0) => {
    const k = a._mapColor(a.nodes[o.idx]), name = label(o), b = T.el("button", "ngm-tag ngi-in", `<span>${a.escHTML(name)}<b></b></span>`), X = -dx - w0 / 2, Y = -dy - 22; b.type = "button"; b.style.width = w0 + "px"; b.style.setProperty("--c", `rgb(${k.r | 0},${k.g | 0},${k.b | 0})`);
    if (n.idx === o.idx && (Math.abs(dy + 22) > 4 || Math.abs(X) > w0 / 2 - 8)) b.insertAdjacentHTML("afterbegin", `<i style="width:${Math.hypot(X, Y).toFixed(0)}px;transform:rotate(${Math.atan2(Y, X).toFixed(4)}rad)"></i>`);   // stepped aside from its dot: a thin line keeps them together
    const read = () => { const p = T.works(o); if (/\d/.test(p)) { b.querySelector("b").textContent = p + "%"; b.setAttribute("aria-label", name + ", works " + p + " percent"); } if (b.isConnected) T.nap(400, true).then(read); };
    b.onclick = () => { const f = a._optPick; if (f) { a._handTouched = true; a.setPaused(false); f(o); } };
    pin(b, n, dx, dy, { tag: true }); read();
  };
  const ink = document.createElement("canvas").getContext("2d"); ink.font = (phone ? "600 15px " : "600 16px ") + getComputedStyle(root).fontFamily;
  const broad = (o) => Math.ceil(ink.measureText(label(o) + "99%").width) + 44;   // a tag's width: its name, its number and the room round them
  const label = (o) => a.choiceLabel(o).replace(/^Attack /, ""), join = ["Keep playing", "Create account"];
  /** The nearest ends whose names can all be read: none on another, none on the words, none off the screen; the view widens until there is a choice. */
  const choose = (c, at) => {
    const all = a._optList.filter((o) => !o.threat).slice(0, 40).map((o) => ({ o, n: a.nodes[o.idx] })).sort((p, q) => Math.hypot(p.n.x - c.x, ly(p.n) - ly(c)) - Math.hypot(q.n.x - c.x, ly(q.n) - ly(c))), want = phone ? 5 : 7;
    const on = (b, B) => B.some((k) => b.l < k.r + 8 && k.l < b.r + 8 && b.t < k.b + 7 && k.t < b.b + 7); let best = [], vw = near;
    for (let f = 1; f < 12 && best.length < want; f *= 1.2) {
      const s = a.W / (near * f), P = [], B = [{ l: 0, r: phone ? W : 470, t: 0, b: phone ? 212 : 420 }, ...(phone ? [] : [{ l: 0, r: 630, t: 0, b: 215 }, { l: W - 90, r: W, t: 0, b: 60 }]), { l: at[0] - 30, r: at[0] + (phone ? 150 : 190), t: at[1] - 30, b: at[1] + 34 }];
      for (const q of all) {
        const x = at[0] + (q.n.x - c.x) * s, y = at[1] + (ly(q.n) - ly(c)) * s, w0 = broad(q.o); if (P.length >= want || y > H - 20 || y < (phone ? 190 : 20) || x < 8 || x > W - 8) continue;
        for (const [kx, ky] of [[0, 0], [0, 52], [0, -52], [0.6, 30], [-0.6, 30], [0.6, -30], [-0.6, -30], [0, 104], [0, -104]]) {
          const l = Math.max(10, Math.min(W - w0 - 10, x - w0 / 2 + kx * w0)), t = y - 22 + ky, b = { l, r: l + w0, t, b: t + 44 }; if (b.b > H - 14 || b.t < 14 || on(b, B)) continue;
          B.push(b); P.push([q.o, q.n, l - x, t - y, w0]); break;
        }
      }
      if (P.length > best.length) { best = P; vw = near * f; }
    }
    return { best, vw };
  };
  return {
    ownNeedle: true, frame: phone ? { l: 0, r: W, t: 20, b: H * 0.72 } : { l: W * 0.3, r: W, t: 0, b: H },
    spot: () => ({ at: phone ? [W * 0.5, H * 0.36] : [W * 0.62, H * 0.45], vw: near }),
    async say(n) {
      const w = T.line(WORDS[n]), c = T.here();
      if (n === 1) { const [x, y] = T.xy(c); write(w, c, (phone ? 8 : 60) - x, H * (phone ? 0.73 : 0.36) - y); await hit(c, 34, w); }
      if (n === 2) { write(w, c, ...side(-110, 78)); await hit(c, phone ? 46 : 64, w); }
      if (n === 3) { T.onto(c, phone ? [W * 0.5, H * 0.3] : [W * 0.62, H * 0.4], near); await T.nap(900); await T.press(write(w, c, ...side(-110, 70), [w.go]).e.querySelector("button")); leave(); T.home(); T.show("hand", "land"); await T.nap(500); }
      if (n === 4) {
        T.hush("hand"); T.bare = true; const at = phone ? [W * 0.5, H * 0.52] : [W * 0.62, H * 0.5];
        const { best, vw } = choose(c, at); T.onto(c, at, vw); await T.nap(500); await T.rest(); write(w, c, (phone ? 0 : 50) - at[0], (phone ? 44 : 120) - at[1]); for (const q of best) tag(...q); root.querySelector(".ngm-tag")?.focus({ preventScroll: true });   // the cards are away, and their digits with them: Tab goes on from here
      }
      if (n === 5) { const q = a.nodes[a._sweep.idx], R = phone ? 84 : 112; T.onto(q, phone ? [W / 2, H * 0.34] : [W * 0.66, H * 0.47], a.W * 22 / R); await T.nap(700); await T.rest(); write(w, q, phone ? 14 - W / 2 : -W * 0.66 + 60, phone ? R + 34 : -120); await hit(q, R + 22, w); }
      if (n === 6) { T.hush("hand", "land"); T.bare = true; T.wide(); await T.nap(900); await T.rest(); const [x, y] = T.xy(c), [go, more] = write(w, c, (phone ? 8 : 60) - x, H * (phone ? 0.68 : 0.34) - y, join).e.querySelectorAll("button"); more.onclick = () => T.join(go); go.focus({ preventScroll: true }); await T.press(go); }
    },
    picked() { leave(); T.bare = false; for (const i of [...items]) if (i.tag) { items.delete(i); i.e.remove(); } },
    // inside a submission there is one way on: its own name tag stands under the place
    async again() { const c = T.here(), o = a._optList.find((q) => !q.threat); T.hush("hand"); T.onto(c, phone ? [W * 0.5, H * 0.36] : [W * 0.62, H * 0.42], near); await T.rest(); write(T.line(["Now finish it", "One press, and the needle comes."]), c, ...side(-110, 128)); tag(o, c, -75, 52, 150); },
    async after(w) { const c = T.here(); T.into(); await T.nap(700); await T.rest(); w.go = T.line(["", "", "Tap to go on"]).go; write(w, c, ...side(-20, 78)); await hit(c, 46, w); },
  };
}
