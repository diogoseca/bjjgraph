#!/usr/bin/env python3
"""Check emitted PWA assets, the site's icons and share pictures, rendered head links and deploy-root headers.

Run after the full build (both explicit deploy chains do too). --output is portable
across site engines. --release additionally refuses the unsigned example identity.
Pictures (v1.419.0): every icon, logo and share picture a checked page names must be in the build at
the pixel size the page declares, and each category folder's pages must carry their category's own.
This does not claim offline support, browser install eligibility or live DAL success.
"""
from __future__ import annotations

import argparse
from html.parser import HTMLParser
import json
import sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from _pwa import DEFAULT_OUTPUT, INPUT, ROOT, ROOT_ICONS, asset_links, icon_path, manifest, picture_sizes, png_size
from check_headers_cache import matches, parse

# Root, deep content and the shared 404 use different Head path resolution branches.
PAGES = {"index.html": "/", "Positions/Mount/Top.html": "/Positions/Mount/Top", "404.html": "/missing/deep/path"}
SITE = "https://bjjgraph.org"
SITE_PICTURE = "/static/og-image.png"
# The categories are read from content/, never listed here: a new folder with no picture of its own must go red.
CATEGORIES = sorted(d.name for d in (ROOT / "content").iterdir() if d.is_dir() and any(d.rglob("*.md")))


