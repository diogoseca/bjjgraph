// "THE LIGHT", one of the introduction's three tellings (v1.430.0): app/intro-light.js, fetched only for its group. Everything is dark but
// the one thing; a light travels from thing to thing, the words stand beside what is lit, and what is lit is what you press. Everything
// the three share is intro.src.js, handed in as `T`.
const WORDS = {
  1: ["Jiu-jitsu on one map", "Dots are positions and moves. Lines connect them.", "Tap the light"],
  2: ["You are here", "Pulses out are your moves. Pulses in lead here.", "Tap to go on"],
  3: ["Every technique has two sides", "Top or bottom, attack or defend. Pick yours."],
  4: ["Pick your first move", "The left number says how often it works.", "Tap a card"],
  5: ["The needle decides", "Stop in the green and the move works.", "Tap the needle"],
  6: ["This is yours now", "Your belt grows with the questions you get right.", "Keep playing"],
};
const CSS = `.ngl{position:absolute;inset:0;width:100%;height:100%}.ngl-hit{position:absolute;border:0;padding:0;background:none}
.ngl-w{position:absolute;max-width:320px}.ngl-w h2{font-size:28px;line-height:33px}.ngl-w p{margin-top:10px!important;font-size:17.5px;line-height:26px}.ngl-w .ngl-go{margin-top:13px!important;font-size:16px;line-height:22px;font-weight:600;color:#ffe7a6!important}
.ngl-w button{height:46px;margin-top:10px;padding:0;border:0;background:none;color:#ffe7a6;font-size:16px;font-weight:700}.ngl-w .ngi-side{margin-top:16px;border:1.5px solid rgba(255,231,166,.6);border-radius:23px}
@media (min-width:700px){.ngl-w{max-width:400px}.ngl-w h2{font-size:40px;line-height:47px}.ngl-w p{font-size:20px;line-height:30px}.ngl-w .ngl-go{font-size:17px}}`;

