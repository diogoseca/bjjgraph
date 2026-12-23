#!/usr/bin/env python3
"""Draw a share picture for every place of the map: the place in the centre with what it lights, the rest of the map dimmed.

    python3 scripts/render_share_pictures.py --check                 lay out every place and measure every layout; draws nothing
    python3 scripts/render_share_pictures.py --out <dir> <place> ... draw these places, e.g. Positions/Side-Control/Bottom

THE MAP IS THE APP'S. Where the orbs stand, their shapes and colours, what a place lights and how strongly, and the drawing of
both layers all come from the app's own ingest() and draw() (scripts/render_share_pictures.mjs); `replay` paints them with
cairo. What is decided here is the light: how dark the rest is, how large a lit orb is, and the words
(scripts/_share_layout.py, one rule for every place).

THE PIXEL WORK RUNS AT THE PICTURE'S OWN SIZE. cairo paints both layers at twice the size and they are halved at once, before
the tone curve, the pool of light and the glow. Done after them, as in the first version, those cost four times as much and
were 2 of a picture's 3.3 s. Reusing one dimmed map for many places was tried first and is not worth it: painting it is 0.13 s.

Needs node, and python3 with cairo, Pillow and numpy. Its input is the emitted map (`npm run regenerate:neural`).
"""
import argparse
import io
import json
import math
import os
import subprocess
import sys
import tempfile
from multiprocessing import Pool
from pathlib import Path

import cairo
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _share_layout import H, NAME, SEAT_PX, SIGNATURE, W, Layouts, load, nearest, orb_px, verdict  # noqa: E402
from render_brand_marks import BG, ROOT, STATIC, expose, face, replay  # noqa: E402

WIRE = ROOT / STATIC / "neural/graph-data.json"
BADGE = ROOT / STATIC / "icon-96.png"                             # the committed mark, so nothing here draws a belt
SS = 2
SPLIT = 2.3                                                       # css px a map unit in the lit layer: past the app's 2.20, so a pair's two seats stand apart
BLUE, RED = (86, 142, 248), (240, 96, 100)
GROUND = (0x12, 0x12, 0x22)
DIM, DIM_GAIN, POOL, GLOW = 0.42, 2.0, 0.24, 0.7
# the lit layer leaves out what the dim one already holds (the lattice, the pools, the base links) and the app's own halo
LIGHT = dict(skip=r"rgba\((150,175,235|188,208,255|170,182,215),", halo=False)


def mix(a, b, t):
    return [round(x + (y - x) * t) for x, y in zip(a, b)]


def seat_colour(n):
    """The app's side (blue is winning, red is losing), deepened, so the two seats of a place never look alike when they are not."""
    return mix((150, 150, 176), BLUE if n["dom"] > 0 else RED, min(1.0, 0.45 + 0.75 * abs(n["dom"])) if abs(n["dom"]) > 0.02 else 0)


def move_colour(n):
    return mix((178, 184, 208), BLUE if n["dom"] > 0 else RED, min(1.0, 1.6 * abs(n["dom"])))


def shot_of(layouts, place, layout, name):
    nodes = layouts.nodes
    return dict(name=name, place=place, vw=layout["vw"], w=W, h=H, ss=SS, split=SPLIT, seatPx=SEAT_PX, seatColour=seat_colour(nodes[place]),
                moves=[dict(id=i, w=w, px=orb_px(w), colour=move_colour(nodes[i])) for i, w, _ in layouts.places[place]["lit"]])


def record(wire, out, shots=()):
    args = ["node", "--no-warnings", str(ROOT / "scripts/render_share_pictures.mjs"), str(wire), str(out)]
    if shots:
        (Path(out) / "shots.json").write_text(json.dumps(shots))
        args.append(str(Path(out) / "shots.json"))
    done = subprocess.run(args, capture_output=True, text=True)
    if done.returncode:
        raise RuntimeError(done.stderr[-2000:])