class Head(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.inside = False
        self.tags: list[tuple[str, dict]] = []
        self.blocks: list[dict] = []
        self.block = None

    def handle_starttag(self, tag, attrs):
        if tag == "head":
            self.inside = True
        if self.inside:
            self.tags.append((tag, dict(attrs)))
            self.block = "" if tag == "script" and dict(attrs).get("type") == "application/ld+json" else None

    def handle_data(self, data):
        if self.block is not None:
            self.block += data

    def handle_endtag(self, tag):
        if tag == "script" and self.block:
            self.blocks.append(json.loads(self.block))
        self.block = None
        if tag == "head":
            self.inside = False


def built(output: Path, page: str, url: str, sizes: str) -> str:
    """The path of a picture a page names, once it is in the build at the size the page gives it."""
    parts = urlsplit(url)
    if (parts.netloc and f"{parts.scheme}://{parts.netloc}" != SITE) or not parts.path.startswith("/"):
        raise ValueError(f"{page}: a picture's address must be root-absolute on {SITE}: {url}")
    file = output / parts.path.lstrip("/")
    if not file.is_file():
        raise ValueError(f"{page}: names a picture the build does not hold: {url}")
    if (found := " ".join(f"{w}x{h}" for w, h in picture_sizes(file))) != sizes:
        raise ValueError(f"{page}: {url} holds {found}, the page says {sizes}")
    return parts.path


def check_pictures(output: Path) -> int:
    """Every icon, logo and share picture the checked pages name. Returns how many addresses it opened."""
    seen = set()
    pages = {"index.html": SITE_PICTURE, "404.html": SITE_PICTURE}
    for category in CATEGORIES:
        folder = output / category
        deep = next((p for p in sorted(folder.rglob("*.html")) if p.name != "index.html"), None)
        if deep is None:
            raise ValueError(f"{category}: no page to check in the build")
        # <category>.html is the page /<category> answers with; its slug, and the folder page's, is "<category>"
        for page in (folder / "index.html", deep, output / f"{category}.html"):
            pages[page.relative_to(output).as_posix()] = f"/static/og/{category.lower()}.jpg"
    for page, picture in pages.items():
        head = Head()
        head.feed((output / page).read_text())
        icons = [a for tag, a in head.tags if tag == "link" and a.get("rel") in ("icon", "apple-touch-icon")]
        named = {built(output, page, a.get("href", ""), a.get("sizes", "")) for a in icons}
        if missing := {f"/{name}" for name in ROOT_ICONS} - named:
            raise ValueError(f"{page}: does not link {sorted(missing)}")
        meta = {a.get("property") or a.get("name"): a.get("content", "") for tag, a in head.tags if tag == "meta"}
        size = f"{meta.get('og:image:width')}x{meta.get('og:image:height')}"
        named |= {built(output, page, meta.get(name, ""), size) for name in ("og:image", "twitter:image")}
        if meta["og:image"] != SITE + picture or meta["twitter:image"] != meta["og:image"]:
            raise ValueError(f"{page}: must carry {picture}, carries {meta['og:image']} and {meta['twitter:image']}")
        logos = [b["logo"] for b in head.blocks if b.get("@type") == "Organization" and "logo" in b]
        if len(logos) != 1:
            raise ValueError(f"{page}: {len(logos)} Organization logos, expected 1")
        named.add(built(output, page, logos[0], "512x512"))
        for block in head.blocks:
            if block.get("@type") in ("WebPage", "Article", "CollectionPage") and block.get("image") != meta["og:image"]:
                raise ValueError(f"{page}: its {block['@type']} block carries {block.get('image')}, not {picture}")
        seen |= named
    return len(seen)


def check(output: Path, release: bool = False) -> None:
    app = json.loads((output / "manifest.webmanifest").read_text())
    if app != manifest():
        raise ValueError("Emitted manifest differs from pwa/manifest.json")
    for key, value in {"id": "/", "start_url": "/", "scope": "/", "display": "standalone"}.items():
        if app.get(key) != value:
            raise ValueError(f"Manifest {key} must be {value!r}")
    if not app.get("name") or not app.get("short_name"):
        raise ValueError("Manifest needs name and short_name")
    helmet = (ROOT / "neural/src/helmet.html").read_text()
    if app["theme_color"] != app["background_color"] or f'background:{app["background_color"]}' not in helmet:
        raise ValueError("Manifest theme/background must match the Neural app background")
    if not {("192x192", "any"), ("512x512", "any"), ("512x512", "maskable")} <= {
        (i["sizes"], i.get("purpose", "any")) for i in app["icons"]
    }:
        raise ValueError("Manifest needs 192/512 any icons and a separate 512 maskable icon")
    for icon in app["icons"]:
        relative = icon_path(icon)
        path = output / relative
        w, h = png_size(path)
        if f"{w}x{h}" != icon["sizes"] or icon["type"] != "image/png":
            raise ValueError(f"Wrong icon dimensions/type: {relative}")
        if path.read_bytes() != (INPUT / "icons" / relative.name).read_bytes():
            raise ValueError(f"Stale or altered install icon: {relative}")
    if json.loads((output / ".well-known/assetlinks.json").read_text()) != asset_links(release):
        raise ValueError("Emitted DAL does not match the configured Android identity")
    for relative, route in PAGES.items():
        head = Head()
        head.feed((output / relative).read_text())
        for rel, expected in [("manifest", "/manifest.webmanifest"), ("apple-touch-icon", "/apple-touch-icon.png")]:
            urls = [a.get("href", "") for tag, a in head.tags if tag == "link" and a.get("rel") == rel]
            if len(urls) != 1 or urlsplit(urljoin("https://bjjgraph.org" + route, urls[0])).path != expected:
                raise ValueError(f"{relative}: missing/incorrect {rel} link: {urls}")
            if urlsplit(urljoin("https://bjjgraph.org" + route, urls[0])).netloc != "bjjgraph.org":
                raise ValueError(f"{relative}: cross-origin {rel} link")
        themes = [a.get("content") for tag, a in head.tags if tag == "meta" and a.get("name") == "theme-color"]
        if themes != [app["theme_color"]]:
            raise ValueError(f"{relative}: missing/incorrect theme-color: {themes}")
    for name in ROOT_ICONS:
        if (output / name).read_bytes() != (INPUT / "icons" / name).read_bytes():
            raise ValueError(f"Stale or altered root icon: {name}")
    pictures = check_pictures(output)
    blocks = parse(output / "_headers")
    for route, mime in [("/manifest.webmanifest", "application/manifest+json"), ("/.well-known/assetlinks.json", "application/json")]:
        headers: dict[str, list[str]] = {}
        for pattern, lines in blocks:
            if matches(pattern, route):
                for line in lines:
                    name, value = line.split(":", 1)
                    headers.setdefault(name.lower(), []).append(value.strip())
        if headers.get("content-type") != [mime + "; charset=utf-8"]:
            raise ValueError(f"{route}: missing or overlapping Content-Type")
        if headers.get("cache-control") != ["public, max-age=0, must-revalidate"]:
            raise ValueError(f"{route}: missing or overlapping revalidation Cache-Control")
    print(f"[pwa] OK: manifest, configured DAL, {len(app['icons'])} icons, {len(PAGES)} rendered heads, "
          f"{pictures} pictures on pages of {len(CATEGORIES)} categories, 2 header routes")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--release", action="store_true", help="refuse placeholder Android identity")
    args = parser.parse_args()
    try:
        check(args.output, args.release)
    except (ValueError, OSError, KeyError, TypeError) as error:
        print(f"[pwa] ERROR: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
