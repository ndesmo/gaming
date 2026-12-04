#!/usr/bin/env python3
"""Issue claiming by comment: `/claim` and `/release`, so contributors without write access (fork
contributors) can take an approved issue the same way the studio's own agents do.

Standard library only; Windows, macOS, Linux. Run by a GitHub Actions workflow on issue_comment
with `issues: write`. It reads the event from the JSON file at $GITHUB_EVENT_PATH and passes every
value to `gh` as a separate argument, never through a shell, so a comment cannot inject anything.

  python tools/claims.py                     # act on $GITHUB_EVENT_PATH
  python tools/claims.py --event e.json      # act on another event file
  python tools/claims.py --dry-run           # print the actions only

Why a bot and not "ask a maintainer": claiming is how agents and people avoid doing the same work
twice, and only accounts with write access can assign themselves. GitHub does let a repository
assign anyone who has commented on an issue, so the workflow assigns the commenter on their behalf.

The first line of the comment, trimmed, must be exactly `/claim` or `/release`; anything else is
ignored silently, as are bots and comments on pull requests.

`/claim` succeeds only if all of these hold, else it comments the first reason and changes nothing:
  - the issue is open;
  - it is labelled `approved`, or its parent issue is (sub-issues are approved through the parent);
  - it is not labelled `blocked`;
  - nobody holds it, or its only holder's claim is stale: no comment from them on the issue and no
    (re)assignment for STALE_HOURS (LONG_HAUL_HOURS if labelled `long-haul`). Taking over a stale
    claim names the previous holder, without an @, so nobody is pinged by a bot;
  - the commenter holds fewer than MAX_CLAIMS open issues, unless they are the owner, a member or a
    collaborator (who are trusted to manage their own load). The limit keeps one contributor from
    parking on the backlog.
On success it assigns the commenter, adds `in-progress`, and says so.

`/release` removes the commenter from the assignees (removing `in-progress` once nobody is left).

decide() is a pure function from the event and a context (what gh reported) to a list of actions;
everything that touches the network is in the thin layer below it.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import subprocess
import sys

MAX_CLAIMS = 2
STALE_HOURS = 48
LONG_HAUL_HOURS = 7 * 24
TRUSTED_ASSOCIATIONS = ("OWNER", "MEMBER", "COLLABORATOR")
APPROVED, BLOCKED, IN_PROGRESS, LONG_HAUL = "approved", "blocked", "in-progress", "long-haul"


def parse_time(value) -> dt.datetime | None:
    """A datetime from ISO 8601 text or a datetime; None if unreadable (never raises)."""
    if isinstance(value, dt.datetime):
        t = value
    else:
        try:
            t = dt.datetime.fromisoformat(str(value).replace("Z", "+00:00")) if value else None
        except ValueError:
            return None
    if t is None:
        return None
    return t if t.tzinfo else t.replace(tzinfo=dt.timezone.utc)


def is_stale(claimed_at, last_comment_at, now, long_haul: bool = False) -> bool:
    """True if a claim has seen no activity for longer than the stale period. Activity is the
    later of the claim (assignment) time and the holder's latest comment on the issue. With no
    readable time at all the claim is not stale: taking work from someone on missing data is the
    worse mistake, and the owner can always reassign by hand."""
    times = [t for t in (parse_time(claimed_at), parse_time(last_comment_at)) if t]
    now = parse_time(now)
    if not times or now is None:
        return False
    hours = LONG_HAUL_HOURS if long_haul else STALE_HOURS
    return now - max(times) > dt.timedelta(hours=hours)


def stale_phrase(long_haul: bool) -> str:
    return "7 days" if long_haul else f"{STALE_HOURS} hours"


def command(body) -> str:
    """`/claim`, `/release` or "" from a comment body: its first line, trimmed, exactly."""
    if not isinstance(body, str):
        return ""
    first = body.strip().splitlines()[0].strip() if body.strip() else ""
    return first if first in ("/claim", "/release") else ""


def is_bot(user: dict) -> bool:
    login = (user.get("login") or "").lower()
    return user.get("type") == "Bot" or login.endswith("[bot]")


def _labels(issue: dict) -> set:
    return {(l.get("name") if isinstance(l, dict) else l) or "" for l in issue.get("labels") or []}


def _assignees(issue: dict) -> list[str]:
    out = [(a.get("login") if isinstance(a, dict) else a) for a in issue.get("assignees") or []]
    return [a for a in out if a]


def relevant(event) -> str:
    """The command this event asks for, or "" if it is to be ignored silently."""
    if not isinstance(event, dict):
        return ""
    if event.get("action", "created") != "created":
        return ""                                  # edits and deletions never act
    issue, comment = event.get("issue"), event.get("comment")
    if not isinstance(issue, dict) or not isinstance(comment, dict):
        return ""
    if issue.get("pull_request"):
        return ""                                  # pull request conversation, not an issue
    user = comment.get("user") or {}
    if not user.get("login") or is_bot(user):
        return ""
    return command(comment.get("body"))


def decide(event: dict, context: dict) -> list[dict]:
    """The actions for one issue_comment event, given context:
      now               datetime (or ISO text) of the decision;
      parent_approved   True if the issue's parent issue is labelled approved;
      holder_activity   {"claimed_at": ..., "last_comment_at": ...} for the sole assignee;
      open_claims       open issues assigned to the commenter, other than this one.
    Each action is {"op": "comment", "body"}, {"op": "assign"|"unassign", "login"} or
    {"op": "add_label"|"remove_label", "label"}. An empty list means do nothing."""
    cmd = relevant(event)
    if not cmd:
        return []
    issue, comment = event["issue"], event["comment"]
    login = comment["user"]["login"]
    labels = _labels(issue)
    holders = _assignees(issue)
    mine = [h for h in holders if h.lower() == login.lower()]

    def reply(text):
        return [{"op": "comment", "body": text}]

    if cmd == "/release":
        if not mine:
            return reply(f"{login} does not hold this issue, so there is nothing to release.")
        acts = [{"op": "unassign", "login": h} for h in mine]
        if len(mine) == len(holders) and IN_PROGRESS in labels:
            acts.append({"op": "remove_label", "label": IN_PROGRESS})
        return acts + reply(f"Released by {login} (via /release). The issue is free to claim.")

    long_haul = LONG_HAUL in labels
    if (issue.get("state") or "").lower() != "open":
        return reply("Cannot claim: the issue is closed.")
    if APPROVED not in labels and not context.get("parent_approved"):
        return reply("Cannot claim: the issue is not approved yet (neither it nor its parent "
                     "issue is labelled `approved`). See CONTRIBUTING.md.")
    if BLOCKED in labels:
        return reply("Cannot claim: the issue is labelled `blocked`.")
    if mine:
        return reply(f"{login} already holds this issue.")
    takeover = ""
    if len(holders) > 1:
        return reply("Cannot claim: the issue is held by " + ", ".join(holders) + ".")
    if holders:
        act = context.get("holder_activity") or {}
        if not is_stale(act.get("claimed_at"), act.get("last_comment_at"), context.get("now"),
                        long_haul):
            return reply(f"Cannot claim: the issue is held by {holders[0]}, whose claim is not "
                         f"stale yet ({stale_phrase(long_haul)} without activity).")
        takeover = holders[0]
    assoc = (comment.get("author_association") or "").upper()
    held = context.get("open_claims")
    held = held if isinstance(held, int) else MAX_CLAIMS        # unknown: assume the limit
    if assoc not in TRUSTED_ASSOCIATIONS and held >= MAX_CLAIMS:
        return reply(f"Cannot claim: {login} already holds {held} open issue(s) "
                     f"(limit {MAX_CLAIMS}). Finish or /release one first.")
    # Assign first: if GitHub refuses the new holder, the old claim is still in place.
    acts = [{"op": "assign", "login": login}]
    if takeover:
        acts.append({"op": "unassign", "login": takeover})
    if IN_PROGRESS not in labels:
        acts.append({"op": "add_label", "label": IN_PROGRESS})
    note = (f" Took over from {takeover}, whose claim had been stale for more than "
            f"{stale_phrase(long_haul)}." if takeover else "")
    return acts + reply(f"Claimed by {login} (via /claim).{note} Stale after "
                        f"{stale_phrase(long_haul)} without activity; see CONTRIBUTING.md.")


# --- the thin gh layer -------------------------------------------------------------------------

def gh(*args: str, stdin: str | None = None) -> str:
    r = subprocess.run(["gh", *args], input=stdin, capture_output=True, text=True,
                       encoding="utf-8")
    if r.returncode:
        raise RuntimeError(f"gh {' '.join(args[:2])}: {r.stderr.strip()[:300]}")
    return r.stdout


def _tsv(text: str) -> list[list[str]]:
    return [line.split("\t") for line in text.splitlines() if line.strip()]


def gather(event: dict, repo: str) -> dict:
    """What decide() needs, from GitHub. Failures leave the conservative default: not approved
    through a parent, no readable activity (so not stale), claims unknown (so at the limit)."""
    issue = event["issue"]
    n = str(issue["number"])
    login = event["comment"]["user"]["login"]
    ctx = {"now": dt.datetime.now(dt.timezone.utc), "parent_approved": False,
           "holder_activity": {}, "open_claims": None}
    if command(event["comment"].get("body")) != "/claim":
        return ctx
    if APPROVED not in _labels(issue):
        try:
            parent = json.loads(gh("api", f"repos/{repo}/issues/{n}/parent"))
            ctx["parent_approved"] = APPROVED in _labels(parent)
        except (RuntimeError, ValueError):
            pass                                   # 404: no parent
    holders = _assignees(issue)
    if len(holders) == 1:
        holder = holders[0].lower()
        try:
            rows = _tsv(gh("api", "--paginate", f"repos/{repo}/issues/{n}/events", "--jq",
                           '.[] | select(.event == "assigned") | [(.assignee.login // ""), .created_at] | @tsv'))
            claimed = [r[1] for r in rows if len(r) > 1 and r[0].lower() == holder]
            rows = _tsv(gh("api", "--paginate", f"repos/{repo}/issues/{n}/comments", "--jq",
                           '.[] | [(.user.login // ""), .created_at] | @tsv'))
            said = [r[1] for r in rows if len(r) > 1 and r[0].lower() == holder]
            ctx["holder_activity"] = {"claimed_at": max(claimed, default=None),
                                      "last_comment_at": max(said, default=None)}
        except RuntimeError:
            pass
    try:
        mine = json.loads(gh("issue", "list", "--repo", repo, "--assignee", login, "--state",
                             "open", "--limit", "100", "--json", "number"))
        ctx["open_claims"] = len([i for i in mine if str(i.get("number")) != n])
    except (RuntimeError, ValueError):
        pass
    return ctx


def execute(actions: list[dict], repo: str, number: int) -> None:
    n = str(number)
    for a in actions:
        op = a["op"]
        if op == "comment":
            gh("issue", "comment", n, "--repo", repo, "--body-file", "-", stdin=a["body"])
        elif op == "assign":
            gh("issue", "edit", n, "--repo", repo, "--add-assignee", a["login"])
        elif op == "unassign":
            gh("issue", "edit", n, "--repo", repo, "--remove-assignee", a["login"])
        elif op == "add_label":
            gh("issue", "edit", n, "--repo", repo, "--add-label", a["label"])
        elif op == "remove_label":
            gh("issue", "edit", n, "--repo", repo, "--remove-label", a["label"])


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--event", default=os.environ.get("GITHUB_EVENT_PATH", ""),
                    help="event JSON file (default $GITHUB_EVENT_PATH)")
    ap.add_argument("--dry-run", action="store_true", help="print the actions only")
    args = ap.parse_args()
    try:
        with open(args.event, encoding="utf-8") as f:
            event = json.load(f)
    except (OSError, ValueError) as e:
        print(f"claims: cannot read the event ({e})")
        return 1
    if not relevant(event):
        return 0
    repo = ((event.get("repository") or {}).get("full_name")
            or os.environ.get("GITHUB_REPOSITORY", ""))
    if not repo:
        print("claims: no repository in the event")
        return 1
    actions = decide(event, gather(event, repo))
    for a in actions:
        print("claims: " + json.dumps(a, ensure_ascii=False))
    if args.dry_run:
        return 0
    try:
        execute(actions, repo, event["issue"]["number"])
    except RuntimeError as e:
        print(f"claims: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
