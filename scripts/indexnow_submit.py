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
           about a minute, for a deployment that is still propagating. A redirect is a failure, never followed: an
           engine may not follow it, and a key file under /static/ vouches for nothing outside /static/.
           `--check-key-only` stops here: it is all the preview ever runs.
  BASE     `--base auto`: the head commit of the newest SUCCESSFUL run of deploy.yaml on main other than this one
           (GitHub's API; needs `actions: read`). A run whose submission failed is not successful, so the next deploy
           submits its pages again. A red Lighthouse or console tripwire also makes a run unsuccessful; the next
           submission is then a superset, which is harmless. The base must be an ancestor of HEAD.
           The request filters `branch=main&status=success`; tests/indexnow_submit.test.mjs's fake API honours both.
  SITEMAP  GET <site>/sitemap.xml: at least one <loc>, every one on the site's own origin.
  JOIN     every content .md at HEAD maps to a sitemap URL through Quartz's page path (scripts/_slug.py), or is
           noindex by the site's own rule (is_noindex). A page that does neither is UNJOINABLE: up to MAX_UNJOINED of
           them are each reported with a warning annotation and not submitted, so one odd page (a draft, an ignored
           file name) never blocks the week's ping; more than that fails, because a slug rule drifted or the live
           site is not this commit. Zero content pages fails too (a join over nothing proves nothing). Prints the
           counts (4,547 of 4,549 on 8 Dec; the other 2 are Game Over and Tree, both noindex).
  DIFF     `git diff --name-status --no-renames BASE HEAD -- content/`: added and modified .md files, as their sitemap
           URLs. Deleted pages are counted, not submitted (their URLs are no longer in the sitemap). Zero changed
           pages is a pass that says so. Deleted and renamed-away pages are not submitted: accepted in review, and
           written down in docs/Changelog-Archive.md (v1.393.2).
  SUBMIT   POST {host, key, keyLocation, urlList} to the endpoint in batches of at most 10,000 URLs (the protocol's
           limit per request). 200 and 202 pass; any other status fails the job, a redirect included (never
           followed: urllib would replay a POST as a body-less GET). The job runs after the site is live, so a
           failure blocks nothing and rolls nothing back; it turns the run red, and the next deploy's base reaches
           back past it. `--dry-run` prints what it would submit and posts nothing.
           A 403 `UserForbiddedToAccessSite` after KEY_URL passed means the engine refuses this key for the site,
           not that the file is wrong: v1.403.2 (KEYROT) rotated the key once for exactly that, and
           scripts/_indexnow.py says what to check before rotating again. The job stays red on it, deliberately:
           a green run would move the next deploy's base past the refused pages, and they would never be sent.

RETRIES. The runs API, the sitemap and the POST retry a network error, a 429 and a 5xx up to --retries times with
exponential backoff (--retry-wait, doubling), then fail with one `FAIL <CHECK>` line naming the last answer: never a
traceback, and a 429 is red once the retries are spent. KEY_URL keeps its own minute-long loop (--tries, --wait), and
a network error there is one failed try. No request anywhere follows a redirect.

Usage (deploy.yaml):            python3 scripts/indexnow_submit.py --site https://bjjgraph.org --base auto
       (deploy-dev.yaml):       python3 scripts/indexnow_submit.py --check-key-only --site <deployment url>
       (by hand, nothing sent): python3 scripts/indexnow_submit.py --site https://bjjgraph.org --base <sha> --dry-run
Pinned by tests/indexnow_submit.test.mjs (the script) and tests/indexnow_workflows.test.mjs (how the two deploy
workflows call it); each header lists its mutants.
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
from http.client import HTTPException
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
# THE SITE'S OWN NOINDEX RULE. Head.tsx emits `<meta name="robots" content="noindex…">` iff frontmatter.noindex ===
# true, regenerate_agent_discovery.py drops exactly those pages from the sitemap, and the build's postprocessor contract
# (scripts/check_postprocessor_contract.py) refuses any spelling but `true`/`false`. So this is that contract's parse:
# the leading frontmatter block of the stripped file, one `noindex:` line, its value before any `#` comment equal to
# `true`. A `noindex: true` line in the BODY is text, not a flag (v1.393.2 review: the first rule matched anywhere).
FRONTMATTER = re.compile(r"^---\r?\n(.*?)\r?\n---(?:\r?\n|$)", re.S)
NOINDEX = re.compile(r"^noindex:\s*([^\r\n]*)", re.M)
MAX_UNJOINED = 3  # unjoinable pages a run reports and skips; one more fails JOIN
RETRY_STATUS = {429, 500, 502, 503, 504}
NETWORK = (urllib.error.URLError, HTTPException, OSError)  # HTTPError never reaches here: http() returns it


class Fail(Exception):
    def __init__(self, check: str, message: str):
        super().__init__(f"FAIL {check} {message}")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """A 3xx is an ANSWER, never followed: returning None makes urllib raise it as an HTTPError, which http() returns.
    Following would pass KEY_URL on a redirect to /static/, replay a POST as a body-less GET whose 200 read as
    accepted, and forward the runs API's Authorization header to wherever the Location points."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def http(url: str, *, data: bytes | None = None, headers: dict | None = None, timeout: float = 30):
    """(status, body bytes, content type). An HTTP error status, a 3xx included, is a result, not an exception."""
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT, **(headers or {})})
    try:
        with OPENER.open(req, timeout=timeout) as res:
            return res.status, res.read(), res.headers.get("Content-Type", "")
    except urllib.error.HTTPError as err:
        return err.code, err.read(), err.headers.get("Content-Type", "")


def network_reason(err: Exception) -> str:
    reason = getattr(err, "reason", None) or err
    if isinstance(reason, str):
        return reason[:200]
    return f"{type(reason).__name__}: {reason}"[:200] if str(reason) else type(reason).__name__


def fetch(check: str, url: str, shown: str, retries: int, wait: float, **kw):
    """http() with bounded retries on a network error, a 429 and a 5xx, waiting wait, 2*wait, 4*wait…
    Returns (status, body, content type, tries used) of the first answer worth judging, or of the last try; raises
    Fail(check) when every try ended in a network error. `shown` is what prints in place of the URL."""
    retries = max(1, retries)
    for attempt in range(1, retries + 1):
        try:
            status, body, ctype = http(url, **kw)
            if status not in RETRY_STATUS:
                return status, body, ctype, attempt
            why = f"HTTP {status}"
        except NETWORK as err:
            status, why = None, network_reason(err)
        if attempt < retries:
            delay = wait * 2 ** (attempt - 1)
            print(f"{check} {shown}: {why} (try {attempt} of {retries}); retrying in {delay:g}s")
            time.sleep(delay)
    if status is None:
        raise Fail(check, f"{shown}: {why}, on all {retries} tries")
    return status, body, ctype, retries


def is_noindex(text: str) -> bool:
    """The site's own noindex rule (see NOINDEX above)."""
    block = FRONTMATTER.match(text.strip())
    found = NOINDEX.findall(block[1]) if block else []
    return len(found) == 1 and found[0].partition("#")[0].strip() == "true"


def annotate(message: str) -> str:
    """A GitHub warning annotation; %, CR and LF are the workflow-command escapes a message needs."""
    return "::warning title=IndexNow JOIN::" + message.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def check_key(site: str, key: str, tries: int, wait: float) -> str:
    url = f"{site}/{key}.txt"
    shown = f"{site}/<key>.txt"
    tries = max(1, tries)
    for attempt in range(1, tries + 1):
        try:
            status, body, ctype = http(url)
        except NETWORK as err:
            why = network_reason(err).replace(key, "<key>")
        else:
            if status == 200 and body.decode("utf-8", "replace").strip() == key:
                print(f"KEY_URL {shown} answers 200 with the key (attempt {attempt} of {tries})")
                return url
            said = body.decode("utf-8", "replace").strip() == key
            why = (f"HTTP {status} ({ctype or 'no content type'}), "
                   + ("a redirect, not followed: the key must answer at this exact location"
                      if 300 <= status < 400 else
                      f"{'the body is the key' if said else f'the body is not the key ({len(body)} B)'}"))
        if attempt < tries:
            print(f"KEY_URL {shown}: {why}; retrying in {wait:g}s")
            time.sleep(wait)
    raise Fail("KEY_URL", f"{shown}: {why}. The submission names this location, so every engine would refuse it.")


def auto_base(head: str, workflow: str, retries: int, wait: float) -> str:
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    repo = os.environ.get("GITHUB_REPOSITORY")
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not repo:
        raise Fail("BASE", "--base auto needs GITHUB_REPOSITORY (it runs in Actions); pass --base <sha> by hand")
    url = f"{api}/repos/{repo}/actions/workflows/{workflow}/runs?branch=main&status=success&per_page=5"
    status, body, _, used = fetch("BASE", url, f"the runs API for {workflow}", retries, wait,
                                  headers={"Accept": "application/vnd.github+json",
                                           **({"Authorization": f"Bearer {token}"} if token else {})})
    if status != 200:
        raise Fail("BASE", f"the runs API answered HTTP {status} for {workflow} (after {used} of {retries} tries)")
    current = os.environ.get("GITHUB_RUN_ID", "")
    try:
        listed = json.loads(body).get("workflow_runs", [])
    except (ValueError, AttributeError):
        raise Fail("BASE", f"the runs API's answer for {workflow} is not the expected JSON object")
    runs = [r for r in listed if str(r.get("id")) != current]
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
        raise Fail("BASE", f"{base[:12]} is not an ancestor of {head[:12]}: the last successful deploy is not in this "
                           "commit's history. That happens when an older run is re-run after a newer one succeeded "
                           "(the base is then the newer deploy), or when main was rewritten; pass --base <sha> by hand")


def sitemap_urls(site: str, retries: int, wait: float) -> dict[str, str]:
    """Decoded page path ("Positions/Mount", "" for the home page) -> the <loc> exactly as the sitemap prints it."""
    status, body, _, used = fetch("SITEMAP", f"{site}/sitemap.xml", f"{site}/sitemap.xml", retries, wait)
    if status != 200:
        raise Fail("SITEMAP", f"{site}/sitemap.xml answered HTTP {status} (after {used} of {retries} tries)")
    origin = urlsplit(site)
    urls = {}
    try:
        locs = list(ET.fromstring(body).iter(f"{SITEMAP_NS}loc"))
    except ET.ParseError as err:
        raise Fail("SITEMAP", f"{site}/sitemap.xml is not XML: {err}")
    for loc in locs:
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


def join(head: str, urls: dict[str, str]) -> set[str]:
    """The unjoinable pages (at most MAX_UNJOINED, each reported); raises Fail over that, or over zero pages.
    `-z`: a name with a quote or a non-ASCII character would otherwise print C-quoted and miss `.md`."""
    names = git("ls-tree", "-r", "-z", "--name-only", head, "--", "content/").split("\0")
    mds = [p for p in names if p.endswith(".md")]
    if not mds:
        raise Fail("JOIN", f"no content page at {head[:12]}: a join over nothing proves nothing")
    unmapped = [p for p in mds if page_path(p) not in urls]
    stray = [p for p in unmapped if not is_noindex(git("show", f"{head}:{p}"))]
    if len(stray) > MAX_UNJOINED:
        raise Fail("JOIN", f"{len(stray)} of {len(mds)} content pages are neither in the sitemap nor noindex, more "
                           f"than the {MAX_UNJOINED} a run may skip (a slug rule drifted, or the site is not "
                           f"{head[:12]}): {stray[:10]}")
    for path in stray:
        print(annotate(f"{path} is neither in the sitemap nor noindex; it is not submitted"))
    print(f"JOIN {len(mds) - len(unmapped)} of {len(mds)} content pages are in the sitemap; "
          f"{len(unmapped) - len(stray)} noindex, {len(stray)} unjoinable (not submitted)")
    return set(stray)


def changed(base: str, head: str, urls: dict[str, str], stray: set[str]) -> list[str]:
    out = git("diff", "--name-status", "--no-renames", "-z", base, head, "--", "content/").split("\0")
    pages, deleted, noindex, skipped = [], 0, 0, 0
    for status, path in zip(out[0::2], out[1::2]):
        if not path.endswith(".md"):
            continue
        if status == "D":
            deleted += 1
        elif page_path(path) in urls:
            pages.append(urls[page_path(path)])
        elif path in stray:
            skipped += 1
        else:
            noindex += 1  # JOIN has proved every other unlisted page is noindex
    print(f"DIFF {base[:12]}..{head[:12]}: {len(pages)} changed pages to submit; {deleted} deleted, "
          f"{noindex} noindex and {skipped} unjoinable not submitted")
    return sorted(set(pages))


def submit(endpoint: str, site: str, key: str, key_url: str, pages: list[str], batch: int = BATCH,
           retries: int = 4, wait: float = 5) -> None:
    host = urlsplit(site).netloc
    for start in range(0, len(pages), batch):
        chunk = pages[start:start + batch]
        body = json.dumps({"host": host, "key": key, "keyLocation": key_url, "urlList": chunk}).encode()
        status, answer, _, used = fetch("SUBMIT", endpoint, endpoint, retries, wait, data=body,
                                        headers={"Content-Type": "application/json; charset=utf-8"})
        if status not in (200, 202):
            said = answer.decode("utf-8", "replace").replace(key, "<key>")[:300]
            raise Fail("SUBMIT", f"{endpoint} answered HTTP {status} to {len(chunk)} URLs (after {used} of "
                                 f"{max(1, retries)} tries): {said!r}")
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
    ap.add_argument("--tries", type=int, default=7, help="KEY_URL tries")
    ap.add_argument("--wait", type=float, default=10, help="seconds between KEY_URL tries")
    ap.add_argument("--retries", type=int, default=4, help="tries for the runs API, the sitemap and each POST")
    ap.add_argument("--retry-wait", type=float, default=5, help="first backoff in seconds; it doubles per retry")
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
        base = (auto_base(head, a.workflow, a.retries, a.retry_wait) if a.base == "auto"
                else git("rev-parse", a.base).strip())
        check_base(base, head)
        urls = sitemap_urls(site, a.retries, a.retry_wait)
        stray = join(head, urls)
        pages = changed(base, head, urls, stray)
        for url in pages:
            print(f"  {url}")
        if not pages:
            print("PASS nothing changed since the last good deploy: nothing to submit")
            return 0
        if a.dry_run:
            print(f"PASS dry run: {len(pages)} URLs would be submitted to {a.endpoint}; nothing was sent")
            return 0
        submit(a.endpoint, site, key, key_url, pages, a.batch, a.retries, a.retry_wait)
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
