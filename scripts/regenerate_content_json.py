#!/usr/bin/env python3
"""
BJJ Graph Unified Content Fixer
===============================
Consolidates regenerate_content_json.py, fix_content_queue.py, and fix_content_phase2.py into one.

Features:
- Single-file mode (--file) or queue mode (--interval)
- Template detection (SINGLE/DUAL/FAMILY for positions)
- Validation loop with correction retries
- Domain-specific prompts (RETENTION/EXECUTION/FINISHING)
- Reference list building for wikilink validation
- Stub creation for missing transitions
- Uses the default Claude model and effort from models.env (with environment overrides)

Usage:
    python3 scripts/regenerate_content_json.py --file "content/Positions/Mount.json"
    python3 scripts/regenerate_content_json.py --interval 1200 --category Positions
    python3 scripts/regenerate_content_json.py --max-files 10 --dry-run
"""

import argparse
import copy
import json
import os
import subprocess
import sys
import time
import re
import threading
from collections import defaultdict  # check_prompt_templates: format_map without KeyErrors
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from datetime import datetime
from typing import Optional, Tuple, List, Dict, Any

# Ensure repo root is on sys.path for cross-script imports
_repo_root = str(Path(__file__).resolve().parent.parent)
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)

from scripts.validate_json import validate_json_file as _validate_json_file, load_schema, detect_position_template_type, detect_transition_template_type
from scripts.claude_infer import (
    call_claude as _infer_call_claude, ClaudeAuthAbort, ClaudeAuthenticationError, AUTH_DIAGNOSTIC,
)
from scripts.peak_throttle import is_peak as _is_peak, PACIFIC as _PEAK_PACIFIC
from scripts._atomic_io import atomic_write_json
from scripts._clips import restore_clips
from scripts._prob_norm import largest_remainder_round as _largest_remainder_round
from scripts._ruleset import (  # {gi,nogi} contract; loads are RAW since Q3 (real divergence)
    is_ruleset_map, iter_cells, present_rulesets, RULESETS,
)
from scripts._model import model as _model_tier, effort as _model_effort  # single source of truth: models.env


def _is_peak_now() -> bool:
    """True iff we're in Anthropic's weekday 05:00-11:00 PT peak window (unless disabled)."""
    if os.environ.get("PEAK_THROTTLE_DISABLE") == "1" or _PEAK_PACIFIC is None:
        return False
    return _is_peak(datetime.now(_PEAK_PACIFIC))

# =============================================================================
# PATHS
# =============================================================================
CONTENT_PATH = Path("content")
POSITIONS_PATH = CONTENT_PATH / "Positions"
TRANSITIONS_PATH = CONTENT_PATH / "Transitions"
SUBMISSIONS_PATH = CONTENT_PATH / "Submissions"
PRINCIPLES_PATH = CONTENT_PATH / "Principles"
SYSTEMS_PATH = CONTENT_PATH / "Systems"
LEARNING_PATH = CONTENT_PATH / "Learning"
TEMPLATES_PATH = Path("templates")
LOGS_PATH = Path("logs/regenerate_json")

# Model + effort for all Claude calls, resolved from models.env (the repo's only
# list of model IDs) with a $BJJ_CLAUDE_MODEL / $BJJ_CLAUDE_EFFORT env override
# for one-off runs. Never pin an ID here — see scripts/_model.py.
CLAUDE_MODEL = _model_tier()
CLAUDE_EFFORT = _model_effort()

# =============================================================================
# STATS (thread-safe)
# =============================================================================
_stats_lock = threading.Lock()
_print_lock = threading.Lock()
stats = {
    "processed": 0,
    "fixed": 0,
    "skipped": 0,
    "failed": 0,
    "stubs_created": 0,
    "retries": 0,
    "errors": []
}


def stats_inc(key, n=1):
    with _stats_lock:
        stats[key] += n


def stats_append_error(msg):
    with _stats_lock:
        stats["errors"].append(msg)


def tprint(*args, **kwargs):
    """Thread-safe print."""
    kwargs.setdefault("flush", True)
    with _print_lock:
        print(*args, **kwargs)


# =============================================================================
# RULESET COVERAGE
# =============================================================================
# CLAUDE.md 6.6: "found no problems" and "never looked" must not print the same
# thing. Both readers of a {gi,nogi} probability in this file had already failed
# that test. `o.get("probability", 0) == 0` is False for EVERY dict, so the
# placeholder scan in needs_enrichment went inert the day the maps landed and kept
# reporting every file complete; the sum normalizer coerced an authored null to 0
# with `float(c or 0)` and said nothing. Neither had a number you could check.
# So both now count the cells they actually read, the run prints the totals, and a
# run that reached forked data and read none of it fails instead of looking clean.
_ruleset_stats_lock = threading.Lock()
ruleset_stats = {
    "norm_groups": 0,       # probability groups that reached the {gi,nogi} normalizer
    "norm_cells": 0,        # cells present in their frame, i.e. cells we may rescale
    "norm_null_cells": 0,   # authored nulls dropped from their frame's sum
    "norm_null_frames": 0,  # frames dropped whole: no move in the group exists there
    "norm_dead_groups": 0,  # groups with a forked value but no present frame at all
    "enrich_cells": 0,      # outcome probability cells read by the placeholder scan
    "enrich_outcomes": 0,   # outcomes the placeholder scan looked at (the floor's denominator)
}


def ruleset_stats_inc(key, n=1):
    with _ruleset_stats_lock:
        ruleset_stats[key] += n


def ruleset_coverage_line() -> str:
    """One line naming what the ruleset readers actually touched this run."""
    r = ruleset_stats
    return (f"Ruleset:   normalizer read {r['norm_cells']} cells in {r['norm_groups']} forked "
            f"groups (skipped {r['norm_null_cells']} null cells, {r['norm_null_frames']} absent "
            f"frames, {r['norm_dead_groups']} frameless groups); placeholder scan read "
            f"{r['enrich_cells']} cells in {r['enrich_outcomes']} outcomes")


def ruleset_coverage_shortfall() -> Optional[str]:
    """The floor. Returns the reason when the counters describe a reader that ran
    over forked data without reading any of it, else None."""
    r = ruleset_stats
    if r["norm_groups"] and not r["norm_cells"]:
        return (f"{r['norm_groups']} forked probability groups reached the normalizer and "
                f"0 present cells came back — it read nothing, it did not find nothing")
    if r["enrich_outcomes"] and not r["enrich_cells"]:
        # The exact shape of the bug this scan is being repaired from: it looked at
        # outcomes and read no probability out of any of them. Either the reader has
        # gone inert again, or every outcome examined is missing its probability —
        # both are failures, and neither may print what a clean scan prints.
        return (f"the placeholder scan looked at {r['enrich_outcomes']} outcomes and read "
                f"0 probability cells — it read nothing, it did not find nothing")
    return None


def check_prompt_templates() -> Tuple[int, List[str]]:
    """Every `*_PROMPT` must survive str.format. Returns (count checked, failures).

    The templates are DISCOVERED, not listed: a hand-maintained list is missing its
    newest member by default (CLAUDE.md 6.7). A literal `{` in prompt prose — e.g.
    writing the {gi,nogi} contract into the position prompt without doubling the
    braces — raises `ValueError: Invalid format specifier` inside build_prompt, after
    file selection, on every file of that category. Checking it here costs
    microseconds and names the template instead of the symptom."""
    failures: List[str] = []
    templates = sorted(k for k, v in globals().items()
                       if k.endswith("_PROMPT") and isinstance(v, str))
    for name in templates:
        try:
            globals()[name].format_map(defaultdict(str))
        except Exception as e:
            failures.append(f"{name}: {type(e).__name__}: {e} — a literal brace in prompt "
                            f"prose must be doubled ({{{{ }}}})")
    return len(templates), failures


# =============================================================================
# TEMPLATE DETECTION (ported from bash)
# =============================================================================

def detect_position_template(file_path: Path) -> str:
    """
    Detect Position template type based on folder structure.
    - SINGLE: No variant folder exists
    - FAMILY: Variant folder exists with .json files
    - DUAL: Variant folder exists but only has .md files (Top.md, Bottom.md)
    """
    position_name = file_path.stem
    variant_folder = file_path.parent / position_name

    if not variant_folder.is_dir():
        return "SINGLE"
    elif list(variant_folder.glob("*.json")):
        return "FAMILY"
    else:
        return "DUAL"


def detect_category(file_path: Path) -> str:
    """Detect content category from file path."""
    path_str = str(file_path)
    if "Positions" in path_str:
        return "Positions"
    elif "Transitions" in path_str:
        return "Transitions"
    elif "Submissions" in path_str:
        return "Submissions"
    elif "Principles" in path_str:
        return "Principles"
    elif "Systems" in path_str:
        return "Systems"
    elif "Learning" in path_str:
        return "Learning"
    return "Unknown"


# =============================================================================
# REFERENCE LIST BUILDING (ported from bash)
# =============================================================================

def build_reference_lists() -> Dict[str, List[str]]:
    """Build lists of all valid content names by category."""
    refs = {
        "positions": [],
        "transitions": [],
        "submissions": [],
        "principles": [],
        "systems": []
    }

    def get_names(path: Path) -> List[str]:
        """Extract content names, using JSON name field for nested files."""
        names = []
        for f in path.rglob("*.json"):
            if "TEMPLATE" in f.name:
                continue
            try:
                with open(f, 'r', encoding='utf-8') as fh:
                    data = json.load(fh)
                if 'name' in data:
                    names.append(data['name'])
                    continue
            except (json.JSONDecodeError, OSError):
                pass
            names.append(f.stem)
        return sorted(set(names))

    refs["positions"] = get_names(POSITIONS_PATH)
    refs["transitions"] = get_names(TRANSITIONS_PATH)
    refs["submissions"] = get_names(SUBMISSIONS_PATH)

    principles_path = CONTENT_PATH / "Principles"
    systems_path = CONTENT_PATH / "Systems"

    if principles_path.exists():
        refs["principles"] = get_names(principles_path)
    if systems_path.exists():
        refs["systems"] = get_names(systems_path)

    learning_path = CONTENT_PATH / "Learning"
    if learning_path.exists():
        refs["learning"] = get_names(learning_path)

    return refs


def get_related_context(file_path: Path, data: dict, max_files: int = 5) -> Tuple[List[Path], str]:
    """Get related files for context."""
    context_files = []
    descriptions = []

    category = detect_category(file_path)

    if category == "Positions":
        # Get transitions referenced in the file
        for role in ["top", "bottom"]:
            if role in data:
                for t in data[role].get("transitions", [])[:3]:
                    trans_name = t.get("transition")
                    if trans_name:
                        trans_path = find_file_by_name(trans_name, "Transitions")
                        if trans_path and trans_path not in context_files:
                            context_files.append(trans_path)
                            descriptions.append(f"Related transition: {trans_name}")
                            if len(context_files) >= max_files:
                                break
                if len(context_files) >= max_files:
                    break

    elif category == "Transitions":
        # Get source position
        from_pos = data.get("from_position", "")
        if "/" in from_pos:
            pos_name = from_pos.split("/")[0]
        else:
            pos_name = from_pos.replace(" Bottom", "").replace(" Top", "")

        pos_path = find_file_by_name(pos_name, "Positions")
        if pos_path:
            context_files.append(pos_path)
            descriptions.append(f"Source position: {pos_name}")

        # Get outcome positions
        for outcome in data.get("outcomes", [])[:3]:
            to_pos = outcome.get("to", "")
            if to_pos and to_pos != "game-over":
                if "/" in to_pos:
                    pos_name = to_pos.split("/")[0]
                else:
                    pos_name = to_pos
                pos_path = find_file_by_name(pos_name, "Positions")
                if pos_path and pos_path not in context_files:
                    context_files.append(pos_path)
                    descriptions.append(f"Target position: {pos_name}")

    elif category == "Submissions":
        # Get from_positions
        for pos_name in data.get("from_positions", [])[:3]:
            pos_path = find_file_by_name(pos_name, "Positions")
            if pos_path and pos_path not in context_files:
                context_files.append(pos_path)
                descriptions.append(f"Source position: {pos_name}")

    return context_files[:max_files], "\n".join(descriptions) if descriptions else "No related files found"


def find_file_by_name(name: str, category: str) -> Optional[Path]:
    """Find a file by name in a category."""
    base_path = CONTENT_PATH / category

    # Direct match
    direct = base_path / f"{name}.json"
    if direct.exists():
        return direct

    # Search in subfolders
    for f in base_path.rglob(f"{name}.json"):
        return f

    return None


# =============================================================================
# VALIDATION
# =============================================================================

def run_validation(file_path: Path) -> Tuple[bool, bool, list, list]:
    """Run validation on a single file using direct import.

    Returns:
        (is_valid, has_blocking, blocking_errors, non_blocking_errors)
    """
    try:
        # Detect category from path
        category = detect_category(file_path)
        if category == "Unknown":
            return False, True, [f"Unknown category for {file_path}"], []

        schema = load_schema(category, file_path)
        errors, warnings, categories = _validate_json_file(file_path, schema, category)

        is_valid = len(errors) == 0
        blocking = categories.get("blocking", [])
        non_blocking = categories.get("non_blocking", [])
        # Include warnings in non_blocking for completeness
        non_blocking_set = set(non_blocking)
        for w in warnings:
            if w not in non_blocking_set:
                non_blocking.append(w)
        has_blocking = len(blocking) > 0
        return is_valid, has_blocking, blocking, non_blocking
    except Exception as e:
        return False, True, [f"Validation failed: {e}"], []


def has_todos(data: dict) -> bool:
    """Check if JSON contains TODO markers."""
    return "TODO" in json.dumps(data)


