#!/usr/bin/env python3
"""Maintainer-only: draw the site's mark and its share pictures, and write them where the site serves them.

    python3 scripts/render_brand_marks.py [--wire graph-data.json] [--out <root>] [name ...]

THE MARK is the player's avatar holding one place of the map: Side Control, Bottom, its red seat lit
with every link that leaves it, and a white belt tied round the disc. The map is the app's own draw()
(render_brand_marks.mjs records it, `replay` paints it with cairo) and the belt is the app's own
drawing (belt-art.src.js), so neither can drift into a second version of itself. Under 96 px a disc
cannot hold 378 links, so `small_mark` draws the strongest few by their true direction.

NOT A BUILD STEP. The files are committed and normal builds copy them, so this needs what no runner
has: node, rsvg-convert, and python3 with cairo, Pillow and numpy. Its input is the emitted map
(`npm run regenerate:neural`). branding/marks.json records each file's size and hash and the knot
the belt was drawn from; tests/brand_marks.test.mjs goes red when the knot moves, or a file does.
"""
import argparse
import hashlib
import io
import json
import math
import re
import subprocess
import tempfile
from pathlib import Path

import cairo
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = "branding/marks.json"
FONT = ROOT / "branding/fonts/PlusJakartaSans.woff2"
BG = (0x1A, 0x1A, 0x2E)                 # the app's canvas, and the install manifest's theme colour
SEAT = "Positions/Side-Control/Bottom"
CANVAS = 400                            # CSS px: every disc is drawn on this one canvas; a size only changes the sampling
# the avatar's geometry (helmet.html `.ng-you-av`, belt-art.css): the 38 px disc at left 5, top 0 of a
# 48 x 56 box, the belt's ink ending near y 46
CX, CY, R, INK = 24.0, 19.0, 19.0, 46.2

# What the disc shows: a camera in map units, and how far the exposure lifts the app's faint light.
FRAMES = {
    "place": dict(focus=SEAT, cam={"at": SEAT, "vw": 60}, shiftY=0.13, gain=1.9, bloom=0.5),
    "finish": dict(focus="Submissions/Rear-Naked-Choke/from-Back-Control", cam={"at": "Submissions/Rear-Naked-Choke/from-Back-Control", "vw": 60},
                   shiftY=0.13, gain=1.9, bloom=0.5),
    "pair": dict(cam={"pair": "Positions/Mount", "vw": 30, "dx": -1.5}, shiftY=0.16, gain=1.35, bloom=0.25),
    "map": dict(cam={"cx": -163, "cy": -23, "vw": 1500}, shiftY=0.17, gain=2.8, bloom=1.0),
    "region": dict(cam={"cx": -430, "cy": -60, "vw": 620}, shiftY=0.17, gain=2.8, bloom=1.0),
    "roll": dict(trail=["Positions/Standing-Position", "Transitions/Snap-Down-to-Front-Headlock", "Positions/Front-Headlock",
                        "Submissions/High-Elbow-Guillotine/from-Front-Headlock"], cam={"fitTrail": 1.5}, shiftY=0.15, gain=2.0, bloom=0.8),
    "lesson": dict(trail=["Positions/Closed-Guard/Bottom", "Transitions/Hip-Bump-Sweep", "Positions/Mount", "Submissions/Armbar/from-Mount"],
                   cam={"fitTrail": 1.5}, shiftY=0.15, gain=2.0, bloom=0.8),
}

