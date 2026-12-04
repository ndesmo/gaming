#!/usr/bin/env python3
# Adapted from tools/research_graph.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""The dreamer's draw: validate dream files, draw what to dream about next, list the dreams.

Standard library only; Windows, macOS, Linux. The dreamer invents unconventional game ideas
(mechanics, dungeons, characters, places, music, visual techniques, cinematic moments). Most
dreams end parked or dead by design; the point is to range widely, so the starting point is drawn
by code rather than chosen by a model, which would keep returning to its favourite ideas.

  python tools/dream_draw.py draw --worker <login>   # what this worker should dream about next
  python tools/dream_draw.py check                   # validate every dream file in the working tree
  python tools/dream_draw.py list                    # a table of the dreams in the working tree

A dream is one file, `dreams/<id>.md`: a header of `key: value` lines between `---` fences, then
the sections `## Idea`, `## Why it might be good`, `## Probe` and `## Verdict`. See dreams/README.md.

The draw. One card from each deck in dreams/decks.json: focus, inspiration, constraint, emotion.
A value's chance is 1 / (1 + the number of dreams that already used it), so worn-out values come
up less and fresh ones more. The seed is derived from the worker and the UTC minute of the draw,
and `check` verifies it, so a dream cannot claim a draw that never happened. Nothing checks that
the cards match the seed, because that would need the dreams as they were at that minute.

Trust. Other people's dreams count only once merged: `draw` reads the main branch (`--main-ref`,
default origin/main) plus the calling worker's own unmerged dreams in the working tree. Every header
field is checked against a fixed form and only checked fields are ever printed. The title is the
only free text one worker's agent is shown from another's dream, so it is validated against an
allow-list before it is printed.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import random
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DIR = "dreams"
DECKS_FILE = f"{DIR}/decks.json"
MAX_BYTES = 20_000                  # one dream file
DECKS = ("focus", "inspiration", "constraint", "emotion")
VERDICTS = ("promising", "parked", "dead", "adopted")
FIELDS = ("id", "date", "worker", "model", "focus", "inspiration", "constraint", "emotion", "seed",
          "drawn_at", "verdict", "title", "experiment", "led_to")
SECTIONS = ("## Idea", "## Why it might be good", "## Probe", "## Verdict")
SHOWN_TITLES = 10
ID_RE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9-]{3,80}")
WORKER_RE = re.compile(r"[A-Za-z0-9-]{1,39}")          # a GitHub login
# A Claude Code alias (opus, sonnet) or a model id (claude-opus-...): lower case, no spaces.
MODEL_RE = re.compile(r"[a-z][a-z0-9.-]{1,60}")
SEED_RE = re.compile(r"[0-9a-f]{16}")
DRAWN_RE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}")   # a UTC minute
ISSUE_RE = re.compile(r"#[0-9]{1,7}")
EXPERIMENT_RE = re.compile(r"experiments(?:/[A-Za-z0-9._-]+){1,6}")
# A deck value as written in a header: plain words, no commas, so it reads back unambiguously.
VALUE_RE = re.compile(r"[A-Za-z0-9 '\-À-ɏ’]{1,100}")
# A title is one plain sentence, the only free text of a dream that other workers' agents are
# shown. So it is checked against an allow-list, not a block-list: letters (Latin, accents
# included), digits, spaces and plain punctuation. @ # _ ~ * & $ % ` { } | \ < > [ ] are outside
# the list, and schemes, `](`, `GH-<n>` and hex strings of seven or more characters that mix digits
# and letters are refused too, so there are no links, mentions, issue references, tags or markup.
TITLE_CHARS = re.compile(r"[A-Za-z0-9 .,;:?!'\"()\-/À-ɏ‐-—‘-”]+")
TITLE_BAD = (
    (re.compile(r"(?i)www\.|[a-z][a-z0-9+.-]*:\S"), "no link or scheme (write `a: b`, not `a:b`)"),
    (re.compile(r"\]\("), "no link"),
    (re.compile(r"(?i)\bgh-[0-9]"), "no issue reference (GitHub links GH-<n>)"),
    (re.compile(r"(?i)\b(?=[0-9a-f]*[0-9])(?=[0-9a-f]*[a-f])[0-9a-f]{7,}\b"),
     "no commit reference (hex strings of 7 or more characters mixing digits and letters)"),
    (re.compile(r"[.?!;](?=\s)"), "one sentence: no . ? ! or ; before the end"),
)


