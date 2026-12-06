#!/usr/bin/env python3
# Adapted from tools/agents.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Supervisor for the studio's agents: director, maker, critic, playtester, dreamer and talent.
Standard library only; Windows, macOS, Linux. The director keeps the plan and the backlog; the maker
builds features and fixes weaknesses; the critic reviews every pull request; the playtester plays
each new build of main in a real browser; the dreamer invents unconventional ideas, most of which
are parked or dead by design; talent looks for gaps in the studio's own skills and roles and
proposes changes to them, which only the owner can approve.

Each pass is one fresh, non-interactive `claude -p "/<role>-loop ..."` run inside that role's
git worktree. The supervisor owns the schedule: it sleeps for the interval the pass asked for
(a final `NEXT: <minutes>` line), waits out usage limits, retries after crashes, and starts a
critic pass as soon as another role's pass changes a pull request. Every 5 minutes it also checks
the open pull requests and wakes the owner of any agent PR that conflicts with main, fails CI or
has blocking review findings.

  python tools/agents.py run                 # run all roles until stopped (Ctrl+C)
  python tools/agents.py --roles maker,critic run   # only some roles
  python tools/agents.py once critic         # run a single pass, then exit
  python tools/agents.py once maker --dry-run
  python tools/agents.py status              # last pass, next pass, open PRs and boredom
  python tools/agents.py usage               # passes, tokens and estimated cost per role
  python tools/agents.py doctor              # check the prerequisites (read-only)
  python tools/agents.py setup               # doctor, then create the worktrees and install
  python tools/agents.py teardown            # remove the worktrees, refusing if work could be lost
  python tools/agents.py board-sync          # sync the project board with issue and PR state

Pausing. The owner pauses every agent by creating the file .agent-logs/PAUSE, or by opening an
issue labelled `pause-agents` (only issues the repository owner opened count). Passes in progress
finish; no new pass starts until the pause is lifted. The supervisor rechecks every 10 minutes.

Models. Defaults are Claude Code aliases, never dated model ids, so they follow the current
models: `opus` for most roles and `sonnet` for the playtester and talent. Change them with
--model, with --models role=model, or with the STUDIO_MODEL environment variable.

Permissions: allow and deny rules are read from origin/main's .claude/settings.json (never from
a PR branch) and passed with --settings, with --permission-mode auto and --permission-prompts
none, so nothing ever waits on a prompt and the deny rules always apply. Every "ask" rule there
becomes a deny rule for agents: "ask" means a person confirms each time (the owner approving
work in their own session, for example), and an unattended agent has no person to ask.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
LOGS = REPO / ".agent-logs"
ROLES = ("director", "maker", "critic", "playtester", "dreamer", "talent")
# A short root on Windows: node_modules paths are deep, and the classic 260-character path limit
# still bites some tools there.
DEFAULT_WORKTREES = Path("C:/gw") if os.name == "nt" else Path.home() / "gaming-worktrees"
# Claude Code aliases, not dated model ids: an alias follows the current model, so a default never
# goes stale. The playtester mostly drives a browser and reads screenshots, and talent mostly reads
# records and files issues; a faster model is enough for both.
DEFAULT_MODEL = "opus"
ROLE_MODEL = {"playtester": "sonnet", "talent": "sonnet"}
MODEL_ENV = "STUDIO_MODEL"
PASS_TIMEOUT = {"maker": 2 * 3600, "critic": 2 * 3600, "director": 3600,
                "playtester": 90 * 60, "dreamer": 2 * 3600, "talent": 3600}  # seconds
DEFAULT_NEXT = {"maker": 30, "critic": 20, "director": 720, "playtester": 240,
                "dreamer": 360, "talent": 300}  # minutes, if a pass doesn't say
# What a pass's `NEXT:` may ask for, in minutes. Outside it the role's default is used instead: one
# confused or injected final message must not park a role for years, loop it every minute, or
# overflow the date arithmetic. Roles with daily rhythms may ask for up to three days.
NEXT_RANGE = {"maker": (5, 1440), "critic": (5, 1440), "playtester": (5, 1440),
              "director": (5, 4320), "dreamer": (5, 4320), "talent": (5, 4320)}
LIMIT_WAIT_MAX = 8 * 24 * 60        # minutes: a weekly usage limit resets within a week
CHANGES_PRS = ("maker", "director", "playtester", "dreamer", "talent")   # their PR changes wake the critic
MERGE_EVERY = 1200                  # seconds between starts of the merge-policy workflow
WATCH_EVERY = 300                   # seconds between checks of open PRs for conflicts and failing CI
CI_FAILED = ("FAILURE", "TIMED_OUT", "STARTUP_FAILURE", "ERROR")
REVIEW_MARKER = re.compile(r"<!--\s*critic-loop sha=([0-9a-f]{7,40})\s*-->")
BLOCKING = re.compile(r"(\d+)\s+blocking finding", re.I)
# Spending guards, in Claude Code's estimated USD. On a subscription these are not charges, but they
# track how much of the shared plan allowance a role uses. All roles share one account, so the caps
# keep one role from starving the others. Override with --daily-budgets and --pass-budgets.
PASS_BUDGET_USD = {"maker": 6.0, "critic": 4.0, "director": 5.0, "playtester": 4.0,
                   "dreamer": 5.0, "talent": 2.0}    # one pass is stopped here
# The critic reviews every PR head and gates every merge; at 30 its 5-hour share paused it with
# nine PRs waiting, so the owner raised it to 60 (2026-12-04).
DAILY_BUDGET_USD = {"maker": 30.0, "critic": 60.0, "director": 8.0, "playtester": 10.0,
                    "dreamer": 10.0, "talent": 6.0}  # role pauses until midnight
IDLE_NEXT = 60
PAUSE_RECHECK = 10                  # minutes between checks while the owner has paused the agents
PAUSE_LABEL = "pause-agents"
RETRY_BACKOFF = [5, 15, 30, 60]     # minutes after consecutive failures
WAIT_STEP = 60                      # seconds; waits recheck the wall clock this often (see wait_until)
MIN_NODE = 22
SUPERVISOR_NOTE = ("[supervisor] Started by tools/agents.py for a single iteration. Do not call "
                   "ScheduleWakeup and do not message other sessions; the supervisor schedules "
                   "and notifies. This run ends when your turn ends, and any subagent still "
                   "running is then killed and its work lost: run subagents in the foreground "
                   "(never in the background) and wait for every one of them before your final "
                   "message. Commit and push anything worth keeping before you finish. End your "
                   "final message with a line `NEXT: <minutes>`.")
# Markers a parent Claude Code session leaves in the environment; children must not inherit them.
STRIP_ENV = ("CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_MESSAGING_SOCKET",
             "CLAUDE_CODE_MESSAGING_TOKEN", "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT",
             "CLAUDE_CODE_SSE_PORT")
BRANCH_PREFIXES = {"agent/": "maker", "dream/": "dreamer", "playtest/": "playtester",
                   "direct/": "director", "staff/": "talent"}

_print_lock = threading.Lock()


