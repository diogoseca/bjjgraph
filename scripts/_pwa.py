"""Shared PWA inputs; no Android keys or account credentials belong in this tree.

The template's example package and all-zero certificate intentionally verify NO app.
Set BOTH public build variables TWA_PACKAGE_ID and TWA_SHA256_CERT_FINGERPRINTS
(comma-separated SHA-256 certificates, or one per line) after owner confirmation.
Use the Play APP SIGNING certificate(s), not just the upload certificate; a sideloaded
build may need its own certificate. Multiple certificates support those cases and
key rotation. The manifest id '/' identifies the web install, not the Android app.

Both deploy workflows pass the same variables to emitter + checker. --release rejects
placeholders; it is a local artifact check, not proof of HTTPS/DAL/device verification.
"""
from __future__ import annotations

import json
import os
import re
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INPUT = ROOT / "pwa"
DEFAULT_OUTPUT = ROOT / "source" / "public"
PLACEHOLDER_PACKAGE = "org.example.bjjgraph"
PLACEHOLDER_CERT = ":".join(["00"] * 32)
FINGERPRINT = re.compile(r"(?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}")
PACKAGE = re.compile(r"[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)+")


def manifest() -> dict:
    return json.loads((INPUT / "manifest.json").read_text())


def asset_links(release: bool = False) -> list:
    links = json.loads((INPUT / "assetlinks.template.json").read_text())
    package = os.environ.get("TWA_PACKAGE_ID", "").strip()
    certificates = os.environ.get("TWA_SHA256_CERT_FINGERPRINTS", "").strip()
    if bool(package) != bool(certificates):
        raise ValueError("Set BOTH TWA_PACKAGE_ID and TWA_SHA256_CERT_FINGERPRINTS, or neither")
    if package:
        if not PACKAGE.fullmatch(package) or len(package) > 255:
            raise ValueError("TWA_PACKAGE_ID must be a valid Android application ID")
        fingerprints = [s.strip().upper() for s in re.split(r"[,\n]", certificates)]
        if not fingerprints or any(not FINGERPRINT.fullmatch(s) for s in fingerprints):
            raise ValueError("TWA_SHA256_CERT_FINGERPRINTS must contain colon-separated 32-byte SHA-256 values")
        if PLACEHOLDER_CERT in fingerprints or package == PLACEHOLDER_PACKAGE:
            raise ValueError("Configured Android identity must not contain the example package or zero certificate")
        links[0]["target"]["package_name"] = package
        links[0]["target"]["sha256_cert_fingerprints"] = list(dict.fromkeys(fingerprints))
    elif release:
        raise ValueError("Release requires owner-confirmed TWA_PACKAGE_ID and TWA_SHA256_CERT_FINGERPRINTS; placeholders cannot verify a TWA")
    return links


def png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    if len(data) < 33 or data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        raise ValueError(f"Not a PNG: {path}")
    return struct.unpack(">II", data[16:24])


# Served from the site ROOT, where a browser asks for them by name whatever a page's head says. Quartz copies its static
# tree under /static/ only, so regenerate_pwa.py puts these there after the engine, from pwa/icons/.
ROOT_ICONS = {"favicon.ico": [(16, 16), (32, 32), (48, 48)], "apple-touch-icon.png": [(180, 180)]}


def picture_sizes(path: Path) -> list[tuple[int, int]]:
    """Every pixel size a PNG, JPEG or ICO holds, read from its own bytes (an ICO's from its PNG entries, not its directory)."""
    data = path.read_bytes()
    if data[:4] == b"\0\0\1\0":
        sizes = []
        for i in range(struct.unpack("<H", data[4:6])[0]):
            length, at = struct.unpack("<II", data[6 + 16 * i + 8:6 + 16 * i + 16])
            entry = data[at:at + length]
            if entry[:8] != b"\x89PNG\r\n\x1a\n":
                raise ValueError(f"An entry that is not a PNG: {path}")
            sizes.append(struct.unpack(">II", entry[16:24]))
        return sorted(sizes)
    if data[:2] == b"\xff\xd8":
        at = 2
        while at + 9 < len(data) and data[at] == 0xFF:
            marker, length = data[at + 1], struct.unpack(">H", data[at + 2:at + 4])[0]
            if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                h, w = struct.unpack(">HH", data[at + 5:at + 9])
                return [(w, h)]
            at += 2 + length
        raise ValueError(f"No frame size in the JPEG: {path}")
    return [png_size(path)]


def icon_path(icon: dict) -> Path:
    # All install icons are same-origin assets, outside Quartz's input static tree:
    # only the final copies are emitted, after the engine clears its output.
    src = icon["src"]
    if not re.fullmatch(r"/static/pwa/[a-z0-9-]+\.png", src):
        raise ValueError(f"PWA icon must be a local /static/pwa/*.png path: {src}")
    return Path(src.lstrip("/"))
