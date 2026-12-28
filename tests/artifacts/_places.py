"""`python3 <a list of mutants> --places`: each row is asked for the one place it changes, and nothing is run (see _places.mjs)."""
import json
import sys

PLACES = sys.argv[1:2] == ["--places"]


def once(text, old, count=1):
    """refuses a target that does not stand exactly `count` times"""
    n = text.count(old)
    if n != count:
        raise ValueError(f"stands at {n} places, not {count}: {old}")


def answer(rows):
    """rows: (name, a function that raises when the row does not find its place)"""
    rows, said = list(rows), []
    for name, find in rows:
        try:
            find()
        except Exception as e:
            said.append([name, f"{type(e).__name__}: {e}"])
    print(json.dumps({"rows": len(rows), "said": said}))
