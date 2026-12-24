"""Where everything stands on a place's share picture, and the check that says so for EVERY place. Standard library only.

ONE RULE FOR EVERY PLACE. The place is in the centre. `choose` tries 13 zooms and the four corners for the words, and keeps the
layout that names the most of the place's strength. A layout with a lit orb under the words or the signature is refused.

A NAME BELONGS TO THE ORB IT STANDS NEAREST, OR TO THE ONE ITS OWN LINE ENDS ON. A spot where another lit orb is nearer is allowed
only with a line that ends on the name's orb and passes over no other orb and no other name. When a move has no such spot, the
orb that is nearest there is named in its place (it speaks for the group), and only when that has no spot either is the name
given up.

THE TWO LIKELIEST ARE NAMED FIRST (`leads`): a position's two strongest moves, a technique's two likeliest landings. A layout that
leaves one of them out loses to any that does not. Where no layout names both, `missing` counts it. Of moves equally likely, any
one will do.

Orbs that COVER each other read as one, so they are one: it bears the name of its strongest, and a
weaker orb under the same name is no rival. The faint orbs of the map behind are not asked: nothing on them is lit.

`faults` measures a finished layout from its boxes and points alone. It shares no loop with `choose`, so the check is not the
rule agreeing with itself.

Text is measured by `measure(text, px, weight) -> width`: the font in the renderer, a stand-in in the unit tests.
"""
import functools
import json
import math
import re

W, H, TOKEN = 1200, 630, 30
SEAT_PX = 25                                                     # the place's orb, its half width
MAX_NAMES, NAME = 5, (27, 650)
LINE = 14                                                        # px between an orb and its name from which a line ties the two
SIGNATURE = ("BJJ Graph", ".org")
ZOOMS = [round(150 * 1.215 ** i) for i in range(13)]             # 150 .. 1552 map units across
# where a name may stand round its orb: (across, down) from the orb, and the share of the name that lies left of that point
SPOTS = ((-1, 0, 1), (1, 0, 0), (-0.75, -0.8, 1), (0.75, -0.8, 0), (-0.75, 0.8, 1), (0.75, 0.8, 0), (0, -1, 0.5), (0, 1, 0.5),
         (0, -1, 0.85), (0, -1, 0.15), (0, 1, 0.85), (0, 1, 0.15), (-0.95, -0.4, 1), (0.95, -0.4, 0), (-0.95, 0.4, 1), (0.95, 0.4, 0))
FRAME = (TOKEN * 0.6, TOKEN * 0.6, W - TOKEN * 0.6, H - TOKEN * 0.6)


def orb_px(strength):
    return 6.0 + 7.0 * math.sqrt(strength)


def grow(box, by):
    return (box[0] - by, box[1] - by, box[2] + by, box[3] + by)


def inside(p, box):
    return box[0] < p[0] < box[2] and box[1] < p[1] < box[3]


def nearest(p, box):
    """The point of a box nearest to p."""
    return min(max(p[0], box[0]), box[2]), min(max(p[1], box[1]), box[3])


def meet(a, b, dx=0, dy=0):
    return a[0] - dx < b[2] and a[2] + dx > b[0] and a[1] - dy < b[3] and a[3] + dy > b[1]


def covers(a, ra, b, rb):
    """Two orbs a reader sees as one."""
    return math.dist(a, b) < 0.85 * (ra + rb)


def crosses(p, q, box):
    """Does the segment p-q run through the box? (Liang-Barsky)"""
    t0, t1, dx, dy = 0.0, 1.0, q[0] - p[0], q[1] - p[1]
    for a, c in ((-dx, p[0] - box[0]), (dx, box[2] - p[0]), (-dy, p[1] - box[1]), (dy, box[3] - p[1])):
        if a == 0:
            if c < 0:
                return False
        elif a < 0:
            t0 = max(t0, c / a)
        else:
            t1 = min(t1, c / a)
    return t0 < t1


def line_of(at, r, box):
    """The line from a name to its orb, (name's end, orb's end), or None when the name stands close enough to need none."""
    q = nearest(at, box)
    far = math.dist(at, q)
    if far <= r + LINE:
        return None
    ux, uy = (q[0] - at[0]) / far, (q[1] - at[1]) / far
    return (q[0] - ux * 3, q[1] - uy * 3), (at[0] + ux * (r + 1), at[1] + uy * (r + 1))