export function tell(T) {
  const { root, app: a, phone } = T, style = T.style(CSS), cv = T.el("canvas", "ngl"), g = cv.getContext("2d"), D = Math.min(2, devicePixelRatio || 1);
  root.prepend(cv); T.undo.push(() => style.remove());
  // the light: how dark the rest is, where the window stands, its size and corners, `p` the light itself while it travels, and its tail
  const S = { dark: 0, deep: 0.945, x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0, rad: 0, p: 0, tail: [] };
  let word = null, busy = null;
  const draw = () => {
    const W = innerWidth, H = innerHeight; if (cv.width !== W * D || cv.height !== H * D) { cv.width = W * D; cv.height = H * D; }
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); if (S.dark <= 0) return;
    g.fillStyle = `rgba(9,10,17,${S.deep * S.dark})`; g.fillRect(0, 0, W, H);
    if (S.w > 1) {   // a window with a soft edge: the shadow of a shape far off the screen, cut out
      g.save(); g.globalCompositeOperation = "destination-out"; g.shadowColor = g.fillStyle = "#000"; g.shadowBlur = 26 * D; g.shadowOffsetX = 5000 * D;
      for (let i = 0; i < 2; i++) { g.beginPath(); g.roundRect(S.x - S.w / 2 - 5000, S.y - S.h / 2, S.w, S.h, Math.min(S.rad, S.w / 2, S.h / 2)); g.fill(); } g.restore();
      glow(S.w / 2 + 60, S.h / 2 + 60, [[0, 0.1 * S.dark], [0.7, 0.05 * S.dark], [1, 0]], "255,222,145");   // in the shape of what it lights: a strip gets a strip
    }
    if (S.p > 0.01) {
      g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
      S.tail.forEach((q, i, t) => { if (!i) return; g.strokeStyle = `rgba(255,222,150,${0.5 * S.p * i / t.length})`; g.lineWidth = 0.6 + 2.6 * i / t.length; g.beginPath(); g.moveTo(...t[i - 1]); g.lineTo(...q); g.stroke(); });
      g.restore(); glow(34, 34, [[0, S.p], [0.12, 0.75 * S.p], [1, 0]], "255,236,190");
    }
  };
  const glow = (rx, ry, stops, c) => { const k = g.createRadialGradient(0, 0, 0, 0, 0, 100); for (const [at, o] of stops) k.addColorStop(at, `rgba(${c},${o})`); g.save(); g.globalCompositeOperation = "lighter"; g.translate(S.x, S.y); g.scale(rx / 100, ry / 100); g.fillStyle = k; g.fillRect(-100, -100, 200, 200); g.restore(); };
  const run = (ms, fn) => new Promise((ok) => {
    if (T.calm) { fn(1); draw(); ok(); return; } let t0 = 0;
    const step = (t) => { if (!T.on) return; t0 ||= t; const u = Math.min(1, (t - t0) / ms); fn(u); draw(); if (u < 1) requestAnimationFrame(step); else ok(); }; requestAnimationFrame(step);
  });
  const io = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2), out = (u) => 1 - Math.pow(1 - u, 3);
  /** From what was lit to what comes next, `b` with `pad` round it: the window closes to a point, the point travels, the window opens there. */
  const to = async (b, pad, rad) => {
    const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2, w = b.r - b.l + 2 * pad, h = b.b - b.t + 2 * pad, x0 = S.x, y0 = S.y, d = Math.hypot(cx - x0, cy - y0), w0 = S.w, h0 = S.h;
    if (w0 > 1) await run(260, (u) => { S.w = w0 * (1 - io(u)); S.h = h0 * (1 - io(u)); S.p = u; }); else if (S.dark < 1) await run(520, (u) => { S.dark = out(u); S.p = u; });
    if (d > 4) await run(Math.min(1000, 380 + d * 0.9), (u) => { const e = io(u), k = Math.sin(Math.PI * e) * Math.min(70, d * 0.18); S.x = x0 + (cx - x0) * e - (cy - y0) / d * k; S.y = y0 + (cy - y0) * e + (cx - x0) / d * k; S.tail.push([S.x, S.y]); if (S.tail.length > 16) S.tail.shift(); });
    S.x = cx; S.y = cy; S.rad = rad; await run(420, (u) => { const e = out(u); S.w = w * e; S.h = h * e; S.p = 1 - u; }); S.tail = []; S.p = 0; draw();
  };
  const dark = (k) => { const d0 = S.dark; return run(420, (u) => { S.dark = d0 + (k - d0) * out(u); if (u === 1 && !k) S.w = S.h = 0; }); };
  /** The dark comes round `b`, which stays lit until the light leaves it: there is no moment with nothing to see. */
  const dusk = (b, pad = 0, rad = 999) => { S.x = (b.l + b.r) / 2; S.y = (b.t + b.b) / 2; S.w = b.r - b.l + 2 * pad; S.h = b.b - b.t + 2 * pad; S.rad = rad; return dark(1); };
  /** The words, on the side of the lit thing with the most room, never on it; `more`: what is written beside the thing itself. */
  const beside = (w, more = 0, last, two = "") => {
    const W = innerWidth, H = innerHeight, m = phone ? 24 : 40, l = S.x - S.w / 2, r = S.x + S.w / 2, t = S.y - S.h / 2, b = S.y + S.h / 2;
    word = T.el("div", "ngl-w", `<h2 class="ngi-in">${w.t}</h2>${w.b && `<p class="ngi-in ngi-in2">${w.b}</p>`}${w.go && `<${last ? 'button type="button"' : "p"} class="ngl-go ngi-in ngi-in3">${w.go}</${last ? "button" : "p"}>`}${two}`);
    word.setAttribute("data-words", ""); root.append(word); T.tellAloud(w);
    const q = word.getBoundingClientRect(), side = !phone && (W - r - 2 * m - more > q.width ? r + m + more : l - 2 * m > q.width ? l - m - q.width : 0);
    word.style.left = (side || Math.max(m, Math.min(W - m - q.width, phone ? m + 4 : S.x - q.width / 2))) + "px";
    word.style.top = Math.max(56, Math.min(H - q.height - 20, side ? S.y - q.height / 2 : H - b > t ? b + 26 : t - 26 - q.height)) + "px"; return word;
  };
  const gone = async () => { const d = word; word = null; if (!d) return; d.classList.add("ngi-out"); await T.nap(240); d.remove(); };
  /** What is lit is the button. */
  const lit = async (w) => {
    const h = T.el("button", "ngl-hit"); h.type = "button"; h.setAttribute("aria-label", w.go); h.style.cssText = `left:${S.x - S.w / 2}px;top:${S.y - S.h / 2}px;width:${S.w}px;height:${S.h}px`; root.append(h);
    await T.press(h); h.remove(); await gone();
  };
  const round = (n, min, more = 0) => { const [x, y, r] = T.xy(n), k = Math.max(min, r + 14); return { l: x - k - more, r: x + k + more, t: y - k, b: y + k }; };
  const home = (more) => round(T.here(), phone ? 72 : 110, more);   // the place one stands in
  const rect = (e) => { const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom }; };
  // the cards one sees: the row is cut off at its own ends
  const hand = () => { const row = rect(document.querySelector(".ng-optionrow")), q = T.parts("hand").flatMap((p) => [...p.querySelectorAll("[data-tech]")]).map(rect).filter((c) => c.l < row.r - 30 && c.r > row.l + 20); return { l: Math.max(6, row.l, Math.min(...q.map((c) => c.l))), r: Math.min(innerWidth - 6, row.r, Math.max(...q.map((c) => c.r))), t: Math.min(...q.map((c) => c.t)), b: Math.min(innerHeight - 6, Math.max(...q.map((c) => c.b))) }; };
  return {
    frame: { l: 0, r: innerWidth, t: 0, b: innerHeight },
    spot: () => { const n = T.here(); return { at: phone ? [innerWidth * 0.5, innerHeight * 0.27] : [innerWidth * 0.33, innerHeight * 0.47], vw: a.rollCamTarget(n, false, n.idx).vw }; },
    async say(n) {
      await busy; const w = T.line(WORDS[n]); S.deep = n === 1 ? 0.7 : 0.945;
      if (n === 1) { await to(round(T.here(), 26), 0, 99); beside(w, 165); await lit(w); await dark(0); }
      if (n === 2) { await to(round(T.here(), phone ? Math.min(136, innerHeight * 0.2) : 215, phone ? 28 : 40), 0, 999); beside(w); await lit(w); }   // wide enough for the place's name
      if (n === 3) {   // both halves in one light, near enough to press either
        T.both(phone ? [innerWidth * 0.5, innerHeight * 0.3] : [innerWidth * 0.33, innerHeight * 0.47], phone ? 52 : 64); await T.rest();
        const [p, q] = T.halves().map((h) => round(h, 0)); await to({ l: p.l, r: Math.min(innerWidth - 20, Math.max(p.r, T.nameEnd() + 8)), t: p.t, b: q.b }, phone ? 14 : 22, 60);   // (with the whole name of the place)
        await T.pick([...beside(w, 0, false, T.sides()).querySelectorAll("button")], T.orbs("ngl-hit"), gone); T.home(); T.show("hand"); await dark(0);
      }
      if (n === 4) { await T.nap(350); await to(hand(), 8, 18); beside(w); }
      if (n === 5) { const q = a.nodes[a._sweep.idx]; await dusk(round(q, 22 * T.xy(q)[3] + 26)); beside(w); await lit(w); }
      if (n === 6) {   // the belt is at the foot of the side panel
        T.show("chrome"); if (!a.deckShown) { a.toggleExplorer(); T.opened = true; } await T.nap(900, true);
        const foot = document.querySelector(".ng-acctwrap"), join = foot.querySelector(".ng-join");
        if (phone) await dusk(rect(foot), 4, 16); else { await dusk(home()); await to(rect(foot), 4, 16); }   // (a phone's panel lies over the map)
        const go = beside(w, 0, true).querySelector("button"), q = rect(join);
        if (join.offsetWidth) { const h = T.el("button", "ngl-hit"); h.type = "button"; h.setAttribute("aria-label", join.textContent.trim()); h.style.cssText = `left:${q.l}px;top:${q.t}px;width:${q.r - q.l}px;height:${q.b - q.t}px`; h.onclick = () => T.join(go); root.append(h); }
        go.focus({ preventScroll: true }); await T.press(go);
      }
    },
    picked() { busy = gone().then(() => dark(0)); },
    landed() { busy = dark(0); },   // where the move leads is seen on the map
    async again() { await busy; await T.nap(300); await dusk(home()); await to(hand(), 8, 18); beside(T.line(["Now finish it", "Tap " + T.firstMove() + ", and the needle comes."])); },
    async after(w) { await busy; T.into(); await T.rest(); const b = home(phone ? 80 : 100);
      b.r = Math.max(b.r, Math.min(innerWidth - 4, T.nameEnd() + 22)); await dusk(b);   // (to the end of the place's name, whatever it is called; its edge is soft)
      w.go = T.line(["", "", "Tap to go on"]).go; beside(w); await lit(w); await dark(0); },
  };
}
