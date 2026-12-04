#!/usr/bin/env python3
"""Staffing cases (staffing/README.md) and how well the talent role is doing. Standard library only.

  python tools/staffing.py check          # every case file has the required header and sections
  python tools/staffing.py scorecard      # cases by kind and outcome, overdue reviews, PR record

A case's header line carries `**Review by:** <YYYY-MM-DD>` and `**Outcome:** pending | worked |
did-not-work | inconclusive`. Talent proposes; whether a case was right is settled at its review
date, in a PR the critic reviews, so the record does not rest on talent's word alone.

The scorecard's PR record (with gh available): staffing PRs merged (accepted by the owner),
closed unmerged (rejected), open, and how many passed the critic's first review with no blocking
findings.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
CASES = REPO / "staffing"
KINDS = ("hire", "change", "retire")
OUTCOMES = ("pending", "worked", "did-not-work", "inconclusive")
SECTIONS = ("Gap", "Evidence", "Smaller alternatives considered", "The proposal", "Cost", "Risks",
            "How it would be built", "How we'll know it worked", "What the owner decides")
NAME = re.compile(r"^(\d{4}-\d{2}-\d{2})-(hire|change|retire)-[a-z0-9-]+\.md$")
FIELD = re.compile(r"\*\*(Kind|Review by|Outcome):\*\*\s*([A-Za-z0-9-]+)")
MARKER = re.compile(r"<!--\s*critic-loop sha=([0-9a-f]{7,40})\s*-->")
BLOCKING = re.compile(r"(\d+)\s+blocking finding", re.I)


def case_files(folder: Path = CASES) -> list[Path]:
    return sorted(p for p in folder.glob("*.md") if p.name != "README.md" and p.name != "TEAM.md")


def parse_case(name: str, text: str) -> dict:
    """The case's kind, review date and outcome, and a list of problems (empty if valid)."""
    problems = []
    m = NAME.match(name)
    if not m:
        problems.append("file name must be <YYYY-MM-DD>-<hire|change|retire>-<slug>.md")
    fields = {k: v for k, v in FIELD.findall(text)}
    kind, review, outcome = fields.get("Kind"), fields.get("Review by"), fields.get("Outcome")
    if kind not in KINDS:
        problems.append(f"**Kind:** must be one of {', '.join(KINDS)}")
    elif m and m.group(2) != kind:
        problems.append(f"file name says {m.group(2)} but **Kind:** says {kind}")
    try:
        review_date = dt.date.fromisoformat(review or "")
    except ValueError:
        review_date = None
        problems.append("**Review by:** must be a date, YYYY-MM-DD")
    if outcome not in OUTCOMES:
        problems.append(f"**Outcome:** must be one of {', '.join(OUTCOMES)}")
    for section in SECTIONS:
        if not re.search(rf"^##\s+{re.escape(section)}\s*$", text, re.M):
            problems.append(f"missing section '## {section}'")
    return {"name": name, "kind": kind, "review_by": review_date, "outcome": outcome,
            "problems": problems}


def pr_record(prs: list[dict], critic: str | None = None) -> dict:
    """Merged, rejected and open staffing PRs, and first-review passes, from gh's JSON."""
    out = {"merged": 0, "rejected": 0, "open": 0, "reviewed": 0, "first_review_clean": 0}
    for pr in prs:
        if not (pr.get("headRefName") or "").startswith("staff/"):
            continue
        state = (pr.get("state") or "").upper()
        out["merged" if state == "MERGED" else "open" if state == "OPEN" else "rejected"] += 1
        verdicts = [c.get("body") or "" for c in pr.get("comments") or []
                    if MARKER.search(c.get("body") or "")
                    and (critic is None or ((c.get("author") or {}).get("login") or "").lower()
                         == critic.lower())]
        if verdicts:
            out["reviewed"] += 1
            m = BLOCKING.search(verdicts[0])
            if not m or int(m.group(1)) == 0:
                out["first_review_clean"] += 1
    return out


def scorecard(cases: list[dict], today: dt.date) -> dict:
    by_kind = {k: 0 for k in KINDS}
    by_outcome = {o: 0 for o in OUTCOMES}
    overdue = []
    for c in cases:
        if c["kind"] in by_kind:
            by_kind[c["kind"]] += 1
        if c["outcome"] in by_outcome:
            by_outcome[c["outcome"]] += 1
        if c["outcome"] == "pending" and c["review_by"] and c["review_by"] < today:
            overdue.append(c["name"])
    settled = by_outcome["worked"] + by_outcome["did-not-work"]
    return {"cases": len(cases), "by_kind": by_kind, "by_outcome": by_outcome,
            "hit_rate": (by_outcome["worked"] / settled) if settled else None,
            "overdue_reviews": overdue}


def load_cases(folder: Path = CASES) -> list[dict]:
    return [parse_case(p.name, p.read_text(encoding="utf-8")) for p in case_files(folder)]


def cmd_check(_args) -> int:
    bad = 0
    for c in load_cases():
        for p in c["problems"]:
            print(f"{c['name']}: {p}")
            bad += 1
    print("staffing cases: OK" if not bad else f"staffing cases: {bad} problem(s)")
    return 1 if bad else 0


def cmd_scorecard(args) -> int:
    s = scorecard(load_cases(), dt.date.today())
    print(f"cases on main: {s['cases']}  ({', '.join(f'{k} {v}' for k, v in s['by_kind'].items())})")
    print("outcomes: " + ", ".join(f"{k} {v}" for k, v in s["by_outcome"].items()))
    hr = s["hit_rate"]
    print(f"hit rate (worked / settled): {'-' if hr is None else f'{hr:.0%}'}")
    print("overdue reviews: " + (", ".join(s["overdue_reviews"]) or "none"))
    r = subprocess.run(["gh", "pr", "list", "--state", "all", "--limit", "200", "--search",
                        "head:staff/", "--json", "headRefName,state,comments"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=REPO)
    if r.returncode:
        print("PR record: unavailable (gh failed)")
        return 0
    p = pr_record(json.loads(r.stdout or "[]"), args.critic)
    print(f"PRs: merged {p['merged']}, rejected {p['rejected']}, open {p['open']}; "
          f"clean first review {p['first_review_clean']}/{p['reviewed']}")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check").set_defaults(fn=cmd_check)
    sc = sub.add_parser("scorecard")
    sc.add_argument("--critic", default=None, help="count only verdicts from this login")
    sc.set_defaults(fn=cmd_scorecard)
    args = ap.parse_args(argv)
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())