STATIC, PWA = "source/quartz/static", "pwa/icons"
# address -> what it is. `tile`: on the app's ground, for a place that crops or whitens a free shape.
# `ink`: the share of the square the mark takes; the maskable icon's stays inside the 80% safe circle
# (https://w3c.github.io/manifest/#icon-masks).
ICONS = {
    f"{STATIC}/icon.png": dict(size=256), f"{STATIC}/icon-48.png": dict(size=48),
    f"{STATIC}/icon-96.png": dict(size=96), f"{STATIC}/icon-144.png": dict(size=144),
    f"{PWA}/apple-touch-icon.png": dict(size=180, tile=True), f"{PWA}/icon-192.png": dict(size=192, tile=True),
    f"{PWA}/icon-512.png": dict(size=512, tile=True), f"{PWA}/icon-maskable-512.png": dict(size=512, tile=True, ink=0.665),
    "branding/icon-256.png": dict(size=256), "branding/icon-512.png": dict(size=512),
}
FAVICON, FAVICON_SIZES = f"{PWA}/favicon.ico", (16, 32, 48)
# address -> frame, kicker, title, line. No counts: nobody would keep them true.
CARDS = {
    f"{STATIC}/og-image.png": ("place", "Free BJJ study app", "BJJ Graph", "BJJ game, mapped."),
    f"{STATIC}/og/positions.jpg": ("pair", "BJJ positions", "Positions", "Every place, from both seats"),
    f"{STATIC}/og/transitions.jpg": ("roll", "BJJ techniques", "Transitions", "The moves between the places"),
    f"{STATIC}/og/submissions.jpg": ("finish", "BJJ submissions", "Submissions", "The finishes and how to reach them"),
    f"{STATIC}/og/systems.jpg": ("map", "BJJ systems", "Systems", "Study guides across the whole map"),
    f"{STATIC}/og/principles.jpg": ("region", "BJJ principles", "Principles", "The ideas under every move"),
    f"{STATIC}/og/learning.jpg": ("lesson", "BJJ training", "Learning", "How to study, drill and roll"),
}
CARD_W, CARD_H, TOKEN = 1200, 630, 30   # every gap on a card is a multiple of the token
CARD_MARK = 17 * TOKEN


# ── the app's display list, painted ──────────────────────────────────────────────────────────────
RGBA = re.compile(r"rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.eE+-]+)\s*)?\)")
OPERATORS = {"source-over": cairo.OPERATOR_OVER, "lighter": cairo.OPERATOR_ADD, "destination-out": cairo.OPERATOR_DEST_OUT,
             "destination-in": cairo.OPERATOR_DEST_IN, "screen": cairo.OPERATOR_SCREEN, "multiply": cairo.OPERATOR_MULTIPLY}
CAPS = {"butt": cairo.LINE_CAP_BUTT, "round": cairo.LINE_CAP_ROUND, "square": cairo.LINE_CAP_SQUARE}
JOINS = {"miter": cairo.LINE_JOIN_MITER, "round": cairo.LINE_JOIN_ROUND, "bevel": cairo.LINE_JOIN_BEVEL}
TEXT_STATE = {"font", "textAlign", "textBaseline", "shadowBlur", "shadowColor", "shadowOffsetX", "shadowOffsetY", "filter", "imageSmoothingEnabled"}


def colour(text):
    text = str(text).strip()
    if m := RGBA.match(text):
        return (*(float(v) / 255 for v in m.groups()[:3]), min(1.0, float(m.group(4)) if m.group(4) else 1.0))
    if text.startswith("#") and len(text) in (4, 7):
        h = text[1:] if len(text) == 7 else "".join(c * 2 for c in text[1:])
        return (*(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)), 1.0)
    raise ValueError(f"a colour the replay does not read: {text}")