# ---------- decks ----------

def load_decks(text: str) -> dict:
    """{deck: [values]} from decks.json. Raises ValueError if a deck is missing, empty, or holds a
    value that could not be written back in a header."""
    data = json.loads(text)
    out = {}
    for deck in DECKS:
        values = data.get(deck)
        if not isinstance(values, list) or not values:
            raise ValueError(f"{DECKS_FILE}: deck `{deck}` is missing or empty")
        for v in values:
            if not isinstance(v, str) or not VALUE_RE.fullmatch(v) or v != v.strip():
                raise ValueError(f"{DECKS_FILE}: bad value in `{deck}`: {str(v)[:40]!r}")
        if len(set(values)) != len(values):
            raise ValueError(f"{DECKS_FILE}: deck `{deck}` repeats a value")
        out[deck] = list(values)
    return out


# ---------- one dream file ----------

def parse(text: str) -> tuple[dict, str]:
    """(header fields, body). Raises ValueError if there is no header."""
    lines = text.replace("\r\n", "\n").split("\n")
    if not lines or lines[0].strip() != "---":
        raise ValueError("no header: the file must start with a line `---`")
    try:
        end = lines.index("---", 1)
    except ValueError:
        raise ValueError("the header is not closed by a line `---`") from None
    fields = {}
    for line in lines[1:end]:
        if not line.strip():
            continue
        key, sep, value = line.partition(":")
        if not sep:
            raise ValueError(f"header line is not `key: value`: {line[:60]!r}")
        if key.strip() in fields:
            raise ValueError(f"header field given twice: {key.strip()}")
        fields[key.strip()] = value.strip()
    return fields, "\n".join(lines[end + 1:])


def make_seed(worker: str, drawn_at: str) -> str:
    """The draw's seed. The login is lower-cased: GitHub logins are case-insensitive, so `Ada` and
    `ada` are the same worker and must get the same draw."""
    return hashlib.sha256(f"{worker.lower()}|{drawn_at}".encode("utf-8")).hexdigest()[:16]


def title_problems(title: str) -> list[str]:
    """Why a title may not be shown to other agents; an empty list if it may."""
    errs = []
    if not 10 <= len(title) <= 160:
        errs.append("title: one sentence of 10 to 160 characters")
    if not TITLE_CHARS.fullmatch(title):
        errs.append("title: plain text only: letters, digits, spaces and plain punctuation "
                    "(no @ # _ ~ * & $ % ` { } | \\ < > [ ] or markup)")
    for pattern, why in TITLE_BAD:
        if pattern.search(title[:-1]):
            errs.append(f"title: {why}")
    if not title.endswith((".", "?", "!")):
        errs.append("title: end with . ? or !")
    return errs


