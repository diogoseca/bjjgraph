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


def cuts(rows, parts):
    """The weights that keep the longest part as short as whole files allow. A file goes to the part its FIRST test falls in,
    so each cut aims at the middle of the file before it: a few tests more or fewer do not push a whole file across."""
    n, at, first = len(rows), [0.0], [0]
    for r in rows:
        at.append(at[-1] + r[2])
        first.append(first[-1] + r[1])
    best, back = [0.0] + [1e9] * n, []
    for _ in range(parts):
        step = [min((max(best[i], at[j] - at[i]), i) for i in range(j)) if j else (1e9, 0) for j in range(n + 1)]
        best, back = [s[0] for s in step], back + [[s[1] for s in step]]
    ends, j = [first[n]], n
    for b in reversed(back[1:]):
        j = b[j]
        ends.append((first[j - 1] + first[j] + 1) // 2)
    return [b - a for a, b in zip([0] + ends[::-1], ends[::-1])]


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
