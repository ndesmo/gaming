#!/usr/bin/env python3
"""Check assets/registry.json: every asset the game ships is registered, with a licence that lets
us redistribute it, and every registered asset exists.

Standard library only; Windows, macOS, Linux.

  python tools/check_assets.py           # exit 1 and list problems if any
  python tools/check_assets.py --json    # {"ok": bool, "problems": [...]} on stdout

Why: a public game repository redistributes every file it holds. An asset whose licence we cannot
name, or whose redistribution rights nobody confirmed, is a liability the moment it is pushed, and
git never forgets it. So the registry is the gate: a file under assets/ that is not registered, or
is registered with anything but `redistribution: "confirmed"` and an allowlisted licence, fails CI.
Generated music (generator "suno") also records when its service terms were last checked, since
those terms decide whether we may ship it and they change.

Registry shape: {"version": 1, "assets": [entry, ...]}; each entry has
  id (kebab-case, unique), path (under assets/, unique), kind (KINDS), title, source ("original"
  or an https URL), author, license (LICENSES), redistribution ("confirmed"), placeholder (bool),
  added (YYYY-MM-DD), used_by (list of strings), and optionally notes, generator, terms_checked.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path, PurePosixPath

REGISTRY = "assets/registry.json"
KINDS = ("model", "texture", "audio", "music", "font", "image", "shader", "other")
LICENSES = ("CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "OFL-1.1", "MIT", "Apache-2.0",
            "project-original")
REQUIRED = ("id", "path", "kind", "title", "source", "author", "license", "redistribution",
            "placeholder", "added", "used_by")
OPTIONAL = ("notes", "generator", "terms_checked")
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def is_exempt(path: str) -> bool:
    """Files under assets/ that are not assets: the registry itself and READMEs at any depth."""
    return path == REGISTRY or (path.startswith("assets/") and PurePosixPath(path).name == "README.md")


def _date_ok(value) -> bool:
    if not isinstance(value, str) or not DATE_RE.match(value):
        return False
    try:
        dt.date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _nonempty(value) -> bool:
    return isinstance(value, str) and value.strip() != ""


def _path_ok(path) -> bool:
    """Relative, forward slashes, under assets/, no climbing out."""
    if not isinstance(path, str) or not path.startswith("assets/") or "\\" in path:
        return False
    parts = path.split("/")
    return all(p not in ("", ".", "..") for p in parts) and len(parts) > 1


def entry_problems(entry, where: str) -> list[str]:
    """What is wrong with one registry entry (never raises)."""
    if not isinstance(entry, dict):
        return [f"{where}: not an object"]
    out = []
    for key in REQUIRED:
        if key not in entry:
            out.append(f"{where}: missing {key}")
    for key in sorted(set(entry) - set(REQUIRED) - set(OPTIONAL)):
        out.append(f"{where}: unknown field {key!r}")
    g = entry.get
    if "id" in entry and not (isinstance(g("id"), str) and ID_RE.match(g("id"))):
        out.append(f"{where}: id must be kebab-case (got {g('id')!r})")
    if "path" in entry and not _path_ok(g("path")):
        out.append(f"{where}: path must be relative and under assets/ (got {g('path')!r})")
    elif "path" in entry and is_exempt(g("path")):
        out.append(f"{where}: {g('path')} is not an asset")
    if "kind" in entry and g("kind") not in KINDS:
        out.append(f"{where}: kind must be one of {', '.join(KINDS)} (got {g('kind')!r})")
    for key in ("title", "author"):
        if key in entry and not _nonempty(g(key)):
            out.append(f"{where}: {key} must be a non-empty string")
    if "source" in entry:
        src = g("source")
        if not (src == "original" or (isinstance(src, str) and re.match(r"^https://\S+$", src))):
            out.append(f"{where}: source must be \"original\" or an https URL (got {src!r})")
    if "license" in entry and g("license") not in LICENSES:
        out.append(f"{where}: license {g('license')!r} is not allowed "
                   f"(allowed: {', '.join(LICENSES)})")
    if "redistribution" in entry and g("redistribution") != "confirmed":
        out.append(f"{where}: redistribution is {g('redistribution')!r}; only \"confirmed\" may be "
                   "committed")
    if "placeholder" in entry and not isinstance(g("placeholder"), bool):
        out.append(f"{where}: placeholder must be true or false")
    if "added" in entry and not _date_ok(g("added")):
        out.append(f"{where}: added must be a date YYYY-MM-DD (got {g('added')!r})")
    if "used_by" in entry:
        ub = g("used_by")
        if not isinstance(ub, list) or not all(isinstance(u, str) for u in ub):
            out.append(f"{where}: used_by must be a list of strings")
    if "notes" in entry and not isinstance(g("notes"), str):
        out.append(f"{where}: notes must be a string")
    if "generator" in entry and not _nonempty(g("generator")):
        out.append(f"{where}: generator must be a non-empty string")
    if "terms_checked" in entry and not _date_ok(g("terms_checked")):
        out.append(f"{where}: terms_checked must be a date YYYY-MM-DD")
    elif g("generator") == "suno" and "terms_checked" not in entry:
        out.append(f"{where}: generator suno needs terms_checked (the date its terms were checked)")
    return out


def validate(registry, files) -> list[str]:
    """Problems with a parsed registry against the files under assets/ (repo-relative POSIX paths,
    the registry and READMEs included or not; they are skipped). Empty means fine. Never raises."""
    if not isinstance(registry, dict):
        return ["registry: not a JSON object"]
    out = []
    if registry.get("version") != 1:
        out.append(f"registry: version must be 1 (got {registry.get('version')!r})")
    extra = sorted(set(registry) - {"version", "assets"})
    if extra:
        out.append("registry: unknown top-level fields " + ", ".join(map(repr, extra)))
    entries = registry.get("assets")
    if not isinstance(entries, list):
        return out + ["registry: assets must be a list"]
    files = {f for f in (files or []) if isinstance(f, str)}
    ids, paths = {}, {}
    for i, entry in enumerate(entries):
        where = f"assets[{i}]"
        if isinstance(entry, dict) and isinstance(entry.get("id"), str):
            where += f" ({entry['id']})"
        out += entry_problems(entry, where)
        if not isinstance(entry, dict):
            continue
        eid, path = entry.get("id"), entry.get("path")
        if isinstance(eid, str):
            if eid in ids:
                out.append(f"{where}: duplicate id (also assets[{ids[eid]}])")
            ids.setdefault(eid, i)
        if isinstance(path, str):
            if path in paths:
                out.append(f"{where}: duplicate path {path} (also assets[{paths[path]}])")
            paths.setdefault(path, i)
            if _path_ok(path) and not is_exempt(path) and path not in files:
                out.append(f"{where}: {path} does not exist")
    for f in sorted(files):
        if f.startswith("assets/") and not is_exempt(f) and f not in paths:
            out.append(f"{f}: not in {REGISTRY} (register it with its licence and source)")
    return out


def asset_files(root: Path) -> list[str]:
    """Files under assets/ as repo-relative POSIX paths: tracked plus untracked-but-not-ignored
    (so a new file is caught before it is committed), or a plain walk outside git."""
    r = subprocess.run(["git", "-C", str(root), "ls-files", "-z", "--cached", "--others",
                        "--exclude-standard", "--", "assets"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode == 0:
        return sorted({p for p in r.stdout.split("\0") if p and (root / p).is_file()})
    base = root / "assets"
    if not base.is_dir():
        return []
    return sorted(p.relative_to(root).as_posix() for p in base.rglob("*") if p.is_file())


def load(root: Path):
    """(registry, problems): the parsed registry, or None and why it could not be read."""
    try:
        return json.loads((root / REGISTRY).read_text(encoding="utf-8")), []
    except FileNotFoundError:
        return None, [f"{REGISTRY}: missing"]
    except (OSError, ValueError) as e:
        return None, [f"{REGISTRY}: cannot read ({e})"]


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--json", action="store_true", help="print a JSON result")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent),
                    help="repository root (default: this file's repository)")
    args = ap.parse_args()
    root = Path(args.root)
    registry, found = load(root)
    if registry is not None:
        found = validate(registry, asset_files(root))
    if args.json:
        print(json.dumps({"ok": not found, "problems": found}, indent=2))
    elif found:
        print("check_assets: " + str(len(found)) + " problem(s)\n"
              + "\n".join(f"  - {p}" for p in found))
    else:
        print(f"check_assets: {REGISTRY} is consistent")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
