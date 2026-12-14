"""The owner-only /dev hub, left out of the site's own gates, COUNTED. One implementation for the two gates that walk
the whole emit: scripts/check_build_fingerprint.py (the build census) and scripts/check_payload_budget.py (the payload
budget). SCREENS1, v1.399.4, the orchestrator's Q2 b and payload ask.

WHY: /dev/ is built from forward/ by `npm run build:forward` and is the owner's alone: no page links it, robots
disallows it, every page of it is noindex, and it carries the "Every screen" gallery's committed pictures (~500). A
refresh adds and removes pictures, and neither the census (which needs a guarded capture to re-seed) nor a payload
ceiling may move for a page no visitor is ever sent to. The hub has its own gates: validate:dev-hub
(scripts/check_dev_hub_private.py), validate:forward, and the forward-components journeys.

WHY COUNTED: an exclusion is a place where "never looked" can read as "found nothing" (CLAUDE.md 6.6, a check that
never ran). Every gate that uses it prints how many files it left out, and fails on ZERO while forward/ (the hub's
source) exists: a build that stopped emitting the hub, or a walk that stopped seeing it, is red, not invisible.
Only this one top-level directory, by exact prefix ("devtools/", "static/dev/" and "dev.html" are counted as usual).
Stdlib only.
"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HUB_DIR = "dev/"
HUB_SOURCE = ROOT / "forward"


def exclude_hub(files: dict) -> tuple[dict, int]:
    """`files` keyed by emit-relative POSIX path: the same mapping minus the hub, and how many entries that left out."""
    kept = {rel: rec for rel, rec in files.items() if not rel.startswith(HUB_DIR)}
    return kept, len(files) - len(kept)


def hub_problems(left_out: int, source: Path | None = None) -> list[str]:
    """Tier 0 for any gate using exclude_hub: zero left out while the hub's source exists is a failure."""
    source = HUB_SOURCE if source is None else source   # read at call time, so a fixture can point it
    if left_out == 0 and source.is_dir():
        return [f"TIER 0: 0 files left out under {HUB_DIR} while {source.name}/ exists. "
                f"The owner-only hub is left out by counting it; this build did not emit the hub "
                f"(npm run build:forward), or the walk stopped seeing it."]
    return []