def replay(frame, onto=None, skip=None, halo=True, links=(1, 1), raw=False):
    """Paint a recorded frame. A canvas call this does not know RAISES: a picture with a hole in it must never ship.

    scripts/render_share_pictures.py paints a frame's light over a finished ground: `onto` is that surface (the frame's own first
    fill, its background, is then left out), `skip` a pattern of plain colours to leave out, `halo=False` leaves out the round
    gradients, `links` = (width, strength) scales the strokes that carry a line gradient, the lit links. `raw`: the surface itself."""
    w, h = (frame["w"] * frame["scale"], frame["h"] * frame["scale"]) if "scale" in frame else (frame["size"],) * 2
    surface = onto or cairo.ImageSurface(cairo.FORMAT_ARGB32, round(w * frame["dpr"]), round(h * frame["dpr"]))
    skip, ground = re.compile(skip) if skip else None, onto is not None
    kind = lambda style: frame["grads"][style["grad"]]["kind"] if isinstance(style, dict) else None
    left_out = lambda style: bool(skip and isinstance(style, str) and skip.match(style))
    cr = cairo.Context(surface)
    cr.set_antialias(cairo.ANTIALIAS_BEST)
    st = {"fillStyle": "#000", "strokeStyle": "#000", "lineWidth": 1, "globalAlpha": 1, "globalCompositeOperation": "source-over",
          "lineCap": "butt", "lineJoin": "miter", "dash": [], "lineDashOffset": 0}
    stack = []

    def paint(style, strength=1):
        cr.set_operator(OPERATORS[st["globalCompositeOperation"]])
        if isinstance(style, dict):
            g = frame["grads"][style["grad"]]
            pattern = (cairo.LinearGradient if g["kind"] == "linear" else cairo.RadialGradient)(*g["args"])
            for at, c in g["stops"]:
                r, gr, b, a = colour(c)
                pattern.add_color_stop_rgba(max(0, min(1, at)), r, gr, b, min(1, a * st["globalAlpha"] * strength))
            cr.set_source(pattern)
        else:
            r, gr, b, a = colour(style)
            cr.set_source_rgba(r, gr, b, min(1, a * st["globalAlpha"]))

    def arc(x, y, r, a0, a1, ccw=False):
        (cr.arc_negative if ccw else cr.arc)(x, y, max(0, r), a0, a1)

    def ellipse(x, y, rx, ry, turn, a0, a1, ccw=False):
        cr.save(); cr.translate(x, y); cr.rotate(turn); cr.scale(max(rx, 1e-9), max(ry, 1e-9)); arc(0, 0, 1, a0, a1, ccw); cr.restore()

    def quadratic(qx, qy, x, y):
        x0, y0 = cr.get_current_point()
        cr.curve_to(x0 + 2 / 3 * (qx - x0), y0 + 2 / 3 * (qy - y0), x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), x, y)

    def region(rule=None):
        cr.set_fill_rule(cairo.FILL_RULE_EVEN_ODD if rule == "evenodd" else cairo.FILL_RULE_WINDING)

    def fill(rule=None):
        if left_out(st["fillStyle"]) or (not halo and kind(st["fillStyle"]) == "radial"):
            return
        region(rule); paint(st["fillStyle"]); cr.fill_preserve()

    def clip(rule=None):
        region(rule); cr.clip_preserve()

    def stroke():
        if left_out(st["strokeStyle"]):
            return
        width, strength = links if kind(st["strokeStyle"]) == "linear" else (1, 1)
        paint(st["strokeStyle"], strength); cr.set_line_width(st["lineWidth"] * width); cr.set_line_cap(CAPS[st["lineCap"]]); cr.set_line_join(JOINS[st["lineJoin"]])
        cr.set_dash(st["dash"], st["lineDashOffset"]); cr.stroke_preserve()

    def fill_rect(x, y, w, h):
        nonlocal ground
        if ground:
            ground = False
            return
        paint(st["fillStyle"]); cr.save(); cr.new_path(); cr.rectangle(x, y, w, h); cr.fill(); cr.restore()

    calls = {"setTransform": lambda *m: cr.set_matrix(cairo.Matrix(*m)), "translate": cr.translate, "scale": cr.scale, "rotate": cr.rotate,
             "beginPath": cr.new_path, "moveTo": cr.move_to, "lineTo": cr.line_to, "closePath": cr.close_path, "rect": cr.rectangle,
             "bezierCurveTo": cr.curve_to, "quadraticCurveTo": quadratic, "arc": arc, "ellipse": ellipse, "fill": fill, "clip": clip,
             "stroke": stroke, "fillRect": fill_rect, "setLineDash": lambda d: st.__setitem__("dash", list(d))}
    for name, *args in frame["ops"]:
        if name == "=":
            if args[0] not in st and args[0] not in TEXT_STATE:
                raise ValueError(f"the app set a canvas property the replay does not know: {args[0]}")
            st[args[0]] = args[1]
        elif name == "save":
            cr.save(); stack.append(dict(st))
        elif name == "restore":
            cr.restore(); st.update(stack.pop() if stack else {})
        elif name in calls:
            calls[name](*args)
        else:
            raise ValueError(f"the app made a canvas call the replay does not paint: {name}")
    return surface if raw else pil(surface)