def halved(surface):
    """An opaque cairo surface as an RGB picture of half its size."""
    w, h = surface.get_width(), surface.get_height()
    return Image.fromarray(np.ndarray((h, w, 4), np.uint8, buffer=surface.get_data())[:, :, 2::-1].copy(), "RGB").reduce(SS)


def paint(folder, shot):
    """The dimmed map, the pool of light the place stands in, the lit layer over it and its glow."""
    dim, lit = (json.loads((folder / f"{shot['name']}-{layer}.json").read_text()) for layer in ("dim", "lit"))
    ground = np.array(BG, np.float32)
    a = ground + (np.asarray(expose(halved(replay(dim, raw=True)), DIM_GAIN, 0.0, 1), np.float32) - ground) * DIM
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = lit["at"][shot["place"]]
    pool = POOL * np.exp(-(np.hypot((xx - x) / 1.35, yy - y) / 300 * 1.7) ** 2)
    a = np.clip(a + (np.array(shot["seatColour"], np.float32) - a) * pool[:, :, None], 0, 255)
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, W * SS, H * SS)
    canvas = np.ndarray((H * SS, W * SS, 4), np.uint8, buffer=surface.get_data())
    canvas[:, :, :3] = a.astype(np.uint8)[:, :, ::-1].repeat(SS, 0).repeat(SS, 1); canvas[:, :, 3] = 255
    surface.mark_dirty()
    light = np.asarray(halved(replay(lit, onto=surface, raw=True, links=(lit["scale"] * 1.7, 1.55), **LIGHT)), np.float32)
    added = Image.fromarray(np.clip(light - a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))
    off = np.clip((np.hypot(xx - x, yy - y) - SEAT_PX) / 3, 0, 1)   # the glow stands round the place's orb, never on it: the orb keeps its colour
    out = 255 - (255 - light) * (1 - np.clip(np.asarray(added, np.float32) * GLOW * off[:, :, None] / 255, 0, 1))
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).convert("RGBA"), lit["at"]


def scrim(img, box, strength, pad):
    """A soft dark under words: the map goes on behind them."""
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([box[0] - pad * 0.4, box[1] - pad * 0.4, box[2] + pad * 0.4, box[3] + pad * 0.4], radius=pad, fill=int(255 * strength))
    return Image.composite(Image.new("RGBA", img.size, (*GROUND, 255)), img, mask.filter(ImageFilter.GaussianBlur(pad * 0.6)))


def write_names(img, names):
    f, halo = face(*NAME), Image.new("L", img.size, 0)
    d = ImageDraw.Draw(halo)
    for n in names:
        d.text((n["box"][0], (n["box"][1] + n["box"][3]) / 2), n["text"], font=f, fill=255, anchor="lm", stroke_width=5)
    img.paste(Image.new("RGBA", img.size, (*GROUND, 255)), (0, 0), halo.filter(ImageFilter.GaussianBlur(4)))
    marks = Image.new("RGBA", (W * 3, H * 3), (0, 0, 0, 0))
    d = ImageDraw.Draw(marks)
    for n in names:
        p, q = n["at"], nearest(n["at"], grown(n["box"]))
        far = math.dist(p, q)
        if far > n["r"] + 14:                                      # a name that stands off its orb is tied to it
            ux, uy = (q[0] - p[0]) / far, (q[1] - p[1]) / far
            d.line([3 * (p[0] + ux * (n["r"] + 1)), 3 * (p[1] + uy * (n["r"] + 1)), 3 * (q[0] - ux * 3), 3 * (q[1] - uy * 3)], fill=(236, 240, 250, 190), width=5)
        if not n["seen"]:                                          # a place past the edge: an arrow where its line leaves the picture
            a = math.atan2(p[1] - H / 2, p[0] - W / 2)
            d.polygon([(3 * (p[0] + 9 * math.cos(a + t)), 3 * (p[1] + 9 * math.sin(a + t))) for t in (0, 2.5, -2.5)], fill=(236, 240, 250, 255))
    img.alpha_composite(marks.resize(img.size, Image.LANCZOS))
    d = ImageDraw.Draw(img)
    for n in names:
        d.text((n["box"][0], (n["box"][1] + n["box"][3]) / 2), n["text"], font=f, fill=(236, 240, 250), anchor="lm")