def log(msg: str) -> None:
    """Print, and append to .agent-logs/supervisor.log (pythonw and Task Scheduler have no console)."""
    line = f"{dt.datetime.now():%Y-%m-%d %H:%M:%S}  {msg}"
    with _print_lock:
        if sys.stdout:
            print(line, flush=True)
        try:
            LOGS.mkdir(exist_ok=True)
            with open(LOGS / "supervisor.log", "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except OSError:
            pass


# Under pythonw (the scheduled task) there is no console, and each console program the supervisor
# starts would open a visible window. CREATE_NO_WINDOW gives it a hidden console, which its own
# children inherit. From a console, children share it instead, so Ctrl+C still reaches a pass.
def _no_window_flag() -> int:
    if os.name != "nt":
        return 0
    import ctypes
    has_console = bool(ctypes.windll.kernel32.GetConsoleCP())   # 0: no console, hidden or not
    return 0 if has_console else subprocess.CREATE_NO_WINDOW


NO_WINDOW = _no_window_flag()


def console_python(exe: str = sys.executable) -> str:
    """The Python to run helper scripts with. Under pythonw (the scheduled task) sys.executable is
    pythonw.exe, which gets no console even with CREATE_NO_WINDOW, so every git or gh it starts
    opens a visible window. python.exe next to it gets the hidden console, and so do its children."""
    p = Path(exe)
    if p.name.lower() == "pythonw.exe" and (p.parent / "python.exe").exists():
        return str(p.parent / "python.exe")
    return exe


def run(cmd: list[str], cwd: Path | None = None, timeout: float | None = None,
        env: dict | None = None, stdin: str | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8",
                          errors="replace", timeout=timeout, env=env, input=stdin,
                          creationflags=NO_WINDOW)


def git(wt: Path, *args: str) -> subprocess.CompletedProcess:
    return run(["git", "-C", str(wt), *args])


def node_tool(name: str, which=shutil.which) -> str:
    """The command to start npm or npx with. On Windows they are batch files (npm.cmd), which
    CreateProcess does not find from a bare `npm`; shutil.which applies PATHEXT and finds them.
    Falls back to the bare name, so a missing tool fails with a clear "not found" from run()."""
    return which(name) or name


def find_claude(required: bool = True) -> str | None:
    native = Path.home() / ".local" / "bin" / ("claude.exe" if os.name == "nt" else "claude")
    if native.exists():
        return str(native)
    found = shutil.which("claude")
    if not found and required:
        sys.exit("claude not found: install Claude Code first")
    return found


def repo_slug() -> str | None:
    """owner/repo of the origin remote, or None."""
    return parse_slug(git(REPO, "remote", "get-url", "origin").stdout)


# ---------- pure helpers (tested in tools/test_agents.py) ----------

def parse_next(text: str) -> int | None:
    """Minutes from the last `NEXT: <n>` line of a pass's final message."""
    found = re.findall(r"NEXT:\s*(\d+)", text or "")
    if not found:
        return None
    digits = found[-1].lstrip("0") or "0"
    return int(digits) if len(digits) <= 9 else 10 ** 9   # int() refuses very long digit strings


def clamp_next(role: str, minutes: int | None) -> int:
    """The minutes until a role's next pass: what the pass asked for if within NEXT_RANGE,
    otherwise the role's default."""
    lo, hi = NEXT_RANGE.get(role, (5, 1440))
    return minutes if minutes is not None and lo <= minutes <= hi else DEFAULT_NEXT[role]


def parse_limit_reset(text: str, now: dt.datetime) -> dt.datetime | None:
    """Reset time from "You've hit your session limit · resets 3:45pm" (or "resets Mon 12:00am").

    Returns None if the text is not a usage-limit message."""
    # Any "You've hit your <session|weekly|5-hour|…> limit" wording, or a bare "usage limit".
    if not re.search(r"hit your [\w\s-]{0,30}?limit|usage limit", text or "", re.I):
        return None
    m = re.search(r"resets\s+(?:(mon|tue|wed|thu|fri|sat|sun)\w*\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)",
                  text, re.I)
    if not m:
        return now + dt.timedelta(minutes=30)
    day, hour, minute, ampm = m.group(1), int(m.group(2)), int(m.group(3) or 0), m.group(4).lower()
    hour = hour % 12 + (12 if ampm == "pm" else 0)
    reset = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if day:
        target = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].index(day.lower()[:3])
        reset += dt.timedelta(days=(target - now.weekday()) % 7)
    if reset <= now:
        reset += dt.timedelta(days=7 if day else 1)
    return reset + dt.timedelta(minutes=2)


def parse_result(stdout: str) -> dict:
    """The final result object from `claude -p --output-format json` output.

    Accepts a single JSON object or a list of messages (takes the last one with type "result").
    Never raises; returns {} if nothing usable is found."""
    try:
        data = json.loads(stdout or "")
    except (json.JSONDecodeError, TypeError, ValueError):
        return {}
    if isinstance(data, dict):
        return data
    if isinstance(data, list):
        results = [m for m in data if isinstance(m, dict) and m.get("type") == "result"]
        return results[-1] if results else {}
    return {}


def agent_settings(main_settings_json: str) -> dict:
    """The --settings payload: main's allow and deny rules, never waiting on a prompt, and main's
    hooks (such as a check on `git push`), so a branch cannot drop its own gates."""
    settings = json.loads(main_settings_json)
    perms = settings.get("permissions", {})
    # "ask" rules need a person to confirm; for an unattended agent they are deny rules.
    deny = list(perms.get("deny", []))
    deny += [r for r in perms.get("ask", []) if r not in deny]
    out = {"permissions": {"allow": perms.get("allow", []), "deny": deny,
                           "denyInsteadOfPrompting": True}}
    if settings.get("hooks"):
        out["hooks"] = settings["hooks"]
    return out


def load_records(logs: Path) -> list[dict]:
    records = []
    for f in sorted(logs.glob("*/*.json")):
        try:
            records.append(json.loads(f.read_text(encoding="utf-8")))
        except (json.JSONDecodeError, OSError):
            pass
    return records


def spent(records: list[dict], role: str, since: dt.datetime) -> float:
    """Estimated USD spent by a role on passes started at or after `since`."""
    return sum((r.get("cost_usd") or 0) for r in records
               if r.get("role") == role and dt.datetime.fromisoformat(r["started"]) >= since)


WINDOW_HOURS = 5   # the plan's usage window: spread each day's budget across the day


def window_resume(records: list[dict], role: str, daily_cap: float, now: dt.datetime,
                  hours: float = WINDOW_HOURS) -> dt.datetime | None:
    """When a role may start its next pass under the rolling-window cap, or None if it may now.

    In any `hours` window a role may spend `hours/24` of its daily cap, so the day's budget is
    spread over the day rather than spent in the first hours after midnight. A pass may start while
    the role's spend on passes started in the last `hours` is under that share; one pass may
    overshoot it. Otherwise the role waits until enough of that spend falls out of the window."""
    cap = daily_cap * hours / 24
    since = now - dt.timedelta(hours=hours)
    recent = sorted((dt.datetime.fromisoformat(r["started"]), r.get("cost_usd") or 0)
                    for r in records
                    if r.get("role") == role and dt.datetime.fromisoformat(r["started"]) > since)
    total = sum(c for _, c in recent)
    if total < cap:
        return None
    for started, cost in recent:          # oldest first: wait for it to leave the window
        total -= cost
        if total < cap:
            return started + dt.timedelta(hours=hours)
    return recent[-1][0] + dt.timedelta(hours=hours)


def summarize(records: list[dict], since: dt.datetime) -> dict:
    """Per role: passes, minutes, estimated USD, and tokens per model, since a time."""
    out: dict = {}
    for r in records:
        if dt.datetime.fromisoformat(r["started"]) < since:
            continue
        s = out.setdefault(r["role"], {"passes": 0, "minutes": 0.0, "usd": 0.0, "tokens": {}})
        s["passes"] += 1
        s["minutes"] += r.get("minutes") or 0
        s["usd"] += r.get("cost_usd") or 0
        for model, u in (r.get("model_usage") or {}).items():
            n = sum(v for k, v in (u or {}).items() if k.lower().endswith("tokens") and isinstance(v, (int, float)))
            s["tokens"][model] = s["tokens"].get(model, 0) + n
    return out


DIGEST_DAYS = 7
DIGEST_RESULTS = 6       # latest pass summaries per role in the talent digest
DIGEST_CHARS = 600


def talent_digest(records: list[dict], state: dict, now: dt.datetime) -> dict:
    """What the talent role reads about the other roles: the pass records live only in the
    supervisor's checkout (.agent-logs), which a pass in its own worktree cannot see. Spend,
    outcomes and each role's latest summaries over the last DIGEST_DAYS days; no secrets, no
    stderr."""
    since = now - dt.timedelta(days=DIGEST_DAYS)
    week = summarize(records, since)
    day = summarize(records, now - dt.timedelta(days=1))
    roles = {}
    for role in ROLES:
        mine = sorted((r for r in records if r.get("role") == role
                       and dt.datetime.fromisoformat(r["started"]) >= since),
                      key=lambda r: r["started"])
        outcomes: dict = {}
        for r in mine:
            key = r.get("subtype") or ("ok" if r.get("exit_code") == 0 else "failed")
            outcomes[key] = outcomes.get(key, 0) + 1
        roles[role] = {
            "passes_7d": week.get(role, {}).get("passes", 0),
            "usd_7d": round(week.get(role, {}).get("usd", 0.0), 2),
            "usd_24h": round(day.get(role, {}).get("usd", 0.0), 2),
            "minutes_7d": round(week.get(role, {}).get("minutes", 0.0), 1),
            "outcomes_7d": outcomes,
            "status": (state.get(role) or {}).get("status", "never run"),
            "latest": [{"started": r["started"],
                        "result": (r.get("result") or "")[:DIGEST_CHARS]}
                       for r in mine[-DIGEST_RESULTS:]],
        }
    return {"generated": now.isoformat(timespec="minutes"), "days": DIGEST_DAYS,
            "daily_budget_usd": dict(DAILY_BUDGET_USD), "roles": roles}


def parse_models(spec: str) -> dict:
    """'critic=sonnet,dreamer=opus' -> {role: model}."""
    out = {}
    for part in filter(None, (p.strip() for p in (spec or "").split(","))):
        role, _, value = part.partition("=")
        role, value = role.strip(), value.strip()
        if role not in ROLES or not value:
            raise ValueError(f"bad model '{part}'; use role=model with role in {', '.join(ROLES)}")
        out[role] = value
    return out


def resolve_models(model: str | None = None, overrides: dict | None = None,
                   env: dict | None = None) -> dict:
    """{role: model}. Precedence, lowest first: DEFAULT_MODEL and ROLE_MODEL; then a base model
    from STUDIO_MODEL in `env`, or --model (which wins over the environment), applied to the roles
    without a ROLE_MODEL entry; then --models per role, which wins over everything."""
    base = model or (env or {}).get(MODEL_ENV) or DEFAULT_MODEL
    out = {r: ROLE_MODEL.get(r, base) for r in ROLES}
    out.update(overrides or {})
    return out