def needs_enrichment(data: dict, category: str) -> bool:
    """Check if file needs enrichment beyond validation errors.

    NOTE: Does NOT check flashcards count. The schema is the source of truth —
    if it doesn't require the field, this heuristic shouldn't contradict it.
    Checking flashcards caused an infinite loop where 12 family Position files
    were re-selected every run (schema doesn't require flashcards, so Claude
    never generates it, so this function always returned True).
    """
    if has_todos(data):
        return True

    # Answer-first SEO: Principles/Systems must carry a one-sentence `summary`.
    # It is OPTIONAL in the schema (so validation never hard-fails), but its
    # absence is treated as "needs enrichment" so the regenerate pipeline
    # backfills it via Claude. Self-terminating: once `summary` is present this
    # returns False again, so the file is skipped on subsequent runs.
    if category in ("Principles", "Systems") and not str(data.get("summary", "")).strip():
        return True

    # Check for placeholder outcomes (Transitions/Submissions).
    # `o.get("probability", 0) == 0` was the whole test here and a dict never equals
    # 0, so from the Q3 map migration onward this branch could only ever fire on the
    # "Unknown" half: every forked outcome, placeholder or not, read as finished.
    # Read the frames instead. An outcome with NO present cell is a placeholder for
    # the same reason a missing key is one, and an all-zero outcome is a placeholder
    # in whichever frames it exists — but a null cell is NOT zero, so it is not
    # evidence of a placeholder and is excluded by iter_cells rather than counted as 0.
    outcomes = data.get("outcomes", [])
    placeholder = False
    for o in outcomes:
        cells = [c for _, c in iter_cells(o.get("probability"))]
        ruleset_stats_inc("enrich_outcomes")
        ruleset_stats_inc("enrich_cells", len(cells))
        if "Unknown" in o.get("to", "") or not cells or all(c == 0 for c in cells):
            placeholder = True
    # The loop runs to the end on purpose: returning on the first hit would make the
    # coverage count depend on WHERE the first placeholder sits, and a counter that
    # under-reports is a counter you cannot put a floor under. The verdict is unchanged
    # (it is a plain OR over the outcomes).
    return placeholder


# =============================================================================
# TEMPLATE LOADING
# =============================================================================

# CARD1-S2-R1 (v1.303.0): a flashcard's `id` (its card key, scripts/_card_key.py) is never the model's to write, so the
# schema text the model is SHOWN leaves it out (the schema the output is VALIDATED against keeps it: get_template_path).
# `restore_questions` strips any id the model writes anyway; this only stops inviting one. tests/question_restore.py
# counts every property removed, template by template, against the ids the template declares.
_CARD_ID_SHOWN = re.compile(r'\n[ \t]*"id": \{\s*"type": "string",\s*"pattern": "\^\[0-9a-f\]\{8\}\$",\s*"description": "[^"]*"\s*\},')


def get_template_content(category: str, template_type: str = None) -> str:
    """Load the appropriate template file content, as the model is shown it (no card `id`: `_CARD_ID_SHOWN`)."""
    template_map = {
        "Positions": {
            "SINGLE": "templates/Positions/TEMPLATE-SINGLE.json",
            "DUAL": "templates/Positions/TEMPLATE-DUAL.json",
            "FAMILY": "templates/Positions/TEMPLATE-FAMILY.json",
        },
        "Transitions": {
            "SINGLE": "templates/Transitions.json",
            "DUAL": "templates/Transitions/TEMPLATE-DUAL.json",
        },
        "Submissions": {
            "SINGLE": "templates/Submissions.json",
            "DUAL": "templates/Submissions/TEMPLATE-DUAL.json",
            "FAMILY": "templates/Submissions/TEMPLATE-FAMILY.json",
        },
        "Principles": "templates/Principles.json",
        "Systems": "templates/Systems.json",
        "Learning": "templates/Learning.json",
    }

    if category == "Positions" and template_type:
        template_path = Path(template_map["Positions"].get(template_type, template_map["Positions"]["DUAL"]))
    elif category in ("Transitions", "Submissions"):
        # Prefer DUAL (attacker/defender) schema for new content
        t_type = template_type or "DUAL"
        template_path = Path(template_map[category].get(t_type, template_map[category]["DUAL"]))
    else:
        template_path = Path(template_map.get(category, template_map["Transitions"]["SINGLE"]))

    try:
        with open(template_path, 'r') as f:
            return _CARD_ID_SHOWN.sub("", f.read())
    except:
        return "Template not available"


def get_template_path(category: str, template_type: str = None) -> Path:
    """Get the path to a template schema file."""
    template_map = {
        "Positions": {
            "SINGLE": "templates/Positions/TEMPLATE-SINGLE.json",
            "DUAL": "templates/Positions/TEMPLATE-DUAL.json",
            "FAMILY": "templates/Positions/TEMPLATE-FAMILY.json",
        },
        "Transitions": {
            "SINGLE": "templates/Transitions.json",
            "DUAL": "templates/Transitions/TEMPLATE-DUAL.json",
        },
        "Submissions": {
            "SINGLE": "templates/Submissions.json",
            "DUAL": "templates/Submissions/TEMPLATE-DUAL.json",
            "FAMILY": "templates/Submissions/TEMPLATE-FAMILY.json",
        },
        "Principles": "templates/Principles.json",
        "Systems": "templates/Systems.json",
        "Learning": "templates/Learning.json",
    }

    if category == "Positions" and template_type:
        return Path(template_map["Positions"].get(template_type, template_map["Positions"]["DUAL"]))
    elif category in ("Transitions", "Submissions"):
        t_type = template_type or "DUAL"
        return Path(template_map[category].get(t_type, template_map[category]["DUAL"]))
    return Path(template_map.get(category, "templates/Transitions.json"))


def resolve_schema_refs(schema: dict) -> dict:
    """Recursively resolve $ref references within a JSON schema."""
    defs = schema.get("$defs", schema.get("definitions", {}))
    if not defs:
        return schema

    def _resolve(node):
        if isinstance(node, dict):
            if "$ref" in node:
                ref_path = node["$ref"]  # e.g. "#/$defs/role_schema"
                ref_name = ref_path.split("/")[-1]
                if ref_name in defs:
                    return _resolve(copy.deepcopy(defs[ref_name]))
                return node
            # Handle allOf with $ref (common in position_metrics)
            if "allOf" in node:
                merged = {}
                for item in node["allOf"]:
                    resolved_item = _resolve(item)
                    merged.update(resolved_item)
                # Preserve any keys outside allOf
                for k, v in node.items():
                    if k != "allOf":
                        merged[k] = _resolve(v)
                return merged
            return {k: _resolve(v) for k, v in node.items()}
        elif isinstance(node, list):
            return [_resolve(item) for item in node]
        return node

    resolved = _resolve(schema)
    resolved.pop("$defs", None)
    resolved.pop("definitions", None)
    return resolved


def build_response_schema(category: str, template_type: str = None) -> dict:
    """Build --json-schema using actual category template schema with resolved $refs."""
    schema_path = get_template_path(category, template_type)
    try:
        with open(schema_path, 'r') as f:
            category_schema = json.load(f)
        # Strip meta-fields Claude CLI won't understand
        for key in ("$schema", "$id", "title"):
            category_schema.pop(key, None)
        # Resolve $ref for Position DUAL/FAMILY/SINGLE
        category_schema = resolve_schema_refs(category_schema)
        # `products` is curated affiliate data — never authored by AI. Strip it from the
        # Systems response contract so the model literally cannot return or invent it.
        if category == "Systems" and isinstance(category_schema.get("properties"), dict):
            category_schema["properties"].pop("products", None)
            if isinstance(category_schema.get("required"), list):
                category_schema["required"] = [
                    r for r in category_schema["required"] if r != "products"
                ]
        # `clips` is curated film-study data (machine-verified YouTube IDs) — never
        # authored by AI. Strip it from root and every role block so the model cannot
        # return or invent it; the save path re-merges the original verbatim.
        if isinstance(category_schema.get("properties"), dict):
            props = category_schema["properties"]
            props.pop("clips", None)
            for role in ("top", "bottom", "attacker", "defender"):
                role_props = props.get(role)
                if isinstance(role_props, dict) and isinstance(role_props.get("properties"), dict):
                    role_props["properties"].pop("clips", None)
                    role_props["properties"].pop("escape_clips", None)  # same contract as clips
        # `answer_line` + `distractors` are curated one-line MC data (authored + verified
        # outside this pipeline). Strip from every flashcards-array item schema so the model
        # cannot return or invent them; restore_mc re-merges the original verbatim by question.
        def _strip_mc(node):
            if isinstance(node, dict):
                if (node.get("type") == "array" and isinstance(node.get("items"), dict)
                        and isinstance(node["items"].get("properties"), dict)
                        and "question" in node["items"]["properties"]):
                    node["items"]["properties"].pop("answer_line", None)
                    node["items"]["properties"].pop("distractors", None)
                for v in node.values():
                    _strip_mc(v)
            elif isinstance(node, list):
                for v in node:
                    _strip_mc(v)
        _strip_mc(category_schema)
    except Exception:
        category_schema = {"type": "object", "required": ["name"],
                          "properties": {"name": {"type": "string"}}}

    return {
        "type": "object",
        "properties": {
            "fixed_content": category_schema,
            "created_stubs": {"type": "array", "items": {"type": "object"}},
            "changes_summary": {"type": "array", "items": {"type": "string"}}
        },
        "required": ["fixed_content", "changes_summary"]
    }


# =============================================================================
# CATEGORY-SPECIFIC FIELD GUIDANCE (ported from bash)
# =============================================================================

def get_field_guidance(category: str, template_type: str, filename: str) -> str:
    """Get category-specific field guidance."""

    if category == "Positions":
        return f"""DETECTED TEMPLATE TYPE: {template_type}

REQUIRED NAME FIELDS:
- Set name = '{filename}' (MUST MATCH FILENAME EXACTLY)
- If {template_type} = DUAL or FAMILY:
  - Set bottom.name = '{filename} Bottom'
  - Set top.name = '{filename} Top'
- DO NOT include 'title' field (auto-generated from name in jinja)

VARIANT UNIQUENESS (required, 50 char max):
- Add variant_uniqueness field at root level
- Explain WHY this position's risk/energy differs strategically
- Example: 'Higher positioning trades stability for submission proximity'
- NOT just technical description, but strategic trade-off

TRANSITIONS FIELD (CRITICAL - unified state machine model):
- transitions[] is the ONLY transition field. No offensive_transitions, defensive_responses, or counter_transitions.
- Each entry: {{ "transition": "Technique Name", "attempt_probability": {{"gi": N, "nogi": N}} }}
- attempt_probability is per-ruleset. null in a frame means this move DOES NOT EXIST in that ruleset - never replace a null with 0 or with a number, never add a frame to a move that has none, and never move a value between frames.
- Within each frame, the NON-NULL attempt_probability cells MUST sum to 100% per role (top/bottom); null cells are excluded from that sum and a frame with no non-null cells is not summed at all
- top.transitions = what the practitioner does from the top role
- bottom.transitions = what the practitioner does from the bottom role
- SINGLE positions: transitions[] at root level (no top/bottom)

REFERENCES:
- related_content[] -> Use any content type (5-12 most relevant)
- ALWAYS use specific child variants when available (e.g., 'Mount Top' not 'Mount')"""

    elif category == "Transitions":
        return f"""REQUIRED NAME FIELD:
- Set name = '{filename}' (MUST MATCH FILENAME EXACTLY)
- DO NOT include 'title' field (auto-generated from name)

REFERENCES:
- from_position -> Use "Position/Role" format (e.g., "Mount/Top", "Closed Guard/Bottom")
- outcomes[].to -> Use Position names or "game-over" for submissions
- related_techniques[] -> Use Transition/Submission names (select 6-15 most relevant)"""

    elif category == "Submissions":
        return f"""REQUIRED NAME FIELD:
- Set name = '{filename}' (MUST MATCH FILENAME EXACTLY)
- DO NOT include 'title' field (auto-generated from name)

REFERENCES (ALL REQUIRED for good SEO):
- from_positions[] -> Array of Position name strings (2-10 positions where you can apply this submission)
- related_submissions[] -> Array of Submission name strings (3-15 submissions that chain or relate)
- related_content[] -> Array of objects with name/relationship (3-12 items, any type)

SAFETY REQUIREMENTS:
- safety_considerations must be comprehensive (100+ chars)
- Include injury risks with severity
- Document tap signals and release protocol"""

    elif category == "Principles":
        return f"""REQUIRED NAME FIELD:
- Set name = '{filename}' (MUST MATCH FILENAME EXACTLY)
- DO NOT include 'title' field (auto-generated from name)

REFERENCES:
- application_contexts[].context -> Position or scenario names where principle applies
- principle_relationships[].principle_name -> Other Principle names (MUST exist in valid references)
- related_content[] -> Array of objects with name/content_type/relationship (3-15 items, any type)

KEY FIELDS:
- description: One plain sentence describing the principle (70-160 characters), without promotional copy.
- summary: ONE self-contained definition sentence (~15-35 words, at most 260 characters). Explain what the principle means directly.
- overview: 1-2 practical sentences (40-320 characters). Add an application cue; do not repeat the summary, introduce history, or praise the principle.
- key_principles: 3-5 distinct actionable points, at most 160 characters each. Put the most useful first.
- application_contexts: 3-5 distinct examples; name a position or situation and give one concrete action (at most 240 characters).
- common_errors: 3-4 distinct mistakes; short label (90 characters), consequence (160), and practical correction (200).
- training_approaches: 2-3 focused drills; short name (80 characters), setup/action/reset or stop condition (260), and focus (120). Start with the easiest useful drill. Use cooperative recognition and control practice for submissions; do not prescribe resisted joint or neck finishes or near-tap exposure.
- component_skills: 5-8 discrete sub-skills with 50+ char descriptions
- decision_framework: 6-8 steps for applying the principle
- developmental_metrics: Exactly 4 levels (Beginner/Intermediate/Advanced/Expert)"""

    elif category == "Systems":
        return f"""Keep name = '{filename}' and graph references stable. Follow templates/Systems.json.
Author a concise search summary and one substantive course overview: advertised instruction, fit,
coverage and limitations. No reader homework, study exercises, start_here or filler quotas.
Optional alternatives use exact existing System names with a specific reason, never guessed URLs.
Never invent source checks, media IDs, playback verification, proficiency metrics or timelines.
Omit unsupported legacy sections. Preserve curated products without modification."""

    elif category == "Learning":
        return f"""REQUIRED NAME FIELD:
- Set name = '{filename}' (MUST MATCH FILENAME EXACTLY)
- Optional display_title simplifies the reader-facing title; never rename the canonical name or file

CATEGORY FIELD:
- category: Must be one of "Strategy", "Training", or "Competition"

REFERENCES:
- related_content[] -> Array of objects with name/content_type/relationship (3-15 items)
- content_type must be one of: Position, Transition, Submission, Principle, System, Learning
- references[] -> Optional array of external citations with title/author/url

KEY FIELDS:
- summary: One practical sentence, at most 260 characters
- overview: One or two sentences, 30-450 characters, adding context or a useful limitation
- key_takeaways: 3-5 distinct, specific points; omit motivational padding
- bjj_applications: 2-4 recognizable mat situations with scenario/application/outcome; no guaranteed results
- common_mistakes: 1-3 items with mistake/consequence/correction
- training_exercises: 1-2 items with name/description/focus; specify setup, action, reset or stop conditions
- knowledge_assessment: Optional, at most 4 useful question/answer pairs; not a scored deck
- references: Only relevant sources actually checked; omit decorative or unverifiable citations"""

    return f"Set name = '{filename}' (MUST MATCH FILENAME EXACTLY)"