def pil(surface):
    """A cairo surface (premultiplied BGRA) as a straight-alpha RGBA picture."""
    w, h = surface.get_width(), surface.get_height()
    a = np.ndarray(shape=(h, w, 4), dtype=np.uint8, buffer=surface.get_data()).astype(np.float32)
    rgb = np.where(a[:, :, 3:] > 0, a[:, :, [2, 1, 0]] * 255 / np.maximum(a[:, :, 3:], 1e-6), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a[:, :, 3]]).astype(np.uint8), "RGBA")


# ── the light ────────────────────────────────────────────────────────────────────────────────────
def expose(img, gain, bloom, blur):
    """Lift the faint light (the app draws its links at 12%, for a whole screen) without changing a hue: one curve on each
    pixel's brightest channel above the ground, every channel scaled alike, nothing made darker."""
    bg = np.array(BG, dtype=np.float32) / 255
    d = np.clip(np.asarray(img.convert("RGB"), dtype=np.float32) / 255 - bg, 0, None)
    soft = Image.fromarray(np.clip(d * 510, 0, 255).astype(np.uint8), "RGB").filter(ImageFilter.GaussianBlur(blur))
    d = d + bloom * np.asarray(soft, dtype=np.float32) / 510
    top, room = d.max(axis=2, keepdims=True), float(1 - bg.max())
    lifted = room * (1 - np.exp(-gain * top / room))
    d = d * np.where(top > 1e-4, np.maximum(lifted / np.maximum(top, 1e-4), 1.0), gain)
    d = d / np.maximum((d / (1 - bg)).max(axis=2, keepdims=True), 1.0)   # too bright for one channel: the whole pixel comes down, so blue never turns cyan
    return Image.fromarray(np.clip((bg + d) * 255 + 0.5, 0, 255).astype(np.uint8), "RGB")


def round_mask(n):
    m = Image.new("L", (n, n), 0)
    ImageDraw.Draw(m).ellipse([0, 0, n, n], fill=255)
    return m