def parse_budgets(spec: str, base: dict) -> dict:
    """'maker=25,critic=10' -> base with those roles overridden."""
    out = dict(base)
    for part in filter(None, (p.strip() for p in (spec or "").split(","))):
        role, _, value = part.partition("=")
        role = role.strip()
        if role not in base or not value:
            raise ValueError(f"bad budget '{part}'; use role=dollars with role in {', '.join(base)}")
        out[role] = float(value)
    return out


def scheduled_resume(saved: dict, now: dt.datetime, role: str | None = None) -> dt.datetime | None:
    """When a restarted supervisor should first run a role, from the state the last supervisor
    saved: its next pass after a finished one, or the reset after a usage limit, if still to come.
    None means run now: a role that was running (an orphan pass is waited for separately), failed,
    was paused at its daily cap (re-checked against the caps this supervisor was started with), or
    has no saved schedule, or whose saved time is further ahead than it could legitimately be
    (NEXT_RANGE for the role, a week and a day for a usage limit): that state is not trusted."""
    key = {"ok": "next", "pass-budget-hit": "next", "usage-limit": "resumes"}.get(saved.get("status"))
    try:
        when = dt.datetime.fromisoformat(saved[key]) if key and saved.get(key) else None
    except (ValueError, TypeError):
        return None
    if not when or when <= now:
        return None
    limit = LIMIT_WAIT_MAX if key == "resumes" else NEXT_RANGE.get(role, (0, max(hi for _, hi in NEXT_RANGE.values())))[1]
    return when if when <= now + dt.timedelta(minutes=limit) else None


def is_orphan_pass(command_line: str, role: str) -> bool:
    """True if a process command line is a supervisor-started pass of this role."""
    return f"/{role}-loop [supervisor]" in (command_line or "")


# The project's critic identity (a machine account) is held only on trusted maintainer nodes, in
# a file outside every worktree. No pass ever gets its token, the critic's included: a critic pass
# runs the pull request's own code (npm ci, tests, captures), and anything in its environment is
# readable by that code. The critic writes what it wants posted in its final message, which code
# it runs cannot write to, and the supervisor posts it under the critic account afterwards
# (parse_critic_posts, post_for_critic), so a merge workflow can trust the account's verdicts.
CRITIC_TOKEN_FILE = Path.home() / ".config" / "gaming-studio" / "critic-token"
TOKEN_ENV = ("GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN")


def critic_token(path: Path | None = None) -> str | None:
    try:
        token = (path or CRITIC_TOKEN_FILE).read_text(encoding="utf-8").strip()
    except OSError:
        return None
    return token or None


def child_env(base: dict, role: str = "", critic_login: str | None = None) -> dict:
    """A pass's environment: no parent-session markers and no GitHub token at all, so every pass
    uses gh's own login. A critic pass is told the critic account's login (not a secret), so it
    can tell which reviews are its own; it never gets that account's token."""
    env = {k: v for k, v in base.items() if k not in STRIP_ENV and k not in TOKEN_ENV}
    env["CLAUDE_CODE_FORCE_SESSION_PERSISTENCE"] = "1"   # keep transcripts for status/auditing
    env["AGENT_SUPERVISOR"] = "1"
    env.pop("CRITIC_LOGIN", None)
    if role == "critic" and critic_login:
        env["CRITIC_LOGIN"] = critic_login
    return env


def posting_env(base: dict, token: str | None) -> dict:
    """The supervisor's own environment for posting as the critic account: never a pass's."""
    env = child_env(base)
    if token:
        env["GH_TOKEN"] = token
    return env


# What a critic pass asks the supervisor to post, as blocks in its final message:
#
#   =====critic-review pr=<number> sha=<40-hex head commit>=====
#   <the review comment, without the marker line>
#   =====end=====
#   =====critic-issue=====
#   <title on the first line>
#   <the issue body>
#   =====end=====
POST_OPEN = re.compile(r"^={5}critic-(review|issue)((?: .*?)?)={5}[ ]*$")
POST_END = re.compile(r"^={5}end={5}[ ]*$")
POST_PR = re.compile(r"(?:^|[ ])pr=([0-9]{1,9})(?:[ ]|$)")
POST_SHA = re.compile(r"(?:^|[ ])sha=([0-9a-f]{40})(?:[ ]|$)")
MAX_CRITIC_ISSUES = 5


def parse_critic_posts(text: str) -> tuple[list[dict], str]:
    """(posts, problem) from a critic pass's final message. A post is {"kind": "review", "pr",
    "sha", "body"} or {"kind": "issue", "title", "body"}.

    Strict, because a review may quote text from the pull request it judges, and that text must
    not be able to become a post: at most one review, every block closed, no block inside a
    block, no stray end line. Anything else returns no posts at all and says why."""
    posts, current, lines = [], None, []
    for line in (text or "").replace(chr(13), "").split(chr(10)):
        opened = POST_OPEN.match(line)
        if opened:
            if current is not None:
                return [], "a block opens inside another block"
            current, lines = {"kind": opened.group(1), "args": opened.group(2)}, []
        elif POST_END.match(line):
            if current is None:
                return [], "an end line outside any block"
            body = chr(10).join(lines).strip()
            if current["kind"] == "review":
                pr, sha = POST_PR.search(current["args"]), POST_SHA.search(current["args"])
                if not pr or not sha:
                    return [], "a review block needs pr=<number> and sha=<40-hex commit>"
                # The supervisor writes the marker line; drop any the critic wrote itself.
                body = chr(10).join(l for l in body.split(chr(10))
                                    if not REVIEW_MARKER.search(l)).strip()
                if not body:
                    return [], "an empty review block"
                posts.append({"kind": "review", "pr": int(pr.group(1)), "sha": sha.group(1),
                              "body": body})
            else:
                title, _, rest = body.partition(chr(10))
                if not title.strip() or not rest.strip():
                    return [], "an issue block needs a title line and a body"
                posts.append({"kind": "issue", "title": title.strip()[:200],
                              "body": rest.strip()})
            current = None
        elif current is not None:
            lines.append(line)
    if current is not None:
        return [], "a block is never closed"
    if sum(p["kind"] == "review" for p in posts) > 1:
        return [], "more than one review block (a pass reviews one pull request)"
    if sum(p["kind"] == "issue" for p in posts) > MAX_CRITIC_ISSUES:
        return [], f"more than {MAX_CRITIC_ISSUES} issue blocks"
    return posts, ""


def post_for_critic(text: str, token: str | None, runner=None, base_env: dict | None = None,
                    cwd: Path | None = None) -> list[str]:
    """Post what a critic pass asked for, under the critic account if this machine holds its
    token (else under gh's own login, where the merge policy will not count it). Returns one
    line per thing done or not done, for the supervisor's log."""
    runner = runner or run
    posts, problem = parse_critic_posts(text)
    if problem:
        return [f"nothing posted: {problem}"]
    env = posting_env(dict(os.environ) if base_env is None else base_env, token)
    out = []
    for post in posts:
        if post["kind"] == "review":
            what = f"review of #{post['pr']} at {post['sha'][:7]}"
            body = f"<!-- critic-loop sha={post['sha']} -->" + chr(10) + post["body"]
            cmd = ["gh", "pr", "comment", str(post["pr"]), "--body-file", "-"]
        else:
            what = f"issue {post['title'][:60]!r}"
            body = post["body"]
            cmd = ["gh", "issue", "create", "--title", post["title"], "--body-file", "-"]
        try:
            r = runner(cmd, cwd=cwd or REPO, env=env, stdin=body, timeout=120)
            failed = (r.stderr or "").strip()[-200:] if r.returncode else ""
        except (OSError, subprocess.TimeoutExpired) as e:
            failed = str(e)[:200]
        out.append(f"could not post the {what}: {failed}" if failed else f"posted the {what}")
    return out


def process_command_lines() -> list[str]:
    """Command lines of running claude processes (best effort; empty list if unavailable)."""
    try:
        if os.name == "nt":
            r = run(["powershell.exe", "-NoProfile", "-Command",
                     "Get-CimInstance Win32_Process -Filter \"Name='claude.exe'\" | ForEach-Object CommandLine"])
        else:
            r = run(["ps", "-eo", "args"])
    except OSError:
        return []
    return [line for line in (r.stdout or "").splitlines() if line.strip()]


def parse_slug(url: str) -> str | None:
    """'owner/repo' from a GitHub https or ssh remote URL, or None."""
    m = re.fullmatch(r"(?:https?://(?:[^@/]+@)?github\.com/|(?:ssh://)?git@github\.com[:/])"
                     r"([\w.-]+)/([\w.-]+?)(?:\.git)?/?", (url or "").strip())
    return f"{m.group(1)}/{m.group(2)}" if m else None