# =============================================================================
# COMMON PROMPT SECTIONS
# =============================================================================

REFERENCE_FORMAT_RULES = """
REFERENCE FORMAT (CRITICAL - Hub-and-Spoke Architecture):
- These rules govern REFERENCES TO OTHER ENTITIES (related_content[], related_submissions[],
  transition targets, etc.) ONLY. They DO NOT apply to this entity's own top-level `name`,
  which must stay verbatim (see REQUIREMENTS).
- Use ONLY the base filename (no paths, no extensions): 'Inside Ashi-Garami', 'Deep Half Guard'
- NEVER use Category/Name format: 'Positions/Inside Ashi-Garami' ❌
- NEVER use folder paths with slashes ❌
- NEVER use parent folder prefixes ❌
- For nested files in subfolders, use ONLY the final filename part
- The validator resolves categories and nested paths automatically
- Wikilinks are flat: [[Inside Ashi-Garami]] not nested paths

EXAMPLES:
✓ CORRECT: {"name": "Inside Ashi-Garami", "content_type": "Position"}
✓ CORRECT: {"name": "Deep Half Guard", "content_type": "Position"}
✓ CORRECT: {"name": "Honey Hole", "content_type": "Position"}
✗ WRONG: {"name": "Ashi Garami/Inside Ashi-Garami", "content_type": "Position"}
✗ WRONG: {"name": "Half Guard/Deep Half Guard", "content_type": "Position"}
✗ WRONG: {"name": "Positions/Ashi Garami/Honey Hole", "content_type": "Position"}
"""

# ARCHETYPES, NEVER NAMED PEOPLE (CARD1-S1a; the owner's rule): the three perspectives were three real coaches until v1.301.4.
EXPERT_GUIDELINES = """
EXPERT GUIDELINES:
1. Systems-coach perspective: Emphasize systematic technical precision, biomechanical analysis, and theoretical frameworks
2. Competition-coach perspective: Focus on high-percentage techniques, competition-proven methods, and winning strategies
3. Innovator perspective: Include innovative variations, alternative no-gi systems, and creative applications

CRITICAL DESCRIPTION RULES:
- Write descriptions in your own expert voice
- DO NOT mention "Expert insights from Danaher, Ryan, and Bravo" or similar phrases
- DO NOT reference specific instructors in the description field
- Focus on the technique/position itself, not who teaches it
- Keep descriptions concise and focused on what users will learn
"""

REQUIREMENTS_SECTION = """
REQUIREMENTS:
- Return ONLY valid JSON (no markdown, no explanations)
- Fix ALL validation errors listed above
- Fill all TODO values with realistic, expert-level content
- Fix all broken references using ONLY flat names from the valid reference lists above
- For Position references: ALWAYS use specific child variant names when available (e.g., 'Mount Top' not 'Mount')
- Match the TEMPLATE structure exactly
- Author a root-level `summary`: ONE self-contained sentence (~15-40 words) that directly DEFINES this entity (answer-first — AI answer engines quote the first sentence). It must read standalone and be distinct from `overview`, which must NOT repeat it.
- PRESERVE the existing graph structure: never drop or rename `transitions[]` entries (positions), and never change `from_position` or drop `outcomes[].to` targets (transitions/submissions). Probabilities may be retuned (sum=100), but graph edges must not be removed.
- NEVER change this entity's own top-level `name`. For a nested submission variant (file lives in a `<Family>/` subfolder), `name` MUST stay the FULL `"<Family> from <Position>"` form (e.g. "Americana from Mount") — do NOT shorten it to the filename (e.g. "from Mount"). The graph keys submissions by this `name`; shortening it collides every family's same-position variant onto one node and breaks aggregation and edges.
- All content must be technically accurate and reflect BJJ best practices
- Safety sections must be comprehensive (especially for submissions)
- DO NOT add, remove, or modify any `clips` field (root or role-nested) — it is curated, machine-verified film-study data managed outside this pipeline and must be omitted from your output entirely (it is re-merged automatically)
- DO NOT add, remove, or modify any `answer_line` or `distractors` field on any flashcard — they are curated one-line multiple-choice data managed outside this pipeline and must be omitted from your output entirely (they are re-merged automatically)
"""


# =============================================================================
# DOMAIN-SPECIFIC PROMPTS
# =============================================================================

# FLASHCARDS ARE ADDED, NEVER REWORDED (CARD1-S1a, v1.301.4; the orchestrator's ruling on CARD1). A card's progress (its
# grade and its review schedule, for every player) is keyed by a hash of its exact question text, so a reworded question
# resets that card for everyone, and the old row is left behind for good (DUE1, CARD1: the v1.182.2 rewrite orphaned
# 10,679 questions). Until the card key ships (CARD1 slice 2: a card keeps its key through a rewording), every flashcards
# section below tells the bot to KEEP each existing question character for character and only ADD, with new questions at
# 70 characters or fewer (the schema's hard 100 stays, while older cards are over 70; since WORD1's ratchet the count of
# playable questions over 70 may only fall: scripts/check_question_length.py, ci-validate). Pinned by
# tests/content_bot_prompts.test.mjs.
# EVERY *_PROMPT below is a str.format TEMPLATE: `{name}` is a substitution and a
# literal brace must be DOUBLED. A single `{` in prose does not fail at import — it
# fails inside build_prompt, on every file of that category, with the unhelpful
# "Invalid format specifier". Adding the {gi,nogi} null rule to the position prompt
# did exactly that. check_prompt_templates() (called from main) is the guard.
POSITION_PROMPT = '''You are an expert Brazilian Jiu-Jitsu black belt instructor creating content for purple/brown belt practitioners (4-5x/week serious hobbyists).

## Position: {file_path}
## Template Type: {template_type}

## TEMPLATE STRUCTURE (follow this format exactly):
```json
{template_content}
```

## Current Content (fix TODOs and validation errors):
```json
{content}
```

## Validation Errors to Fix:
{validation_errors}

## FIELD GUIDANCE:
{field_guidance}

## Tasks:

### 1. Fix All Validation Errors
{error_guidance}

### 2. Preserve transitions; review attempt_probability
- PRESERVE every existing entry in `transitions[]`. Dropping one RE-ORPHANS a submission and is NOT allowed — keep all original transition names for both roles.
- You MAY re-tune `attempt_probability` to reflect realistic training choices, but every original transition must remain and, within each ruleset frame, the non-null values MUST sum to exactly 100% per role (top/bottom).
- `attempt_probability` is `{{"gi": N, "nogi": N}}`. A null cell means this move DOES NOT EXIST in that ruleset, which is NOT the same as 0 (exists, ~never attempted): keep every null exactly where it is, never fill one in, and never null one that carries a number.
- Do NOT invent transitions that lack a content file; only adjust probabilities across the existing set.

### 3. Add flashcards (8-12 Q&A pairs in all)
- KEEP every existing flashcard's `question` EXACTLY as it is written, character for character: never reword, shorten, merge, split or delete an existing question. A changed question resets every player's progress on that card. You may correct an existing card's `answer`.
- ADD new flashcards only to bring the deck to 8-12 in all.
- Each NEW question: one clear question, 70 characters or fewer, always: ci-validate's question-length ratchet fails a new playable question over 70.
- Each NEW question names the position or move it is about first, then a colon ("Kimura from Side Control: when do you tap?"), never "this position" or "this technique": the same words on two decks are one card to the app, so two answers under one question credit each other (SHARE1; scripts/check_shared_questions.py fails it).
**Focus: RETENTION (maintaining this stable position)**

**Mix of question types (50/50):**
- SCENARIO: "Your opponent starts to bridge - what adjustment do you make?"
- RECALL: "What are the essential grips for maintaining this position?"

**Required topics:**
1. Weight distribution for maintaining position
2. Base fundamentals and common errors
3. Shutting down primary escape
4. Grip priorities
5. Pressure application
6. Anticipating movement (scenario-based)
7. Energy management
8. Recovery after partial escape

## Valid References by Category (ONLY use names from these lists):

**Positions ({positions_count} available):**
{positions_list}

**Transitions ({transitions_count} available):**
{transitions_list}

**Submissions ({submissions_count} available):**
{submissions_list}

{reference_format_rules}

## Related Context Files:
{context_content}

{expert_guidelines}

{requirements_section}

## Output Format:
Return ONLY valid JSON (no markdown, no explanation):
```json
{{
  "fixed_content": {{ ... the complete fixed JSON matching template structure ... }},
  "created_stubs": [{{ "name": "...", "from_position": "...", "content": {{...}} }}],
  "changes_summary": ["Description of change 1", "Description of change 2"]
}}
```
'''

TRANSITION_PROMPT = '''You are an expert Brazilian Jiu-Jitsu black belt instructor creating content for purple/brown belt practitioners (4-5x/week serious hobbyists).

## Transition: {file_path}

## TEMPLATE STRUCTURE (follow this format exactly):
```json
{template_content}
```

## Current Content (fix TODOs and validation errors):
```json
{content}
```

## Validation Errors to Fix:
{validation_errors}

## FIELD GUIDANCE:
{field_guidance}

## Tasks:

### 1. Fix All Validation Errors
{error_guidance}

### 2. Review outcomes Array
Each transition has probabilistic outcomes:
- `success`: Technique works, reach target position
- `failure`: Technique fails, stay in place or regress
- `counter`: Opponent counters, you end up worse

Probabilities MUST sum to 100%.

### 2b. State Machine Modeling Rules (CRITICAL)
Transitions model THREE types of technique attempts. Classify this transition correctly:

**Type A - Direct Submissions** (outcome includes "game-over"):
- No distinct control position before the finish. Squeeze/lock and opponent taps.
- Example: "Americana from Mount" → game-over (55%), Mount (30%), Half Guard (15%)
- Applies to: Americana, Ezekiel, Cross Collar Choke, Wristlock from specific positions

**Type B - Submission Setups** (outcome leads to a Control position, NOT game-over):
- There IS a distinct control position where danger escalates before the finish.
- Example: "Armbar from Mount" → Armbar Control (55%), Mount (30%), Closed Guard (15%)
- The FINISH transition (e.g., "Armbar Finish") is separate and leads to game-over.
- Applies to: Armbar setup, Triangle setup, Omoplata setup, RNC setup, Bow and Arrow setup

**Type C - Positional Control Tools** (outcome leads to better position, NEVER game-over):
- A grip or entanglement that forces transitions but doesn't directly threaten submission.
- Example: "Kimura Trap from Bottom" → Kimura Trap (60%), Mount/Bottom (25%), Half Guard (15%)
- Applies to: Kimura Trap, Lockdown, Overhook Control, Guard retention grips

**RULES:**
- `from_position` MUST use "Position/Role" format: "Mount/Top", "Closed Guard/Bottom"
- Position-dependent techniques MUST include starting position in name: "Americana from Mount", NOT just "Americana"
- `outcomes[].to` MUST reference existing Position names (from the valid references list) or "game-over"
- Only Type A transitions may have "game-over" in outcomes

### 3. Add flashcards (8-12 Q&A pairs in all)
- KEEP every existing flashcard's `question` EXACTLY as it is written, character for character: never reword, shorten, merge, split or delete an existing question. A changed question resets every player's progress on that card. You may correct an existing card's `answer`.
- ADD new flashcards only to bring the deck to 8-12 in all.
- Each NEW question: one clear question, 70 characters or fewer, always: ci-validate's question-length ratchet fails a new playable question over 70.
- Each NEW question names the position or move it is about first, then a colon ("Kimura from Side Control: when do you tap?"), never "this position" or "this technique": the same words on two decks are one card to the app, so two answers under one question credit each other (SHARE1; scripts/check_shared_questions.py fails it).
**Focus: EXECUTION (performing the motion)**

**Mix of question types (50/50):**
- SCENARIO: "Your opponent posts their hand - how do you adjust?"
- RECALL: "What is the most critical hip movement in this technique?"

**Required topics:**
1. Optimal timing window
2. Entry requirements (conditions that must exist)
3. Critical mechanical detail
4. Common failure points
5. Grip requirements
6. Direction of force
7. Opponent's likely defense (scenario)
8. Chain attacks if blocked

## Valid References by Category (ONLY use names from these lists):

**Positions ({positions_count} available):**
{positions_list}

**Transitions ({transitions_count} available):**
{transitions_list}

**Submissions ({submissions_count} available):**
{submissions_list}

{reference_format_rules}

## Related Context Files:
{context_content}

{expert_guidelines}

{requirements_section}

## Output Format:
Return ONLY valid JSON (no markdown, no explanation):
```json
{{
  "fixed_content": {{ ... the complete fixed JSON matching template structure ... }},
  "changes_summary": ["Change 1", "Change 2"]
}}
```
'''

