#!/usr/bin/env python3
# Adapted from tools/boredom.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Simulated boredom: how tired the maker is of each target, computed from the public record.

Standard library only; Windows, macOS, Linux. Models are bad at noticing their own ruts, so the
number comes from code, like the dreamer's draw. It is computed per worker from shared history
(pull requests), so nothing is stored and every contributor gets their own.

  python tools/boredom.py maker --worker <login>          # each open target, ranked
  python tools/boredom.py maker --worker <login> --json

Targets. A target is a top-level open issue labelled `feature` or `weakness`. A pull request counts
toward the top-level target of each issue it names (`Closes #n`, `Part of #n`, or `(#n)` in its
title), walking sub-issue parents up to the target. Only the maker's branches count:
`agent/<worker>/...`.

The model. Every unit of work on a target adds to its boredom: 1 for a unit that yielded nothing
new, less for one that did (productive work stays interesting for longer, but not forever). Each
unit's weight halves every HALF_LIFE_DAYS, so a target becomes interesting again after a rest. A
target never worked on has boredom 0, so it is the most interesting by default. At BORED or above
the target is "bored": the maker's rules then prefer anything else of the same or higher priority.
A target the owner labelled `focus` is bored only by a dry run (below), never by the score.
DRY_RUN units in a row that yielded nothing also make it bored, however the score has decayed, while
the latest of them is under HALF_LIFE_DAYS old: rest clears boredom of either kind.

Blocking targets. A target labelled `severity:critical` or `gate` is marked `"blocking": True` in
its row. Boredom never drops a blocking target and never declares it done: a game that crashes or a
gate that is not met does not stop mattering because the maker is tired of it. When a blocking
target is bored, the maker's rules require a *different approach* (another angle, a smaller
reproduction, a different subsystem) or parking it with a visible ledger entry that says what was
tried; either way it still blocks the work that depends on it.

Ranking: by priority, then `focus` targets first, then not bored before bored, then least bored,
then lowest issue number.

Yield is read from a line `Yield: yes` or `Yield: no` in a pull request body. Records without the
line count as yes if merged or still open, and no if closed without merging.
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
HALF_LIFE_DAYS = 5.0
BORED = 3.0
DRY_RUN = 3                         # this many recent dry units in a row is BORED, whatever the score
YIELD_WEIGHT = {"maker": 0.6}       # a unit that yielded something new weighs less
LOOKBACK_DAYS = 30                  # older units weigh under 2% and are not fetched
PRIORITY_RANK = {"priority:high": 0, "priority:normal": 1, "priority:low": 2}
TARGET_LABELS = ("feature", "weakness")
BLOCKING_LABELS = ("severity:critical", "gate")

YIELD_RE = re.compile(r"(?im)^[\s*_>-]*yield[\s*_]*:[\s*_]*(yes|no)\b")
REF_RE = re.compile(r"(?i)\b(?:closes|fixes|resolves|part of)\s+#(\d+)")
TITLE_REF_RE = re.compile(r"\(#(\d+)\)")


# ---------- the model ----------

def weight(yielded: bool, role: str) -> float:
    return YIELD_WEIGHT[role] if yielded else 1.0


def score(units: list[tuple[dt.datetime, bool]], role: str, now: dt.datetime) -> float:
    """Boredom from (time, yielded) units: each unit's weight, halved every HALF_LIFE_DAYS."""
    total = 0.0
    for when, yielded in units:
        age = max(0.0, (now - when).total_seconds() / 86400)
        total += weight(yielded, role) * 0.5 ** (age / HALF_LIFE_DAYS)
    return round(total, 2)


def dry_run(units: list[tuple[dt.datetime, bool]], now: dt.datetime) -> bool:
    """True if the latest DRY_RUN units, in time order, all yielded nothing, and the latest of them
    is under HALF_LIFE_DAYS old (so a rest clears it)."""
    last = sorted(units, key=lambda u: u[0])[-DRY_RUN:]
    return (len(last) == DRY_RUN and not any(y for _, y in last)
            and (now - last[-1][0]).total_seconds() < HALF_LIFE_DAYS * 86400)


def is_bored(units: list[tuple[dt.datetime, bool]], role: str, now: dt.datetime,
             focus: bool = False) -> bool:
    """A `focus` target (the owner chose it) is bored only by a dry run: the score, which also
    grows with productive work, does not park it."""
    return (not focus and score(units, role, now) >= BORED) or dry_run(units, now)


def parse_yield(text: str) -> bool | None:
    m = YIELD_RE.search(text or "")
    return None if not m else m.group(1).lower() == "yes"


def pr_yield(pr: dict) -> bool:
    y = parse_yield(pr.get("body") or "")
    if y is not None:
        return y
    return pr.get("state") != "CLOSED"     # MERGED or OPEN count as yes; closed unmerged as no


def pr_refs(pr: dict) -> list[int]:
    """Issue numbers a pull request works on: `Closes`/`Part of #n` in its body, else `(#n)` in
    its title."""
    refs = [int(n) for n in REF_RE.findall(pr.get("body") or "")]
    return refs or [int(n) for n in TITLE_REF_RE.findall(pr.get("title") or "")]