def parse_node_version(text: str) -> tuple[int, ...] | None:
    """(major, minor, patch) from `node --version` output such as 'v22.11.0', or None."""
    m = re.search(r"v?(\d+)\.(\d+)\.(\d+)", text or "")
    return tuple(int(g) for g in m.groups()) if m else None


def doctor_checks(which, runner, py: tuple = sys.version_info[:2], claude: str | None = None,
                  slug: str | None = None) -> list[tuple[str, str, str]]:
    """Preflight checks as (level, name, detail) with level OK, WARN or MISSING.

    `which(name)` returns a path or None; `runner(cmd)` returns an object with returncode and
    stdout (a CompletedProcess). Only MISSING is a hard failure."""
    out = []

    def add(ok: bool, name: str, good: str, fix: str, hard: bool = True) -> None:
        out.append(("OK" if ok else "MISSING" if hard else "WARN", name, good if ok else fix))

    add(tuple(py) >= (3, 10), "python", ".".join(map(str, py)),
        f"Python {'.'.join(map(str, py))} is too old; install Python 3.10 or newer")
    add(bool(which("git")), "git", "found", "install Git: https://git-scm.com/downloads")
    gh = bool(which("gh"))
    add(gh, "gh", "found", "install the GitHub CLI: https://cli.github.com")
    authed = gh and runner(["gh", "auth", "status"]).returncode == 0
    if gh:
        add(authed, "gh auth", "logged in", "run `gh auth login`")
    add(bool(claude), "claude", claude or "", "install Claude Code: https://claude.com/claude-code")
    node = which("node")
    version = parse_node_version(runner([node, "--version"]).stdout) if node else None
    shown = ".".join(map(str, version)) if version else ""
    add(bool(version) and version[0] >= MIN_NODE, "node", shown,
        f"Node.js {shown} is too old; install Node.js {MIN_NODE} or newer: https://nodejs.org"
        if version else f"install Node.js {MIN_NODE} or newer: https://nodejs.org")
    add(bool(which("npm")), "npm", "found", "npm comes with Node.js; reinstall Node.js")
    add(bool(slug), "origin", slug or "", "the origin remote is not a GitHub repository; "
        "clone with `gh repo clone <owner>/<repo>`")
    if slug and authed:
        push = runner(["gh", "api", f"repos/{slug}", "--jq", ".permissions.push"]).stdout.strip()
        add(push == "true", "push access", f"can push to {slug}",
            f"you cannot push to {slug}; that is fine for a fork contributor: run the agents in "
            "fork mode, as CONTRIBUTING.md describes", hard=False)
    return out


def teardown_refusal(dirty: str, branch: str, unpushed: str) -> str | None:
    """Why a worktree must not be removed (git status --porcelain, current branch, and the
    branch's commits on no remote), or None if removing it cannot lose work."""
    if dirty.strip():
        return "uncommitted changes:\n" + "\n".join(f"  {l}" for l in dirty.splitlines() if l.strip())
    if unpushed.strip():   # a detached HEAD counts too: its commits would be lost
        where = f"branch {branch.strip()}" if branch.strip() else "the detached HEAD"
        return (f"{where} has commits on no remote:\n"
                + "\n".join(f"  {l}" for l in unpushed.strip().splitlines()))
    return None


def board_status(kind: str, state: str, labels: list[str] = (), assignees: list[str] = ()) -> str:
    """Project-board Status for an issue or pull request (kind 'issue' or 'pr')."""
    if (state or "").upper() != "OPEN":
        return "Done"     # closed or merged
    if kind == "pr":
        return "In Review"
    return "In Progress" if "in-progress" in labels or assignees else "Todo"


def find_project(projects: list[dict], repo: str) -> dict | None:
    """The first open project whose title contains the repo name or 'studio' (any case)."""
    for p in projects:
        title = (p.get("title") or "").lower()
        if not p.get("closed") and (repo.lower() in title or "studio" in title):
            return p
    return None


def pr_owner(branch: str) -> str | None:
    """The role that owns a PR branch, or None for a human's branch."""
    for prefix, role in BRANCH_PREFIXES.items():
        if (branch or "").startswith(prefix):
            return role
    return None


def blocking_review(pr: dict) -> bool:
    """True if the critic's latest comment for the PR's head commit reports blocking findings."""
    head = (pr.get("headRefOid") or "").lower()
    verdicts = []
    for c in pr.get("comments") or []:
        body = c.get("body") or ""
        m = REVIEW_MARKER.search(body.split("\n", 1)[0])
        if m and head and head.startswith(m.group(1).lower()):
            b = BLOCKING.search(body)
            verdicts.append(bool(b and int(b.group(1)) > 0))
    return bool(verdicts) and verdicts[-1]


def needs_review(prs: list[dict]) -> bool:
    """True if some open PR's head commit has no critic-loop comment yet.
    `prs` is `gh pr list --json headRefOid,comments`."""
    for p in prs:
        head = (p.get("headRefOid") or "").lower()
        marks = (REVIEW_MARKER.search((c.get("body") or "").split("\n", 1)[0])
                 for c in p.get("comments") or [])
        if head and not any(m and head.startswith(m.group(1).lower()) for m in marks):
            return True
    return False


def playtest_due(main_sha: str, tested_main: str | None) -> bool:
    """True if the playtester has not yet played this commit of main. An unknown main (the check
    failed) counts as due: a wasted pass is cheaper than a missed build."""
    main_sha = (main_sha or "").strip().lower()
    return not main_sha or main_sha != (tested_main or "").strip().lower()


def owner_issues(issues: list[dict], owner: str | None) -> list[dict]:
    """The issues the repository owner opened. `issues` is `gh issue list --json number,author`.
    Without a known owner none count: anyone can open an issue, so a pause request from an unknown
    author must not stop the studio."""
    if not owner:
        return []
    return [i for i in issues or []
            if ((i.get("author") or {}).get("login") or "").lower() == owner.lower()]


def paused(local_flag_exists: bool, pause_issues: list) -> str | None:
    """Why the agents are paused, or None. `pause_issues` are open `pause-agents` issues already
    filtered to the repository owner's (owner_issues)."""
    if local_flag_exists:
        return "the file .agent-logs/PAUSE exists"
    if pause_issues:
        nums = ", ".join(f"#{i.get('number')}" for i in pause_issues)
        return f"the owner opened {PAUSE_LABEL} issue {nums}"
    return None


PRECHECKED = ("critic", "playtester")   # roles whose idle passes a free check can skip


def preflight_verdict(role: str, folder: str, linked: bool, node_modules: bool) -> str:
    """The structural part of a loop's preflight: right worktree, linked, dependencies installed."""
    why = []
    if folder != role:
        why.append(f"the repo root is folder '{folder}', not this role's worktree '{role}'")
    if not linked:
        why.append("this is the main checkout, not a linked worktree")
    if not node_modules:
        why.append("no node_modules; run `python tools/agents.py setup`")
    return "OK" if not why else "STOP: " + "; ".join(why)


def cmd_preflight(args) -> int:
    """One call for a loop's preflight checks, so a pass doesn't spend a turn on each."""
    role = args.role

    def git(*a: str) -> subprocess.CompletedProcess:
        return subprocess.run(["git", *a], capture_output=True, text=True, encoding="utf-8",
                              errors="replace")

    top = Path(git("rev-parse", "--show-toplevel").stdout.strip() or ".")
    dirs = git("rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir").stdout.split()
    linked = len(dirs) == 2 and Path(dirs[0]).resolve() != Path(dirs[1]).resolve()
    fetch = git("fetch", "origin")
    branch = git("branch", "--show-current").stdout.strip()
    head = git("rev-parse", "--short=8", "HEAD").stdout.strip()
    main = git("rev-parse", "--short=8", "origin/main").stdout.strip()
    lines = git("status", "--porcelain").stdout.splitlines()
    tracked = [l for l in lines if not l.startswith("??")]
    untracked = [l[3:] for l in lines if l.startswith("??")]
    node_modules = (top / "node_modules").is_dir()
    print(f"worktree: {top} (folder {top.name}; {'linked worktree' if linked else 'MAIN CHECKOUT'})")
    print(f"fetch: {'ok' if fetch.returncode == 0 else 'FAILED: ' + fetch.stderr.strip()[-200:]}")
    print(f"head: {'branch ' + branch if branch else 'detached'} at {head}; origin/main {main}"
          f"{' (same)' if head == main else ''}")
    print(f"status: {len(tracked)} tracked changed, {len(untracked)} untracked")
    for l in (tracked + ["?? " + u for u in untracked])[:15]:
        print(f"  {l}")
    print(f"node_modules: {'ok' if node_modules else 'missing'}")
    print(f"verdict: {preflight_verdict(role, top.name, linked, node_modules)}")
    return 0


def wake_key(number: int, head, main: tuple, reason: str) -> tuple:
    """What makes a PR problem new. A conflict depends on main, so a new main commit is a new
    problem; failing CI and review findings depend only on the PR's head commit, so merges to
    main must not re-wake the owner about them."""
    return (number, head, main if "conflicts" in reason else None, reason)


