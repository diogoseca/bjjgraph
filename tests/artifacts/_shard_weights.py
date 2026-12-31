#!/usr/bin/env python3
"""Where e2e-full.yml cuts the core suite: the figures of its PWTEST_SHARD_WEIGHTS, from measured times.

    python3 tests/artifacts/_shard_weights.py [--parts 10] <run id> [<run id> ...]

Reads the shard jobs' logs of those e2e-full runs through `gh`. A file's time is its MEDIAN over the runs, because GitHub's
machines differ: the same part took 30 minutes on one run and 40 on another, and cuts made from one run even out its machines,
not the suite. The FIRST run gives the tests and their order, so name one that has every spec; every run must have finished its
tests. Prints the weights (about how many tests each part takes) and what each run would have taken with them.

Playwright deals the files in one fixed order and the weights only move the cuts between the parts, so every test is in exactly
one part whatever the figures are (`--list --shard=i/10` under the same variable shows it). New specs: run this again when a
part of e2e-full nears its limit.
"""
import collections, concurrent.futures as cf, json, re, statistics, subprocess, sys

ROW = re.compile(r'Z\s+[✓✘-]\s+\d+ (?:e2e/journeys/)?(\S+?\.spec\.ts):\d+:\d+ › .*?(?: \(([\d.]+)(ms|s|m)\))?\s*$')
UNIT = {'ms': 1 / 60000, 's': 1 / 60, 'm': 1, None: 0}


def gh(path):
    return subprocess.run(['gh', 'api', 'repos/{owner}/{repo}/actions/' + path], capture_output=True, check=True).stdout.decode('utf-8', 'replace')


def files(run):
    """[file, tests, minutes] in the order the suite deals them: part 1's log, then part 2's, ..."""
    jobs = [j for j in json.loads(gh(f'runs/{run}/jobs?per_page=100'))['jobs'] if j['name'].startswith('E2E shard ')]
    jobs.sort(key=lambda j: int(re.match(r'E2E shard (\d+)/', j['name'])[1]))   # by number: by name, 10 stands before 2
    if not jobs:
        sys.exit(f'run {run}: no shard jobs')
    out = []
    with cf.ThreadPoolExecutor(6) as pool:
        logs = pool.map(lambda j: gh(f"jobs/{j['id']}/logs"), jobs)
    for job, log in zip(jobs, logs):
        log = re.sub(r'\x1b\[[0-9;]*m', '', log)
        want, rows = re.search(r'Running (\d+) tests? using', log), [m for m in map(ROW.search, log.split('\n')) if m]
        if not want or int(want[1]) != len(rows):
            sys.exit(f"run {run}, {job['name']}: {len(rows)} results of {want and want[1]} tests; name a run that finished")
        for f, t, u in (m.groups() for m in rows):
            if not out or out[-1][0] != f:
                out.append([f, 0, 0.0])
            out[-1][1] += 1
            out[-1][2] += float(t or 0) * UNIT[u]
    return out


def cuts(rows, parts, slip=20):
    """The weights that keep the longest part as short as whole files allow, ALSO when every cut has slipped by up to `slip` tests.
    A file goes to the part its FIRST test falls in, and each test added or taken away moves the cuts: v1.438.2's lay on the first
    test of a file of 17 minutes, and one new test pushed all of it into the part before."""
    total, starts, at = sum(r[1] for r in rows), collections.defaultdict(float), 0
    for _, k, t in rows:
        starts[at] += t
        at += k

    def fits(limit):
        """The cuts, each as late as it can be, with no part over `limit` minutes at its widest; None if `parts` do not do."""
        out, a = [], 0
        for left in range(parts, 0, -1):
            low, best = a - slip if a else 0, None
            t = sum(v for x, v in starts.items() if low <= x < a + slip)
            for b in range(a + 1, total - left + 2):
                t += starts.get(b + slip - 1, 0.0)
                if t > limit:
                    break
                best = b
            if best is None:
                return None
            out.append(best - a)
            a = best
        return out if a == total else None

    low, high = 0.0, sum(r[2] for r in rows)
    for _ in range(40):
        mid = (low + high) / 2
        low, high = (low, mid) if fits(mid) else (mid, high)
    return fits(high)


def dealt(rows, weights):
    """Minutes of each part, dealt as Playwright's filterForShard does."""
    total = sum(r[1] for r in rows)
    size = [w * total // sum(weights) for w in weights]
    for i in range(total - sum(size)):
        size[i % len(size)] += 1
    out, start = [], 0
    for s in size:
        seen, t = 0, 0.0
        for r in rows:
            t += r[2] if start <= seen < start + s else 0
            seen += r[1]
        out.append(round(t, 1))
        start += s
    return out


if __name__ == '__main__':
    args, parts = sys.argv[1:], 10
    if args[:1] == ['--parts']:
        parts, args = int(args[1]), args[2:]
    if not args:
        sys.exit(__doc__)
    runs = {r: files(r) for r in args}
    per = collections.defaultdict(list)
    for rows in runs.values():
        for f, k, t in rows:
            per[f].append(t / k)
    weights = cuts([[f, k, k * statistics.median(per[f])] for f, k, _ in runs[args[0]]], parts)
    print(f"PWTEST_SHARD_WEIGHTS: \"{':'.join(map(str, weights))}\"")
    for r, rows in runs.items():
        print(f'run {r}: {sum(x[1] for x in rows)} tests, minutes per part: even {dealt(rows, [1] * parts)}, with these weights {dealt(rows, weights)}')
