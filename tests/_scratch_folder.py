"""A folder of a test's own, gone when the test file ends, red or green (v1.424.3).

`tempfile.mkdtemp()` never clears what it makes: two files of tests had left 7,000 folders on one machine in ten weeks.
"""
import atexit
from pathlib import Path
import shutil
import tempfile


def folder(prefix: str = "bjj-test-") -> Path:
    made = tempfile.mkdtemp(prefix=prefix)
    atexit.register(shutil.rmtree, made, ignore_errors=True)
    return Path(made)