def is_maker_branch(branch: str, worker: str) -> bool:
    return (branch or "").lower().startswith(f"agent/{worker.lower()}/")


def label_names(labels) -> list[str]:
    return [l["name"] if isinstance(l, dict) else l for l in labels or []]


def is_target(labels) -> bool:
    return any(l in TARGET_LABELS for l in label_names(labels))


def maker_units(prs: list[dict], worker: str, target_of) -> dict:
    """{target number: [(time, yielded)]} from a worker's pull requests. `target_of(n)` maps an
    issue number to its top-level target's number, or None."""
    out = {}
    for pr in prs:
        if not is_maker_branch(pr.get("headRefName") or "", worker):
            continue
        targets = {t for t in (target_of(n) for n in pr_refs(pr)) if t is not None}
        when = parse_time(pr.get("createdAt"))
        for t in targets:
            out.setdefault(t, []).append((when, pr_yield(pr)))
    return out


def rank(targets: list[dict], units: dict, role: str, now: dt.datetime) -> list[dict]:
    """Each target with its boredom, in the order the maker should consider them: by priority,
    then focus first, then not bored before bored, then least bored, then lowest number.
    A row is `blocking` if the target is labelled severity:critical or gate (see the module doc:
    a bored blocking target needs a different approach, never silent abandonment)."""
    rows = []
    for t in targets:
        labels = label_names(t.get("labels"))
        pri = min((PRIORITY_RANK[l] for l in labels if l in PRIORITY_RANK), default=1)
        u = units.get(t["number"], [])
        focus = "focus" in labels
        rows.append({"number": t["number"], "title": t.get("title", ""), "priority": pri,
                     "units": len(u), "boredom": score(u, role, now), "focus": focus,
                     "bored": is_bored(u, role, now, focus),
                     "blocking": any(l in BLOCKING_LABELS for l in labels)})
    return sorted(rows, key=lambda r: (r["priority"], not r["focus"], r["bored"], r["boredom"],
                                       r["number"]))


# ---------- reading GitHub ----------

def parse_time(s: str | None) -> dt.datetime:
    if not s:
        return dt.datetime.now(dt.timezone.utc)
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def run(*cmd: str) -> str:
    r = subprocess.run(list(cmd), cwd=REPO, capture_output=True, text=True, encoding="utf-8",
                       errors="replace")
    if r.returncode:
        raise RuntimeError(f"{' '.join(cmd[:3])} failed: {r.stderr.strip()[:300]}")
    return r.stdout


def gh_json(*args: str):
    return json.loads(run("gh", *args) or "null")


def make_target_of():
    """issue number -> its top-level `feature` or `weakness` issue (walking sub-issue parents),
    cached."""
    cache: dict[int, int | None] = {}

    def target_of(n: int, depth: int = 0) -> int | None:
        if n in cache:
            return cache[n]
        result = None
        try:
            issue = gh_json("api", f"repos/{{owner}}/{{repo}}/issues/{n}")
            if "pull_request" not in issue:
                try:
                    parent = gh_json("api", f"repos/{{owner}}/{{repo}}/issues/{n}/parent")
                except RuntimeError:
                    parent = None          # 404: no parent
                if parent and depth < 5:
                    result = target_of(parent["number"], depth + 1)
                elif is_target(issue.get("labels")):
                    result = n
        except RuntimeError:
            result = None
        cache[n] = result
        return result

    return target_of


def maker_report(worker: str, now: dt.datetime) -> list[dict]:
    since = (now - dt.timedelta(days=LOOKBACK_DAYS)).date().isoformat()
    prs = gh_json("pr", "list", "--state", "all", "--author", worker, "--limit", "300",
                  "--search", f"created:>={since}",
                  "--json", "number,title,headRefName,body,state,createdAt")
    targets = {}
    for label in TARGET_LABELS:   # gh ANDs repeated --label flags, so ask once per label
        for t in gh_json("issue", "list", "--state", "open", "--label", label, "--limit", "200",
                         "--json", "number,title,labels"):
            targets[t["number"]] = t
    return rank(list(targets.values()), maker_units(prs, worker, make_target_of()), "maker", now)


# ---------- commands ----------

def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="role", required=True)
    m = sub.add_parser("maker", help="boredom with each open feature or weakness")
    m.add_argument("--worker", required=True, help="your GitHub login")
    m.add_argument("--json", action="store_true")
    args = ap.parse_args()
    now = dt.datetime.now(dt.timezone.utc)
    rows = maker_report(args.worker, now)
    if args.json:
        json.dump(rows, sys.stdout, indent=1)
        return 0
    print(f"boredom of {args.worker} (bored at {BORED}; half-life {HALF_LIFE_DAYS:g} days)")
    for r in rows:
        mark = "BORED" if r["bored"] else ("focus" if r["focus"] else "")
        block = "BLOCKING" if r["blocking"] else ""
        print(f"  #{r['number']:<4} {['high', 'normal', 'low'][r['priority']]:6} "
              f"{r['boredom']:5.2f} {r['units']:3} units {mark:5} {block:8}  {r['title'][:70]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