def off_line(p, line):
    """How far a point is from a line."""
    (ax, ay), (bx, by) = line
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)))
    return math.dist(p, (ax + t * dx, ay + t * dy))


class Layouts:
    """The layout of any place of a scene (scripts/render_share_pictures.mjs writes it)."""

    def __init__(self, scene, measure):
        self.nodes, self.places, self.graph_w = scene["nodes"], scene["places"], scene["graphW"]
        self.measure = functools.lru_cache(maxsize=None)(measure)
        self.signature = (84 + 14 + self.measure(SIGNATURE[0], 30, 800) + self.measure(SIGNATURE[1], 30, 500), 84)

    # ── the words ──
    def family(self, n):
        """A place's name without its seat: the map writes both seats of a pair as "Side Control Top"."""
        return re.sub(r" (Top|Bottom)$", "", n["t"]) if n["ty"] == "positions" else n["t"]

    def name_of(self, place, other, kind):
        m = self.nodes[other]
        if m["ty"] == "positions":
            return ("From " if kind == "start" else "") + f"{self.family(m)} {(m['role'] or '').capitalize()}".strip()
        t, host = m["t"], self.family(self.nodes[place])
        t = t[: -(6 + len(host))] if t.endswith(" from " + host) else t
        return "Move to " + t[len(host) + 4:] if t.startswith(host + " to ") else t

    def wrap(self, text, px, weight, room):
        lines, line = [], ""
        for word in text.split():
            longer = f"{line} {word}".strip()
            if line and self.measure(longer, px, weight) > room:
                lines.append(line); line = word
            else:
                line = longer
        return lines + [line]

    def words(self, place):
        """The words' lines [(text, px, weight, 'title' | 'seat' | 'kind')], their width and their height."""
        n = self.nodes[place]
        t, tail = self.family(n), ""
        if n["ty"] == "positions":
            tail, kind = (n["role"] or "").capitalize(), "BJJ position and its moves"
        elif n["ty"] == "transitions":
            kind = "BJJ technique and where it leads"
        else:
            kind = "BJJ submission and the places around it"
            if " from " in t:
                t, tail = t.split(" from ", 1)
                tail = "from " + tail
        room = W // 2 - 4 * TOKEN
        for px in (74, 64, 56, 50):
            lines = self.wrap(t, px, 800, room)
            if len(lines) <= (2 if px == 74 else 3) and all(self.measure(line, px, 800) <= room for line in lines):
                break
        rows = [(line, px, 800, "title") for line in lines]
        if tail:
            size, weight = (px, 800) if n["ty"] == "positions" else (36, 700)
            rows += [(line, size, weight, "seat") for line in self.wrap(tail, size, 800, room)]
        rows.append((kind, 26, 600, "kind"))
        return rows, max(self.measure(*row[:3]) for row in rows), sum(int(px * 1.08) for _, px, _, _ in rows) + 12

    def blocks(self, side, vert, wide, high):
        """The words' box and the signature's: one side, opposite ends."""
        sw, sh = self.signature
        x, sx = (2 * TOKEN, 2 * TOKEN) if side == "left" else (W - 2 * TOKEN - wide, W - 2 * TOKEN - sw)
        y, sy = (H - 2 * TOKEN - high, 46) if vert == "bottom" else (46, H - 46 - sh)
        return (x, y, x + wide, y + high), (sx, sy, sx + sw, sy + sh)

    # ── the orbs ──
    def leads(self, place):
        return [(i, w) for i, w, kind in self.places[place]["lit"] if kind != "start"][:2]

    def missing(self, place, layout):
        """How many of the two likeliest have no name. One exactly as likely may stand in."""
        named = {n["id"] for n in layout["names"]} if layout else set()
        strengths = [w for i, w, kind in self.places[place]["lit"] if i in named and kind != "start"]
        return max([0] + [k + 1 - sum(s >= w for s in strengths) for k, (_, w) in enumerate(self.leads(place))])

    def points(self, place, vw):
        """Where the app will put each lit orb, in picture px, and the place's other seat. The place itself is the centre."""
        f, q = self.nodes[place], W / vw
        shrink = max(0.4, min(1, vw / (self.graph_w * 0.5)))
        lift = f["h"] * (SEAT_PX / (1.28 * shrink * q)) / f["r"]
        fy = f["y"] + f["z"] * f["h"] - f["z"] * lift * shrink
        lit = self.places[place]["lit"]
        on, at = {i for i, _, _ in lit}, {}
        for i, w, _ in lit:
            m = self.nodes[i]
            h = m["h"] * (orb_px(w) / (shrink * q) / m["r"] if m["twin"] in on else 1)
            at[i] = (W / 2 + (m["x"] - f["x"]) * q, H / 2 + (m["y"] + m["z"] * m["h"] - m["z"] * h * shrink - fy) * q)
        return at, (W / 2, H / 2 + 2 * f["z"] * lift * shrink * q)

    def layout(self, place, vw, side, vert, size, early=()):
        """One zoom and one corner. Names are placed one after the other, so `early` moves get theirs first."""
        lit, seat = self.places[place]["lit"], (W / 2, H / 2)
        at, twin = self.points(place, vw)
        title, signature = self.blocks(side, vert, *size)
        r = {i: orb_px(w) for i, w, _ in lit}
        seen = {i for i in at if inside(at[i], FRAME)}
        if any(inside(at[i], grow(title, r[i] + 6)) or inside(at[i], grow(signature, r[i] + 2)) for i in seen):
            return None
        hidden = {i for i in seen if min(math.dist(at[i], q) for q in (seat, twin)) < SEAT_PX + r[i] * 0.6}
        used = [grow(title, 14), grow(signature, 8), (seat[0] - 40, min(seat[1], twin[1]) - 34, seat[0] + 40, max(seat[1], twin[1]) + 34)]
        # the orbs a name could be read as belonging to: every lit one on the picture, its margin too, and the place's own two seats
        orbs = [(at[i], r[i], i) for i in at if inside(at[i], (0, 0, W, H))] + [(seat, SEAT_PX, place), (twin, SEAT_PX, place)]
        rank = {i: k for k, (i, _, _) in enumerate(lit)}
        names = []

        def spot(i, kind):
            """The best spot for one name, or None and the orb that is nearest where it would have stood."""
            t, h = self.name_of(place, i, kind), 28
            w = self.measure(t, *NAME)
            if i in seen:
                p, own, gaps = at[i], r[i], (9, 24, 42, 62, 86, 112)
            else:                                                  # too far to stand in the frame: named where its line leaves it
                dx, dy = at[i][0] - seat[0], at[i][1] - seat[1]
                k = min((W / 2 - 22) / abs(dx) if dx else 9e9, (H / 2 - 22) / abs(dy) if dy else 9e9)
                p, own, gaps = (seat[0] + dx * k, seat[1] + dy * k), 10, (8, 22, 40, 60)
                if inside(p, grow(title, 20)) or inside(p, grow(signature, 14)):
                    return None, None
            rivals = [(o, q, j) for o, q, j in orbs if j != i and not (i in seen and rank.get(j, -1) > rank[i] and covers(o, q, p, own))]
            blocks = [n["box"] for n in names] + [title, signature]
            best = other = None
            for gap in gaps:
                if best and 0.3 * gap >= best["cost"]:
                    break                                          # every further spot costs more than the one in hand
                for ax, ay, left in SPOTS:
                    cx, cy = p[0] + ax * (own + gap), p[1] + ay * (own + gap + (6 if ax == 0 else 0))
                    x0 = cx - w * left
                    b = (x0, cy - h / 2, x0 + w, cy + h / 2)
                    if b[0] < TOKEN * 0.8 or b[2] > W - TOKEN * 0.8 or b[1] < TOKEN * 0.7 or b[3] > H - TOKEN * 0.7 or any(meet(b, u, 8, 5) for u in used):
                        continue
                    tie = nearest(p, b)
                    through = sum(crosses(p, tie, n["box"]) for n in names) + sum(crosses(n["at"], nearest(n["at"], n["box"]), b) for n in names)
                    cost = 45 * through + 40 * sum(inside(o, grow(b, q + 3)) for o, q, _ in orbs) + 9 * sum(crosses(seat, at[j], b) for j in at) + 0.3 * gap
                    if cost >= (best["cost"] if best else 60) or any(n["line"] and not n["near"] and crosses(*n["line"], b) for n in names):
                        continue
                    near = min(((math.dist(o, nearest(o, b)) - q, j) for o, q, j in rivals), default=(9e9, None))
                    line = line_of(p, own, b)
                    if near[0] <= math.dist(p, tie) - own and not (line and all(off_line(o, line) > q + 3 for o, q, _ in rivals) and not any(crosses(*line, u) for u in blocks)):
                        if other is None or cost < other[0]:
                            other = (cost, near[1])
                    else:
                        best = dict(cost=cost, id=i, text=t, box=b, at=p, r=own, seen=i in seen, line=line, near=near[0] > math.dist(p, tie) - own)
            return best, other and other[1]

        kinds, strength, said, done = {i: k for i, _, k in lit}, {i: w for i, w, _ in lit}, set(), set()
        score = 0.0
        first = [*early, *(i for i, _ in self.leads(place) if i not in early)]
        for i in first + [i for i, _, _ in lit if i not in first]:
            if len(names) == MAX_NAMES:
                break
            tried = set()
            while i is not None and i in kinds and i not in done and i not in hidden and i not in tried and self.name_of(place, i, kinds[i]) not in said:
                tried.add(i)
                found, i = spot(i, kinds[i])
                if found:
                    names.append(found); used.append(found["box"]); done.add(found["id"]); said.add(found["text"])
                    score += strength[found["id"]] * (1.0 if found["seen"] else 0.45) - found["cost"] * 0.004
                    break
        value = score / sum(w for _, w, _ in lit[:MAX_NAMES])
        value -= 0.25 * sum(w for i, w, _ in lit if crosses(seat, at[i], title)) / sum(w for _, w, _ in lit)
        value -= 0.12 * len(hidden) / len(lit)
        value -= 0.06 * min(3, sum(i not in seen and inside(at[i], (-r[i], -r[i], W + r[i], H + r[i])) for i in at))   # an orb cut by the picture's edge
        shown = [n["id"] for n in names if n["seen"]]              # two named orbs that cover each other read as one
        value -= 0.30 * sum(covers(at[a], r[a], at[b], r[b]) for k, a in enumerate(shown) for b in shown[k + 1:])
        value -= 2 * self.missing(place, dict(names=names))
        value += 0.06 * (vert == "bottom") + 0.10 * math.log(vw / ZOOMS[0]) / math.log(ZOOMS[-1] / ZOOMS[0])    # ties: the words at the foot, more of the map
        return dict(value=value, vw=vw, side=side, vert=vert, names=names, hidden=sorted(hidden), title=title, signature=signature, at=at, twin=twin)

    def choose(self, place):
        """The best allowed layout, or None. The first of equals wins, so one scene always gives one answer."""
        if not self.places[place]["lit"]:
            return None
        size = self.words(place)[1:]
        found = [self.layout(place, vw, side, vert, size) for vw in ZOOMS for side in ("right", "left") for vert in ("bottom", "top")]
        best = max((c for c in found if c), key=lambda c: c["value"], default=None)
        # a name placed early can have taken the only spot of a likelier move: that move goes first, and the better layout stays
        lit = {i: w for i, w, _ in self.places[place]["lit"]}
        for _ in range(3 if best else 0):
            named = {n["id"] for n in best["names"]}
            least = min((lit[i] for i in named), default=0) if len(named) == MAX_NAMES else 0
            tries = [self.layout(place, best["vw"], best["side"], best["vert"], size, early)
                     for i in [i for i in lit if i not in named and lit[i] > least][:3]
                     for early in ((i,), (*(j for j, _ in self.leads(place) if j != i), i))]
            better = max(tries, key=lambda t: t["value"], default=best)
            if better["value"] <= best["value"]:
                break
            best = better
        return best

    def faults(self, place, c):
        """What a reader would see wrong on a finished layout, measured from its boxes and points."""
        if c is None:
            return ["no layout"]
        strength = {i: w for i, w, _ in self.places[place]["lit"]}
        order = list(strength)
        orbs = {i: p for i, p in c["at"].items() if inside(p, (0, 0, W, H))}
        out = [f"{i} stands under the words" for i, p in orbs.items() if inside(p, c["title"]) or inside(p, c["signature"])]
        if not c["names"]:
            out.append("no name")
        for k, n in enumerate(c["names"]):
            b = n["box"]
            if not (0 <= b[0] and b[2] <= W and 0 <= b[1] and b[3] <= H):
                out.append(f"\"{n['text']}\" leaves the picture")
            if any(meet(b, u) for u in (c["title"], c["signature"], *(m["box"] for m in c["names"][k + 1:]))):
                out.append(f"\"{n['text']}\" lies on other words")
            gap = lambda p, r: math.dist(p, nearest(p, b)) - r
            own = gap(n["at"], n["r"])
            under = {i for i, p in orbs.items() if n["seen"] and order.index(i) > order.index(n["id"]) and covers(p, orb_px(strength[i]), n["at"], n["r"])}
            rivals = [(gap(p, orb_px(strength[i])), i) for i, p in orbs.items() if i != n["id"] and i not in under] + [(gap(p, SEAT_PX), place) for p in ((W / 2, H / 2), c["twin"])]
            if (near := min(rivals))[0] <= own:
                says = f"\"{n['text']}\" stands nearer {near[1]} ({near[0]:.0f} px) than its own orb ({own:.0f} px)"
                if not n["line"]:
                    out.append(says)
                    continue
                (x0, y0), end = n["line"]                          # walked in steps, so that it is not the rule's own arithmetic
                walk = [(x0 + (end[0] - x0) * k / 200, y0 + (end[1] - y0) * k / 200) for k in range(201)]
                discs = [(p, orb_px(strength[i])) for i, p in orbs.items() if i != n["id"] and i not in under] + [(p, SEAT_PX) for p in ((W / 2, H / 2), c["twin"])]
                if math.dist(end, n["at"]) > n["r"] + 2:
                    out.append(says + ", and its line ends elsewhere")
                elif any(math.dist(s, p) < r for s in walk for p, r in discs):
                    out.append(says + ", and its line passes over another orb")
                elif any(inside(s, u) for s in walk for u in (c["title"], c["signature"], *(m["box"] for m in c["names"] if m is not n))):
                    out.append(says + ", and its line passes over other words")
        return out


