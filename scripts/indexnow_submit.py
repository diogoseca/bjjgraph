#!/usr/bin/env python3
"""indexnow_submit.py: tell search engines which pages a production deploy changed (v1.393.2, INDEXNOW1).

WHY THIS REPLACED THE ACTION. Until v1.393.2 deploy.yaml's `indexnow` job ran bojieyang/indexnow-action (pinned v3).
Every production deploy read, back to run 37591783268, ended "SUBMIT FAILED. Response: Forbidden" and the job was green:
  1. The key file is committed at source/quartz/static/<key>.txt, so the site served it only at /static/<key>.txt. The
     action named no keyLocation, and the protocol then looks at the host root, which answered the site's 404 page.
     Naming /static/ is no fix: a key file vouches only for URLs under its own folder (scripts/_indexnow.py).
     regenerate_agent_discovery.py now publishes the key at the root, and this names and checks that copy.
  2. The action's failure-strategy defaults to `ignore`: a refusal was a notice and the job stayed green.
  3. It picks URLs by the sitemap's lastmod inside `since` (1 day), capped at `limit` (100). Production is promoted
     weekly from a dev commit cut days earlier, and since SITEMAP1 (v1.393.1) a page's lastmod is its own last commit,
     so no date window tracks a promotion. Measured with the build's own date walk: the 7 Dec deploy changed 690 pages,
     0 of them inside 1 day, 464 inside 7, all 690 inside 8; the 14 Dec candidate (6644f4317 over c92a80bc6) changes
     475, of which 8 days holds 10 (beside 3 unchanged pages) and 14 days holds all 475 beside 431 unchanged ones.
     So this submits the DEPLOYED DIFF instead: every content page whose .md changed since the last good deploy.

WHAT A RUN CHECKS, IN ORDER. Each check prints a line; a failure prints `FAIL <CHECK> …` and exits 1.
  KEY      exactly one key file in source/quartz/static (scripts/_indexnow.py). The key is public by design (anyone
           can GET it), but nothing here prints it: its URL prints as <site>/<key>.txt.
  KEY_URL  GET <site>/<key>.txt answers 200 and its body is the key. That is the keyLocation the submission names, so
           this is the check that cannot rot: it runs on every submission, against the deployed site. It retries for
           about a minute, for a deployment that is still propagating. `--check-key-only` stops here (the preview).
  BASE     `--base auto`: the head commit of the newest SUCCESSFUL run of deploy.yaml on main other than this one
           (GitHub's API; needs `actions: read`). A run whose submission failed is not successful, so the next deploy
           submits its pages again. A red Lighthouse or console tripwire also makes a run unsuccessful; the next
           submission is then a superset, which is harmless. The base must be an ancestor of HEAD.
  SITEMAP  GET <site>/sitemap.xml: at least one <loc>, every one on the site's own origin.
  JOIN     every content .md at HEAD maps to a sitemap URL through Quartz's page path (scripts/_slug.py), or carries
           `noindex: true`. Anything else fails: a slug rule drifted, or the live site is not this commit. Prints
           the count (4,547 of 4,549 on 8 Dec; the other 2 are Game Over and Tree, both noindex).
  DIFF     `git diff --name-status --no-renames BASE HEAD -- content/`: added and modified .md files, as their sitemap
           URLs. Deleted pages are counted, not submitted (their URLs are no longer in the sitemap). Zero changed
           pages is a pass that says so.
  SUBMIT   POST {host, key, keyLocation, urlList} to the endpoint in batches of at most 10,000 URLs (the protocol's
           limit per request). 200 and 202 pass; any other status fails the job. The job runs after the site is
           live, so a failure blocks nothing and rolls nothing back; it turns the run red, and the next deploy's
           base reaches back past it. `--dry-run` prints what it would submit and posts nothing.

Usage (deploy.yaml):            python3 scripts/indexnow_submit.py --site https://bjjgraph.org --base auto
       (deploy-dev.yaml):       python3 scripts/indexnow_submit.py --check-key-only --site <deployment url>
       (by hand, nothing sent): python3 scripts/indexnow_submit.py --site https://bjjgraph.org --base <sha> --dry-run
Pinned by tests/indexnow_submit.test.mjs; its header lists the mutants.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _indexnow import key_file  # noqa: E402
from _slug import quartz_page_path  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
BATCH = 10_000  # the protocol's per-request limit
USER_AGENT = "bjjgraph-indexnow"
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
NOINDEX = re.compile(r"^noindex:\s*true\s*$", re.M)


class Fail(Exception):
    def __init__(self, check: str, message: str):
        super().__init__(f"FAIL {check} {message}")


def http(url: str, *, data: bytes | None = None, headers: dict | None = None, timeout: float = 30):
    """(status, body bytes, content type). An HTTP error status is a result, not an exception."""
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, res.read(), res.headers.get("Content-Type", "")
    except urllib.error.HTTPError as err:
        return err.code, err.read(), err.headers.get("Content-Type", "")


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def check_key(site: str, key: str, tries: int, wait: float) -> str:
    url = f"{site}/{key}.txt"
    shown = f"{site}/<key>.txt"
    tries = max(1, tries)
    for attempt in range(1, tries + 1):
        status, body, ctype = http(url)
        if status == 200 and body.decode("utf-8", "replace").strip() == key:
            print(f"KEY_URL {shown} answers 200 with the key (attempt {attempt} of {tries})")
            return url
        why = (f"HTTP {status} ({ctype or 'no content type'}), "
               f"{'the body is the key' if body.decode('utf-8', 'replace').strip() == key else f'the body is not the key ({len(body)} B)'}")
        if attempt < tries:
            print(f"KEY_URL {shown}: {why}; retrying in {wait:g}s")
            time.sleep(wait)
    raise Fail("KEY_URL", f"{shown}: {why}. The submission names this location, so every engine would refuse it.")


def auto_base(head: str, workflow: str) -> str:
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    repo = os.environ.get("GITHUB_REPOSITORY")
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not repo:
        raise Fail("BASE", "--base auto needs GITHUB_REPOSITORY (it runs in Actions); pass --base <sha> by hand")
    url = f"{api}/repos/{repo}/actions/workflows/{workflow}/runs?branch=main&status=success&per_page=5"
    status, body, _ = http(url, headers={"Accept": "application/vnd.github+json",
                                         **({"Authorization": f"Bearer {token}"} if token else {})})
    if status != 200:
        raise Fail("BASE", f"the runs API answered HTTP {status} for {workflow}")
    current = os.environ.get("GITHUB_RUN_ID", "")
    runs = [r for r in json.loads(body).get("workflow_runs", []) if str(r.get("id")) != current]
    if not runs:
        raise Fail("BASE", f"no earlier successful {workflow} run on main, so there is no deployed commit to diff from")
    run = runs[0]
    print(f"BASE the last successful {workflow} run on main: run {run['id']} at {run['head_sha'][:12]} "
          f"({run.get('updated_at', '?')})")
    return run["head_sha"]


def check_base(base: str, head: str) -> None:
    try:
        git("cat-file", "-e", f"{base}^{{commit}}")
    except subprocess.CalledProcessError:
        raise Fail("BASE", f"{base[:12]} is not a commit in this checkout (fetch-depth 0?)")
    if subprocess.run(["git", "merge-base", "--is-ancestor", base, head], cwd=ROOT).returncode != 0:
        raise Fail("BASE", f"{base[:12]} is not an ancestor of {head[:12]}: main was rewritten, pass --base by hand")


def sitemap_urls(site: str) -> dict[str, str]:
    """Decoded page path ("Positions/Mount", "" for the home page) -> the <loc> exactly as the sitemap prints it."""
    status, body, _ = http(f"{site}/sitemap.xml")
    if status != 200:
        raise Fail("SITEMAP", f"{site}/sitemap.xml answered HTTP {status}")
    origin = urlsplit(site)
    urls = {}
    for loc in ET.fromstring(body).iter(f"{SITEMAP_NS}loc"):
        parts = urlsplit((loc.text or "").strip())
        if (parts.scheme, parts.netloc) != (origin.scheme, origin.netloc):
            raise Fail("SITEMAP", f"a <loc> is not on {origin.scheme}://{origin.netloc}: {loc.text!r}")
        urls[unquote(parts.path).strip("/")] = loc.text.strip()
    if not urls:
        raise Fail("SITEMAP", f"{site}/sitemap.xml lists no <loc>")
    print(f"SITEMAP {len(urls)} URLs")
    return urls


def page_path(md: str) -> str:
    """content/<rel>.md -> the path Quartz builds the page at, as a decoded sitemap path."""
    path = quartz_page_path(md[len("content/"):-len(".md")])
    if path == "index":
        return ""
    return path[: -len("/index")] if path.endswith("/index") else path


def join(head: str, urls: dict[str, str]) -> None:
    mds = [p for p in git("ls-tree", "-r", "--name-only", head, "--", "content/").splitlines() if p.endswith(".md")]
    unmapped = [p for p in mds if page_path(p) not in urls]
    stray = [p for p in unmapped if not NOINDEX.search(git("show", f"{head}:{p}"))]
    if not mds or stray:
        raise Fail("JOIN", f"{len(stray)} of {len(mds)} content pages are neither in the sitemap nor noindex "
                           f"(a slug rule drifted, or the site is not {head[:12]}): {stray[:10]}")
    print(f"JOIN {len(mds) - len(unmapped)} of {len(mds)} content pages are in the sitemap; "
          f"the other {len(unmapped)} are noindex")


def changed(base: str, head: str, urls: dict[str, str]) -> list[str]:
    out = git("diff", "--name-status", "--no-renames", "-z", base, head, "--", "content/").split("\0")
    pages, deleted, unlisted = [], 0, 0
    for status, path in zip(out[0::2], out[1::2]):
        if not path.endswith(".md"):
            continue
        if status == "D":
            deleted += 1
        elif page_path(path) in urls:
            pages.append(urls[page_path(path)])
        else:
            unlisted += 1  # a noindex page: JOIN has already proved every other page is listed
    print(f"DIFF {base[:12]}..{head[:12]}: {len(pages)} changed pages to submit; {deleted} deleted and "
          f"{unlisted} noindex not submitted")
    return sorted(set(pages))


def submit(endpoint: str, site: str, key: str, key_url: str, pages: list[str], batch: int = BATCH) -> None:
    host = urlsplit(site).netloc
    for start in range(0, len(pages), batch):
        chunk = pages[start:start + batch]
        body = json.dumps({"host": host, "key": key, "keyLocation": key_url, "urlList": chunk}).encode()
        status, answer, _ = http(endpoint, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
        if status not in (200, 202):
            said = answer.decode("utf-8", "replace").replace(key, "<key>")[:300]
            raise Fail("SUBMIT", f"{endpoint} answered HTTP {status} to {len(chunk)} URLs: {said!r}")
        print(f"SUBMIT {endpoint} answered HTTP {status} to {len(chunk)} URLs "
              f"({'accepted' if status == 200 else 'received, key validation pending'})")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--site", required=True, help="the deployed origin, e.g. https://bjjgraph.org")
    ap.add_argument("--base", help="commit the deployed site last changed from, or `auto` (the last successful run)")
    ap.add_argument("--head", default="HEAD")
    ap.add_argument("--workflow", default="deploy.yaml")
    ap.add_argument("--endpoint", default="https://www.bing.com/indexnow")
    ap.add_argument("--static-dir", type=Path, default=ROOT / "source/quartz/static")
    ap.add_argument("--check-key-only", action="store_true", help="KEY and KEY_URL only (the preview never submits)")
    ap.add_argument("--dry-run", action="store_true", help="every check, and print the URLs; post nothing")
    ap.add_argument("--batch", type=int, default=BATCH, help=f"URLs per request, at most the protocol's {BATCH}")
    ap.add_argument("--tries", type=int, default=7)
    ap.add_argument("--wait", type=float, default=10)
    a = ap.parse_args(argv)
    if not 1 <= a.batch <= BATCH:
        ap.error(f"--batch must be between 1 and {BATCH}")
    site = a.site.rstrip("/")
    try:
        try:
            key = key_file(a.static_dir).stem
        except ValueError as err:
            raise Fail("KEY", str(err))
        print(f"KEY one key file in {a.static_dir.name}/ ({len(key)} characters)")
        key_url = check_key(site, key, a.tries, a.wait)
        if a.check_key_only:
            print("PASS the IndexNow key answers at the root of this deployment")
            return 0
        if not a.base:
            raise Fail("BASE", "--base <sha> or --base auto is required to submit")
        head = git("rev-parse", a.head).strip()
        base = auto_base(head, a.workflow) if a.base == "auto" else git("rev-parse", a.base).strip()
        check_base(base, head)
        urls = sitemap_urls(site)
        join(head, urls)
        pages = changed(base, head, urls)
        for url in pages:
            print(f"  {url}")
        if not pages:
            print("PASS nothing changed since the last good deploy: nothing to submit")
            return 0
        if a.dry_run:
            print(f"PASS dry run: {len(pages)} URLs would be submitted to {a.endpoint}; nothing was sent")
            return 0
        submit(a.endpoint, site, key, key_url, pages, a.batch)
        print(f"PASS {len(pages)} changed pages submitted to {a.endpoint}")
        return 0
    except Fail as err:
        sys.stdout.flush()
        print(err, file=sys.stderr)
        return 1
    except subprocess.CalledProcessError as err:
        sys.stdout.flush()
        print(f"FAIL GIT git {' '.join(err.cmd[1:3])}: {(err.stderr or '').strip()[:300]}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