def lens(img, ss):
    """The disc's finish: darker toward the edge, a light from the upper left, the round cut, a thin light rim."""
    n = img.width
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    shade = np.clip((np.hypot(xx - n / 2, yy - n / 2) / (n / 2) - 0.55) / 0.45, 0, 1)[:, :, None] ** 2 * 0.42
    light = np.clip(1 - np.hypot(xx - n * 0.33, yy - n * 0.27) / (n * 0.55), 0, 1)[:, :, None] ** 2 * 0.10
    a = np.asarray(img.convert("RGB"), dtype=np.float32) * (1 - shade)
    a = a + 255 * light * (1 - a / 255)
    clear = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    out = Image.composite(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGB").convert("RGBA"), clear, round_mask(n))
    rim, w = clear.copy(), max(ss, round(0.022 * n))
    ImageDraw.Draw(rim).ellipse([w / 2, w / 2, n - 1 - w / 2, n - 1 - w / 2], outline=(176, 190, 240, 120), width=w)
    return Image.alpha_composite(out, Image.composite(rim, clear, round_mask(n)))


def ground(w, h):
    """The full-bleed ground: the canvas colour under a pool of light, and the map's lattice."""
    n = max(w, h)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    pool = 1.22 - 0.42 * np.clip(np.hypot(xx - n / 2, yy - n * 0.42) / (n * 0.75), 0, 1)
    img = Image.fromarray(np.clip(np.array(BG, dtype=np.float32) * pool[:, :, None], 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
    cr = cairo.Context(surface)
    cr.set_source_rgba(150 / 255, 175 / 255, 235 / 255, 0.085)
    cr.set_line_width(max(1, n / 512))
    run = n * math.sqrt(3)
    for x in np.arange(-3 * n, 3 * n, n / 4.6):
        cr.move_to(x, 0); cr.line_to(x + run, n); cr.move_to(x + 2 * run, 0); cr.line_to(x + run, n)
    cr.stroke()
    return Image.alpha_composite(img, pil(surface)).crop(((n - w) // 2, (n - h) // 2, (n - w) // 2 + w, (n - h) // 2 + h))


# ── the belt ─────────────────────────────────────────────────────────────────────────────────────
# belt-art.css flattened for a white belt with no stripe: the rules those selectors match there.
BELT_CSS = {
    "cl": "fill:%CLOTH%", "st": "fill:none;stroke:#000;stroke-opacity:.17;stroke-width:.32;stroke-dasharray:.85 .55", "bk": "fill:#000;fill-opacity:.2",
    "hl": "fill:none;stroke:#fff;stroke-opacity:.55;stroke-width:.45;stroke-linecap:round", "khl": "fill:none;stroke:#fff;stroke-opacity:.55;stroke-width:.45;stroke-linecap:round",
    "cr": "fill:none;stroke:#000;stroke-opacity:.3;stroke-width:.5;stroke-linecap:round", "ksh": "fill:#000;opacity:.42", "kl": "fill:#fff;opacity:.26",
    "kd": "fill:#000;opacity:.2", "kin": "fill:#000", "ke": "fill:none;stroke:#000;stroke-opacity:.42;stroke-width:.32;stroke-linejoin:round",
    "slv": "fill:#141418", "sp": "fill:#f1ede2;fill-opacity:.1", "sp1": "", "sp2": "", "sp3": "", "sp4": "", "ng-belt-art": "",
}


def belt(scene, k, small=False, bar=True):
    """The app's belt at k px per avatar unit. `small`: no stitching (it is under a pixel), wider tails and a dark keyline, so
    white cloth holds on a white tab; `bar=False` drops the rank bar, which at 16 px reads as a cut in the tail."""
    svg = scene["belt"]["svg"]
    if unstyled := {c for v in re.findall(r'class="([^"]+)"', svg) for c in v.split()} - set(BELT_CSS):
        raise ValueError(f"the knot uses classes this file does not style: {sorted(unstyled)}")
    hidden = ({"st"} if small else set()) | (set() if bar else {"slv", "sp"})
    css = "".join(f".{c}{{{rule}{';display:none' if c in hidden else ''}}}" for c, rule in BELT_CSS.items()).replace("%CLOTH%", scene["belt"]["cloth"])
    svg = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1).replace("<defs>", f"<style>{css}</style><defs>", 1)
    svg = re.sub(r'stroke="rgba\(0,0,0,(\.\d+)\)"', r'stroke="#000" stroke-opacity="\1"', svg)
    if small:
        svg = svg.replace('x="-3.1" width="6.2"', 'x="-3.6" width="7.2"')
    png = subprocess.run(["rsvg-convert", "-w", str(round(48 * k)), "-h", str(round(56 * k)), "-f", "png"], input=svg.encode(), capture_output=True, check=True).stdout
    art = Image.open(io.BytesIO(png)).convert("RGBA")
    alpha, out = art.split()[3], Image.new("RGBA", art.size, (0, 0, 0, 0))

    def under(tint, mask):
        return Image.merge("RGBA", (*(Image.new("L", art.size, c) for c in tint), mask))

    if small:
        line = alpha.filter(ImageFilter.MaxFilter(2 * max(1, round(0.75 * k)) + 1)).filter(ImageFilter.GaussianBlur(0.25 * k))
        out = under((10, 10, 24), line.point(lambda v: int(v * 0.62)))
    else:                                                               # belt-art.css's two drop shadows
        for dy, blur, strength in ((1.1 * k, 1.1 * k / 2, 0.6), (0, 0.4 * k / 2 + 0.3, 0.45)):
            shadow = ImageChops.offset(alpha, 0, round(dy)).filter(ImageFilter.GaussianBlur(blur))
            out = Image.alpha_composite(out, under((8, 8, 20), shadow.point(lambda v, s=strength: int(v * s))))
    return Image.alpha_composite(out, art)


# ── the mark ─────────────────────────────────────────────────────────────────────────────────────
SS = 4


def disc_px(size, ink):
    return max(8, round(2 * R * size * ink / INK))


def ink_of(icon):
    return icon.get("ink", 0.74 if icon.get("tile") else 0.95)


def is_small(size, ink):
    return size * ink * 2 * R / INK < 96


def shot(frame, disc):
    f = FRAMES[frame]
    return {"name": f"{frame}-{disc}", "size": CANVAS, "dpr": disc * SS / CANVAS, "focus": f.get("focus"), "trail": f.get("trail"),
            "shiftY": f["shiftY"], "cam": f["cam"]}


def mark(scene, size, ink, tile=False, frame="place"):
    """The mark with the app's own drawing in its disc."""
    n = size * SS
    k = n * ink / INK                                                  # drawn px per avatar unit
    ox, oy = n / 2 - CX * k, (n - INK * k) / 2
    disc, f = disc_px(size, ink), FRAMES[frame]
    drawn = replay(json.loads((scene["dir"] / f"{frame}-{disc}.json").read_text()))
    # a smaller sample thins every line, so the exposure rises to match
    picture = lens(expose(drawn, f["gain"] * max(1.0, CANVAS / disc) ** 0.5, f["bloom"], max(1.5, 0.012 * drawn.width)), SS)
    picture = picture.resize((round(2 * R * k),) * 2, Image.LANCZOS)
    canvas = ground(n, n) if tile else Image.new("RGBA", (n, n), (0, 0, 0, 0))
    cx, cy, r = ox + CX * k, oy + CY * k, (R + 1) * k
    shadow = Image.new("L", (n, n), 0)
    ImageDraw.Draw(shadow).ellipse([cx - r, cy - r, cx + r, cy + r], fill=110)
    shadow = shadow.filter(ImageFilter.GaussianBlur(1.2 * k))
    canvas = Image.alpha_composite(canvas, Image.merge("RGBA", (*(Image.new("L", (n, n), c) for c in (6, 6, 16)), shadow)))
    canvas.alpha_composite(picture, (round(cx - picture.width / 2), round(cy - picture.height / 2)))
    canvas.alpha_composite(belt(scene, k), (round(ox), round(oy)))
    return canvas.resize((size, size), Image.LANCZOS)


def rays(scene, count):
    """The seat's strongest moves by their true direction on the map, no two closer than a ray's own share of the circle; then,
    where its moves leave a side empty, its nearest other links."""
    nodes, seat = scene["nodes"], scene["index"][SEAT]
    weight = {b: w for a, b, w in scene["edgeW"] if a == seat}
    stands = lambda n: (n["x"], n["y"] + n["z"] * n["h"] * 0.6)        # where the app stands an orb at the mark's zoom (`LY`)
    x0, y0 = stands(nodes[seat])
    direction = lambda j: math.atan2(stands(nodes[j])[1] - y0, stands(nodes[j])[0] - x0)
    far = lambda a, b: abs((a - b + math.pi) % (2 * math.pi) - math.pi)
    out = []
    moves = sorted((j for j in scene["adj"][seat] if weight.get(j, 0) > 0), key=lambda j: (weight[j], j), reverse=True)
    near = sorted(scene["adj"][seat], key=lambda j: math.hypot(nodes[j]["x"] - nodes[seat]["x"], nodes[j]["y"] - nodes[seat]["y"]))
    for candidates, share, strength in ((moves, 2.2, weight.get), (near, 1.6, lambda j: 0.0)):
        for j in candidates:
            if len(out) < count and all(far(direction(j), a) >= math.radians(360 / (count * share)) for a, _ in out):
                out.append((direction(j), strength(j)))
    strongest = max(w for _, w in out)
    return [(a, w / strongest) for a, w in out]


def small_mark(scene, size, ink):
    """The mark reduced by hand for a disc under 96 px: the seat, its strongest links, the rim, the belt, on whole pixels."""
    ss = 8
    n = size * ss
    k = n * ink / INK
    ox, oy = n / 2 - CX * k, round((n - INK * k) / 2 / ss) * ss
    cx, cy, r = ox + CX * k, oy + CY * k, R * k
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n)
    cr = cairo.Context(surface)
    cr.set_antialias(cairo.ANTIALIAS_BEST)
    sky = cairo.RadialGradient(cx - 0.25 * r, cy - 0.45 * r, 0, cx, cy, r * 1.15)
    for at, c in ((0, (0x34, 0x38, 0x62)), (0.6, (0x1F, 0x20, 0x3A)), (1, (0x15, 0x15, 0x28))):
        sky.add_color_stop_rgb(at, *(v / 255 for v in c))
    cr.arc(cx, cy, r, 0, 2 * math.pi); cr.set_source(sky); cr.fill()
    cr.save(); cr.arc(cx, cy, r - 0.5 * ss, 0, 2 * math.pi); cr.clip()
    fx, fy = cx, cy - 0.24 * r                                         # the seat, in the middle of the window above the belt
    for angle, w in rays(scene, 6 if size < 24 else 8 if size < 40 else 10 if size < 56 else 12):
        cr.set_line_width(max(0.85 * ss, 0.04 * r) * (0.8 + 0.5 * w)); cr.set_source_rgba(224 / 255, 228 / 255, 248 / 255, 0.45 + 0.5 * w)
        cr.move_to(fx, fy); cr.line_to(fx + math.cos(angle) * 2.2 * r, fy + math.sin(angle) * 2.2 * r); cr.stroke()
    dot = max(1.7 * ss, 0.17 * r)
    glow = cairo.RadialGradient(fx, fy, 0, fx, fy, dot * 2.6)
    glow.add_color_stop_rgba(0, 1, 0.75, 0.8, 0.55); glow.add_color_stop_rgba(1, 1, 0.75, 0.8, 0)
    cr.arc(fx, fy, dot * 2.6, 0, 2 * math.pi); cr.set_source(glow); cr.fill()
    cr.arc(fx, fy, dot, 0, 2 * math.pi); cr.set_source_rgb(240 / 255, 96 / 255, 100 / 255); cr.fill_preserve()
    cr.set_line_width(max(0.5 * ss, 0.045 * r)); cr.set_source_rgb(1, 0.93, 0.94); cr.stroke()
    cr.restore()
    rim = max(0.9 * ss, 0.06 * r)
    cr.arc(cx, cy, r - rim / 2, 0, 2 * math.pi); cr.set_line_width(rim); cr.set_source_rgba(150 / 255, 164 / 255, 232 / 255, 0.95); cr.stroke()
    canvas = pil(surface)
    canvas.alpha_composite(belt(scene, k, small=True, bar=size >= 24), (round(ox), round(oy)))
    return canvas.resize((size, size), Image.LANCZOS)


def icon(scene, spec):
    size, ink = spec["size"], ink_of(spec)
    if is_small(size, ink):
        return small_mark(scene, size, 1.0)
    img = mark(scene, size, ink, spec.get("tile", False))
    return img.convert("RGB") if spec.get("tile") else img


# ── the share pictures ───────────────────────────────────────────────────────────────────────────
def face(px, weight):
    f = ImageFont.truetype(str(FONT), px)
    f.set_variation_by_axes([weight])
    return f


def card(scene, frame, kicker, title, line):
    """1200 x 630: the mark, its disc holding what the page is about, and the page's words beside it."""
    img = ground(CARD_W, CARD_H)
    img.alpha_composite(mark(scene, CARD_MARK, 1.0, frame=frame), (CARD_W - CARD_MARK - TOKEN, (CARD_H - CARD_MARK) // 2))
    d, x, head = ImageDraw.Draw(img), 2 * TOKEN, face(64, 800)
    row = int(head.size * 1.12)
    y = (CARD_H - (3 * TOKEN + row)) // 2 - TOKEN // 2
    d.text((x, y), kicker.upper(), font=face(22, 700), fill=(158, 163, 255))
    d.text((x, y + TOKEN + 10), title, font=head, fill=(244, 246, 252))
    d.text((x, y + TOKEN + 10 + row + TOKEN // 2), line, font=face(26, 500), fill=(170, 179, 207))
    name, foot = face(30, 800), CARD_H - 2 * TOKEN - 26                # the site's name as the home page writes it
    d.text((x, foot), "BJJ Graph", font=name, fill=(244, 246, 252))
    d.text((x + d.textlength("BJJ Graph", font=name), foot), ".org", font=face(30, 500), fill=(126, 134, 168))
    return img.convert("RGB")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--wire", type=Path, default=ROOT / STATIC / "neural/graph-data.json", help="the emitted map")
    parser.add_argument("--out", type=Path, default=ROOT, help="write under this folder instead of the repository")
    parser.add_argument("only", nargs="*", help="draw only the files whose address contains one of these")
    args = parser.parse_args()
    if not args.wire.exists():
        parser.error(f"no map at {args.wire}: run `npm run regenerate:neural` first")
    names = [p for p in (*ICONS, FAVICON, *CARDS) if not args.only or any(o in p for o in args.only)]
    if not names:
        parser.error("no file has such an address")
    shots = {}
    for name in names:
        if name in ICONS and not is_small(ICONS[name]["size"], ink_of(ICONS[name])):
            s = shot("place", disc_px(ICONS[name]["size"], ink_of(ICONS[name])))
        elif name in CARDS:
            s = shot(CARDS[name][0], disc_px(CARD_MARK, 1.0))
        else:
            continue
        shots[s["name"]] = s
    written = {}
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        (work / "shots.json").write_text(json.dumps(list(shots.values())))
        subprocess.run(["node", "--no-warnings", str(ROOT / "scripts/render_brand_marks.mjs"), str(args.wire), str(work / "shots.json"), str(work)], check=True)
        scene = json.loads((work / "scene.json").read_text())
        scene.update(dir=work, index={n["id"]: i for i, n in enumerate(scene["nodes"])})
        for name in names:
            path = args.out / name
            path.parent.mkdir(parents=True, exist_ok=True)
            if name == FAVICON:
                sizes = [small_mark(scene, s, 1.0) for s in FAVICON_SIZES]
                sizes[-1].save(path, format="ICO", sizes=[(s, s) for s in FAVICON_SIZES], append_images=sizes[:-1])
                box = [[s, s] for s in FAVICON_SIZES]
            else:
                img = icon(scene, ICONS[name]) if name in ICONS else card(scene, *CARDS[name])
                img.save(path, **({"quality": 88} if path.suffix == ".jpg" else {}), optimize=True)
                box = list(img.size)
            written[name] = {"size": box, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
            print(f"{path.stat().st_size:>8,} B  {name}")
        knot = hashlib.sha256(scene["belt"]["knot"].encode()).hexdigest()
    target = args.out / MANIFEST
    old = json.loads(target.read_text()) if args.only and target.exists() else {"files": {}}
    if args.only and old.get("knot", knot) != knot:
        parser.error("the belt's knot moved: draw every file, not a part")
    target.write_text(json.dumps({"drawnBy": "scripts/render_brand_marks.py", "knot": knot, "files": dict(sorted({**old["files"], **written}.items()))}, indent=2) + "\n")


if __name__ == "__main__":
    main()