def closed_prs(before: dict, prs: list[dict]) -> list[tuple[str, int]]:
    """(role, PR number) for each agent PR open in `before` ({number: branch}) and gone now."""
    now = {p["number"] for p in prs}
    return [(role, n) for n, branch in sorted(before.items())
            if n not in now and (role := pr_owner(branch))]


def pr_troubles(prs: list[dict]) -> list[tuple[str, int, str]]:
    """(role, PR number, reason) for each agent PR that conflicts with main, fails CI, or has
    blocking review findings at its head commit.

    `prs` is `gh pr list --json number,headRefName,headRefOid,mergeable,statusCheckRollup,comments`.
    A mergeable state of UNKNOWN is not yet computed (the query starts the computation); it is not
    read as either.
    """
    out = []
    for p in prs:
        role = pr_owner(p.get("headRefName") or "")
        if not role:
            continue
        reasons = []
        if p.get("mergeable") == "CONFLICTING":
            reasons.append("conflicts with main")
        failed = [c.get("name") or c.get("context") or "?" for c in p.get("statusCheckRollup") or []
                  if (c.get("conclusion") or c.get("state")) in CI_FAILED]
        if failed:
            reasons.append("CI fails (" + ", ".join(sorted(set(failed))) + ")")
        if blocking_review(p):
            reasons.append("has blocking review findings")
        if reasons:
            out.append((role, p["number"], " and ".join(reasons)))
    return out


# ---------- one pass ----------

