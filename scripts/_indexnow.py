"""The IndexNow key file: the ONE rule for which committed file it is (v1.393.2, INDEXNOW1).

Two consumers, so the rule lives here once:
- regenerate_agent_discovery.py copies the key file to the site ROOT of the build;
- indexnow_submit.py names that root copy as the submission's keyLocation and checks it answers.

The protocol (https://www.indexnow.org/documentation): a key is 8 to 128 characters of a-z, A-Z, 0-9 and "-", and the
key file is a UTF-8 text file whose body is the key. "The location of a key file determines the set of URLs that can be
included with this key": a key file at /static/<key>.txt vouches only for URLs under /static/. Quartz serves
source/quartz/static/ under /static/, which is why every production submission from deploy.yaml was refused with 403
until the root copy existed. The /static/ copy stays (it is harmless and some crawler may have cached it).

The key is public by design (anyone can GET it), but no log line in this repo prints it: callers print the file's
location as <key>.txt.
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
