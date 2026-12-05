#!/usr/bin/env python3
# Adapted from tools/merge_policy.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Which open pull requests may be merged without the owner, and merge them.

Standard library only. Run by a scheduled (or dispatched) GitHub Actions workflow from the main
branch; it reads pull requests through `gh` and never checks out or runs their code.

  python tools/merge_policy.py --reviewer <login> --apply    # merge: what merge-policy.yml runs
  python tools/merge_policy.py --reviewer <login>            # trial: comment "would merge"
  python tools/merge_policy.py --reviewer <login> --dry-run  # print only
  python tools/merge_policy.py --reviewer <login> --update-behind   # bring ready PRs up to date

The bot is live (D11 in DECISIONS.md): merge-policy.yml runs it with --apply every 30 minutes and
on dispatch. To stop it: open an issue labelled `pause-agents` (see Pausing, below), disable the
merge-policy workflow in the Actions tab, or delete the repository variable CRITIC_LOGIN.

A merge queue for a personal repository: GitHub's own needs an organization. A pull request merges
only when it already contains the current main, so its checks ran on what main will become, and two
pull requests that pass apart cannot break main together. So a run merges at most one pull request
per main: once it has merged one, main has moved and every other pull request is behind it, however
ready it looked when the run began. A ready pull request that is behind main
is brought up to date (--update-behind, run on a maintainer node with a token whose pushes start
CI); its review still counts if its own changes did not change.

