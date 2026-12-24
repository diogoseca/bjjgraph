#!/usr/bin/env python3
"""The built site stays under the number of files its host takes (gate, both deploys, v1.421.0).

    python3 scripts/check_file_count.py [--site source/public]

Cloudflare Pages takes 20,000 files a deploy on this plan and refuses the upload above it. A technique adds about eight (its pages,
their Markdown, its share picture), so the line comes nearer with the content: a warning from 19,000, red from 19,900. The count goes
to the log and to the deploy's summary.

IT STANDS AFTER THE LAST STEP THAT WRITES FILES, not beside the share pictures: the Markdown articles come later and are more than
4,000. scripts/check_build_chains.py holds it there. A pull request's build has no pictures, so the count is the deploys' alone.
Spec: tests/file_count.test.mjs.
"""
import argparse
import os
import sys
from pathlib import Path

LIMIT, WARN, RED = 20_000, 19_000, 19_900


def verdict(count):
    """"ok", "warning" or "red". Nothing counted is red: a site was not looked at."""
    return "red" if count >= RED or count == 0 else "warning" if count >= WARN else "ok"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--site", type=Path, default=Path(__file__).resolve().parent.parent / "source/public")
    site = parser.parse_args().site
    count = sum(len(files) for _, _, files in os.walk(site))
    level = verdict(count)
    line = f"{count:,} files in the built site, of the {LIMIT:,} its host takes"
    print(f"[file-count] {line}")
    if level != "ok":
        print(f"::{'error' if level == 'red' else 'warning'} title=Files::{line}")
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"{'' if level == 'ok' else '**Near the limit.** ' if count else '**Nothing was counted.** '}{line}.\n\n")
    sys.exit(level == "red")


if __name__ == "__main__":
    main()
