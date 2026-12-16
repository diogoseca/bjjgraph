"""The IndexNow key file: the ONE rule for which committed file it is (v1.393.2, INDEXNOW1).

Two consumers, so the rule lives here once:
- regenerate_agent_discovery.py copies the key file to the site ROOT of the build;
- indexnow_submit.py names that root copy as the submission's keyLocation and checks it answers.

The protocol (https://www.indexnow.org/documentation): a key is 8 to 128 characters of a-z, A-Z, 0-9 and "-", and the
key file is a UTF-8 text file whose body is the key. "The location of a key file determines the set of URLs that can be
included with this key": a key file at /static/<key>.txt vouches only for URLs under /static/. Quartz serves
source/quartz/static/ under /static/, which is why every production submission from deploy.yaml was refused with 403
until the root copy existed. Quartz still serves the same file under /static/ too: harmless, it vouches for nothing.

THE KEY WAS ROTATED ONCE (v1.403.2, KEYROT), and the reason is why rotating is not a general fix. The first key file
was committed in Dec 2025 under /static/ only, and for every production deploy after that (proven back to 7 Oct 2026,
run 37591783268) the old action pinged Bing with it while its root location answered the site's 404 page. When
v1.393.2 put it at the root, Bing still refused it: the first production run, 49645870631 (15 Dec 2026), passed
KEY_URL on its first try (200, text/plain, the exact 32 bytes, no redirect, no challenge, for every user agent tried)
and all three of its attempts got 403 `UserForbiddedToAccessSite` ("Please verify the site using the key") for 481
URLs. That is Bing holding a failed verification against the KEY. Two public sites with the same history and the same
body were accepted with a new key, so v1.403.2 replaced the file: a new random 32-hex key, the old file gone from the
root and from /static/, nothing else changed (every consumer finds the key through key_file(), and no other tracked
file names it).
READING THE SAME 403 AGAIN: if a key that has answered at the root since its first ping is refused like this, do not
rotate again. Check the site's verification in Bing Webmaster Tools, and Cloudflare's Security Events for Bing's own
fetches of this path; both are the owner's dashboards.

The key is public by design (anyone can GET it), but no log line, commit message, PR body or archive entry in this repo
prints it: write it as <key>.
"""
from __future__ import annotations

import re
from pathlib import Path

KEY_NAME = re.compile(r"[A-Za-z0-9-]{8,128}")


def key_file(static_dir: Path) -> Path:
    """The one committed key file in static_dir: a <key>.txt whose body is <key>. Raises ValueError otherwise."""
    found = []
    for path in sorted(Path(static_dir).glob("*.txt")):
        if KEY_NAME.fullmatch(path.stem) and path.read_text(encoding="utf-8").strip() == path.stem:
            found.append(path)
    if len(found) != 1:
        raise ValueError(f"IndexNow: expected exactly one key file (<key>.txt whose body is the key) in {static_dir}, "
                         f"found {len(found)}")
    return found[0]
