#!/usr/bin/env python3
"""Quality gates: work that depends on a milestone being good stays locked until its gate passes.

Standard library only; Windows, macOS, Linux.

  python tools/gates.py check                          # validate quality/gates.json (exit 1 if not)
  python tools/gates.py status                         # one line per gate
  python tools/gates.py unlocked --body-file <file>    # exit 0 iff every gate the issue needs passed

Why: an autonomous studio expands by default. Without a brake, it builds level 2 on a first slice
nobody has checked is fun, and every later level inherits the flaw. A gate names what "good enough
to build on" means for a milestone, criterion by criterion, with the kind of evidence each needs:
  verified        an automated check proves it (a test, a scripted playthrough, a benchmark);
  observed        an agent saw it happen and links what it saw (a log, a run);
  agent-judgment  the critic's judgement, backed by captures;
  human           a person (playtester or owner) said so.
An issue that builds on a milestone carries a line `Requires gate: G1` in its body; the supervisor
asks `unlocked` before letting anyone take it. An unknown gate id is never unlocked: a typo must
not open the door.

A gate's status is open, passed or reopened. A passed gate records the date it passed (passed_on)
and at least one evidence link, so "passed" is always something one can check.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path

GATES_FILE = Path(__file__).resolve().parent.parent / "quality" / "gates.json"
STATUSES = ("open", "passed", "reopened")
EVIDENCE = ("verified", "observed", "agent-judgment", "human")
GATE_ID_RE = re.compile(r"^G\d+$")
REQUIRES_RE = re.compile(r"(?im)^[ \t>*_-]*requires[ \t]+gates?[ \t]*:[ \t*_]*(.*)$")
GATE_TOKEN_RE = re.compile(r"(?i)(?<![\w.])G\d+(?!\w|\.\d)")   # not G1.2, a criterion


def _date_ok(value) -> bool:
    try:
        return isinstance(value, str) and len(value) == 10 and bool(dt.date.fromisoformat(value))
    except ValueError:
        return False


def _nonempty(value) -> bool:
    return isinstance(value, str) and value.strip() != ""


def gate_problems(gate, where: str) -> list[str]:
    """What is wrong with one gate (never raises)."""
    if not isinstance(gate, dict):
        return [f"{where}: not an object"]
    out = []
    gid = gate.get("id")
    if not (isinstance(gid, str) and GATE_ID_RE.match(gid)):
        out.append(f"{where}: id must look like G1 (got {gid!r})")
    for key in ("title", "milestone"):
        if not _nonempty(gate.get(key)):
            out.append(f"{where}: {key} must be a non-empty string")
    status = gate.get("status")
    if status not in STATUSES:
        out.append(f"{where}: status must be one of {', '.join(STATUSES)} (got {status!r})")
    criteria = gate.get("criteria")
    if not isinstance(criteria, list) or not criteria:
        out.append(f"{where}: criteria must be a non-empty list")
        criteria = []
    seen = set()
    for j, c in enumerate(criteria):
        cw = f"{where}.criteria[{j}]"
        if not isinstance(c, dict):
            out.append(f"{cw}: not an object")
            continue
        cid = c.get("id")
        if not _nonempty(cid):
            out.append(f"{cw}: id must be a non-empty string")
        else:
            if isinstance(gid, str) and not cid.startswith(gid + "."):
                out.append(f"{cw}: id {cid} should start with {gid}.")
            if cid in seen:
                out.append(f"{cw}: duplicate id {cid}")
            seen.add(cid)
        if not _nonempty(c.get("text")):
            out.append(f"{cw}: text must be a non-empty string")
        if c.get("evidence") not in EVIDENCE:
            out.append(f"{cw}: evidence must be one of {', '.join(EVIDENCE)} "
                       f"(got {c.get('evidence')!r})")
    passed_on = gate.get("passed_on")
    if passed_on is not None and not _date_ok(passed_on):
        out.append(f"{where}: passed_on must be null or a date YYYY-MM-DD (got {passed_on!r})")
    links = gate.get("evidence_links")
    if not isinstance(links, list) or not all(_nonempty(x) for x in links):
        out.append(f"{where}: evidence_links must be a list of non-empty strings")
        links = []
    if status == "passed":
        if not _date_ok(passed_on):
            out.append(f"{where}: a passed gate needs passed_on")
        if not links:
            out.append(f"{where}: a passed gate needs at least one evidence link")
    return out


def validate(data) -> list[str]:
    """Problems with a parsed gates file; empty means fine. Never raises."""
    if not isinstance(data, dict):
        return ["gates: not a JSON object"]
    out = []
    if data.get("version") != 1:
        out.append(f"gates: version must be 1 (got {data.get('version')!r})")
    gates = data.get("gates")
    if not isinstance(gates, list):
        return out + ["gates: gates must be a list"]
    ids = set()
    for i, gate in enumerate(gates):
        where = f"gates[{i}]"
        if isinstance(gate, dict) and isinstance(gate.get("id"), str):
            where = gate["id"]
            if gate["id"] in ids:
                out.append(f"{where}: duplicate gate id")
            ids.add(gate["id"])
        out += gate_problems(gate, where)
    return out


def gate_passed(gate) -> bool:
    """Passed, and the record shows it: a date and at least one evidence link. A gate marked
    passed without them counts as not passed, so a hand edit cannot skip the evidence."""
    return (isinstance(gate, dict) and gate.get("status") == "passed"
            and _date_ok(gate.get("passed_on"))
            and isinstance(gate.get("evidence_links"), list)
            and any(_nonempty(x) for x in gate["evidence_links"]))


def required_gates(body: str | None) -> list[str]:
    """Gate ids an issue body requires, from lines `Requires gate: G1` (case-insensitive; several
    lines, or several ids on one line). Prose after the id is ignored. A line that names no
    gate id is kept as written, so a typo surfaces as an unknown gate instead of vanishing."""
    out = []
    for m in REQUIRES_RE.finditer(body or ""):
        rest = m.group(1).strip()
        ids = [t.upper() for t in GATE_TOKEN_RE.findall(rest)]
        if not ids:
            ids = [rest.strip("`*_ ").upper() or "(none named)"]
        for gid in ids:
            if gid not in out:
                out.append(gid)
    return out


def blocked_by(data, required: list[str]) -> list[str]:
    """Why an issue that requires these gates is not unlocked; empty if it is."""
    gates = {}
    if isinstance(data, dict) and isinstance(data.get("gates"), list):
        gates = {g["id"]: g for g in data["gates"] if isinstance(g, dict) and isinstance(g.get("id"), str)}
    out = []
    for gid in required:
        gate = gates.get(gid)
        if gate is None:
            out.append(f"{gid}: unknown gate")
        elif not gate_passed(gate):
            out.append(f"{gid}: {gate.get('status')!s} ({gate.get('title', '')})")
    return out


def status_table(data) -> str:
    """One line per gate: id, status, criteria count by evidence kind, title."""
    rows = [f"{'gate':<5} {'status':<9} {'passed_on':<10}  title"]
    gates = data.get("gates") if isinstance(data, dict) else None
    for g in gates if isinstance(gates, list) else []:
        if not isinstance(g, dict):
            continue
        n = len(g.get("criteria") or []) if isinstance(g.get("criteria"), list) else 0
        rows.append(f"{str(g.get('id')):<5} {str(g.get('status')):<9} "
                    f"{str(g.get('passed_on') or '-'):<10}  {g.get('title', '')} "
                    f"[{n} criteria; {g.get('milestone', '')}]")
    return "\n".join(rows)


def load(path: Path):
    """(data, problems): the parsed file, or None and why it could not be read."""
    try:
        return json.loads(Path(path).read_text(encoding="utf-8")), []
    except FileNotFoundError:
        return None, [f"{path}: missing"]
    except (OSError, ValueError) as e:
        return None, [f"{path}: cannot read ({e})"]


def main(argv=None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--file", default=str(GATES_FILE), help="gates file (default quality/gates.json)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check", help="validate the gates file")
    sub.add_parser("status", help="print one line per gate")
    un = sub.add_parser("unlocked", help="exit 0 iff every gate an issue body requires passed")
    un.add_argument("--body-file", required=True, help="file holding the issue body")
    args = ap.parse_args(argv)
    data, problems = load(Path(args.file))
    if data is not None and args.cmd == "check":
        problems = validate(data)
    if problems:
        print("gates: " + str(len(problems)) + " problem(s)\n"
              + "\n".join(f"  - {p}" for p in problems))
        return 1
    if args.cmd == "check":
        print("gates: valid")
        return 0
    if args.cmd == "status":
        print(status_table(data))
        return 0
    try:
        body = Path(args.body_file).read_text(encoding="utf-8", errors="replace")
    except OSError as e:
        print(f"gates: cannot read body ({e})")
        return 1
    required = required_gates(body)
    if not required:
        print("gates: the issue requires no gate")
        return 0
    why = blocked_by(data, required)
    if why:
        print("gates: locked\n" + "\n".join(f"  - {w}" for w in why))
        return 1
    print("gates: unlocked (" + ", ".join(required) + " passed)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