A pull request is eligible only if all of these hold:
  - it is open, not a draft, and GitHub reports it mergeable;
  - every check on its head commit has passed (and there is at least one);
  - it contains the current main (otherwise it waits for --update-behind);
  - the critic's (reviewer identity's) latest review comment says "No blocking findings", for its
    head commit or for an earlier commit with exactly the same changes against main (a merge of
    main into the branch keeps a review); a comment from any other account never counts;
  - its author is trusted: the branch lives in this repository (not a fork) and the author is the
    OWNER, a MEMBER or a COLLABORATOR. A fork's pull request or an outsider's always waits for the
    owner, however clean its review: the critic reads the diff, it cannot vouch for intent;
  - it carries none of the labels that ask for a human (needs-human, canon, major-creative);
  - it touches only ALLOWED paths (game code, content, tests, experiments, playtests, dreams and
    the ledger), and nothing that changes how the studio works or what it depends on (.claude/,
    tools/, .github/, quality/, design/ canon, assets/ licensing, package manifests, build config,
    root docs). The paths come from git, not from the API: every path the head adds, changes or
    deletes against main, a rename counting as a deletion and an addition (the API's list names
    only a rename's new path, and stops at 100 files);
  - it adds nothing the bulk check refuses (tools/check_bulk.py limits).

Pausing. While the repository owner has an open issue labelled `pause-agents`, nothing is merged,
brought up to date or commented on: the same switch that pauses the agents pauses the bot. If the
check itself fails, the run does nothing (a merge can wait; an unwanted one cannot be undone).

A merged pull request's FIX findings are not lost: FIX means "true but misleading or incomplete,
change it in this PR", yet the PR merges as soon as it has no BLOCKER, before its owner has a pass
to act. So after merging, the findings marked FIX in the latest review become one issue labelled
`follow-up` and `correction`, which the author takes without approval.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time

# Everything not listed waits for the owner. assets/ carries licences; design/ is canon and
# creative direction; package.json and package-lock.json are the dependency supply chain;
# vite/ts/playwright config, index.html and quality/ decide what "passing" means.
ALLOWED = ("src/", "content/", "tests/", "experiments/", "playtests/", "dreams/")
ALLOWED_FILES = ("LEDGER.md",)
DEPLOY_WORKFLOW = "pages.yml"      # started after merges that change what the site serves
DEPLOY_PREFIXES = ("src/", "content/", "assets/", "site/")
DEPLOY_FILES = ("index.html",)
MARKER_RE = re.compile(r"<!-- critic-loop sha=([0-9a-f]{7,40}) -->")
# The critic writes `**Verdict:** No blocking findings`; the older `**Verdict: No blocking
# findings**` form is accepted too, since both are the critic's own words.
CLEAN_RE = re.compile(r"(?i)\*\*Verdict:(?:\*\*)?\s*no blocking findings")
TRIAL_MARK = "<!-- merge-policy sha={sha} -->"
PASSED = ("SUCCESS", "NEUTRAL", "SKIPPED")
TRUSTED_ASSOCIATIONS = ("OWNER", "MEMBER", "COLLABORATOR")
HUMAN_LABELS = ("needs-human", "canon", "major-creative")


def path_ok(path: str) -> bool:
    return path in ALLOWED_FILES or path.startswith(ALLOWED)


def label_names(pr: dict) -> set:
    return {(l.get("name") if isinstance(l, dict) else l) or "" for l in pr.get("labels") or []}


def author_trusted(pr: dict) -> str:
    """Why the pull request's author is not trusted to merge without the owner, or "" if they are.
    Missing fields fail closed: an unknown association is not a trusted one. A fork's branch is
    never trusted, even from a collaborator, because its head can move outside this repository."""
    if pr.get("isCrossRepository") is not False:
        return "from a fork (or unknown origin): the owner merges"
    assoc = (pr.get("authorAssociation") or "").upper()
    if assoc not in TRUSTED_ASSOCIATIONS:
        return f"author association is {assoc or 'unknown'}: the owner merges"
    return ""


def latest_review(comments: list[dict], reviewer: str) -> dict | None:
    """The critic's most recent review comment, or None. Others never count."""
    mine = [c for c in comments
            if ((c.get("author") or {}).get("login") or "").lower() == reviewer.lower()
            and MARKER_RE.search(c.get("body") or "")]
    return max(mine, key=lambda c: c.get("createdAt") or "", default=None)


def reasons_not(pr: dict, reviewer: str, bulk_problems: list[str], behind: bool = False,
                same_change=lambda reviewed, head: False) -> list[str]:
    """Why a pull request may not be merged without the owner; empty if it may. `behind` says it
    lacks the current main; same_change(reviewed, head) says two commits make the same changes."""
    out = []
    if pr.get("isDraft"):
        out.append("draft")
    if pr.get("mergeable") != "MERGEABLE":
        out.append(f"mergeable state is {pr.get('mergeable')}")
    checks = pr.get("statusCheckRollup") or []
    states = [(c.get("conclusion") or c.get("state") or "").upper() for c in checks]
    if not checks:
        out.append("no checks ran")
    elif any(s not in PASSED for s in states):
        out.append("checks not all passed")
    review = latest_review(pr.get("comments") or [], reviewer)
    head = pr.get("headRefOid") or ""
    if not review:
        out.append(f"no review from {reviewer}")
    else:
        sha = MARKER_RE.search(review["body"]).group(1)
        if not head.startswith(sha) and not same_change(sha, head):
            out.append("the latest review is for an older commit")
        elif not CLEAN_RE.search(review["body"]):
            out.append("the latest review has blocking findings")
    untrusted = author_trusted(pr)
    if untrusted:
        out.append(untrusted)
    human = sorted(label_names(pr) & set(HUMAN_LABELS))
    if human:
        out.append("labelled " + ", ".join(human) + ": the owner decides")
    # Paths keep every byte (identity) for the checks; they are escaped only here, for display.
    other = [printable(f["path"]) for f in pr.get("files") or [] if not path_ok(f["path"])]
    if other:
        out.append("touches paths the owner merges: " + ", ".join(sorted(other)[:5])
                   + (" ..." if len(other) > 5 else ""))
    if pr.get("filesError"):
        out.append(f"could not read its changed paths from git ({pr['filesError']})")
    elif not pr.get("files"):
        out.append("no files")
    out += [f"bulk: {p}" for p in bulk_problems]
    if behind:
        out.append(BEHIND)
    return out


BEHIND = "behind main"
ITEM_RE = re.compile(r"(?m)^\s*\d+\.\s")
FIX_RE = re.compile(r"\bFIX\b")          # the severity word; "Fix" or "fixed" never match
SECTION_END_RE = re.compile(r"(?m)^\s*\*\*(?:Checks|Verdict)\b")


def fix_findings(body: str) -> list[str]:
    """The numbered findings of a review comment whose severity is FIX, each as written."""
    starts = [m.start() for m in ITEM_RE.finditer(body)] + [len(body)]
    out = []
    for a, b in zip(starts, starts[1:]):
        item = body[a:b]
        end = SECTION_END_RE.search(item)
        item = (item[:end.start()] if end else item).strip()
        if FIX_RE.search(item):
            out.append(item)
    return out


def fix_issue(pr: dict, findings: list[str]) -> tuple[str, str]:
    """Title and body of the follow-up issue for a merged pull request's FIX findings."""
    n = pr["number"]
    title = f"FIX findings left by #{n}: {pr.get('title', '')}"[:120]
    body = (f"#{n} merged with these FIX findings from its latest review still open. FIX means "
            "true but misleading or incomplete, so the change should be corrected.\n\n"
            + "\n\n".join(findings)
            + "\n\nCheck each against `main` first: skip any already fixed or withdrawn in a later "
            "comment on the PR. As a `correction`, the fix may only correct, qualify or complete "
            "what merged; anything that changes scope or design needs its own issue.\n\n"
            "Filed automatically by `tools/merge_policy.py` after the merge.")
    return title, body


def git(*args: str) -> str:
    # Read bytes and decode them here: text mode would also fold CRLF and a lone CR into LF. With
    # surrogateescape, bytes that are not UTF-8 (a Latin-1 file, a file name) survive too, so the
    # decode is lossless: two outputs compare equal only when their bytes are equal. Text meant
    # for people must pass through `printable` first.
    r = subprocess.run(["git", *args], capture_output=True)
    if r.returncode:
        err = decode(r.stderr).strip()[:200]
        raise RuntimeError(f"git {' '.join(args[:2])}: {printable(err)}")
    return decode(r.stdout)


def decode(raw: bytes) -> str:
    """Bytes from a subprocess as text, every byte kept (see `git`)."""
    return raw.decode("utf-8", "surrogateescape")


def printable(text: str) -> str:
    """`text` read by `git`, with any byte that is not UTF-8 written as an escape (\\xe9), so it
    can be printed or posted without an encoding error. For display only, not identity: a name
    holding a literal backslash can print the same as one holding the raw byte."""
    return text.encode("utf-8", "surrogateescape").decode("utf-8", "backslashreplace")


def own_change(commit: str) -> str:
    """The changes a commit makes against main (from where it left main): what a review saw."""
    base = git("merge-base", "origin/main", commit).strip()
    # --full-index: two different binary files differ in their full blob hashes, not abbreviated ones.
    return git("diff", "--no-color", "--no-ext-diff", "--full-index", base, commit)


def make_same_change():
    def same(reviewed: str, head: str) -> bool:
        try:
            return own_change(reviewed) == own_change(head)
        except RuntimeError:
            return False               # the reviewed commit is unknown here: not the same
    return same


def changed_files(ref: str, head: str) -> list[dict]:
    """Every path the pull request adds, changes or deletes against main, read from git: `ref` is
    its fetched head, which must be the commit GitHub listed (`head`), or the paths would describe
    a different commit from the one merged. Renames are not paired up, so a file moved out of a
    protected folder shows its old path too. A path that is not UTF-8 holds lone surrogates;
    escape it with `printable` before showing it. Raises RuntimeError if git cannot say."""
    at = git("rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}").strip()
    if at != head:
        raise RuntimeError(f"the fetched head {at[:7]} is not the listed head {head[:7]}")
    out = git("diff", "--name-only", "--no-renames", "-z", f"origin/main...{ref}")
    # The decoded path, not its escaped display form: the allow-list checks identity.
    return [{"path": p} for p in out.split("\0") if p]


def use_git_files(pr: dict, ref: str) -> None:
    """Replace the API's file list (new names only, at most 100) with git's. On failure the pull
    request has no files and says why, so it is not eligible."""
    pr.pop("filesError", None)
    try:
        pr["files"] = changed_files(ref, pr.get("headRefOid") or "")
    except RuntimeError as e:
        pr["files"], pr["filesError"] = [], str(e)


def is_behind(ref: str) -> bool:
    return subprocess.run(["git", "merge-base", "--is-ancestor", "origin/main", ref]).returncode != 0


def needs_deploy(pr: dict) -> bool:
    """A merge changes what the Pages build serves: game code, content, assets or the page."""
    return any(f["path"].startswith(DEPLOY_PREFIXES) or f["path"] in DEPLOY_FILES
               for f in pr.get("files") or [])


PAUSE_LABEL = "pause-agents"


def owner_pauses(issues: list[dict], owner: str) -> list[int]:
    """Numbers of the open pause issues the repository owner opened (anyone can open an issue on a
    public repository, so only the owner's count)."""
    return [i["number"] for i in issues
            if ((i.get("author") or {}).get("login") or "").lower() == (owner or "").lower()
            and owner]


def pause_reason() -> str | None:
    """Why this run must not act, or None. Fails closed: any error is a reason."""
    try:
        owner = gh("api", "repos/{owner}/{repo}", "--jq", ".owner.login").strip()
        if not owner:
            return "could not determine the repository owner"
        # Ask for the owner's issues only: a list of everyone's is paged, and strangers' issues
        # could push the owner's off the page. owner_pauses still checks the author.
        issues = json.loads(gh("issue", "list", "--state", "open", "--label", PAUSE_LABEL,
                               "--author", owner, "--limit", "100",
                               "--json", "number,author") or "[]")
    except (RuntimeError, ValueError) as e:
        return f"could not check for a {PAUSE_LABEL} issue ({e})"
    nums = owner_pauses(issues, owner)
    return f"paused by the owner's {PAUSE_LABEL} issue " + ", ".join(f"#{n}" for n in nums) if nums else None


def gh(*args: str) -> str:
    # GitHub's JSON is UTF-8, but stderr can echo local bytes: decode as `git` does, escape errors.
    # Stdout is expected to be UTF-8; surrogates from a malformed reply are tolerated, not expected.
    r = subprocess.run(["gh", *args], capture_output=True)
    if r.returncode:
        raise RuntimeError(f"gh {' '.join(args[:2])}: {printable(decode(r.stderr).strip()[:300])}")
    return decode(r.stdout)


def settle_mergeable(pr: dict, tries: int = 4, wait: float = 5.0) -> None:
    """GitHub computes a pull request's mergeable state lazily: a list query often says UNKNOWN.
    Asking for the one pull request starts the computation; ask again until it settles."""
    for _ in range(tries):
        if pr.get("mergeable") != "UNKNOWN":
            return
        time.sleep(wait)
        pr["mergeable"] = json.loads(gh("pr", "view", str(pr["number"]), "--json",
                                        "mergeable"))["mergeable"]


def fetch_association(pr: dict) -> None:
    """`gh pr list --json` has no authorAssociation field, so ask the REST API per pull request.
    On failure it stays unset, which author_trusted treats as untrusted."""
    try:
        pr["authorAssociation"] = gh("api", f"repos/{{owner}}/{{repo}}/pulls/{pr['number']}",
                                     "--jq", ".author_association").strip()
    except RuntimeError:
        pr.pop("authorAssociation", None)


def bulk_problems(number: int) -> list[str]:
    """tools/check_bulk.py on the pull request's head, run from main's copy (git data only)."""
    ref = f"refs/remotes/origin/pr/{number}"
    subprocess.run(["git", "fetch", "-q", "origin", f"+pull/{number}/head:{ref}"], check=True)
    sys.path.insert(0, "tools")
    import check_bulk
    return check_bulk.problems(check_bulk.changes("origin/main", ref))


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):     # a second guard: text is escaped before printing
        sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--reviewer", required=True, help="the critic identity's GitHub login")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="print only")
    mode.add_argument("--apply", action="store_true", help="merge eligible pull requests")
    mode.add_argument("--update-behind", action="store_true",
                      help="merge main into ready pull requests that are behind it")
    args = ap.parse_args()
    if not args.dry_run:
        reason = pause_reason()
        if reason:
            print(f"not acting: {reason}")
            return 0
    prs = json.loads(gh("pr", "list", "--state", "open", "--limit", "100", "--json",
                        "number,title,isDraft,mergeable,headRefOid,statusCheckRollup,"
                        "comments,labels,isCrossRepository"))
    subprocess.run(["git", "fetch", "-q", "origin", "+main:refs/remotes/origin/main"], check=False)
    same_change = make_same_change()
    deploy = False
    main_moved = False                 # this run merged something: main is no longer what we fetched
    for pr in prs:
        fetch_association(pr)
        try:
            settle_mergeable(pr)
        except RuntimeError:
            pass                                       # stays UNKNOWN: not eligible this run
        try:
            bulk = bulk_problems(pr["number"])
        except Exception as e:                         # any failure of the check: refuse, do not crash
            bulk = [f"could not check ({printable(str(e))})"]   # fails closed, never crashes
        ref = f"refs/remotes/origin/pr/{pr['number']}"
        use_git_files(pr, ref)
        behind = main_moved or is_behind(ref)
        why = reasons_not(pr, args.reviewer, bulk, behind, same_change)
        head = pr["headRefOid"]
        print(f"#{pr['number']}: " + ("ELIGIBLE" if not why else "owner: " + "; ".join(why)))
        if args.update_behind:
            if why == [BEHIND]:
                gh("api", "--method", "PUT", f"repos/{{owner}}/{{repo}}/pulls/{pr['number']}/update-branch",
                   "-f", f"expected_head_sha={head}")
                print(f"#{pr['number']}: brought up to date with main")
            continue
        if why or args.dry_run:
            continue
        if args.apply:
            gh("pr", "merge", str(pr["number"]), "--merge", "--match-head-commit", head)
            print(f"#{pr['number']}: merged" + (" (deploys the site)" if needs_deploy(pr) else ""))
            fixes = fix_findings(latest_review(pr["comments"], args.reviewer)["body"])
            if fixes:
                title, body = fix_issue(pr, fixes)
                try:
                    url = gh("issue", "create", "--title", title, "--body", body,
                             "--label", "follow-up", "--label", "correction").strip()
                    print(f"#{pr['number']}: {len(fixes)} FIX finding(s) filed as {url}")
                except RuntimeError as e:          # the merge stands; say what was not filed
                    print(f"#{pr['number']}: could not file its FIX findings: {e}")
            deploy = deploy or needs_deploy(pr)
            main_moved = True
            continue
        mark = TRIAL_MARK.format(sha=head)
        if any(mark in (c.get("body") or "") for c in pr.get("comments") or []):
            continue                                   # already said so for this commit
        gh("pr", "comment", str(pr["number"]), "--body",
           f"{mark}\nMerge policy (trial): this pull request **would merge** without the owner: "
           f"checks passed, {args.reviewer} found no blocking findings on {head[:7]}, its author "
           f"is trusted, and it touches only paths the policy allows. Trial mode: nothing was "
           f"merged.")
    if deploy:
        # Merges made with the workflow's token start no other workflow, so deploy explicitly.
        gh("workflow", "run", DEPLOY_WORKFLOW, "--ref", "main")
        print(f"started {DEPLOY_WORKFLOW}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