SUBMISSION_PROMPT = '''You are an expert Brazilian Jiu-Jitsu black belt instructor creating content for purple/brown belt practitioners (4-5x/week serious hobbyists).

## Submission: {file_path}

## TEMPLATE STRUCTURE (follow this format exactly):
```json
{template_content}
```

## Current Content (fix TODOs and validation errors):
```json
{content}
```

## Validation Errors to Fix:
{validation_errors}

## FIELD GUIDANCE:
{field_guidance}

## Tasks:

### 1. Fix All Validation Errors
{error_guidance}

### 2. Review outcomes Array
Submissions MUST have:
- One outcome to "game-over" (success - opponent taps)
- At least one other outcome (escape/counter)

Probabilities MUST sum to 100%.

### 3. Add flashcards (8-12 Q&A pairs in all)
- KEEP every existing flashcard's `question` EXACTLY as it is written, character for character: never reword, shorten, merge, split or delete an existing question. A changed question resets every player's progress on that card. You may correct an existing card's `answer`.
- ADD new flashcards only to bring the deck to 8-12 in all.
- Each NEW question: one clear question, 70 characters or fewer, always: ci-validate's question-length ratchet fails a new playable question over 70.
- Each NEW question names the position or move it is about first, then a colon ("Kimura from Side Control: when do you tap?"), never "this position" or "this technique": the same words on two decks are one card to the app, so two answers under one question credit each other (SHARE1; scripts/check_shared_questions.py fails it).
**Focus: FINISHING (mechanics that cause the tap)**

**Mix of question types (50/50):**
- SCENARIO: "Your opponent starts to posture up - what adjustment prevents escape?"
- RECALL: "What anatomical structure does this submission attack?"

**Required topics:**
1. Anatomical target
2. Breaking point indicators
3. Control requirements before finish
4. Point of no escape
5. Common finishing errors
6. Grip adjustments during finish
7. Safety/injury awareness
8. Competition finishing strategies

### 4. Verify Safety Section
Ensure safety_considerations covers:
- Injury risks with severity
- Tap signals
- Release protocol
- Training restrictions

## Valid References by Category (ONLY use names from these lists):

**Positions ({positions_count} available):**
{positions_list}

**Transitions ({transitions_count} available):**
{transitions_list}

**Submissions ({submissions_count} available):**
{submissions_list}

{reference_format_rules}

## Related Context Files:
{context_content}

{expert_guidelines}

{requirements_section}

## Output Format:
Return ONLY valid JSON (no markdown, no explanation):
```json
{{
  "fixed_content": {{ ... the complete fixed JSON matching template structure ... }},
  "safety_notes": ["Any additional safety considerations"],
  "changes_summary": ["Change 1", "Change 2"]
}}
```
'''


PRINCIPLES_PROMPT = '''You are an expert Brazilian Jiu-Jitsu black belt instructor creating content for purple/brown belt practitioners (4-5x/week serious hobbyists).

## Principle: {file_path}

## TEMPLATE STRUCTURE (follow this format exactly):
```json
{template_content}
```

## Current Content (fix TODOs and validation errors):
```json
{content}
```

## Validation Errors to Fix:
{validation_errors}

## FIELD GUIDANCE:
{field_guidance}

## Tasks:

### 1. Fix All Validation Errors
{error_guidance}

### 2. Ensure Cross-Position Application
- application_contexts[] should reference real positions from the valid references list
- principle_relationships[].principle_name MUST reference existing Principles

### 3. Review Content Quality
- Follow the concise section counts and length limits in FIELD GUIDANCE and the schema.
- Write practical, principle-specific copy. Remove generic praise, origin stories, and repeated explanations.
- Put the most useful points, examples, mistakes, and drills first; the sidebar previews these entries.
- component_skills descriptions must be 50+ characters each
- decision_framework should have 6-8 actionable steps
- developmental_metrics must have exactly 4 levels with 3+ observable behaviors each

### 4. Define the Principle Directly
- Write one self-contained `summary` sentence (~15-35 words, at most 260 characters) explaining what the principle means.
- Use natural wording for the name; do not force every definition into the same sentence pattern.
- The `overview` adds a practical application cue in 1-2 sentences (40-320 characters), without repeating the definition or adding history.

### 5. Author flashcards (6-12 Q&A pairs — REQUIRED for the training deck)
- Add a `flashcards` array of 6-12 {{question, answer}} pairs covering recognition, application, key mechanics, and common errors of this principle.
- KEEP every existing flashcard's `question` EXACTLY as it is written, character for character: never reword, shorten, merge, split or delete an existing question. A changed question resets every player's progress on that card. You may correct an existing card's `answer`.
- ADD new flashcards only to bring the deck to 6-12 in all. Each NEW question: one clear question, 70 characters or fewer, always: ci-validate's question-length ratchet fails a new playable question over 70.
- Each `answer` must be 50+ characters and self-contained; each `question` ends with "?".

## Valid References by Category (ONLY use names from these lists):

**Positions ({positions_count} available):**
{positions_list}

**Transitions ({transitions_count} available):**
{transitions_list}

**Submissions ({submissions_count} available):**
{submissions_list}

**Principles ({principles_count} available):**
{principles_list}

**Systems ({systems_count} available):**
{systems_list}

{reference_format_rules}

{expert_guidelines}

{requirements_section}

## Output Format:
Return ONLY valid JSON (no markdown, no explanation):
```json
{{
  "fixed_content": {{ ... the complete fixed JSON matching template structure ... }},
  "changes_summary": ["Change 1", "Change 2"]
}}
```
'''

SYSTEMS_PROMPT = '''You are an AI editor preparing an independent BJJGraph course or topic guide, not a credentialed instructor.
System: {file_path}
Schema: {template_content}
Current source: {content}
Validation errors: {validation_errors}
Field guidance: {field_guidance}

Use public primary evidence actually inspected. A listing establishes advertised scope only.
Do not invent mechanics, drills, resistance ladders, performance rates, mastery timelines,
source check dates, preview URLs, playback verification, course ownership or human review.
Do not invent homework, observation tasks or drills; remove start_here without relocating it.
Sources may be empty only for a topic guide flagged for root review. Do not fabricate evidence
to satisfy required fields. If evidence cannot be checked, leave the requested rewrite for review.
Keep stable identity, aliases/family and graph references. Clarify related references are not
necessarily taught by a linked course. Write one natural substantive overview, not a repeated
summary. Optional alternatives use exact existing System names and specific reasons; no quotas.
Preserve source evidence and verification dates unless actually rechecked. Sources render last.
Optional legacy sections and flashcards have no quotas; delete unsupported repetitive scaffolding.
Do not add/remove/modify products; omit them from output (the save path restores curated data).
Preview is optional: use the exact official product introduction or primary trailer, never a
guessed ID or an unrelated sample. Preserve the published allowlisted embed URL; the player
applies muted autoplay. When no exact intro is available, keep the verified product cover.
Only actual playback checks justify playback_verified_on; it is audit evidence, not a player
visibility gate. Page access is not playback evidence.

Valid references:
Positions: {positions_list}
Transitions: {transitions_list}
Submissions: {submissions_list}
Principles: {principles_list}
Systems: {systems_list}
{reference_format_rules}

Return only JSON with fixed_content (complete updated source) and changes_summary (list).
'''


LEARNING_PROMPT = '''Edit a concise BJJ learning article for regular practitioners. Keep introductory guides accessible to beginners. Use plain language and specific situations; do not invent an author persona, credentials, evidence, or training experience.

## Learning Article: {file_path}

## TEMPLATE STRUCTURE (follow this format exactly):
```json
{template_content}
```

## Current Content (fix TODOs and validation errors):
```json
{content}
```

## Validation Errors to Fix:
{validation_errors}

## FIELD GUIDANCE:
{field_guidance}

## Tasks:

### 1. Fix All Validation Errors
{error_guidance}

### 2. Ensure BJJ-Specific Application
- bjj_applications[] should reference real positions, transitions, and scenarios
- related_content[] names MUST reference existing content from the valid references
- Write original content — do NOT copy from external sources

### 3. Review Content Quality
- Organize the article around one practical question. Give overlapping topics distinct purposes.
- Summary states the useful point; the short overview adds a situation or limitation rather than repeating a definition.
- Takeaways identify decisions and observable actions, without generic motivation or padding.
- Exercises describe setup, action, and reset or stop conditions. Do not prescribe unsupported progression timelines or arbitrary success percentages.
- Remove rigid promises, invented precision, guaranteed outcomes, and unsupported claims. Preserve relevant checked sources; never invent citations or claim you reviewed material you did not inspect.
- Keep the complete content within the schema's editorial limits. There is no minimum article length to fill.

## Valid References by Category (ONLY use names from these lists):

**Positions ({positions_count} available):**
{positions_list}

**Transitions ({transitions_count} available):**
{transitions_list}

**Submissions ({submissions_count} available):**
{submissions_list}

**Principles ({principles_count} available):**
{principles_list}

**Systems ({systems_count} available):**
{systems_list}

**Learning ({learning_count} available):**
{learning_list}

{reference_format_rules}

{expert_guidelines}

{requirements_section}

## Output Format:
Return ONLY valid JSON (no markdown, no explanation):
```json
{{
  "fixed_content": {{ ... the complete fixed JSON matching template structure ... }},
  "changes_summary": ["Change 1", "Change 2"]
}}
```
'''


def build_prompt(file_path: Path, data: dict, validation_errors: str, refs: Dict[str, List[str]]) -> str:
    """Build the appropriate prompt for a file."""
    category = detect_category(file_path)
    filename = file_path.stem

    # Get context
    context_files, context_desc = get_related_context(file_path, data)
    context_content = context_desc
    for cf in context_files:
        try:
            with open(cf, 'r') as f:
                ctx_data = f.read()
            context_content += f"\n\n### {cf.name}:\n```json\n{ctx_data}\n```"
        except:
            pass

    # Build reference strings (limit to avoid token explosion)
    positions_str = ", ".join(refs["positions"][:100])
    transitions_str = ", ".join(refs["transitions"][:100])
    submissions_str = ", ".join(refs["submissions"][:50])
    principles_str = ", ".join(refs["principles"][:50])
    systems_str = ", ".join(refs["systems"][:50])
    learning_str = ", ".join(refs.get("learning", [])[:50])

    # Error guidance based on validation output
    error_guidance = ""
    if "Broken link" in validation_errors:
        error_guidance += "- Fix broken wikilinks using ONLY names from the valid reference lists\n"
    if "sum to 100" in validation_errors:
        error_guidance += ("- Fix probability values so that, WITHIN EACH ruleset frame, the "
                           "non-null cells sum to exactly 100%. A null cell means the edge does "
                           "not exist in that ruleset: leave it null, never fill it with 0.\n")
    if "Missing required" in validation_errors:
        error_guidance += "- Add all missing required fields\n"
    if not error_guidance:
        error_guidance = "- Fix any structural or content issues noted above"

    # Common parameters for all prompts
    common_params = {
        "file_path": str(file_path),
        "content": json.dumps(data, indent=2),
        "validation_errors": validation_errors or "None - file is valid but needs enrichment",
        "error_guidance": error_guidance,
        "filename": filename,
        "positions_list": positions_str,
        "transitions_list": transitions_str,
        "submissions_list": submissions_str,
        "principles_list": principles_str,
        "systems_list": systems_str,
        "learning_list": learning_str,
        "positions_count": len(refs["positions"]),
        "transitions_count": len(refs["transitions"]),
        "submissions_count": len(refs["submissions"]),
        "principles_count": len(refs["principles"]),
        "systems_count": len(refs["systems"]),
        "learning_count": len(refs.get("learning", [])),
        "context_content": context_content,
        "reference_format_rules": REFERENCE_FORMAT_RULES,
        "expert_guidelines": EXPERT_GUIDELINES,
        "requirements_section": REQUIREMENTS_SECTION,
    }

    # Select prompt template
    if category == "Positions":
        template_type = detect_position_template(file_path)
        common_params["template_type"] = template_type
        common_params["template_content"] = get_template_content("Positions", template_type)
        common_params["field_guidance"] = get_field_guidance("Positions", template_type, filename)
        return POSITION_PROMPT.format(**common_params)

    elif category == "Transitions":
        common_params["template_content"] = get_template_content("Transitions")
        common_params["field_guidance"] = get_field_guidance("Transitions", None, filename)
        return TRANSITION_PROMPT.format(**common_params)

    elif category == "Submissions":
        common_params["template_content"] = get_template_content("Submissions")
        common_params["field_guidance"] = get_field_guidance("Submissions", None, filename)
        return SUBMISSION_PROMPT.format(**common_params)

    elif category == "Principles":
        common_params["template_content"] = get_template_content("Principles")
        common_params["field_guidance"] = get_field_guidance("Principles", None, filename)
        return PRINCIPLES_PROMPT.format(**common_params)

    elif category == "Systems":
        common_params["template_content"] = get_template_content("Systems")
        common_params["field_guidance"] = get_field_guidance("Systems", None, filename)
        return SYSTEMS_PROMPT.format(**common_params)

    elif category == "Learning":
        common_params["template_content"] = get_template_content("Learning")
        common_params["field_guidance"] = get_field_guidance("Learning", None, filename)
        return LEARNING_PROMPT.format(**common_params)

    # Fallback to Transitions
    common_params["template_content"] = get_template_content("Transitions")
    common_params["field_guidance"] = get_field_guidance("Transitions", None, filename)
    return TRANSITION_PROMPT.format(**common_params)


# =============================================================================
# CLAUDE INTERACTION
# =============================================================================

def call_claude(prompt: str, response_schema: dict, timeout: int = 1800,
                auth_abort: Optional[ClaudeAuthAbort] = None) -> Tuple[Optional[str], Optional[str]]:
    """Structured Claude inference via the shared helper (scripts/claude_infer.py):
    read-only tools (explore but never write), a forced structured-output contract, and
    usage-limit backoff. Returns (structured_json_str, None) or (None, error)."""
    return _infer_call_claude(prompt, response_schema, CLAUDE_MODEL, CLAUDE_EFFORT,
                             timeout=timeout, log=tprint, auth_abort=auth_abort)