def validate(name: str, text: str) -> list[str]:
    """Problems with one dream file (its base name and content); an empty list if it is valid."""
    if len(text.encode("utf-8")) > MAX_BYTES:
        return [f"larger than {MAX_BYTES} bytes"]
    try:
        f, body = parse(text)
    except ValueError as e:
        return [str(e)]
    errs = [f"unknown header field: {k}" for k in f if k not in FIELDS]
    errs += [f"missing header field: {k}" for k in FIELDS if k not in f]
    if errs:
        return errs

    def need(ok: bool, msg: str) -> None:
        if not ok:
            errs.append(msg)

    stem = name[:-3] if name.endswith(".md") else name
    need(bool(ID_RE.fullmatch(f["id"])), "id: use <date>-<slug> in lower case")
    need(f["id"] == stem, f"id: must equal the file name ({stem})")
    try:
        dt.date.fromisoformat(f["date"])
    except ValueError:
        errs.append("date: use YYYY-MM-DD")
    need(f["id"].startswith(f"{f['date']}-"), "id: must start with the date, <date>-")
    need(bool(WORKER_RE.fullmatch(f["worker"])), "worker: a GitHub login")
    need(bool(MODEL_RE.fullmatch(f["model"])), "model: a model alias or id such as opus")
    for deck in DECKS:
        need(bool(VALUE_RE.fullmatch(f[deck])), f"{deck}: the card `draw` printed, as plain words")
    need(bool(DRAWN_RE.fullmatch(f["drawn_at"])) and f["drawn_at"][:10] == f["date"],
         "drawn_at: the UTC minute `draw` printed, on the dream's date")
    need(bool(SEED_RE.fullmatch(f["seed"])) and f["seed"] == make_seed(f["worker"], f["drawn_at"]),
         "seed: must be the seed `draw` printed for this worker and drawn_at")
    need(f["verdict"] in VERDICTS, f"verdict: one of {', '.join(VERDICTS)}")
    errs += title_problems(f["title"])
    exp = f["experiment"]
    need(exp == "none" or (bool(EXPERIMENT_RE.fullmatch(exp))
                           and not any(p in (".", "..") for p in exp.split("/"))),
         "experiment: `none` or a path under experiments/")
    need(f["led_to"] == "none" or bool(ISSUE_RE.fullmatch(f["led_to"])),
         "led_to: `none` or an issue number such as #123")
    need(f["verdict"] != "adopted" or f["led_to"] != "none",
         "led_to: an adopted dream names the issue it led to")
    for s in SECTIONS:
        need(re.search(rf"(?m)^{re.escape(s)}\s*$", body) is not None, f"body: missing section `{s}`")
    return errs


def build(files: dict) -> tuple[list[dict], dict]:
    """(valid dreams as header dicts, {file name: problems}) from {base name: content}."""
    dreams, bad = [], {}
    for name in sorted(files):
        errs = validate(name, files[name])
        if errs:
            bad[name] = errs
            continue
        dreams.append(parse(files[name])[0])
    return dreams, bad


# ---------- the draw ----------

def usage_counts(dreams: list[dict]) -> dict:
    """{deck: {value: number of dreams that used it}}."""
    out = {deck: {} for deck in DECKS}
    for d in dreams:
        for deck in DECKS:
            v = d.get(deck)
            if v:
                out[deck][v] = out[deck].get(v, 0) + 1
    return out


def weights(values: list[str], counts: dict) -> list[float]:
    """1 / (1 + uses) per value: a fresh value is drawn more often than a worn one."""
    return [1.0 / (1 + counts.get(v, 0)) for v in values]


def draw(decks: dict, dreams: list[dict], seed: str) -> dict:
    """One card per deck: {"seed", "focus", "inspiration", "constraint", "emotion"}. The same
    seed and the same dreams give the same draw."""
    rng = random.Random(int(seed, 16))
    counts = usage_counts(dreams)
    out = {"seed": seed}
    for deck in DECKS:   # a fixed order, so a draw is reproducible
        out[deck] = rng.choices(decks[deck], weights(decks[deck], counts[deck]))[0]
    return out


def same_focus_titles(dreams: list[dict], focus: str, limit: int = SHOWN_TITLES) -> list[str]:
    """Up to `limit` titles of earlier dreams with this focus, newest first. Only titles that pass
    title_problems are returned, even if a caller passes unvalidated dreams."""
    picked = sorted((d for d in dreams if d.get("focus") == focus),
                    key=lambda d: d.get("id", ""), reverse=True)
    return [d["title"] for d in picked if not title_problems(d.get("title", ""))][:limit]


# ---------- reading files ----------

