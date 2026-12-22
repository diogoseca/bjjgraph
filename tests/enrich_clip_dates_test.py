"""The clip-date pass on small pages written by hand: no network, no saved copy of a real page.

What it pins: fetch() with its network call replaced (a 429 and a consent wall are stops, another
code is an error, a page is read only until both values arrive, the client sends its plain name and
no cookie); the parser (a normal page, the two values disagreeing, a robot check, a page with no
date, a value in the future, before 2005 or in another form); the run (a robot check and a 429 stop
it with no row written for that id, 5 failures in a row stop it, an error is retried once, starts
are at least the gap apart); resume from a ledger whose last line was torn; and --apply (one key,
directly after `id`, added lines only, the file deep-equal to its old self without it; a file not
in the shared formatting is refused; a stored date that differs is left).

Mutants, each red here from a green control (the archive entry for v1.416.0 lists the runs):
  robot-writes-a-date (parse_watch_page dates a page that asks to confirm it is not a robot)
      -> test_robot_page_stops_and_writes_nothing, test_robot_page_is_not_dated
  no-uploadDate-check (the two values may disagree)      -> test_values_disagree_is_refused
  no-future-check / no-early-check                       -> test_future_and_too_early_are_refused
  429-continues (fetch maps a 429 to an error)           -> test_a_429_is_a_stop_and_another_code_an_error
  no-consent-stop (fetch reads a consent wall as a page)  -> test_a_consent_wall_is_a_stop
  reads-it-all (fetch reads the whole page)               -> test_a_page_is_read_until_both_values_and_no_further
  no-pace (next start ignores the gap)                    -> test_starts_are_at_least_the_gap_apart
  torn-line-kept (read_ledger keeps a partial last line)  -> test_resume_from_a_torn_ledger
  apply-rewrites (apply re-sorts keys)                    -> test_apply_adds_one_line_per_entry_and_nothing_else
"""
import contextlib
import gzip
import io
import json
from datetime import datetime, timezone
from pathlib import Path
import sys
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import _clips  # noqa: E402
import enrich_clip_dates as ecd  # noqa: E402

NOW = datetime(2026, 12, 22, tzinfo=timezone.utc)
DATE = "2019-11-27T15:03:06-08:00"


def page(published=DATE, uploaded=DATE, extra=""):
    """A watch page reduced to what the parser reads, written by hand."""
    tags = []
    if published is not None:
        tags.append(f'<meta itemprop="datePublished" content="{published}">')
    if uploaded is not None:
        tags.append(f'<meta content="{uploaded}" itemprop="uploadDate">')
    return f"<html><head><title>A clip</title></head><body>{''.join(tags)}{extra}</body></html>"


ROBOT = ("<html><body><div>Sign in to confirm you\u2019re not a bot</div>"
         "<p>This helps protect our community.</p></body></html>")


class Parser(unittest.TestCase):
    def test_normal_page_is_dated_with_the_value_as_published(self):
        self.assertEqual(ecd.parse_watch_page(page(), NOW), ("dated", DATE))

    def test_upload_date_may_be_absent(self):
        self.assertEqual(ecd.parse_watch_page(page(uploaded=None), NOW), ("dated", DATE))

    def test_values_disagree_is_refused(self):
        self.assertEqual(ecd.parse_watch_page(page(uploaded="2019-11-28T15:03:06-08:00"), NOW), ("disagree", None))

    def test_robot_page_is_not_dated(self):
        self.assertEqual(ecd.parse_watch_page(ROBOT, NOW), ("robot", None))
        self.assertEqual(ecd.parse_watch_page(ROBOT.replace("\u2019", "'"), NOW), ("robot", None))

    def test_page_without_a_date_is_refused(self):
        self.assertEqual(ecd.parse_watch_page(page(None, None), NOW), ("no-date", None))

    def test_future_and_too_early_are_refused(self):
        self.assertEqual(ecd.parse_watch_page(page("2027-01-02T00:00:00+00:00", None), NOW), ("future", None))
        self.assertEqual(ecd.parse_watch_page(page("2005-04-22T23:59:59-07:00", None), NOW), ("too-early", None))
        self.assertEqual(ecd.parse_watch_page(page("2005-04-23T20:31:52-07:00", None), NOW)[0], "dated")

    def test_other_forms_are_refused(self):
        for value in ("2019-11-27", "2019-11-27T15:03:06Z", "2019-11-27 15:03:06-08:00", "2019-13-27T15:03:06-08:00"):
            self.assertEqual(ecd.parse_watch_page(page(value, None), NOW), ("bad-form", None), value)