def extract_json_from_response(response: str) -> Tuple[Optional[dict], Optional[str]]:
    """Extract JSON from Claude's response."""
    # Try direct parse
    try:
        return json.loads(response), None
    except:
        pass

    # Try code block extraction
    patterns = [
        r'```json\s*([\s\S]*?)\s*```',
        r'```\s*([\s\S]*?)\s*```',
    ]

    for pattern in patterns:
        matches = re.findall(pattern, response)
        for match in matches:
            try:
                return json.loads(match), None
            except:
                continue

    # Try finding raw JSON object
    try:
        start = response.find('{')
        end = response.rfind('}') + 1
        if start >= 0 and end > start:
            return json.loads(response[start:end]), None
    except:
        pass

    return None, "Could not extract valid JSON from response"


# =============================================================================
# STUB CREATION
# =============================================================================

def transition_exists(name: str, from_position: str, refs: Dict[str, List[str]]) -> bool:
    """Check if a transition already exists (considering from_position uniqueness)."""
    # Check if exact name exists
    if name in refs["transitions"]:
        # Load the file to check from_position
        trans_path = find_file_by_name(name, "Transitions")
        if trans_path:
            try:
                with open(trans_path, 'r') as f:
                    existing_data = json.load(f)
                existing_from = existing_data.get("from_position", "")
                # Same name AND same from_position = duplicate
                if existing_from == from_position:
                    return True
            except:
                pass
    return False


def create_transition_stub(name: str, from_position: str, to_position: str = None) -> dict:
    """Create a minimal transition stub with attacker/defender structure."""
    failure_pos = from_position if '/' in from_position else f"{from_position}/Top"
    return {
        "name": name,
        "description": f"TODO: Add description for {name} - must be 140-160 characters for SEO meta description validation requirements here.",
        "tags": ["bjj", "technique", "TODO"],
        "from_position": from_position,
        "outcomes": [
            {"to": to_position or "TODO", "probability": 70, "result": "success"},
            {"to": failure_pos, "probability": 20, "result": "failure"},
            {"to": "TODO", "probability": 10, "result": "counter"}
        ],
        "success_rate": 50,
        "overview": "TODO: Add overview - this field requires at least 400 characters of content describing the technique with strategic context, biomechanical principles, and positional integration. The overview should cover the fundamental purpose of the technique, when it is most effective, common setups, and how it fits into the broader BJJ positional hierarchy. Include information about risk/reward tradeoffs and typical scenarios where this technique is applied at different skill levels.",
        "related_content": [
            {"name": "TODO", "relationship": "TODO"},
            {"name": "TODO", "relationship": "TODO"},
            {"name": "TODO", "relationship": "TODO"}
        ],
        "attacker": {
            "name": f"{name} Attacker",
            "description": f"TODO: Add attacker description for {name}, 140-160 characters: what you do and how it works, from this page's own steps",
            "overview": "TODO - attacker overview must be at least 200 characters describing the technique from the perspective of the person executing it.",
            "key_principles": ["TODO", "TODO", "TODO", "TODO", "TODO"],
            "setup_requirements": ["TODO", "TODO", "TODO", "TODO"],
            "execution_steps": [
                {"step_number": 1, "action": "TODO", "description": "TODO - each step description must be at least 50 characters long for validation"},
                {"step_number": 2, "action": "TODO", "description": "TODO - each step description must be at least 50 characters long for validation"},
                {"step_number": 3, "action": "TODO", "description": "TODO - each step description must be at least 50 characters long for validation"},
                {"step_number": 4, "action": "TODO", "description": "TODO - each step description must be at least 50 characters long for validation"},
                {"step_number": 5, "action": "TODO", "description": "TODO - each step description must be at least 50 characters long for validation"},
                {"step_number": 6, "action": "TODO", "description": "TODO - each step description must be at least 50 characters long for validation"}
            ],
            "common_counters": [
                {"counter": "TODO", "effectiveness": "Medium", "targets_outcome": "TODO"},
                {"counter": "TODO", "effectiveness": "Medium", "targets_outcome": "TODO"},
                {"counter": "TODO", "effectiveness": "Medium", "targets_outcome": "TODO"}
            ],
            "common_errors": [
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"},
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"},
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"},
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"},
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"}
            ],
            "training_progressions": [
                {"phase": "TODO", "focus": "TODO", "description": "TODO"},
                {"phase": "TODO", "focus": "TODO", "description": "TODO"},
                {"phase": "TODO", "focus": "TODO", "description": "TODO"},
                {"phase": "TODO", "focus": "TODO", "description": "TODO"}
            ],
            "flashcards": [
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"},
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"},
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"},
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"},
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"}
            ],
            "safety_considerations": "TODO: Add safety considerations - this field requires at least 100 characters describing safety precautions for this technique."
        },
        "defender": {
            "name": f"{name} Defender",
            "description": f"TODO: Add defender description for {name}, 140-160 characters: how you see it coming and what stops it",
            "overview": "TODO - defender overview must be at least 200 characters describing the technique from the perspective of the person defending against it.",
            "key_principles": ["TODO", "TODO", "TODO", "TODO", "TODO"],
            "recognition_cues": ["TODO", "TODO", "TODO"],
            "defensive_options": [
                {"action": "TODO", "when_to_use": "TODO", "targets_outcome": "TODO", "if_successful": "TODO", "risk": "TODO"},
                {"action": "TODO", "when_to_use": "TODO", "targets_outcome": "TODO", "if_successful": "TODO", "risk": "TODO"},
                {"action": "TODO", "when_to_use": "TODO", "targets_outcome": "TODO", "if_successful": "TODO", "risk": "TODO"}
            ],
            "favorable_outcomes": [
                {"outcome": "TODO", "how": "TODO"}
            ],
            "common_errors": [
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"},
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"},
                {"error": "TODO", "consequence": "TODO", "correction": "TODO"}
            ],
            "flashcards": [
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"},
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"},
                {"question": "TODO?", "answer": "TODO - this answer needs at least fifty characters to pass validation"}
            ],
            "training_progressions": [
                {"phase": "TODO", "focus": "TODO", "description": "TODO"},
                {"phase": "TODO", "focus": "TODO", "description": "TODO"},
                {"phase": "TODO", "focus": "TODO", "description": "TODO"}
            ]
        }
    }


def save_transition_stub(stub: dict) -> bool:
    """Save a transition stub to file."""
    name = stub["name"]
    file_path = TRANSITIONS_PATH / f"{name}.json"

    if file_path.exists():
        return False

    try:
        atomic_write_json(file_path, stub, indent=2, ensure_ascii=False)
        return True
    except Exception as e:
        stats_append_error(f"Failed to save stub {name}: {e}")
        return False


# =============================================================================
# FILE PROCESSING
# =============================================================================

def load_json(path: Path) -> Optional[dict]:
    """Load JSON file RAW (no ruleset reduce): process_file saves what it loads, and a
    reduced load would flatten divergent {gi,nogi} maps, destroying the gi frame (Q3+)."""
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        stats_append_error(f"Failed to load {path}: {e}")
        return None


def save_json(path: Path, data: dict) -> bool:
    """Save JSON file atomically."""
    try:
        atomic_write_json(path, data, indent=2, ensure_ascii=False)
        return True
    except Exception as e:
        stats_append_error(f"Failed to save {path}: {e}")
        return False


def _transition_names(data: dict) -> set:
    """Every transition name a Position references (outgoing graph edges), across roles."""
    names: set = set()
    lists = [r.get("transitions", []) for r in (data.get("top"), data.get("bottom")) if isinstance(r, dict)]
    lists.append(data.get("transitions", []))  # SINGLE positions keep transitions[] at root
    for lst in lists:
        if isinstance(lst, list):
            for t in lst:
                if isinstance(t, dict) and t.get("transition"):
                    names.add(t["transition"])
    return names


def check_structural_preservation(original: dict, fixed: dict, category: str) -> List[str]:
    """Blocking errors if the regen dropped graph structure that must survive.

    Positions: every original transition must remain — dropping one re-orphans a
    submission (the v1.36.7 orphan-connection work). Transitions/Submissions:
    from_position must be unchanged and no outcome `to` target dropped.
    attempt_probability MAY change; its sum=100 is enforced by the schema validator.
    """
    errors: List[str] = []
    if not isinstance(original, dict) or not isinstance(fixed, dict):
        return errors
    if category == "Positions":
        dropped = _transition_names(original) - _transition_names(fixed)
        if dropped:
            errors.append(
                "PRESERVATION: dropped transitions [" + ", ".join(sorted(dropped)) + "] — this "
                "re-orphans submissions. Restore EVERY original transition; you may retune "
                "attempt_probability but keep all transitions (sum=100 per role)."
            )
    elif category in ("Transitions", "Submissions"):
        of, nf = str(original.get("from_position", "")).strip(), str(fixed.get("from_position", "")).strip()
        if of and of != nf:
            errors.append(f"PRESERVATION: from_position changed '{of}' -> '{nf or '(missing)'}'; keep the original.")
        orig_to = {o.get("to") for o in original.get("outcomes", []) if isinstance(o, dict) and o.get("to")}
        dropped = {t for t in (orig_to - {o.get("to") for o in fixed.get("outcomes", []) if isinstance(o, dict)}) if t}
        if dropped:
            errors.append("PRESERVATION: dropped outcome targets [" + ", ".join(sorted(map(str, dropped))) + "]; keep the original graph edges.")
    elif category == "Systems":
        # `products` is curated affiliate data the AI must never alter. The save path
        # re-merges it from the original before this runs, so this is a sanity backstop.
        if original.get("products") != fixed.get("products"):
            errors.append(
                "PRESERVATION: 'products' is curated affiliate data and must not change; "
                "omit it from your output (it is re-merged automatically)."
            )
    # `clips` is curated film-study data the AI must never alter (any category). The
    # save path re-merges it via restore_clips before this runs — sanity backstop.
    def _clips_of(d, holder):
        block = d.get(holder) if holder else d
        return block.get("clips") if isinstance(block, dict) else None
    for holder in (None, "top", "bottom", "attacker", "defender"):
        if _clips_of(original, holder) != _clips_of(fixed, holder):
            where = f"{holder}.clips" if holder else "clips"
            errors.append(
                f"PRESERVATION: '{where}' is curated film-study data and must not change; "
                "omit it from your output (it is re-merged automatically)."
            )
    # Per-escape clips join on the printed card label, which compile_defenses derives from
    # defensive_options[].action. A reworded action would orphan its clip with no other sign.
    orig_defender = original.get("defender") if isinstance(original.get("defender"), dict) else {}
    fixed_defender = fixed.get("defender") if isinstance(fixed.get("defender"), dict) else {}
    if orig_defender.get("escape_clips") != fixed_defender.get("escape_clips"):
        errors.append(
            "PRESERVATION: 'defender.escape_clips' is curated film-study data and must not change; "
            "omit it from your output (it is re-merged automatically)."
        )
    elif fixed_defender.get("escape_clips"):
        from scripts._clips import escape_clip_join
        try:
            orphans = escape_clip_join(fixed)[1]
        except ValueError as exc:
            orphans = []
            errors.append(f"PRESERVATION: defensive_options compile no cards: {exc}")
        for row in orphans:
            errors.append(
                f"PRESERVATION: a defensive option's action was reworded so the card {row.get('escape')!r} "
                "no longer exists, and a curated clip is attached to it. Keep the opening words of that "
                "action exactly as they were."
            )
    return errors


# _largest_remainder_round is imported from scripts._prob_norm so this module and
# proofread_all_transitions.py share one correct normalizer (clamps negatives,
# rescales proportionally to sum 100, even-distributes the all-zero case).


def restore_attempt_probabilities(original: dict, fixed: dict) -> int:
    """Q3 curation-safety: `attempt_probability` is panel-calibrated occurrence data
    (real {gi,nogi} divergence). Re-merge the ORIGINAL values by (role, transition name)
    so an LLM refresh can never flatten or re-invent them. Transitions Claude newly adds
    keep their value (normalize_probabilities then re-fixes each frame's sum). Returns
    the number of values restored."""

    def containers(d):
        if not isinstance(d, dict):
            return
        for role in ("top", "bottom"):
            rd = d.get(role)
            if isinstance(rd, dict):
                yield role, rd.get("transitions")
        yield None, d.get("transitions")  # SINGLE/neutral root

    orig_idx = {}
    for role, trans in containers(original):
        if isinstance(trans, list):
            for t in trans:
                if isinstance(t, dict) and t.get("transition") and "attempt_probability" in t:
                    orig_idx[(role, t["transition"])] = t["attempt_probability"]

    restored = 0
    for role, trans in containers(fixed):
        if isinstance(trans, list):
            for t in trans:
                if isinstance(t, dict) and (role, t.get("transition")) in orig_idx:
                    ov = orig_idx[(role, t.get("transition"))]
                    if t.get("attempt_probability") != ov:
                        t["attempt_probability"] = ov
                        restored += 1
    return restored


def _flashcard_arrays(o, path=()):
    """Every flashcards array in a record, by its path: (path, list) for each key starting with "flashcards" whose value is
    a list, at any depth (the root, a role, a tier)."""
    out = []
    if isinstance(o, dict):
        for k, v in o.items():
            if k.startswith("flashcards") and isinstance(v, list):
                out.append((path + (k,), v))
            else:
                out.extend(_flashcard_arrays(v, path + (k,)))
    elif isinstance(o, list):
        for i, v in enumerate(o):
            out.extend(_flashcard_arrays(v, path + (i,)))
    return out


def _at(o, path):
    for k in path:
        if isinstance(o, dict) and k in o:
            o = o[k]
        elif isinstance(o, list) and isinstance(k, int) and 0 <= k < len(o):
            o = o[k]
        else:
            return None
    return o