def git(*args: str) -> str:
    r = subprocess.run(["git", "-C", str(REPO), *args], capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    if r.returncode:
        raise RuntimeError(f"git {' '.join(args)} failed: {r.stderr.strip()[:300]}")
    return r.stdout


def ref_exists(ref: str) -> bool:
    try:
        git("rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}")
        return True
    except RuntimeError:
        return False


def files_at(ref: str) -> dict:
    """{base name: content} of the dream files at a git ref."""
    out = {}
    for path in git("ls-tree", "-r", "--name-only", ref, "--", DIR).splitlines():
        if path.endswith(".md") and path.count("/") == 1 and not path.endswith("/README.md"):
            out[path.split("/")[1]] = git("show", f"{ref}:{path}")
    return out


def files_in_tree() -> dict:
    return {p.name: p.read_text(encoding="utf-8", errors="replace")
            for p in sorted((REPO / DIR).glob("*.md")) if p.name != "README.md"}


def worker_of(text: str) -> str:
    try:
        return parse(text)[0].get("worker", "").lower()
    except ValueError:
        return ""


def own_files(worker: str) -> dict:
    """The worker's own dreams in the working tree, by their `worker` field (ids carry no login)."""
    return {n: t for n, t in files_in_tree().items() if worker_of(t) == worker.lower()}


def decks_for(ref: str | None) -> tuple[dict, str]:
    """(decks, where they came from): the trusted branch's decks, or the working tree's while the
    file is not on that branch yet (a new repository)."""
    if ref:
        try:
            return load_decks(git("show", f"{ref}:{DECKS_FILE}")), ref
        except RuntimeError:
            pass
    return load_decks((REPO / DECKS_FILE).read_text(encoding="utf-8")), "the working tree"


# ---------- commands ----------

def cmd_check(_args) -> int:
    files = files_in_tree()
    try:
        load_decks((REPO / DECKS_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        print(f"{DECKS_FILE}: {e}")
        return 1
    _, bad = build(files)
    for name, errs in bad.items():
        for e in errs:
            print(f"{DIR}/{name}: {e}")
    print(f"{len(files) - len(bad)} of {len(files)} dream files are valid")
    return 1 if bad else 0


def cmd_draw(args) -> int:
    if not WORKER_RE.fullmatch(args.worker):
        sys.exit("--worker must be a GitHub login")
    ref = args.main_ref if ref_exists(args.main_ref) else None
    if not ref:
        print(f"(note: {args.main_ref} is not available; counting only your own dreams)")
    files = {**own_files(args.worker), **(files_at(ref) if ref else {})}
    dreams, bad = build(files)
    try:
        decks, source = decks_for(ref)
    except (OSError, ValueError) as e:
        sys.exit(f"cannot read the decks: {e}")
    drawn_at = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M")
    d = draw(decks, dreams, make_seed(args.worker, drawn_at))
    print(f"drawn_at: {drawn_at}\nseed: {d['seed']}")
    for deck in DECKS:
        print(f"{deck}: {d[deck]}")
    if source != ref:
        print(f"(decks read from {source})")
    titles = same_focus_titles(dreams, d["focus"])
    print(f"\nearlier dreams with focus {d['focus']}: "
          f"{sum(x['focus'] == d['focus'] for x in dreams)}")
    for t in titles:
        print(f"  - {t}")
    if bad:
        print(f"\n({len(bad)} invalid dream files were ignored)")
    return 0


def cmd_list(_args) -> int:
    dreams, bad = build(files_in_tree())
    if not dreams:
        print("no dreams yet")
    rows = [(d["id"], d["focus"], d["verdict"], d["title"]) for d in dreams]
    widths = [max([len(h)] + [len(r[i]) for r in rows]) for i, h in enumerate(("id", "focus", "verdict"))]
    if rows:
        print(f"{'id':{widths[0]}}  {'focus':{widths[1]}}  {'verdict':{widths[2]}}  title")
    for r in rows:
        print(f"{r[0]:{widths[0]}}  {r[1]:{widths[1]}}  {r[2]:{widths[2]}}  {r[3]}")
    if bad:
        print(f"\n({len(bad)} invalid dream files not shown; run `check`)")
    return 0


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check", help="validate the dream files in the working tree").set_defaults(fn=cmd_check)
    d = sub.add_parser("draw", help="what a worker should dream about next")
    d.add_argument("--worker", required=True, help="your GitHub login")
    d.add_argument("--main-ref", default="origin/main", help="the trusted branch")
    d.set_defaults(fn=cmd_draw)
    sub.add_parser("list", help="a table of the dreams in the working tree").set_defaults(fn=cmd_list)
    args = ap.parse_args()
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())