def grown(box):
    return (box[0], box[1] - 1, box[2], box[3] + 1)


def picture(layouts, place, layout, folder, shot):
    img, at = paint(folder, shot)
    if (off := max(math.dist(at[i], p) for i, p in layout["at"].items())) >= 0.5:
        raise RuntimeError(f"{place}: the app drew an orb {off:.1f} px from where the layout put it")
    img = scrim(scrim(img, layout["title"], 0.78, 70), layout["signature"], 0.6, 50)
    d, (x, y) = ImageDraw.Draw(img), layout["title"][:2]
    ink = {"title": (246, 248, 253), "seat": tuple(int(c + (255 - c) * 0.22) for c in shot["seatColour"]), "kind": (182, 190, 216)}
    for text, px, weight, what in layouts.words(place)[0]:
        y += 12 if what == "kind" else 0
        d.text((x, y), text, font=face(px, weight), fill=ink[what])
        y += int(px * 1.08)
    x, y = layout["signature"][:2]
    img.alpha_composite(Image.open(BADGE).convert("RGBA").resize((84, 84), Image.LANCZOS), (round(x), round(y)))
    name = face(30, 800)
    d.text((x + 98, y + 24), SIGNATURE[0], font=name, fill=(244, 246, 252))
    d.text((x + 98 + d.textlength(SIGNATURE[0], font=name), y + 24), SIGNATURE[1], font=face(30, 500), fill=(150, 158, 190))
    write_names(img, layout["names"])
    return img.convert("RGB")


def jpeg(img):
    out = io.BytesIO()
    img.save(out, "JPEG", quality=88, optimize=True)
    return out.getvalue()


# ── every place, on every core ──────────────────────────────────────────────────────────
LAYOUTS = None


def begin(scene):
    global LAYOUTS
    LAYOUTS = Layouts(load(scene), lambda text, px, weight: face(px, weight).getlength(text))


def measured(place):
    c = LAYOUTS.choose(place)
    return place, (len(c["names"]) if c else 0, LAYOUTS.faults(place, c))


def check(wire, folder):
    record(wire, folder)
    places = list(load(folder / "scene.json")["places"])
    with Pool(os.cpu_count(), begin, (folder / "scene.json",)) as pool:
        return verdict(load(wire), dict(pool.imap_unordered(measured, places, chunksize=8)))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--wire", type=Path, default=WIRE, help="the emitted map")
    parser.add_argument("--check", action="store_true", help="lay out every place, measure each layout, draw nothing")
    parser.add_argument("--out", type=Path)
    parser.add_argument("places", nargs="*")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        if args.check:
            problems, summary = check(args.wire, folder)
            print(f"[share-pictures] {summary}")
            for p in problems[:20]:
                print(f"  {p}", file=sys.stderr)
            if problems:
                sys.exit(f"[share-pictures] FAIL: {len(problems)} problem(s)")
            return
        if not args.places or not args.out:
            parser.error("give --check, or --out and the places to draw")
        record(args.wire, folder)
        begin(folder / "scene.json")
        chosen = [(p, LAYOUTS.choose(p)) for p in args.places]
        shots = [shot_of(LAYOUTS, p, c, f"p{k}") for k, (p, c) in enumerate(chosen)]
        record(args.wire, folder, shots)
        for (place, layout), shot in zip(chosen, shots):
            data = jpeg(picture(LAYOUTS, place, layout, folder, shot))
            path = args.out / f"{place}.jpg"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            print(f"{path}  {len(data) // 1024} KB  {[n['text'] + ('' if n['seen'] else ' (edge)') for n in layout['names']]}")


if __name__ == "__main__":
    main()