# CARD1-S2 (v1.303.0): may the bot's rewording of an existing question stand, keyed by the card's id? NO until the
# orchestrator says so, with the prompt's "add, never reword" in the same change (tests/content_bot_prompts.test.mjs).
BOT_KEEPS_REWORDS = False


def _carry_id(card: dict, oc: dict | None, key: str | None = None) -> None:
    """A card's `id` is never the model's to write (CARD1-S2): an existing card keeps its original's id (put back if the
    model dropped or changed it; removed if the original had none), a NEW card carries none (its key is its question's
    hash), and a reworded card that is kept writes `key`, the key of the text it replaced."""
    if key is not None:
        card["id"] = key
    elif oc is not None and "id" in oc:
        card["id"] = oc["id"]
    else:
        card.pop("id", None)


def restore_questions(original: dict, fixed: dict, keep_rewords: bool | None = None) -> int:
    """Curation-safety (CARD1, v1.301.5; the orchestrator's ruling): an EXISTING flashcard's question is never changed by the
    bot. A card's progress, for every player, is keyed by its KEY (its `id`, else a hash of its question: scripts/
    _card_key.py), so a question reworded without its id resets that card for everyone. The prompt says so; this is what
    holds when the model does not listen. Pure: it edits `fixed` in place and returns how many existing questions it put
    back (or, kept, how many it gave their id).
    IDS (CARD1-S2, v1.303.0): every existing card leaves with its original's `id` (or none), and a new card with none
    (`_carry_id`). With `keep_rewords` (default `BOT_KEEPS_REWORDS`, off), a card reworded with its answer kept (step 2)
    keeps the model's question and writes `id: <the key of the text it replaced>`, so its players keep its progress; the
    weaker pairings (3, 4) are restored either way.

    Each flashcards array is paired with the ORIGINAL's array at the same path (a question shared by two arrays is restored
    in each on its own). In that array, an original card is matched to the model's, in this order:
      1. the same question text: kept as the model left it (its answer may have been corrected, which is allowed);
      2. the same answer, a different question: the model reworded it: the original question is put back, and counted;
      3. the same position (index), neither text kept: reworded with its answer: the original question AND answer are put
         back (so the card still answers its question), and counted;
      4. no card left to match: the model deleted it: the original card is put back whole, and counted.
    Existing cards keep their ORIGINAL order (a deck's positions stay stable); the model's NEW cards (matched to no original)
    follow, in the model's order. A whole array the model dropped comes back whole. Items that are not cards pass through.
    LAST, every card the original does not account for, in EVERY flashcards array of `fixed` (one the original lacks, one
    it held empty, at any depth), leaves with no id: the walk above sees only the original's non-empty arrays, so an id
    the model wrote in a new or empty array used to survive it, and the bot's PRs run no ci-validate (the PR #469 read,
    F1). An invented id is never removable after it ships, and two decks given the same one would share progress."""
    if not isinstance(fixed, dict):
        return 0
    if not isinstance(original, dict):
        original = {}
    from _card_key import card_key
    keep = BOT_KEEPS_REWORDS if keep_rewords is None else keep_rewords
    restored = 0
    carried = set()                                         # id() of every card that leaves as an original's
    for path, orig in _flashcard_arrays(original):
        ocards = [c for c in orig if isinstance(c, dict) and isinstance(c.get("question"), str)]
        if not ocards:
            continue
        parent = _at(fixed, path[:-1])
        if not isinstance(parent, (dict, list)):
            continue
        got = _at(fixed, path)
        if not isinstance(got, list):
            if isinstance(parent, dict):
                parent[path[-1]] = copy.deepcopy(orig)
                carried.update(id(c) for c in parent[path[-1]])
                restored += len(ocards)
            continue
        cards = [c for c in got if isinstance(c, dict) and isinstance(c.get("question"), str)]
        others = [c for c in got if not (isinstance(c, dict) and isinstance(c.get("question"), str))]
        used = [False] * len(cards)
        match = [None] * len(ocards)
        for i, oc in enumerate(ocards):                     # 1. the same question
            for j, c in enumerate(cards):
                if not used[j] and c["question"] == oc["question"]:
                    _carry_id(c, oc); match[i] = j; used[j] = True; break
        for i, oc in enumerate(ocards):                     # 2. the same answer: reworded
            if match[i] is not None or not oc.get("answer"):
                continue
            for j, c in enumerate(cards):
                if not used[j] and c.get("answer") == oc["answer"]:
                    if keep:
                        _carry_id(c, oc, card_key(oc))      # the reword stands, under the card's key
                    else:
                        c["question"] = oc["question"]; _carry_id(c, oc)
                    match[i] = j; used[j] = True; restored += 1; break
        for i, oc in enumerate(ocards):                     # 3. the same position: reworded with its answer
            if match[i] is not None:
                continue
            j = orig.index(oc) if oc in orig else i
            j = next((k for k, c in enumerate(cards) if c is got[j]), None) if j < len(got) else None
            if j is not None and not used[j]:
                cards[j]["question"] = oc["question"]
                if "answer" in oc:
                    cards[j]["answer"] = oc["answer"]
                _carry_id(cards[j], oc)
                match[i] = j; used[j] = True; restored += 1
        out = []
        for i, oc in enumerate(ocards):                     # 4. deleted: put back whole
            if match[i] is None:
                out.append(copy.deepcopy(oc)); restored += 1
            else:
                out.append(cards[match[i]])
            carried.add(id(out[-1]))
        for j, c in enumerate(cards):                       # the model's NEW cards: no id of the model's making
            if not used[j]:
                _carry_id(c, None); out.append(c)
        out.extend(others)
        got[:] = out
    for _path, arr in _flashcard_arrays(fixed):             # every card no original accounts for: no id, in ANY array
        for c in arr:
            if isinstance(c, dict) and isinstance(c.get("question"), str) and id(c) not in carried:
                _carry_id(c, None)
    return restored


def restore_escape_labels(original: dict, fixed: dict, category: str | None = None) -> int:
    """Curation-safety (EKEY1, v1.334.0): an EXISTING escape card's printed label is never changed by the bot. A player's
    answers on an escape card (the defender's way out of a submission) are filed under the card's KEY: its option's `id`,
    else the hash of its label, which `short_response` (scripts/submission_choices.py) clips from the opening words of
    `defender.defensive_options[].action`. So an action reworded so its label changes moves that card's row away from every
    player who answered it. Until EKEY1 nothing put such a reword back: only a CLIPPED card's was refused (953 of 1,049
    cards could be re-keyed by any Saturday run; none was). Pure: it edits `fixed` in place and returns how many options it
    put back. The rest of an action, and every other field of an option, stays the model's to improve.
    ONLY WHERE ESCAPE CARDS ARE MADE (EKEY1-R1, the PR #483 read, M3): a non-family submission with outcomes, the records
    `compile_choices` compiles; a transition's options (1,011 files carry them) make no card, so its words stay the model's.
    Each original option is matched to the model's, in this order: the same action text; the same LABEL (its words after the
    label improved); the same place with the same `targets_outcome`; the same `targets_outcome`, one option on each side.
    A matched option whose label the model changed gets the original's action back.
    IT REFUSES TO GUESS (EKEY1-R1, F1): when an original option is still unmatched and an unmatched model option leads to
    the same `targets_outcome`, that model option may be the original reworded after an insertion, a deletion or a move
    (821 of the 1,049 escapes share a destination with a sibling, so a place or a lone destination cannot tell), so the
    original `defensive_options` are put back WHOLE, ids and all: no player loses an answer, and the model's changes to
    this list are dropped for this run. An option the model simply deleted (nothing new at its destination) stays deleted:
    the gate counts it, as it counts a deleted card.
    Every option leaves with its original's `id` (or none), and a NEW option with none: an id is never the model's to write
    (the schema the model is shown leaves it out, `_CARD_ID_SHOWN`)."""
    if not isinstance(fixed, dict) or category != "Submissions":
        return 0
    if not isinstance(original, dict) or original.get("is_family") or not original.get("outcomes"):
        return 0
    from submission_choices import short_response
    odef = original.get("defender") if isinstance(original.get("defender"), dict) else {}
    fdef = fixed.get("defender") if isinstance(fixed.get("defender"), dict) else None
    orig = [o for o in (odef.get("defensive_options") or []) if isinstance(o, dict) and isinstance(o.get("action"), str)] \
        if isinstance(odef.get("defensive_options"), list) else []
    got = fdef.get("defensive_options") if fdef is not None else None
    if not isinstance(got, list) or not orig:
        return 0
    opts = [o for o in got if isinstance(o, dict) and isinstance(o.get("action"), str)]
    used, restored = [False] * len(opts), 0
    to = lambda o: o.get("targets_outcome")
    steps = (lambda i, j: opts[j]["action"] == orig[i]["action"],
             lambda i, j: short_response(opts[j]["action"]) == short_response(orig[i]["action"]),
             lambda i, j: i == j and to(opts[j]) == to(orig[i]),
             lambda i, j: to(opts[j]) == to(orig[i])
             and sum(1 for o in orig if to(o) == to(orig[i])) == 1
             and sum(1 for o in opts if to(o) == to(orig[i])) == 1)
    match = [None] * len(orig)
    for rule in steps:
        for i in range(len(orig)):
            if match[i] is not None:
                continue
            j = next((j for j in range(len(opts)) if not used[j] and rule(i, j)), None)
            if j is not None:
                match[i] = j; used[j] = True
    # the shape it cannot tell from a rewording: an original left over, and a model option left over at its destination
    if any(match[i] is None and any(not used[j] and to(opts[j]) == to(orig[i]) for j in range(len(opts))) for i in range(len(orig))):
        fdef["defensive_options"] = copy.deepcopy(odef["defensive_options"])
        return len(orig)
    for i, oc in enumerate(orig):
        j = match[i]
        if j is None:
            continue
        o = opts[j]
        if short_response(o["action"]) != short_response(oc["action"]):
            o["action"] = oc["action"]; restored += 1
        if "id" in oc:
            o["id"] = oc["id"]
        else:
            o.pop("id", None)
    for j, o in enumerate(opts):                            # the model's NEW options: no id of the model's making
        if not used[j]:
            o.pop("id", None)
    return restored