class Run(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.ledger = Path(self.tmp.name) / "ledger.tsv"
        self.t = 0.0
        self.starts = []

    def tearDown(self):
        self.tmp.cleanup()

    def clock(self):
        return self.t

    def sleep(self, seconds):
        self.t += seconds

    def run_with(self, answers, ids=None, **kw):
        answers = dict(answers)

        def fetcher(vid, timeout):
            self.starts.append(self.t)
            self.t += 0.5
            answer = answers[vid]
            return answer.pop(0) if isinstance(answer, list) else answer

        ids = ids or list(answers)
        with contextlib.redirect_stdout(io.StringIO()):
            return ecd.run_fetch(ids, self.ledger, gap=3.0, jitter=1.0, timeout=1, fetcher=fetcher,
                                 sleep=self.sleep, clock=self.clock, rng=lambda: 0.25, now=NOW,
                                 log=lambda m: None, **kw)

    def test_robot_page_stops_and_writes_nothing(self):
        stop, fetched = self.run_with({"aaaaaaaaaaa": ("page", page()), "bbbbbbbbbbb": ("page", ROBOT),
                                       "ccccccccccc": ("page", page())})
        self.assertEqual(stop, "robot")
        rows = ecd.read_ledger(self.ledger)
        self.assertEqual(rows, {"aaaaaaaaaaa": ("dated", DATE)})
        self.assertEqual(len(self.starts), 2, "nothing is fetched after the stop")

    def test_429_stops_the_run(self):
        stop, _ = self.run_with({"aaaaaaaaaaa": ("429", None), "bbbbbbbbbbb": ("page", page())})
        self.assertEqual(stop, "429")
        self.assertEqual(ecd.read_ledger(self.ledger), {})
        self.assertEqual(len(self.starts), 1)

    def test_consent_wall_stops_the_run(self):
        stop, _ = self.run_with({"aaaaaaaaaaa": ("consent", None), "bbbbbbbbbbb": ("page", page())})
        self.assertEqual(stop, "consent")

    def test_five_failures_in_a_row_stop_the_run(self):
        answers = {f"{i:011d}": ("page", page(None, None)) for i in range(7)}
        stop, fetched = self.run_with(answers)
        self.assertEqual((stop, fetched), ("failures", 5))

    def test_a_dated_page_resets_the_failure_count(self):
        answers = {f"{i:011d}": ("page", page(None, None) if i % 4 else page()) for i in range(9)}
        self.assertEqual(self.run_with(answers), (None, 9))

    def test_an_error_is_retried_once(self):
        stop, _ = self.run_with({"aaaaaaaaaaa": [("error", "URLError"), ("page", page())]})
        self.assertIsNone(stop)
        self.assertEqual(ecd.read_ledger(self.ledger), {"aaaaaaaaaaa": ("dated", DATE)})
        self.assertEqual(len(self.starts), 2)

    def test_starts_are_at_least_the_gap_apart(self):
        self.run_with({f"{i:011d}": ("page", page()) for i in range(6)})
        gaps = [b - a for a, b in zip(self.starts, self.starts[1:])]
        self.assertEqual(len(gaps), 5)
        self.assertTrue(all(g >= 3.0 for g in gaps), gaps)

    def test_resume_from_a_torn_ledger(self):
        self.ledger.write_text("id\tstatus\tdate\naaaaaaaaaaa\tdated\t" + DATE + "\nbbbbbbbbbbb\tno-date\t\n"
                               "ccccccccccc\tdat", encoding="utf-8")
        rows = ecd.read_ledger(self.ledger)
        self.assertEqual(rows, {"aaaaaaaaaaa": ("dated", DATE), "bbbbbbbbbbb": ("no-date", None)})
        self.assertTrue(self.ledger.read_text(encoding="utf-8").endswith("\t\n"), "the torn line is cut")
        ecd.append_ledger(self.ledger, "ccccccccccc", "dated", DATE)
        self.assertEqual(ecd.read_ledger(self.ledger)["ccccccccccc"], ("dated", DATE))

    def test_main_resumes_only_what_is_left(self):
        with tempfile.TemporaryDirectory() as tmp:
            content = Path(tmp) / "content"
            (content / "Principles").mkdir(parents=True)
            data = {"name": "P", "clips": [{"id": i * 11, "title": "Clip"} for i in "abc"]}
            (content / "Principles/P.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
            self.ledger.write_text(f"id\tstatus\tdate\n{'a' * 11}\tdated\t{DATE}\n{'b' * 11}\tno-date\t\n{'c' * 11}\tdat",
                                   encoding="utf-8")
            asked = []

            def fake(vid, timeout):
                asked.append(vid)
                return "page", page()
            out = io.StringIO()
            with patch.object(_clips, "CONTENT", content), patch.object(ecd, "fetch", fake), \
                    patch.object(ecd.time, "sleep", lambda s: None), contextlib.redirect_stdout(out):
                code = ecd.main(["--ledger", str(self.ledger), "--category", "Principles"])
            self.assertEqual(code, 0)
            self.assertEqual(asked, ["c" * 11], "a dated id and a refused id are not fetched again")
            self.assertIn("state=complete ids=3 dated=2 refused=1 left=0", out.getvalue())


class FakeResponse:
    """What urlopen hands back, written by hand: an address, headers, and a body read in chunks."""

    def __init__(self, body, url="https://www.youtube.com/watch?v=aaaaaaaaaaa", gz=False):
        self.url, self.data, self.reads = url, gzip.compress(body.encode()) if gz else body.encode(), 0
        self.headers = {"Content-Encoding": "gzip"} if gz else {}

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def geturl(self):
        return self.url

    def read(self, n):
        piece, self.data = self.data[:n], self.data[n:]
        self.reads += bool(piece)
        return piece


class Fetch(unittest.TestCase):
    """fetch() itself, its network call replaced: what the host's answers become, and what the client sends."""

    def fetch_with(self, answer):
        asked = []

        def urlopen(req, timeout):
            asked.append(req)
            if isinstance(answer, Exception):
                raise answer
            return answer
        with patch.object(ecd.urllib.request, "urlopen", urlopen):
            got = ecd.fetch("aaaaaaaaaaa", 5)
        return got, asked

    def test_a_429_is_a_stop_and_another_code_an_error(self):
        url = "https://www.youtube.com/watch?v=aaaaaaaaaaa"
        got, _ = self.fetch_with(urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None))
        self.assertEqual(got, ("429", None))
        got, _ = self.fetch_with(urllib.error.HTTPError(url, 500, "Server Error", {}, None))
        self.assertEqual(got, ("error", "HTTP 500"))
        got, _ = self.fetch_with(urllib.error.URLError("unreachable"))
        self.assertEqual(got, ("error", "URLError"))

    def test_a_consent_wall_is_a_stop(self):
        got, _ = self.fetch_with(FakeResponse(page(), url="https://consent.youtube.com/m?continue=x"))
        self.assertEqual(got, ("consent", None))
        got, _ = self.fetch_with(FakeResponse(page(), url="https://www.google.com/sorry/index?continue=x"))
        self.assertEqual(got, ("consent", None))

    def test_a_page_is_read_until_both_values_and_no_further(self):
        body = page() + "x" * 400_000
        for gz in (False, True):
            answer = FakeResponse(body, gz=gz)
            got, asked = self.fetch_with(answer)
            self.assertEqual(got[0], "page")
            self.assertEqual(ecd.parse_watch_page(got[1], NOW), ("dated", DATE))
            self.assertEqual(answer.reads, 1, "the rest of the page is not ours to take")
        req = asked[0]
        self.assertEqual(req.get_header("User-agent"), ecd.CLIENT)
        self.assertIsNone(req.get_header("Cookie"), "no cookie is sent")
        self.assertEqual(req.full_url, "https://www.youtube.com/watch?v=aaaaaaaaaaa")


class Apply(unittest.TestCase):
    def tree(self, tmp, data, text=None):
        content = Path(tmp) / "content"
        (content / "Positions").mkdir(parents=True)
        path = content / "Positions/Example.json"
        path.write_text(text if text is not None else ecd.serialize(data), encoding="utf-8")
        return content, path

    def test_apply_adds_one_line_per_entry_and_nothing_else(self):
        data = {"name": "Example", "top": {"clips": [
                    {"id": "aaaaaaaaaaa", "title": "One", "vertical": False, "duration": 60},
                    {"id": "bbbbbbbbbbb", "title": "Two"}]},
                "clips": [{"id": "aaaaaaaaaaa", "title": "One again", "half": "top"}],
                "defender": {"escape_clips": [{"escape": "Frame", "clips": [{"id": "ccccccccccc", "title": "E"}]}]}}
        with tempfile.TemporaryDirectory() as tmp:
            content, path = self.tree(tmp, data)
            old = path.read_text(encoding="utf-8")
            with patch.object(_clips, "CONTENT", content):
                counts = ecd.apply_dates({"aaaaaaaaaaa": DATE, "ccccccccccc": "2012-01-02T03:04:05+00:00"},
                                         log=lambda m: None)
            new = path.read_text(encoding="utf-8")
        self.assertEqual((counts["files"], counts["entries"], counts["refused_files"]), (1, 3, 0))
        self.assertTrue(ecd.added_lines_only(old, new))
        self.assertEqual(len(new.splitlines()) - len(old.splitlines()), 3)
        after = json.loads(new)

        def strip(node):
            if isinstance(node, dict):
                return {k: strip(v) for k, v in node.items() if k != "upload_date"}
            return [strip(v) for v in node] if isinstance(node, list) else node
        self.assertEqual(strip(after), data)
        self.assertEqual(list(after["top"]["clips"][0])[:2], ["id", "upload_date"])
        self.assertNotIn("upload_date", after["top"]["clips"][1])

    def test_a_file_out_of_the_shared_formatting_is_refused(self):
        data = {"name": "Example", "clips": [{"id": "aaaaaaaaaaa", "title": "One"}]}
        with tempfile.TemporaryDirectory() as tmp:
            content, path = self.tree(tmp, data, text=json.dumps(data) + "\n")
            with patch.object(_clips, "CONTENT", content):
                counts = ecd.apply_dates({"aaaaaaaaaaa": DATE}, log=lambda m: None)
            self.assertEqual(path.read_text(encoding="utf-8"), json.dumps(data) + "\n")
        self.assertEqual((counts["files"], counts["refused_files"]), (0, 1))

    def test_a_different_stored_date_is_left_without_refresh(self):
        data = {"name": "Example", "clips": [{"id": "aaaaaaaaaaa", "upload_date": "2012-01-02T03:04:05+00:00",
                                              "title": "One"}]}
        with tempfile.TemporaryDirectory() as tmp:
            content, path = self.tree(tmp, data)
            with patch.object(_clips, "CONTENT", content):
                counts = ecd.apply_dates({"aaaaaaaaaaa": DATE}, log=lambda m: None)
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), data)
        self.assertEqual((counts["entries"], counts["conflicts"]), (0, 1))

    def test_dry_run_writes_nothing(self):
        data = {"name": "Example", "clips": [{"id": "aaaaaaaaaaa", "title": "One"}]}
        with tempfile.TemporaryDirectory() as tmp:
            content, path = self.tree(tmp, data)
            old = path.read_text(encoding="utf-8")
            with patch.object(_clips, "CONTENT", content):
                counts = ecd.apply_dates({"aaaaaaaaaaa": DATE}, write=False, log=lambda m: None)
            self.assertEqual(path.read_text(encoding="utf-8"), old)
        self.assertEqual(counts["entries"], 1)


if __name__ == "__main__":
    unittest.main(verbosity=1)