class Supervisor:
    def __init__(self, worktrees: Path, model: str | None = None, dry_run: bool = False,
                 roles: tuple = ROLES, pass_budget: dict | None = None,
                 daily_budget: dict | None = None, models: dict | None = None):
        self.worktrees, self.dry_run, self.roles = worktrees, dry_run, roles
        self.models = resolve_models(model, models, dict(os.environ))
        self._last_skip: dict = {}
        self.pass_budget = pass_budget or dict(PASS_BUDGET_USD)
        self.daily_budget = daily_budget or dict(DAILY_BUDGET_USD)
        self.claude = find_claude()
        self.wake = {r: threading.Event() for r in ROLES}
        self.stop = threading.Event()
        self.state_lock = threading.Lock()
        LOGS.mkdir(exist_ok=True)

    def wt(self, role: str) -> Path:
        return self.worktrees / role

    def open_pr_heads(self) -> dict:
        r = run(["gh", "pr", "list", "--state", "open", "--json", "number,headRefOid"], cwd=REPO)
        try:
            return {p["number"]: p["headRefOid"] for p in json.loads(r.stdout or "[]")}
        except json.JSONDecodeError:
            return {}

    def load_state(self) -> dict:
        path = LOGS / "state.json"
        try:
            return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        except (OSError, ValueError):
            return {}

    def has_work(self, role: str) -> bool:
        """A free check, with no model call, that a pass of a PRECHECKED role could do something.
        Any error means yes: a wasted pass is cheaper than a missed one."""
        try:
            if role == "critic":
                r = run(["gh", "pr", "list", "--state", "open", "--json", "headRefOid,comments"],
                        cwd=REPO)
                return r.returncode != 0 or needs_review(json.loads(r.stdout or "[]"))
            if role == "playtester":
                r = run(["git", "ls-remote", "origin", "refs/heads/main"], cwd=REPO, timeout=120)
                sha = (r.stdout.split() or [""])[0] if r.returncode == 0 else ""
                return playtest_due(sha, self.load_state().get("playtester", {}).get("tested_main"))
        except Exception:
            return True
        return True

    def owner_login(self) -> str | None:
        """The repository owner's login (cached once found)."""
        if not getattr(self, "_owner", None):
            r = run(["gh", "repo", "view", "--json", "owner", "--jq", ".owner.login"], cwd=REPO,
                    timeout=120)
            if r.returncode:
                raise RuntimeError((r.stderr or "").strip()[-200:])
            self._owner = r.stdout.strip() or None
        return self._owner

    def pause_reason(self) -> str | None:
        """Why the owner has paused the agents, or None. Any gh error reads as not paused (and is
        logged): a flaky network must not stop the studio, and the local file still works."""
        issues = []
        try:
            r = run(["gh", "issue", "list", "--state", "open", "--label", PAUSE_LABEL,
                     "--json", "number,author"], cwd=REPO, timeout=120)
            if r.returncode:
                raise RuntimeError((r.stderr or "").strip()[-200:])
            issues = owner_issues(json.loads(r.stdout or "[]"), self.owner_login())
        except Exception as e:
            log(f"pause check: could not read {PAUSE_LABEL} issues ({e!r}); not paused by issue")
        return paused((LOGS / "PAUSE").exists(), issues)

    def save_state(self, role: str, **fields) -> None:
        with self.state_lock:
            path = LOGS / "state.json"
            state = self.load_state()
            state.setdefault(role, {}).update(fields)
            path.write_text(json.dumps(state, indent=2), encoding="utf-8")

    def run_pass(self, role: str) -> tuple[str, int]:
        """Run one pass. Returns (outcome, minutes until the next pass)."""
        wt = self.wt(role)
        if not (wt / ".git").exists():
            log(f"{role}: no worktree at {wt}; run `agents.py setup`")
            return "no-worktree", IDLE_NEXT
        if not self.dry_run and any(is_orphan_pass(c, role) for c in process_command_lines()):
            # A pass started by an earlier supervisor is still working in this worktree.
            log(f"{role}: an earlier {role} pass is still running; checking again in 5 min")
            return "busy", 5
        main_sha = ""
        if not self.dry_run:
            git(wt, "fetch", "-q", "origin")
            if not git(wt, "status", "--porcelain").stdout.strip():
                git(wt, "checkout", "-q", "--detach", "origin/main")
            # The build the playtester is about to play, recorded only if the pass succeeds.
            main_sha = git(wt, "rev-parse", "origin/main").stdout.strip()
        settings_json = git(wt, "show", "origin/main:.claude/settings.json").stdout
        settings_file = LOGS / f"settings-{role}.json"
        try:
            payload = agent_settings(settings_json)
        except ValueError:
            # Without main's deny rules a pass must not start; a dry run only reports it.
            log(f"{role}: origin/main has no readable .claude/settings.json; not starting a pass")
            if not self.dry_run:
                return "failed", 0
            payload = agent_settings("{}")
        settings_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        if role == "talent":
            # .agent-logs is gitignored, so the digest never lands in a commit.
            (wt / ".agent-logs").mkdir(exist_ok=True)
            (wt / ".agent-logs" / "talent-digest.json").write_text(json.dumps(
                talent_digest(load_records(LOGS), self.load_state(), dt.datetime.now()),
                indent=2, ensure_ascii=False), encoding="utf-8")

        cmd = [self.claude, "-p", f"/{role}-loop {SUPERVISOR_NOTE}", "--model", self.models[role],
               "--output-format", "json", "--permission-mode", "auto",
               "--permission-prompts", "none", "--settings", str(settings_file),
               "--max-budget-usd", str(self.pass_budget[role])]
        if self.dry_run:
            log(f"{role}: would run in {wt}: {' '.join(cmd[:3])} ... --model {self.models[role]}")
            return "dry-run", 0

        started = dt.datetime.now()
        self.save_state(role, status="running", started=started.isoformat(timespec="seconds"))
        log(f"{role}: pass started")
        try:
            r = run(cmd, cwd=wt, timeout=PASS_TIMEOUT[role],
                    env=child_env(dict(os.environ), role,
                                  self.critic_login() if role == "critic" else None))
            out, err, code = r.stdout, r.stderr, r.returncode
        except subprocess.TimeoutExpired as e:
            out, err, code = (e.stdout or ""), (e.stderr or ""), -1
            if isinstance(out, bytes):
                out = out.decode("utf-8", "replace")
            if isinstance(err, bytes):
                err = err.decode("utf-8", "replace")
            err += f"\n[supervisor] killed after {PASS_TIMEOUT[role] // 60} minutes"
        out, err = out or "", err or ""
        minutes = (dt.datetime.now() - started).total_seconds() / 60

        result = parse_result(out)
        text = result.get("result") or ""
        if not isinstance(text, str):
            text = json.dumps(text)
        record = {"role": role, "started": started.isoformat(timespec="seconds"),
                  "minutes": round(minutes, 1), "exit_code": code,
                  "subtype": result.get("subtype"), "session_id": result.get("session_id"),
                  "cost_usd": result.get("total_cost_usd"), "model_usage": result.get("modelUsage"),
                  "model": self.models[role], "result": text,
                  "stderr_tail": err[-2000:]}
        (LOGS / role).mkdir(exist_ok=True)
        (LOGS / role / f"{started:%Y%m%d-%H%M%S}.json").write_text(
            json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")

        reset = parse_limit_reset(f"{text}\n{err}\n{out[-2000:]}", dt.datetime.now())
        if reset:
            wait = max(1, int((reset - dt.datetime.now()).total_seconds() // 60))
            self.save_state(role, status="usage-limit", resumes=reset.isoformat(timespec="minutes"))
            log(f"{role}: usage limit; resuming at {reset:%a %H:%M}")
            return "usage-limit", wait
        tested = {"tested_main": main_sha} if role == "playtester" and main_sha else {}
        if result.get("subtype") == "error_max_budget_usd":
            # Hit the per-pass cap: not a crash. Work so far is committed per the skills' rules.
            self.save_state(role, status="pass-budget-hit",
                            finished=dt.datetime.now().isoformat(timespec="seconds"), **tested)
            log(f"{role}: pass stopped at its ${self.pass_budget[role]:.0f} budget after {minutes:.0f} min")
            return "ok", DEFAULT_NEXT[role]
        if code != 0 or result.get("subtype") not in (None, "success"):
            self.save_state(role, status="failed", exit_code=code)
            log(f"{role}: pass failed (exit {code}, {result.get('subtype')}); see .agent-logs/{role}/")
            return "failed", 0
        if role == "critic":
            # Only now, with the pass and everything it started over, is the critic's token used.
            token = critic_token()
            if not token:
                log("critic: no critic identity token; posting under gh's own login")
            for line in post_for_critic(text, token):
                log(f"critic: {line}")
        asked = parse_next(text)
        nxt = clamp_next(role, asked)
        if asked is not None and asked != nxt:
            log(f"{role}: pass asked for NEXT: {asked}, outside {NEXT_RANGE.get(role)}; using {nxt}")
        summary = text.strip().splitlines()[0][:200] if text.strip() else ""
        self.save_state(role, status="ok", finished=dt.datetime.now().isoformat(timespec="seconds"),
                        summary=summary, cost_usd=result.get("total_cost_usd"), **tested)
        log(f"{role}: pass done in {minutes:.0f} min; next in {nxt} min. {summary}")
        return "ok", nxt

    def worker(self, role: str) -> None:
        failures = 0
        saved = self.load_state().get(role, {})
        resume = scheduled_resume(saved, dt.datetime.now(), role)
        if resume:   # a restart keeps the schedule rather than running every role at once
            log(f"{role}: keeping its schedule; next pass {resume:%H:%M}")
            self.wait_until(role, resume)
        while not self.stop.is_set():
            why = None if self.dry_run else self.pause_reason()
            if why:
                if self._last_skip.get(role) != "pause":
                    log(f"{role}: paused by the owner ({why}); checking every {PAUSE_RECHECK} min")
                self._last_skip[role] = "pause"
                self.wait_until(role, dt.datetime.now() + dt.timedelta(minutes=PAUSE_RECHECK))
                continue
            if self._last_skip.get(role) == "pause":
                log(f"{role}: pause lifted")
                self._last_skip[role] = None
            midnight = dt.datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
            today = spent(load_records(LOGS), role, midnight)
            if today >= self.daily_budget[role]:
                resume = midnight + dt.timedelta(days=1, minutes=1)
                log(f"{role}: daily budget reached (${today:.2f} of ${self.daily_budget[role]:.0f}); "
                    f"paused until {resume:%a %H:%M}")
                self.save_state(role, status="budget-paused", resumes=resume.isoformat(timespec="minutes"))
                self.wait_until(role, resume)
                continue
            resume = window_resume(load_records(LOGS), role, self.daily_budget[role],
                                   dt.datetime.now())
            if resume:
                if self._last_skip.get(role) != "window":
                    log(f"{role}: {WINDOW_HOURS}-hour share of its daily budget spent; "
                        f"paused until {resume:%H:%M}")
                self._last_skip[role] = "window"
                self.save_state(role, status="budget-paused",
                                resumes=resume.isoformat(timespec="minutes"))
                self.wait_until(role, resume)
                continue
            if role in PRECHECKED and not self.dry_run and not self.has_work(role):
                wait = max(DEFAULT_NEXT[role], IDLE_NEXT) if role == "critic" else IDLE_NEXT
                nxt_at = dt.datetime.now() + dt.timedelta(minutes=wait)
                if self._last_skip.get(role) != "idle":
                    log(f"{role}: nothing to do (checked without a pass); checking every {wait} min, "
                        f"or sooner when woken")
                self._last_skip[role] = "idle"
                self.save_state(role, status="ok", next=nxt_at.isoformat(timespec="minutes"))
                self.wait_until(role, nxt_at)
                continue
            self._last_skip[role] = None
            before = self.open_pr_heads() if role in CHANGES_PRS else None
            try:
                outcome, nxt = self.run_pass(role)
            except Exception as e:  # never let one pass kill the worker
                log(f"{role}: supervisor error: {e!r}")
                outcome, nxt = "failed", 0
            if outcome == "failed":
                nxt = RETRY_BACKOFF[min(failures, len(RETRY_BACKOFF) - 1)]
                failures += 1
            else:
                failures = 0
            if role in CHANGES_PRS and outcome == "ok" and self.open_pr_heads() != before:
                log(f"{role} changed a pull request; waking the critic")
                self.wake["critic"].set()
            nxt_at = dt.datetime.now() + dt.timedelta(minutes=nxt)
            self.save_state(role, next=nxt_at.isoformat(timespec="minutes"))
            self.wait_until(role, nxt_at)

    def wait_until(self, role: str, when: dt.datetime) -> None:
        """Wait until the wall-clock time `when`, or until woken.

        Waits in short steps and rereads the clock each time: on Windows a timed wait does not
        count time the machine spends asleep, so one long wait can run hours late after sleep.
        """
        while not self.stop.is_set():
            left = (when - dt.datetime.now()).total_seconds()
            if left <= 0 or self.wake[role].wait(timeout=min(left, WAIT_STEP)):
                break
        self.wake[role].clear()

    def watch_prs(self) -> None:
        """Every WATCH_EVERY seconds, wake the owner of any agent PR that conflicts with main, fails
        CI or has blocking review findings, so it is fixed now rather than at the owner's next
        scheduled pass. Each problem wakes its owner once: a state is (PR, head commit, main
        commit, reason). Also wake the maker when one of its PRs is merged or closed: a slot under
        its open-PR limit is free, and at the limit it sleeps long."""
        seen: set = set()
        open_before: dict | None = None
        while not self.stop.wait(WATCH_EVERY):
            try:
                r = run(["gh", "pr", "list", "--state", "open", "--json",
                         "number,headRefName,headRefOid,mergeable,statusCheckRollup,comments"],
                        cwd=REPO)
                if r.returncode:  # an empty list would read as every PR closed
                    raise RuntimeError((r.stderr or "").strip()[-200:])
                prs = json.loads(r.stdout or "[]")
                main = run(["git", "ls-remote", "origin", "refs/heads/main"], cwd=REPO).stdout.split()[:1]
            except Exception as e:  # a failed check just waits for the next one
                log(f"watch: could not list pull requests: {e!r}")
                continue
            heads = {p["number"]: p.get("headRefOid") for p in prs}
            if open_before is not None:
                for role, number in closed_prs(open_before, prs):
                    if role == "maker" and role in self.roles:
                        log(f"PR #{number} was merged or closed; waking the maker")
                        self.wake[role].set()
            open_before = {p["number"]: p.get("headRefName") or "" for p in prs}
            for role, number, reason in pr_troubles(prs):
                key = wake_key(number, heads.get(number), tuple(main), reason)
                if key in seen or role not in self.roles:
                    continue
                seen.add(key)
                log(f"PR #{number} {reason}; waking the {role}")
                self.wake[role].set()
            # While paused, the maintainer actions below stop too: "pause" means nothing moves.
            if self.pause_reason():
                continue
            self.update_ready_prs()
            self.lazy_approve()
            self.dispatch_merge_bot()

    def helper(self, name: str) -> Path | None:
        """A maintainer helper script in tools/, or None (logged once) if this checkout lacks it."""
        path = REPO / "tools" / name
        if path.exists():
            return path
        missing = self.__dict__.setdefault("_missing_helpers", set())
        if name not in missing:
            missing.add(name)
            log(f"maintainer: tools/{name} not found; skipping it")
        return None

    def lazy_approve(self) -> None:
        """On a maintainer node, approve proposals open long enough without objection, and add the
        labels the critic's issues ask for (tools/lazy_approve.py), under gh's own login."""
        login = self.critic_login()
        script = self.helper("lazy_approve.py") if login else None
        if not script:
            return
        r = run([console_python(), str(script), "--reviewer", login], cwd=REPO,
                env=child_env(dict(os.environ)))
        for line in (r.stdout or "").splitlines():
            log(f"lazy approval: {line}")
        if r.returncode:
            log(f"lazy approval: failed: {(r.stderr or '').strip()[-300:]}")

    def dispatch_merge_bot(self) -> None:
        """Start the merge-policy workflow every MERGE_EVERY seconds from a maintainer node.
        GitHub's own schedule for it is unreliable; a second start is harmless (it is queued)."""
        if not self.critic_login():
            return
        now = time.monotonic()
        if now - getattr(self, "_last_merge_dispatch", -MERGE_EVERY) < MERGE_EVERY:
            return
        self._last_merge_dispatch = now
        r = run(["gh", "workflow", "run", "merge-policy.yml", "--ref", "main"], cwd=REPO,
                env=child_env(dict(os.environ)))
        if r.returncode:
            log(f"merge bot: could not start it: {(r.stderr or '').strip()[-200:]}")

    def update_ready_prs(self) -> None:
        """On a maintainer node, bring pull requests that are ready to merge but behind main up to
        date (tools/merge_policy.py --update-behind), so the merge bot can merge them. The update
        is pushed under gh's own login, so CI runs on it; a workflow's token could not start CI."""
        login = self.critic_login()
        script = self.helper("merge_policy.py") if login else None
        if not script:
            return
        r = run([console_python(), str(script), "--reviewer", login, "--update-behind"],
                cwd=REPO, env=child_env(dict(os.environ)))
        for line in (r.stdout or "").splitlines():
            if "brought up to date" in line:
                log(f"merge queue: {line}")
        if r.returncode:
            log(f"merge queue: update failed: {(r.stderr or '').strip()[-300:]}")

    def critic_login(self) -> str | None:
        """The critic identity's login, if this machine holds its token (cached)."""
        if getattr(self, "_critic_login", None) is None:
            token = critic_token()
            login = ""
            if token:
                env = posting_env(dict(os.environ), token)
                login = run(["gh", "api", "user", "--jq", ".login"], cwd=REPO, env=env).stdout.strip()
            self._critic_login = login
        return self._critic_login or None

    def run_forever(self) -> None:
        if not self.dry_run:
            threading.Thread(target=self.watch_prs, daemon=True).start()
        threads = [threading.Thread(target=self.worker, args=(r,), daemon=True) for r in self.roles]
        for t in threads:
            t.start()
            time.sleep(5)   # stagger the first passes
        try:
            while any(t.is_alive() for t in threads):
                time.sleep(1)
        except KeyboardInterrupt:
            log("stopping (Ctrl+C); passes in progress are abandoned")
            self.stop.set()


# ---------- single-instance lock ----------

def pid_alive(pid: int) -> bool:
    if os.name == "nt":   # os.kill(pid, 0) would send CTRL_C_EVENT on Windows
        r = run(["tasklist", "/FI", f"PID eq {pid}", "/NH"])
        return str(pid) in r.stdout
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def acquire_lock() -> Path:
    LOGS.mkdir(exist_ok=True)
    lock = LOGS / "supervisor.pid"
    if lock.exists():
        try:
            pid = int(lock.read_text().strip())
        except ValueError:
            pid = 0
        # On a restart the old supervisor may still be exiting; give it a minute.
        for _ in range(12):
            if not (pid and pid_alive(pid)):
                break
            time.sleep(5)
        else:
            sys.exit(f"supervisor already running (pid {pid})")
    lock.write_text(str(os.getpid()))
    return lock


def supervisor_pid() -> int:
    """Pid of a running supervisor (from the lock file), or 0."""
    lock = LOGS / "supervisor.pid"
    text = lock.read_text().strip() if lock.exists() else ""
    pid = int(text) if text.isdigit() else 0
    return pid if pid and pid_alive(pid) else 0


# ---------- commands ----------

PAUSED = ("usage-limit", "budget-paused")


def shown_next(s: dict) -> str:
    """When a role next runs, as `status` shows it: `resumes` only while paused, since a pause
    leaves it behind once the role runs again."""
    return (s.get("resumes") if s.get("status") in PAUSED else None) or s.get("next") or "-"


def cmd_status(_args) -> None:
    path = LOGS / "state.json"
    try:
        state = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    except (OSError, ValueError):
        state = {}
    pid = supervisor_pid()
    print(f"supervisor: {'running (pid %d)' % pid if pid else 'not running'}")
    if (LOGS / "PAUSE").exists():
        print("PAUSED: .agent-logs/PAUSE exists; delete it to resume")
    for role in ROLES:
        s = state.get(role, {})
        print(f"{role}: {s.get('status', 'never run')}; last {s.get('finished') or s.get('started', '-')}; "
              f"next {shown_next(s)}")
        if s.get("summary"):
            print(f"  {s['summary']}")
        if s.get("tested_main"):
            print(f"  last played main at {s['tested_main'][:8]}")
    r = run(["gh", "pr", "list", "--state", "open"], cwd=REPO)
    print("open pull requests:\n" + (r.stdout.strip() or "  none"))
    print_boredom()


def print_boredom() -> None:
    """The maker's boredom (tools/boredom.py), so a rut is visible before it costs a week."""
    try:
        import boredom
        now = dt.datetime.now(dt.timezone.utc)
        me = run(["gh", "api", "user", "--jq", ".login"], cwd=REPO).stdout.strip()
        worked = [r for r in boredom.maker_report(me, now) if r["units"]]
        print(f"boredom (bored at {boredom.BORED:g}):")
        print("  maker: " + (", ".join(f"#{r['number']} {r['boredom']:.1f}"
                                        f"{' BORED' if r['bored'] else ''}"
                                        f"{' (blocking)' if r.get('blocking') else ''}"
                                        for r in worked)
                             or "no recent work"))
    except (Exception, SystemExit) as e:   # status must never fail because of this summary
        print(f"boredom: unavailable ({e})")


def cmd_usage(args) -> None:
    records = load_records(LOGS)
    now = dt.datetime.now()
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    print("Estimated cost is Claude Code's own estimate. On a subscription it is not billed, but it")
    print("tracks use of the shared plan allowance. For the plan's real limits, run /usage in an")
    print("interactive Claude Code session.\n")
    for label, since in (("today", midnight), ("last 7 days", now - dt.timedelta(days=7))):
        print(f"== {label}")
        summary = summarize(records, since)
        if not summary:
            print("  no passes")
        for role in ROLES:
            s = summary.get(role)
            if not s:
                continue
            cap = f" of ${args.daily[role]:.0f} daily cap" if label == "today" else ""
            print(f"  {role:10} {s['passes']:3} passes {s['minutes']:6.0f} min  ${s['usd']:7.2f}{cap}")
            for model, n in sorted(s["tokens"].items(), key=lambda kv: -kv[1]):
                print(f"            {model:24} {n:>12,} tokens")


def doctor() -> bool:
    """Print the preflight checks; True if no hard requirement is missing."""
    def runner(cmd):
        try:
            return run(cmd, cwd=REPO, timeout=60)
        except (OSError, subprocess.TimeoutExpired):
            return subprocess.CompletedProcess(cmd, 1, "", "")
    checks = doctor_checks(shutil.which, runner, claude=find_claude(required=False), slug=repo_slug())
    for level, name, detail in checks:
        print(f"{level:8} {name:12} {detail}")
    return all(level != "MISSING" for level, _, _ in checks)


def cmd_doctor(_args) -> None:
    if not doctor():
        sys.exit("some requirements are missing; fix the MISSING lines above and rerun")
    print("all requirements found")


def cmd_setup(args) -> None:
    if not doctor():
        sys.exit("setup stopped: fix the MISSING lines above and rerun `python tools/agents.py setup`")
    run(["git", "-C", str(REPO), "fetch", "-q", "origin"])
    npm, npx = node_tool("npm"), node_tool("npx")
    for role in args.role_list:   # each step is skipped or cheap when already done
        wt = args.worktrees / role
        if not (wt / ".git").exists():
            log(f"creating worktree {wt}")
            wt.parent.mkdir(parents=True, exist_ok=True)
            r = run(["git", "-C", str(REPO), "worktree", "add", "--detach", str(wt), "origin/main"])
            if r.returncode:
                sys.exit(r.stderr)
        log(f"{role}: installing dependencies and the Playwright browser (first time: a few minutes)")
        for step in ([npm, "ci"], [npx, "playwright", "install", "chromium"]):
            r = run(step, cwd=wt, timeout=3600)
            if r.returncode:
                shown = " ".join([Path(step[0]).stem, *step[1:]])
                sys.exit(f"{shown} failed in {wt}:\n{r.stdout[-2000:]}{r.stderr[-2000:]}")
    log("worktrees ready")

    # Self-test: the project's full check (typecheck, content validation, tests, build) in one worktree.
    wt = args.worktrees / args.role_list[0]
    log(f"self-test: npm run check in {wt}")
    r = run([npm, "run", "check"], cwd=wt, timeout=3600)
    last = (r.stdout or r.stderr or "").strip().splitlines()[-1:] or ["(no output)"]
    log(f"self-test {'passed' if r.returncode == 0 else 'FAILED'}: {last[0]}")
    print("\nNext steps:\n  python tools/agents.py run     # start the agents (Ctrl+C to stop)\n"
          "  To start the supervisor at login, see README.md and CONTRIBUTING.md.")


def cmd_teardown(args) -> None:
    """Remove the role worktrees, refusing whenever work could be lost. Never forces anything."""
    pid = supervisor_pid()
    if pid:
        sys.exit(f"the supervisor is running (pid {pid}); stop it first")
    lines = process_command_lines()
    busy = [r for r in args.role_list if any(is_orphan_pass(c, r) for c in lines)]
    if busy:
        sys.exit(f"a pass is still running for: {', '.join(busy)}; wait for it to finish")
    git(REPO, "fetch", "-q", "origin")
    refused = []
    for role in args.role_list:
        wt = args.worktrees / role
        if not (wt / ".git").exists():
            print(f"== {wt}: not a worktree, skipping")
            continue
        print(f"== {wt}")
        branch = git(wt, "branch", "--show-current").stdout.strip()   # empty when detached
        unpushed = git(wt, "log", "--oneline", "HEAD", "--not", "--remotes").stdout
        why = teardown_refusal(git(wt, "status", "--porcelain").stdout, branch, unpushed)
        if why:
            print(f"REFUSED: {why}")
            refused.append(str(wt))
            continue
        # Ignored files (node_modules, build output) go with the worktree; tracked work is safe above.
        r = git(REPO, "worktree", "remove", str(wt))
        if r.returncode:
            print(f"REFUSED by git: {r.stderr.strip()}")
            refused.append(str(wt))
            continue
        print("removed")

    git(REPO, "worktree", "prune")
    # Local agent branches already merged into main are safe to delete; others are kept.
    strip = lambda out: [b.strip(" *+") for b in out.splitlines() if b.strip(" *+")]
    patterns = [f"{p}*" for p in BRANCH_PREFIXES]
    for b in strip(git(REPO, "branch", "--merged", "origin/main", "--list", *patterns).stdout):
        r = git(REPO, "branch", "-d", b)
        print((r.stdout or r.stderr).strip())
    kept = strip(git(REPO, "branch", "--no-merged", "origin/main", "--list", *patterns).stdout)
    if kept:
        print("Kept (not merged into main):\n" + "\n".join(f"  {b}" for b in kept))
    print(git(REPO, "worktree", "list").stdout.rstrip())
    if refused:
        sys.exit(f"Refused: {', '.join(refused)}")


def gh_json(*args: str):
    r = run(["gh", *args], cwd=REPO, timeout=120)
    if r.returncode:
        sys.exit(f"gh {' '.join(args[:3])} failed: {r.stderr.strip()}")
    return json.loads(r.stdout or "null")


def cmd_board_sync(args) -> None:
    """Add open issues and PRs missing from the project board and set each item's Status from its
    real state (see board_status). Idempotent; safe to run any time."""
    slug = repo_slug()
    if not slug:
        sys.exit("origin is not a GitHub repository")
    owner, repo = slug.split("/")
    number = args.project or os.environ.get("STUDIO_PROJECT")
    if number:
        project = gh_json("project", "view", str(number), "--owner", owner, "--format", "json")
    else:
        projects = gh_json("project", "list", "--owner", owner, "--format", "json") or {}
        project = find_project(projects.get("projects", []), repo)
        if not project:
            print("no project board configured; skipping")
            return
    number, project_id = str(project["number"]), project["id"]
    fields = gh_json("project", "field-list", number, "--owner", owner, "--format", "json")
    status = next(f for f in fields["fields"] if f["name"] == "Status")
    option = {o["name"]: o["id"] for o in status["options"]}
    items = gh_json("project", "item-list", number, "--owner", owner, "--limit", "1000",
                    "--format", "json")["items"]
    on_board = {i["content"]["url"]: i for i in items if (i.get("content") or {}).get("url")}

    # Current state of every issue and PR, fetched in bulk rather than one call per item.
    names = lambda xs, key: [x.get(key) for x in xs or []]
    state = {}
    for i in gh_json("issue", "list", "--repo", slug, "--state", "all", "--limit", "1000",
                     "--json", "url,state,labels,assignees"):
        state[i["url"]] = ("issue", i["state"], names(i["labels"], "name"), names(i["assignees"], "login"))
    for p in gh_json("pr", "list", "--repo", slug, "--state", "all", "--limit", "1000",
                     "--json", "url,state"):
        state[p["url"]] = ("pr", p["state"], [], [])

    added = 0
    for url, (_, s, _, _) in state.items():
        if s == "OPEN" and url not in on_board:
            new = gh_json("project", "item-add", number, "--owner", owner, "--url", url, "--format", "json")
            on_board[url] = {"id": new["id"], "status": None}
            added += 1

    changed = 0
    for url, item in on_board.items():
        if url not in state:   # another repository's item, or older than the bulk lists reach
            continue
        want = board_status(*state[url])
        if item.get("status") != want:
            r = run(["gh", "project", "item-edit", "--id", item["id"], "--project-id", project_id,
                     "--field-id", status["id"], "--single-select-option-id", option[want]],
                    cwd=REPO, timeout=120)
            if r.returncode:
                sys.exit(f"gh project item-edit failed for {url}: {r.stderr.strip()}")
            changed += 1
    print(f"board synced: {added} added, {changed} status changes, {len(on_board)} items")


def main() -> None:
    for stream in (sys.stdout, sys.stderr):   # summaries hold arbitrary symbols; a cp1252 console can't print them
        if stream and hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--worktrees", type=Path, default=DEFAULT_WORKTREES)
    ap.add_argument("--model", default=None,
                    help=f"model for every role without its own default (default: ${MODEL_ENV}, "
                         f"else {DEFAULT_MODEL}; the playtester and talent use {ROLE_MODEL['playtester']})")
    ap.add_argument("--models", default="",
                    help="models per role, e.g. playtester=opus,critic=sonnet (overrides --model)")
    ap.add_argument("--roles", default=",".join(ROLES),
                    help="comma-separated roles to run (default: all)")
    ap.add_argument("--daily-budgets", default="",
                    help="daily estimated-USD caps, e.g. maker=25,critic=20 "
                         f"(default {DAILY_BUDGET_USD})")
    ap.add_argument("--pass-budgets", default="",
                    help=f"per-pass estimated-USD caps, e.g. maker=8 (default {PASS_BUDGET_USD})")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("run", help="run all roles until stopped")
    sub.add_parser("usage", help="passes, tokens and estimated cost per role, today and last 7 days")
    once = sub.add_parser("once", help="run a single pass of one role")
    once.add_argument("role", choices=ROLES)
    once.add_argument("--dry-run", action="store_true")
    sub.add_parser("status", help="show the last and next pass of each role")
    pre = sub.add_parser("preflight", help="a loop's preflight checks in one call (run in a worktree)")
    pre.add_argument("role", choices=ROLES)
    sub.add_parser("doctor", help="check the prerequisites (read-only)")
    sub.add_parser("setup", help="check prerequisites, create the worktrees, install, self-test")
    sub.add_parser("teardown", help="remove the worktrees (never forces; refuses if work could be lost)")
    board = sub.add_parser("board-sync", help="sync the project board with issue and PR state")
    board.add_argument("--project", type=int, default=None,
                       help="project number (default: $STUDIO_PROJECT, else found by title)")
    args = ap.parse_args()
    roles = tuple(r.strip() for r in args.roles.split(",") if r.strip())
    bad = [r for r in roles if r not in ROLES]
    if bad or not roles:
        sys.exit(f"unknown role(s): {', '.join(bad)}; choose from {', '.join(ROLES)}")
    args.role_list = roles
    try:
        args.daily = parse_budgets(args.daily_budgets, DAILY_BUDGET_USD)
        args.per_pass = parse_budgets(args.pass_budgets, PASS_BUDGET_USD)
        args.model_map = parse_models(args.models)
    except ValueError as e:
        sys.exit(str(e))

    if args.cmd == "status":
        return cmd_status(args)
    if args.cmd == "preflight":
        return cmd_preflight(args)
    if args.cmd == "usage":
        return cmd_usage(args)
    if args.cmd == "doctor":
        return cmd_doctor(args)
    if args.cmd == "setup":
        return cmd_setup(args)
    if args.cmd == "teardown":
        return cmd_teardown(args)
    if args.cmd == "board-sync":
        return cmd_board_sync(args)
    if args.cmd == "once":
        sup = Supervisor(args.worktrees, args.model, dry_run=args.dry_run,
                         pass_budget=args.per_pass, models=args.model_map)
        outcome, nxt = sup.run_pass(args.role)
        print(f"{args.role}: {outcome}; would run next in {nxt} min")
        return
    lock = acquire_lock()
    try:
        sup = Supervisor(args.worktrees, args.model, roles=roles, pass_budget=args.per_pass,
                         daily_budget=args.daily, models=args.model_map)
        log(f"supervisor started: roles {', '.join(roles)}; models {sup.models}; "
            f"daily caps {sup.daily_budget}; worktrees {args.worktrees}")
        sup.run_forever()
    finally:
        lock.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