def restore_mc(original: dict, fixed: dict) -> int:
    """Curation-safety: one-line `answer_line` + graded `distractors` are curated MC data
    excluded from the AI response contract. Re-merge the ORIGINAL by flashcard question text
    (across root + role + tier flashcard arrays) so enrichment can never drop, reword, or
    invent them. Returns the number of MC fields restored/stripped."""
    if not isinstance(original, dict) or not isinstance(fixed, dict):
        return 0
    orig_by_q = {}

    def collect(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k.startswith("flashcards") and isinstance(v, list):
                    for c in v:
                        if isinstance(c, dict) and c.get("question"):
                            mc = {f: c[f] for f in ("answer_line", "distractors") if f in c}
                            orig_by_q[c["question"]] = mc
                else:
                    collect(v)
        elif isinstance(o, list):
            for v in o:
                collect(v)

    collect(original)
    n = 0

    def apply(o):
        nonlocal n
        if isinstance(o, dict):
            for k, v in o.items():
                if k.startswith("flashcards") and isinstance(v, list):
                    for c in v:
                        if not isinstance(c, dict):
                            continue
                        mc = orig_by_q.get(c.get("question"), {})
                        for f in ("answer_line", "distractors"):
                            if f in mc:
                                if c.get(f) != mc[f]:
                                    c[f] = mc[f]; n += 1
                            elif f in c:
                                c.pop(f); n += 1
                else:
                    apply(v)
        elif isinstance(o, list):
            for v in o:
                apply(v)

    apply(fixed)
    return n


def normalize_probabilities(data: dict, category: str) -> bool:
    """2D: rescale probabilities to sum EXACTLY 100 per group, preserving Claude's
    relative weighting — fixes only the sum so a near-miss never forces a retry.

    Positions: `attempt_probability` per role (top/bottom, or root for SINGLE).
    Transitions/Submissions: outcome `probability`. Returns True if it changed anything.
    """
    if not isinstance(data, dict):
        return False
    changed = False

    def fix_group(items, key):
        nonlocal changed
        if not isinstance(items, list) or not items:
            return
        # {gi,nogi} maps (Q3+: real divergence): normalize each frame independently.
        #
        # NULL IS NOT ZERO (scripts/_ruleset.py): a null cell means the move DOES NOT
        # EXIST in that ruleset, a 0 means it exists and is ~never attempted. This loop
        # used to run over RULESETS and coerce every cell with `float(c or 0)`, which
        # re-animated whatever the corpus had declared absent: an 11-move frame nulled
        # on purpose came back out of here as [10,9,9,9,9,9,9,9,9,9,9] summing to 100,
        # a distribution validate_graph_integrity then certifies. The authored nulls
        # that did survive a run survived by ACCIDENT — when the cells that were left
        # still happened to total 100 the sum check below short-circuited before the
        # write — so one retune, one added transition or one proofread pass was enough
        # to lose the lot. Frames now come from present_rulesets() and null cells never
        # enter the sum, the rounding or the write; both skips are counted, because a
        # normalizer that dropped everything must not read like one that dropped nothing.
        forked = [it.get(key) for it in items if isinstance(it, dict) and is_ruleset_map(it.get(key))]
        if forked:
            # The group's frame set is read from the FORKED cells ONLY. An un-forked item
            # — no key at all, or a bare legacy scalar, which is exactly the shape an LLM
            # hands back for a transition it just added — carries no ruleset opinion, so it
            # must never RESURRECT a frame the authored data says does not exist. Measured
            # on the fixture: one new move worth `7` dropped into a gi-only group came back
            # out of here owning the whole no-gi frame at 100, a fabricated distribution
            # that validate_graph_integrity would then certify. Reading `frames` from every
            # value instead of from the forked ones is what allowed it.
            frames = present_rulesets(forked)
            ruleset_stats_inc("norm_groups")
            if not frames:
                # Every forked cell in the group is null in every frame: there is no ruleset
                # in which these moves exist, so there is no sum to fix and nothing here may
                # invent one. Say so out loud — a skip that prints nothing reads like a pass.
                ruleset_stats_inc("norm_dead_groups")
                unforked = len(items) - len(forked)
                tprint(f"  [ruleset] `{key}`: {len(forked)} forked entries with no present frame"
                       + (f" (+{unforked} un-forked)" if unforked else "")
                       + " — no ruleset frame to sum, left untouched")
                return
            ruleset_stats_inc("norm_null_frames", len(RULESETS) - len(frames))
            for rs in frames:
                idx, vals = [], []
                for i, it in enumerate(items):
                    if not isinstance(it, dict):
                        continue
                    raw = it.get(key, 0)  # an absent key prices at 0, as it always has
                    if is_ruleset_map(raw):
                        c = raw.get(rs)
                        if c is None:
                            # Authored absence. Not ours to fill: it leaves the sum, the
                            # rounding AND the write, and it is counted so that a frame we
                            # dropped whole cannot read like a frame we found nothing in.
                            ruleset_stats_inc("norm_null_cells")
                            continue
                    else:
                        # Un-forked: absent key, or a legacy scalar that applies to every
                        # frame this group HAS. Deliberately NOT treated as a contract null
                        # — the contract's null lives in a map cell and this item has no map
                        # — so it keeps the pre-null pricing (0 for absent, the scalar
                        # otherwise, non-numbers 0 via the guard below). `frames` is what
                        # stops it from reaching a frame the group does not have.
                        c = raw if isinstance(raw, (int, float)) else 0
                    try:
                        vals.append(max(0.0, float(c)))
                    except (TypeError, ValueError):
                        vals.append(0.0)
                    idx.append(i)
                ruleset_stats_inc("norm_cells", len(vals))
                if not vals or round(sum(vals)) == 100:
                    continue
                for i, nv in zip(idx, _largest_remainder_round(vals, 100)):
                    it = items[i]
                    raw = it.get(key, 0)  # same absent-key pricing as the read above
                    if is_ruleset_map(raw):
                        m = {r: raw.get(r) for r in RULESETS}  # keeps the other frame, null and all
                    else:
                        # Absent key or legacy scalar. The schema requires both cells once
                        # the value is a map, so both are written — but only the frames this
                        # group actually has get a number, so a newly added move cannot mint
                        # a frame the rest of the group does not exist in. Identical to
                        # as_map() while both frames are present, i.e. the entire corpus today.
                        m = {r: (raw if r in frames else None) for r in RULESETS}
                    if m.get(rs) != nv:
                        m[rs] = nv
                        changed = True
                    it[key] = m
            return
        # LEGACY (un-forked) group: reached only when NOT ONE item in it carries a
        # {gi,nogi} map. The `0` default survives here deliberately — there is no null
        # for it to destroy. The contract's null lives in a map CELL, and a value that
        # is a map of nulls (`{"gi": null, "nogi": null}`) is still a ruleset map, so it
        # is handled by the forked branch above and never lands here. A BARE `null` is
        # not the contract's null and is not schema-valid either (attempt_probability /
        # probability are `oneOf: integer | {gi,nogi}`), so pricing it 0 is unchanged.
        vals = []
        for it in items:
            try:
                vals.append(max(0.0, float(it.get(key, 0)))) if isinstance(it, dict) else vals.append(0.0)
            except (TypeError, ValueError):
                vals.append(0.0)
        if round(sum(vals)) == 100:
            return
        for it, nv in zip(items, _largest_remainder_round(vals, 100)):
            if isinstance(it, dict) and it.get(key) != nv:
                it[key] = nv
                changed = True

    if category == "Positions":
        for role in ("top", "bottom"):
            rd = data.get(role)
            if isinstance(rd, dict):
                fix_group(rd.get("transitions", []), "attempt_probability")
        fix_group(data.get("transitions", []), "attempt_probability")  # SINGLE positions
    elif category in ("Transitions", "Submissions"):
        fix_group(data.get("outcomes", []), "probability")
    return changed


def process_file(file_path: Path, refs: Dict[str, List[str]], dry_run: bool = False,
                 max_retries: int = 2, verbose: bool = False, label: str = "",
                 auth_abort: Optional[ClaudeAuthAbort] = None) -> dict:
    """Process a single file with severity-aware validation loop.

    Returns:
        dict with keys: outcome ("success"|"failed"|"skipped"), attempts (int), remaining_errors (list)
    """
    tag = f"[{label}] " if label else "  "
    result_info = {"outcome": "failed", "attempts": 0, "remaining_errors": []}

    # Load file
    data = load_json(file_path)
    if not data:
        stats_inc("failed")
        return result_info

    category = detect_category(file_path)
    original_data = copy.deepcopy(data)  # pre-regen snapshot for the structural-preservation check

    # Pre-validation
    is_valid, has_blocking, blocking_errs, non_blocking_errs = run_validation(file_path)

    # Build validation summary for prompt
    all_errors = blocking_errs + non_blocking_errs
    validation_summary = "\n".join(f"- {e}" for e in all_errors) if all_errors else ""

    # Check if needs work
    if is_valid and not has_todos(data) and not needs_enrichment(data, category):
        tprint(f"{tag}SKIP: Already valid and complete")
        stats_inc("skipped")
        result_info["outcome"] = "skipped"
        return result_info

    # Show what we're fixing
    if verbose and all_errors:
        summary = "; ".join(all_errors[:3])
        tprint(f"{tag}Errors: {summary}")

    if dry_run:
        tprint(f"{tag}[DRY RUN] Would call Claude to fix/enrich")
        stats_inc("fixed")
        result_info["outcome"] = "success"
        return result_info

    # Build response schema dynamically per category
    if category == "Positions":
        template_type = detect_position_template(file_path)
    elif category in ("Transitions", "Submissions"):
        template_type = detect_transition_template_type(file_path)
    else:
        template_type = None
    response_schema = build_response_schema(category, template_type)

    # Build prompt
    prompt = build_prompt(file_path, data, validation_summary, refs)

    # Track the data state before any attempts (for revert on blocking errors)
    current_data = copy.deepcopy(data)

    # Process with retries
    for attempt in range(max_retries + 1):
        attempt_num = attempt + 1
        result_info["attempts"] = attempt_num

        if attempt > 0:
            tprint(f"{tag}Retry {attempt}/{max_retries}...")
            stats_inc("retries")

        # Call Claude
        tprint(f"{tag}Calling Claude ({CLAUDE_MODEL})...")
        response, error = call_claude(prompt, response_schema, auth_abort=auth_abort)

        if error:
            stats_append_error(f"{file_path.name}: {error}")
            tprint(f"{tag}Attempt {attempt_num}: API error - {error}")
            # Log API error for debugging
            LOGS_PATH.mkdir(parents=True, exist_ok=True)
            debug_path = LOGS_PATH / f"{file_path.stem}_attempt{attempt_num}_{datetime.now().strftime('%H%M%S')}.txt"
            with open(debug_path, 'w', encoding='utf-8') as f:
                f.write(f"=== API Error ===\n{error}\n")
            tprint(f"{tag}Debug log: {debug_path}")
            continue

        # Extract JSON
        result, extract_error = extract_json_from_response(response)

        if extract_error:
            stats_append_error(f"{file_path.name}: {extract_error}")
            tprint(f"{tag}Attempt {attempt_num}: JSON extraction failed")
            # Log failed response for debugging
            LOGS_PATH.mkdir(parents=True, exist_ok=True)
            debug_path = LOGS_PATH / f"{file_path.stem}_attempt{attempt_num}_{datetime.now().strftime('%H%M%S')}.txt"
            with open(debug_path, 'w', encoding='utf-8') as f:
                f.write(f"=== Extract Error ===\n{extract_error}\n\n")
                f.write(f"=== Response Type ===\n{type(response)}\n\n")
                f.write(f"=== Response Length ===\n{len(response) if response else 0}\n\n")
                f.write(f"=== Raw Response ===\n{response}\n")
            tprint(f"{tag}Debug log: {debug_path}")
            continue

        # --- Aggressive repair (safety nets) ---
        fixed_content = result.get("fixed_content")

        # Safety net 1: No wrapper -> try whole response as content
        if not fixed_content and isinstance(result, dict) and "name" in result:
            fixed_content = result

        # Safety net 2: String -> parse
        if isinstance(fixed_content, str):
            try:
                fixed_content = json.loads(fixed_content)
            except json.JSONDecodeError:
                stats_append_error(f"{file_path.name}: fixed_content is unparseable string")
                tprint(f"{tag}Attempt {attempt_num}: fixed_content is unparseable string")
                LOGS_PATH.mkdir(parents=True, exist_ok=True)
                debug_path = LOGS_PATH / f"{file_path.stem}_attempt{attempt_num}_{datetime.now().strftime('%H%M%S')}.txt"
                with open(debug_path, 'w', encoding='utf-8') as f:
                    f.write(f"=== Error ===\nfixed_content is unparseable string\n\n")
                    f.write(f"=== fixed_content (string) ===\n{fixed_content}\n\n")
                    f.write(f"=== Full result ===\n{json.dumps(result, indent=2)}\n")
                tprint(f"{tag}Debug log: {debug_path}")
                continue

        # Safety net 3: Not a dict -> skip
        if not isinstance(fixed_content, dict):
            stats_append_error(f"{file_path.name}: fixed_content is {type(fixed_content).__name__}, not dict")
            tprint(f"{tag}Attempt {attempt_num}: fixed_content is not a dict")
            LOGS_PATH.mkdir(parents=True, exist_ok=True)
            debug_path = LOGS_PATH / f"{file_path.stem}_attempt{attempt_num}_{datetime.now().strftime('%H%M%S')}.txt"
            with open(debug_path, 'w', encoding='utf-8') as f:
                f.write(f"=== Error ===\nfixed_content is {type(fixed_content).__name__}, not dict\n\n")
                f.write(f"=== fixed_content ===\n{fixed_content}\n\n")
                f.write(f"=== Full result ===\n{json.dumps(result, indent=2, default=str)}\n")
            tprint(f"{tag}Debug log: {debug_path}")
            continue

        # Safety net 4: Inject/correct name
        expected_name = file_path.stem
        if "name" not in fixed_content:
            fixed_content["name"] = expected_name
        elif fixed_content["name"] != expected_name:
            tprint(f"{tag}Correcting name '{fixed_content['name']}' -> '{expected_name}'")
            fixed_content["name"] = expected_name

        # Curation-safety: `products` is hand-curated affiliate data excluded from the AI
        # response contract. Restore it verbatim from the original so enrichment can never
        # drop or invent affiliate links.
        if category == "Systems":
            orig_products = original_data.get("products") if isinstance(original_data, dict) else None
            if orig_products is not None:
                fixed_content["products"] = orig_products
            else:
                fixed_content.pop("products", None)

        # Curation-safety: `clips` is machine-verified film-study data excluded from the
        # AI response contract (all categories). Restore root + role-nested arrays verbatim.
        if isinstance(original_data, dict):
            n_clips = restore_clips(original_data, fixed_content)
            # CARD1: an existing question back verbatim BEFORE the MC re-merge, which finds a card's MC by its question text
            n_q = restore_questions(original_data, fixed_content)
            if n_q:
                tprint(f"{tag}Restored {n_q} existing flashcard question(s) the model changed")
            # EKEY1: an existing escape card's label back (its action's opening words), so no player's answer on it moves
            n_e = restore_escape_labels(original_data, fixed_content, category)
            if n_e:
                tprint(f"{tag}Restored {n_e} defensive option action(s) whose escape card label the model changed")
            restore_mc(original_data, fixed_content)  # curated one-line MC re-merge
            if n_clips:
                tprint(f"{tag}Restored {n_clips} curated clips array(s)")

        # Curation-safety (Q3): attempt_probability is panel-calibrated occurrence data —
        # restore the original (possibly gi/no-gi divergent) values by transition name.
        if category == "Positions" and isinstance(original_data, dict):
            n_restored = restore_attempt_probabilities(original_data, fixed_content)
            if n_restored:
                tprint(f"{tag}Restored {n_restored} calibrated attempt_probability value(s)")

        # Curation-safety (2D): auto-normalize probabilities to sum exactly 100 instead
        # of failing/retrying on a near-miss. Preserves Claude's relative weighting and
        # leaves all transitions intact (so the 2B preservation check still holds).
        if normalize_probabilities(fixed_content, category):
            tprint(f"{tag}Normalized probabilities to sum 100")

        # Save to disk
        if not save_json(file_path, fixed_content):
            tprint(f"{tag}Attempt {attempt_num}: Failed to save file")
            continue

        # Validate with severity
        is_valid, has_blocking, blocking_errs, non_blocking_errs = run_validation(file_path)

        # Curation-safety (2B): never drop graph structure the orphan-connection work
        # added — a dropped transition re-orphans a submission. Treat as blocking so the
        # existing revert+retry loop re-prompts Claude (with the dropped names) to restore it.
        preservation_errs = check_structural_preservation(original_data, fixed_content, category)
        if preservation_errs:
            blocking_errs = preservation_errs + blocking_errs
            has_blocking = True
            is_valid = False

        if is_valid:
            # Fully valid
            final_data = load_json(file_path)
            if final_data and has_todos(final_data):
                tprint(f"{tag}SUCCESS (with remaining TODOs)")
            else:
                tprint(f"{tag}SUCCESS")

            # Handle stub creation
            created_stubs = result.get("created_stubs", [])
            for stub_info in created_stubs:
                stub_name = stub_info.get("name")
                from_pos = stub_info.get("from_position", "")
                if stub_name and not transition_exists(stub_name, from_pos, refs):
                    stub_content = stub_info.get("content", create_transition_stub(stub_name, from_pos))
                    if save_transition_stub(stub_content):
                        tprint(f"{tag}Created stub: {stub_name}")
                        stats_inc("stubs_created")
                        with _stats_lock:
                            refs["transitions"].append(stub_name)

            # Log changes
            changes = result.get("changes_summary", [])
            if changes and verbose:
                tprint(f"{tag}Changes: {', '.join(changes[:3])}")

            stats_inc("fixed")
            result_info["outcome"] = "success"
            result_info["remaining_errors"] = []
            return result_info

        if has_blocking:
            # Blocking errors: revert file to pre-attempt state, retry
            save_json(file_path, current_data)
            error_summary = "; ".join(blocking_errs[:3])
            tprint(f"{tag}{len(blocking_errs)} blocking errors: {error_summary}")
            tprint(f"{tag}Reverted. Retrying...")
            # Rebuild prompt with failed attempt + errors for retry
            all_retry_errors = blocking_errs + non_blocking_errs
            validation_summary = "\n".join(f"- {e}" for e in all_retry_errors)
            prompt = build_prompt(file_path, fixed_content, validation_summary, refs)
            prompt = f"RETRY ATTEMPT {attempt_num}: Previous fix attempt FAILED validation with BLOCKING errors. Fix these specific errors FIRST:\n{validation_summary}\n\n" + prompt
            continue

        # Only non-blocking errors: file saved (structurally sound), update current_data, keep retrying
        current_data = copy.deepcopy(fixed_content)
        tprint(f"{tag}Saved ({len(non_blocking_errs)} non-blocking errors). Retrying for links...")
        # Rebuild prompt with saved content + errors
        validation_summary = "\n".join(f"- {e}" for e in non_blocking_errs)
        prompt = build_prompt(file_path, fixed_content, validation_summary, refs)
        prompt = f"RETRY ATTEMPT {attempt_num}: File saved but has {len(non_blocking_errs)} non-blocking errors (broken links). Fix these:\n{validation_summary}\n\n" + prompt
        continue

    # All retries exhausted
    remaining = blocking_errs + non_blocking_errs
    result_info["remaining_errors"] = remaining

    tprint(f"{tag}FAILED after {max_retries + 1} attempts.")
    if remaining:
        tprint(f"{tag}Remaining errors ({len(remaining)}):")
        for err in remaining[:5]:
            tprint(f"{tag}  - {err}")
        if len(remaining) > 5:
            tprint(f"{tag}  ... +{len(remaining) - 5} more")

    stats_inc("failed")
    return result_info


# =============================================================================
# FILE COLLECTION
# =============================================================================

def collect_files(category: str = "all", errors_only: bool = False) -> List[Path]:
    """Collect files that need processing."""
    files = []

    paths = []
    if category in ["Positions", "all"]:
        paths.extend(POSITIONS_PATH.rglob("*.json"))
    if category in ["Transitions", "all"]:
        paths.extend(TRANSITIONS_PATH.rglob("*.json"))
    if category in ["Submissions", "all"]:
        paths.extend(SUBMISSIONS_PATH.rglob("*.json"))
    if category in ["Principles", "all"]:
        paths.extend(PRINCIPLES_PATH.rglob("*.json"))
    if category in ["Systems", "all"]:
        paths.extend(SYSTEMS_PATH.rglob("*.json"))
    if category in ["Learning", "all"]:
        if LEARNING_PATH.exists():
            paths.extend(LEARNING_PATH.rglob("*.json"))

    for path in paths:
        if "TEMPLATE" in path.name:
            continue

        # Check if needs processing
        data = load_json(path)
        if not data:
            continue

        cat = detect_category(path)
        is_valid, _, _, _ = run_validation(path)

        if errors_only:
            if not is_valid:
                files.append(path)
        else:
            if not is_valid or has_todos(data) or needs_enrichment(data, cat):
                files.append(path)

    return sorted(files)


# =============================================================================
# MAIN
# =============================================================================

def main():
    parser = argparse.ArgumentParser(
        description="BJJ Graph Unified Content Fixer",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Fix single file
  python3 scripts/regenerate_content_json.py --file "content/Positions/Mount.json"

  # Queue mode with 20-minute intervals
  python3 scripts/regenerate_content_json.py --interval 1200

  # Dry run on 10 files
  python3 scripts/regenerate_content_json.py --max-files 10 --dry-run

  # Only Positions category
  python3 scripts/regenerate_content_json.py --category Positions
"""
    )

    # Mode selection
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument("--file", "-f", type=str,
                           help="Single file mode: path to JSON file")
    mode_group.add_argument("--interval", "-i", type=int, default=1200,
                           help="Queue mode: seconds between files (default: 1200 = 20 min)")

    # Filtering
    parser.add_argument("--category", "-c",
                       choices=["Positions", "Transitions", "Submissions", "Principles", "Systems", "Learning", "all"],
                       default="all", help="Category to process (queue mode)")
    parser.add_argument("--errors-only", "-e", action="store_true",
                       help="Only process files with validation errors")
    parser.add_argument("--max-files", "-m", type=int, default=0,
                       help="Maximum files to process (0 = unlimited)")

    # Processing options
    parser.add_argument("--max-retries", type=int, default=2,
                       help="Max correction attempts per file (default: 2)")
    parser.add_argument("--dry-run", "-n", action="store_true",
                       help="Show what would be done without calling Claude")
    parser.add_argument("--batch", "-b", action="store_true",
                       help="Batch mode: process files without waiting (for CI/regenerate)")
    parser.add_argument("--parallel", "-p", type=int, default=1,
                       help="Number of parallel workers (default: 1, use with --batch)")
    parser.add_argument("--verbose", "-v", action="store_true",
                       help="Verbose output")
    parser.add_argument("--peak-throttle", action="store_true",
                       help="After EACH file, if we're in Anthropic's peak window (weekday "
                            "05:00-11:00 PT) wait --peak-throttle-min minutes before the next file, "
                            "so the run trickles through peak and does the bulk off-peak. Off-peak "
                            "the wait is zero and silent. Set PEAK_THROTTLE_DISABLE=1 to force off.")
    parser.add_argument("--peak-throttle-min", type=int, default=30,
                       help="Minutes to wait after a file when peak (default 30).")

    args = parser.parse_args()

    # Banner
    print(f"""
{'=' * 70}
BJJ Graph Unified Content Fixer
{'=' * 70}
Mode: {'SINGLE FILE' if args.file else 'QUEUE'}
Model: {CLAUDE_MODEL}
{'File: ' + args.file if args.file else ('Batch: no delay' if args.batch else (f'Interval: {args.interval}s ({86400 // args.interval} files/day)' if args.interval > 0 else 'Interval: 0s (no delay, back-to-back)'))}
Parallel: {args.parallel} worker{'s' if args.parallel > 1 else ''}
Category: {args.category}
Dry Run: {args.dry_run}
{'=' * 70}

Domain-specific prompts:
  - Positions: RETENTION focus (maintaining stable states)
  - Transitions: EXECUTION focus (performing motion)
  - Submissions: FINISHING focus (mechanics that cause tap)
  - Principles: Cross-position application and decision frameworks
  - Systems: Implementation sequence and training methodology
{'=' * 70}
""", flush=True)

    # Fail before the first file, not on it: a literal brace in prompt prose only
    # explodes inside build_prompt. Prints the positive count, refuses a zero.
    _n_tmpl, _tmpl_fail = check_prompt_templates()
    if _tmpl_fail or not _n_tmpl:
        for _f in _tmpl_fail or ["no *_PROMPT templates found — the discovery is broken"]:
            print(f"ERROR: prompt template — {_f}", flush=True)
        return 1
    print(f"Prompt templates: {_n_tmpl} format-checked", flush=True)

    # Build reference lists
    print("Building reference lists...", flush=True)
    refs = build_reference_lists()
    print(f"  Positions: {len(refs['positions'])}", flush=True)
    print(f"  Transitions: {len(refs['transitions'])}", flush=True)
    print(f"  Submissions: {len(refs['submissions'])}", flush=True)
    print(f"  Principles: {len(refs['principles'])}", flush=True)
    print(f"  Systems: {len(refs['systems'])}", flush=True)
    print(f"  Learning: {len(refs.get('learning', []))}", flush=True)
    print()

    # Run-level summary
    run_summary = {
        "started_at": datetime.now().isoformat(),
        "model": CLAUDE_MODEL,
        "dry_run": args.dry_run,
        "files": []
    }

    # Single file mode
    if args.file:
        file_path = Path(args.file)
        if not file_path.exists():
            print(f"ERROR: File not found: {args.file}")
            return 1

        print(f"Processing: {file_path.name}", flush=True)
        stats["processed"] = 1
        file_result = process_file(file_path, refs, args.dry_run, args.max_retries, args.verbose)
        run_summary["files"].append({"file": str(file_path), **file_result})

    # Queue mode
    else:
        print("Collecting files needing processing...", flush=True)
        files = collect_files(args.category, args.errors_only)

        if not files:
            # 6.6: this is the "found no problems" exit, and it is the EXACT output an
            # inert scan produces — the placeholder half of collect_files printed it for
            # months while reading nothing at all. Print what the scan actually read
            # before taking the clean bill of health, and fail if it read nothing.
            print("No files need processing!")
            tprint(ruleset_coverage_line())
            _sf = ruleset_coverage_shortfall()
            if _sf:
                tprint(f"ERROR: ruleset coverage floor — {_sf}")
                return 1
            return 0

        print(f"Found {len(files)} files to process\n", flush=True)

        if args.max_files > 0:
            files = files[:args.max_files]

        # Process files
        if args.parallel > 1 and args.batch:
            # Parallel processing with thread pool
            tprint(f"Processing with {args.parallel} parallel workers...\n")
            auth_abort = ClaudeAuthAbort()

            def _worker(idx_path):
                auth_abort.check()
                idx, fp = idx_path
                label = f"{idx+1}/{len(files)}"
                tprint(f"\n[{label}] {fp.relative_to(CONTENT_PATH)}")
                stats_inc("processed")
                result = process_file(fp, refs, args.dry_run, args.max_retries, args.verbose,
                                      label=label, auth_abort=auth_abort)
                return {"file": str(fp), **result}

            try:
                with ThreadPoolExecutor(max_workers=args.parallel) as pool:
                    futures = {pool.submit(_worker, (i, fp)): i for i, fp in enumerate(files)}
                    try:
                        for future in as_completed(futures):
                            try:
                                run_summary["files"].append(future.result())
                            except KeyboardInterrupt:
                                raise
                            except Exception as e:
                                stats_inc("failed")
                                stats_append_error(f"Worker exception: {e}")
                    except ClaudeAuthenticationError:
                        # Cancel queued files; let only already-started subprocesses
                        # finish (bounded by their timeout). The shared signal blocks
                        # every new call/retry and wakes backoff waits. The executor
                        # joins workers before exit 2 escapes from this main thread.
                        for future in futures:
                            future.cancel()
                        tprint(AUTH_DIAGNOSTIC)
                        raise
            except KeyboardInterrupt:
                tprint(f"\n\nInterrupted. Waiting for in-flight workers to finish...")
        else:
            # Sequential processing
            try:
                for i, file_path in enumerate(files):
                    tprint(f"\n[{i+1}/{len(files)}] {file_path.relative_to(CONTENT_PATH)}")
                    stats_inc("processed")

                    file_result = process_file(file_path, refs, args.dry_run, args.max_retries, args.verbose,
                                               label=f"{i+1}/{len(files)}")
                    run_summary["files"].append({"file": str(file_path), **file_result})

                    # Sustainable inter-call pacing: sleep after EVERY file (incl. the first) to
                    # keep the weekly budget on target. During Anthropic's peak window (weekday
                    # 05:00-11:00 PT) enforce at least the peak floor — the LONGER of the two wins
                    # (they do NOT stack). Skipped in --batch / --dry-run / on the last file.
                    if i < len(files) - 1 and not args.dry_run and not args.batch:
                        wait = max(0, args.interval)
                        peak_floor = args.peak_throttle_min * 60 if (args.peak_throttle and _is_peak_now()) else 0
                        if peak_floor > wait:
                            wait = peak_floor
                            tprint(f"\n[pace] PEAK HOURS (weekday 05:00-11:00 PT) — waiting {wait // 60} min before next file...")
                        elif wait > 0:
                            tprint(f"\n[pace] sleeping ~{wait // 60} min ({wait}s) before next file...")
                        if wait > 0:
                            time.sleep(wait)
            except KeyboardInterrupt:
                tprint(f"\n\nInterrupted after {i+1}/{len(files)} files.")

    # Summary
    tprint(f"""
{'=' * 70}
SUMMARY
{'=' * 70}
Processed: {stats['processed']}
Fixed:     {stats['fixed']}
Skipped:   {stats['skipped']} (already complete)
Failed:    {stats['failed']}
Retries:   {stats['retries']}
Stubs:     {stats['stubs_created']}
Errors:    {len(stats['errors'])}
{ruleset_coverage_line()}
""")

    # 6.6 floor: a reader that touched forked data and read none of it is a failure,
    # not a clean run. Reported beside the errors and carried into the exit code.
    _shortfall = ruleset_coverage_shortfall()
    if _shortfall:
        tprint(f"ERROR: ruleset coverage floor — {_shortfall}")
        stats_append_error(f"ruleset coverage floor: {_shortfall}")
        stats_inc("failed")

    if stats["errors"]:
        tprint("Errors:")
        for e in stats["errors"][:10]:
            tprint(f"  - {e}")
        if len(stats["errors"]) > 10:
            tprint(f"  ... and {len(stats['errors']) - 10} more")

    # Write run-level summary log
    if stats["processed"] > 0 and not args.dry_run:
        LOGS_PATH.mkdir(parents=True, exist_ok=True)
        run_summary["finished_at"] = datetime.now().isoformat()
        run_summary["stats"] = dict(stats)
        run_summary["ruleset_coverage"] = dict(ruleset_stats)  # what the {gi,nogi} readers read
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        summary_path = LOGS_PATH / f"run_{timestamp}.json"
        with open(summary_path, 'w', encoding='utf-8') as f:
            json.dump(run_summary, f, indent=2, ensure_ascii=False)
        print(f"\nRun summary: {summary_path}", flush=True)

    return 0 if stats["failed"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