def places_of(wire):
    """The places the map holds, counted from the emitted data and not from the scene: a position's two seats, or one technique."""
    out = []
    for n in wire["nodes"]:
        out += [n["id"], n["id"] + "/Bottom"] if n["ty"] == "positions" else [n["id"]]
    return out


def verdict(wire, results):
    """`results`: {place: (names, [fault], how many of its two likeliest have no name)}. Returns (problems, summary). Red on zero
    places, on one the check did not reach, on any fault, and when 1 place in 50 or more leaves one of its two likeliest unnamed."""
    want = places_of(wire)
    problems = [] if want else ["the map holds no place: nothing was checked"]
    if lost := [p for p in want if p not in results]:
        problems.append(f"{len(lost)} of {len(want)} places were not checked, {', '.join(lost[:3])} first")
    faulty = {p: f for p, (_, f, _) in results.items() if f}
    problems += [f"{p}: {'; '.join(f)}" for p, f in sorted(faulty.items())]
    short = sorted(p for p, (_, _, missing) in results.items() if missing)
    if len(short) * 50 >= max(1, len(want)):
        problems.append(f"{len(short)} of {len(want)} places leave one of their two likeliest without a name, {', '.join(short[:3])} first")
    counts = [n for n, _, _ in results.values()]
    spread = ", ".join(f"{counts.count(k)} with {k}" for k in sorted(set(counts), reverse=True))
    return problems, f"{len(results)} of {len(want)} places checked, {len(results) - len(faulty)} without a fault; {sum(counts)} names ({spread}); one of the two likeliest has no name on {len(short)}{': ' + ', '.join(short[:8]) if short else ''}"


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)
