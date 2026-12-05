# Adapted from tools/test_merge_policy.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Tests for tools/merge_policy.py.  Run: python -m unittest tools/test_merge_policy.py"""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import merge_policy as m  # noqa: E402

HEAD = "a" * 40
BOT = "studio-critic"


def review(login=BOT, sha=HEAD[:7], verdict="No blocking findings.", at="2026-11-29T10:00:00Z"):
    return {"author": {"login": login}, "createdAt": at,
            "body": f"<!-- critic-loop sha={sha} -->\n**Verdict:** {verdict}\n..."}


def pr(**over):
    p = {"number": 1, "isDraft": False, "mergeable": "MERGEABLE", "headRefOid": HEAD,
         "statusCheckRollup": [{"name": "ci", "conclusion": "SUCCESS"}],
         "files": [{"path": "src/player/move.ts"}, {"path": "LEDGER.md"},
                   {"path": "content/levels/morning.json"}],
         "comments": [review()], "labels": [],
         "isCrossRepository": False, "authorAssociation": "OWNER"}
    p.update(over)
    return p


class Policy(unittest.TestCase):
    def test_eligible(self):
        self.assertEqual(m.reasons_not(pr(), BOT, []), [])

    def test_only_the_critic_counts(self):
        self.assertTrue(m.reasons_not(pr(comments=[review(login="someone")]), BOT, []))
        self.assertTrue(m.reasons_not(pr(comments=[]), BOT, []))
        other_marker = {"author": {"login": BOT}, "createdAt": "2026-11-29T10:00:00Z",
                        "body": f"<!-- reviewer-loop sha={HEAD[:7]} -->\n**Verdict:** No blocking findings"}
        self.assertTrue(m.reasons_not(pr(comments=[other_marker]), BOT, []))

    def test_review_must_be_for_the_head_and_clean(self):
        self.assertTrue(m.reasons_not(pr(comments=[review(sha="b" * 7)]), BOT, []))
        self.assertTrue(m.reasons_not(pr(comments=[review(verdict="1 blocking finding")]), BOT, []))
        newer_bad = [review(), review(verdict="2 blocking findings", at="2026-11-29T11:00:00Z")]
        self.assertTrue(m.reasons_not(pr(comments=newer_bad), BOT, []))

    def test_verdict_case_insensitive_and_both_forms(self):
        lower = {"author": {"login": BOT}, "createdAt": "x",
                 "body": f"<!-- critic-loop sha={HEAD[:7]} -->\n**verdict:** no BLOCKING findings"}
        self.assertEqual(m.reasons_not(pr(comments=[lower]), BOT, []), [])
        old = {"author": {"login": BOT}, "createdAt": "x",
               "body": f"<!-- critic-loop sha={HEAD[:7]} -->\n**Verdict: No blocking findings**"}
        self.assertEqual(m.reasons_not(pr(comments=[old]), BOT, []), [])

    def test_checks(self):
        self.assertTrue(m.reasons_not(pr(statusCheckRollup=[]), BOT, []))
        self.assertTrue(m.reasons_not(pr(statusCheckRollup=[{"conclusion": "FAILURE"}]), BOT, []))
        self.assertTrue(m.reasons_not(pr(statusCheckRollup=[{"status": "IN_PROGRESS"}]), BOT, []))

    def test_allowed_paths(self):
        for path in ("src/a.ts", "content/x.json", "tests/a.test.ts", "experiments/e/notes.md",
                     "playtests/2026-12-04.md", "dreams/d1.md", "LEDGER.md"):
            self.assertEqual(m.reasons_not(pr(files=[{"path": path}]), BOT, []), [], path)

    def test_paths_the_owner_merges(self):
        for path in (".claude/skills/x/SKILL.md", "tools/agents.py", ".github/workflows/ci.yml",
                     "assets/models/hero.glb", "assets/registry.json", "design/canon.md",
                     "quality/gates.json", "README.md", "CONTRIBUTING.md", "package.json",
                     "package-lock.json", "vite.config.ts", "tsconfig.json",
                     "playwright.config.ts", "index.html", "LICENSE", "LICENSE-ASSETS.md",
                     "srcx/a.ts", "LEDGER.md.bak"):
            self.assertTrue(m.reasons_not(pr(files=[{"path": path}]), BOT, []), path)

    def test_deploy(self):
        for path in ("src/a.ts", "content/x.json", "assets/a.ogg", "index.html", "site/x.html"):
            self.assertTrue(m.needs_deploy(pr(files=[{"path": path}])), path)
        for path in ("tests/a.ts", "LEDGER.md", "dreams/d.md", "playtests/p.md"):
            self.assertFalse(m.needs_deploy(pr(files=[{"path": path}])), path)

    def test_state(self):
        self.assertTrue(m.reasons_not(pr(isDraft=True), BOT, []))
        self.assertTrue(m.reasons_not(pr(mergeable="CONFLICTING"), BOT, []))
        self.assertTrue(m.reasons_not(pr(), BOT, ["adds 400 files"]))
        self.assertTrue(m.reasons_not(pr(files=[]), BOT, []))

    def test_up_to_date_required(self):
        self.assertEqual(m.reasons_not(pr(), BOT, [], behind=True), [m.BEHIND])

    def test_review_survives_a_merge_of_main(self):
        older = pr(comments=[review(sha="b" * 7)])
        self.assertTrue(m.reasons_not(older, BOT, []))
        self.assertEqual(m.reasons_not(older, BOT, [], same_change=lambda r, h: True), [])
        self.assertTrue(m.reasons_not(older, BOT, [], same_change=lambda r, h: False))


class TrustedAuthor(unittest.TestCase):
    def test_trusted_associations(self):
        for assoc in ("OWNER", "MEMBER", "COLLABORATOR", "collaborator"):
            self.assertEqual(m.reasons_not(pr(authorAssociation=assoc), BOT, []), [], assoc)

    def test_untrusted_associations(self):
        for assoc in ("CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", "FIRST_TIMER", "NONE", "", None):
            why = m.reasons_not(pr(authorAssociation=assoc), BOT, [])
            self.assertEqual(len(why), 1, assoc)
            self.assertIn("association", why[0])

    def test_missing_association_fails_closed(self):
        p = pr()
        del p["authorAssociation"]
        self.assertTrue(m.reasons_not(p, BOT, []))

    def test_forks_always_wait(self):
        why = m.reasons_not(pr(isCrossRepository=True), BOT, [])
        self.assertEqual(len(why), 1)
        self.assertIn("fork", why[0])
        p = pr()
        del p["isCrossRepository"]                   # unknown origin: fail closed
        self.assertTrue(m.reasons_not(p, BOT, []))
        self.assertTrue(m.author_trusted(pr(isCrossRepository=True, authorAssociation="OWNER")))
        self.assertEqual(m.author_trusted(pr()), "")


class HumanLabels(unittest.TestCase):
    def test_labels_that_block(self):
        for label in ("needs-human", "canon", "major-creative"):
            why = m.reasons_not(pr(labels=[{"name": label}]), BOT, [])
            self.assertEqual(len(why), 1, label)
            self.assertIn(label, why[0])

    def test_other_labels_fine(self):
        self.assertEqual(m.reasons_not(pr(labels=[{"name": "polish"}, {"name": "bug"}]), BOT, []), [])
        self.assertEqual(m.reasons_not(pr(labels=None), BOT, []), [])


class Fixes(unittest.TestCase):
    def test_fix_findings(self):
        body = ("<!-- critic-loop sha=abc1234 -->\n**Verdict:** No blocking findings (2 FIX).\n\n"
                "**Findings**\n\n"
                "1. `content/levels/morning.json`, door 3. The trigger is unreachable.\n"
                "   **FIX.** Move it inside the walkable area.\n"
                "2. `src/a.ts`: a typo. **MINOR.** Fixed wording suggested.\n"
                "3. The telegraph timing is not documented. **FIX.** Add a line.\n\n"
                "**Checks:** CI passed; playthrough reached the ending.\n")
        got = m.fix_findings(body)
        self.assertEqual(len(got), 2)
        self.assertTrue(got[0].startswith("1. `content") and "Move it" in got[0])
        self.assertTrue(got[1].startswith("3. The telegraph") and "Checks" not in got[1])
        self.assertEqual(m.fix_findings("**Verdict:** No blocking findings\n1. Fine. **MINOR.**"), [])
        title, text = m.fix_issue({"number": 308, "title": "dodge roll"}, got)
        self.assertIn("#308", title)
        self.assertIn("Move it", text)
        self.assertIn("Add a line", text)

    def test_settle_mergeable(self):
        calls = []
        real = m.gh
        m.gh = lambda *a: calls.append(a) or '{"mergeable": "MERGEABLE"}'
        try:
            p = pr(mergeable="UNKNOWN")
            m.settle_mergeable(p, wait=0)
            self.assertEqual(p["mergeable"], "MERGEABLE")
            self.assertEqual(len(calls), 1)
            q = pr()
            m.settle_mergeable(q, wait=0)
            self.assertEqual(len(calls), 1)               # already known: no call
        finally:
            m.gh = real

    def test_fetch_association(self):
        real = m.gh
        try:
            m.gh = lambda *a: "COLLABORATOR\n"
            p = pr(authorAssociation=None)
            m.fetch_association(p)
            self.assertEqual(p["authorAssociation"], "COLLABORATOR")

            def fail(*a):
                raise RuntimeError("404")
            m.gh = fail
            q = pr()
            m.fetch_association(q)
            self.assertNotIn("authorAssociation", q)
            self.assertTrue(m.author_trusted(q))
        finally:
            m.gh = real


class PathsFromGit(unittest.TestCase):
    """changed_files against a real repository: main, and a pull request head at refs/…/pr/1."""
    REF = "refs/remotes/origin/pr/1"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.old = os.getcwd()
        self.addCleanup(os.chdir, self.old)
        os.chdir(self.tmp.name)
        self.sh("init", "-q")
        self.write(".claude/settings.json", '{"permissions": {"deny": ["everything"]}}\n' * 20)
        self.write("tools/merge_policy.py", "print('policy')\n" * 20)
        self.write("src/a.ts", "export const a = 1;\n")
        self.commit("main")
        self.sh("update-ref", "refs/remotes/origin/main", "HEAD")

    def sh(self, *args):
        r = subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid",
                            "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", *args],
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout.strip()

    def write(self, path, text):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_text(text, encoding="utf-8", newline="")

    def commit(self, msg):
        self.sh("add", "-A")
        self.sh("commit", "-q", "-m", msg)
        return self.sh("rev-parse", "HEAD")

    def head(self):
        sha = self.commit("change")
        self.sh("update-ref", self.REF, sha)
        return sha

    def paths(self, sha):
        return sorted(m.printable(f["path"]) for f in m.changed_files(self.REF, sha))

    def test_a_change_with_bytes_that_are_not_utf8_still_compares(self):
        # Latin-1 text, not binary: git must treat it as text for the raw byte to reach the diff.
        Path("playtests").mkdir()
        Path("playtests/notes.txt").write_bytes(b"temp 20\xb0C\n" * 50)   # Latin-1 degree sign
        reviewed = self.head()
        self.sh("commit", "-q", "--allow-empty", "-m", "rebased, nothing changed")
        moved = self.sh("rev-parse", "HEAD")
        same = m.make_same_change()
        self.assertTrue(same(reviewed, moved))
        Path("playtests/notes.txt").write_bytes(b"temp 21\xb0C\n" * 50)
        changed = self.commit("changed")
        self.assertFalse(same(reviewed, changed))
        # Only the non-UTF-8 byte changes (\xb0 to \xb1), every ASCII byte stays: the whole
        # comparison, end to end, still tells the two apart.
        Path("playtests/notes.txt").write_bytes(b"temp 21\xb1C\n" * 50)
        self.assertFalse(same(changed, self.commit("only the byte changed")))
        # That holds even under a lossy decode, because --full-index puts both blob hashes in the
        # diff. The decode itself is guarded by test_git_returns_every_byte.

    def test_git_returns_every_byte(self):
        # Load-bearing: the only test that fails if git() goes back to text mode (which folds \r\n
        # and a lone \r into \n), and the most direct guard against a lossy decode ("replace",
        # "ignore"; the non-UTF-8 file-name, protected-path and git-error tests catch that too).
        # Do not drop it.
        raw = b"temp 21\xb1C\r\n" * 25 + b"lone\rcr\n"
        Path("playtests").mkdir()
        Path("playtests/notes.txt").write_bytes(raw)
        self.commit("crlf")
        self.assertEqual(m.git("show", "HEAD:playtests/notes.txt").encode("utf-8", "surrogateescape"), raw)

    def test_binary_files_that_differ_are_told_apart_by_full_hashes(self):
        Path("art.bin").write_bytes(b"\0" + b"a" * 100)
        reviewed = self.head()
        Path("art.bin").write_bytes(b"\0" + b"b" * 100)
        changed = self.commit("changed")
        # The regression check: without --full-index only an abbreviated hash appears.
        self.assertIn(self.sh("rev-parse", "HEAD:art.bin"), m.own_change(changed))

    def commit_raw_name(self, name: bytes, folder: bytes = b""):
        """A head commit adding a file named with the raw bytes `name`, at the top level or in
        `folder` (which then holds only that file). Built with plumbing: a file system may refuse
        such a name, but a commit can hold it."""
        blob = self.sh("hash-object", "-w", "src/a.ts").encode()
        def mktree(entries: bytes) -> bytes:
            return subprocess.run(["git", "mktree", "-z"], input=entries, capture_output=True,
                                  check=True).stdout.strip()
        top = subprocess.run(["git", "ls-tree", "-z", "HEAD"], capture_output=True, check=True).stdout
        entry = b"100644 blob " + blob + b"\t" + name + b"\0"
        if folder:
            top = b"".join(e + b"\0" for e in top.split(b"\0") if e and not e.endswith(b"\t" + folder))
            entry = b"040000 tree " + mktree(entry) + b"\t" + folder + b"\0"
        sha = self.sh("commit-tree", mktree(top + entry).decode(), "-p", "HEAD", "-m", "raw name")
        self.sh("update-ref", self.REF, sha)
        return sha

    @staticmethod
    def printed(*lines: str) -> str:
        """`lines` printed to a strict UTF-8 stream (stricter than main()'s stdout): a leaked lone
        surrogate raises here. Returns what was written."""
        buf = io.BytesIO()
        out = io.TextIOWrapper(buf, encoding="utf-8")
        print(*lines, sep="\n", file=out)
        out.flush()
        return buf.getvalue().decode("utf-8")

    def test_a_file_name_that_is_not_utf8_is_escaped_and_printable(self):
        sha = self.commit_raw_name(b"caf\xe9.txt")
        self.assertEqual(self.paths(sha), ["caf\\xe9.txt"])
        p = pr(headRefOid=sha, comments=[review(sha=sha)])
        m.use_git_files(p, self.REF)
        text = self.printed(*m.reasons_not(p, BOT, []), *[m.printable(f["path"]) for f in p["files"]])
        self.assertIn("caf\\xe9.txt", text)

    def test_a_changed_path_keeps_its_bytes_for_the_allow_list(self):
        # The allow-list checks identity, so changed_files hands it the decoded path, not the
        # escaped display form; only messages are escaped.
        sha = self.commit_raw_name(b"caf\xe9.txt")
        [f] = m.changed_files(self.REF, sha)
        self.assertEqual(f["path"].encode("utf-8", "surrogateescape"), b"caf\xe9.txt")

    def test_a_protected_path_that_is_not_utf8_is_still_refused(self):
        sha = self.commit_raw_name(b"caf\xe9", folder=b".claude")
        self.assertIn(".claude/caf\\xe9", self.paths(sha))
        p = pr(headRefOid=sha, comments=[review(sha=sha)])
        m.use_git_files(p, self.REF)
        why = m.reasons_not(p, BOT, [])
        self.assertTrue(any(".claude/caf\\xe9" in w for w in why), why)

    def test_a_git_error_that_is_not_utf8_is_escaped_and_printable(self):
        # stderr can echo a file name that is not UTF-8; the error reaches main()'s print.
        failed = subprocess.CompletedProcess([], 128, stdout=b"", stderr=b"bad path caf\xe9.txt")
        p = pr(headRefOid="a" * 40, comments=[review(sha="a" * 40)])
        with mock.patch.object(m.subprocess, "run", return_value=failed):
            m.use_git_files(p, self.REF)
        self.assertIn("caf\\xe9.txt", p["filesError"])
        self.assertIn("caf\\xe9.txt", self.printed(*m.reasons_not(p, BOT, [])))

    def test_a_gh_error_that_is_not_utf8_is_escaped_and_printable(self):
        failed = subprocess.CompletedProcess([], 1, stdout=b"", stderr=b"no such caf\xe9")
        with mock.patch.object(m.subprocess, "run", return_value=failed):
            with self.assertRaises(RuntimeError) as e:
                m.gh("pr", "view")
        self.assertIn("caf\\xe9", self.printed(str(e.exception)))

    def test_gh_stdout_that_is_not_utf8_comes_back_whole(self):
        # Not expected from GitHub, but tolerated: every byte comes back, and escapes for print.
        raw = b'{"title": "caf\xe9"}'
        ok = subprocess.CompletedProcess([], 0, stdout=raw, stderr=b"")
        with mock.patch.object(m.subprocess, "run", return_value=ok):
            out = m.gh("pr", "view")
        self.assertEqual(out.encode("utf-8", "surrogateescape"), raw)
        self.assertIn("caf\\xe9", self.printed(m.printable(out)))

    def test_a_rename_out_of_a_protected_folder_shows_the_old_path(self):
        Path("experiments").mkdir()
        self.sh("mv", ".claude/settings.json", "experiments/settings.json")
        self.sh("mv", "tools/merge_policy.py", "src/merge_policy.py")
        sha = self.head()
        self.assertEqual(self.paths(sha), [".claude/settings.json", "experiments/settings.json",
                                           "src/merge_policy.py", "tools/merge_policy.py"])
        p = pr(headRefOid=sha, comments=[review(sha=sha)])
        m.use_git_files(p, self.REF)
        why = m.reasons_not(p, BOT, [])
        self.assertEqual(len(why), 1)
        self.assertIn(".claude/settings.json", why[0])
        self.assertIn("tools/merge_policy.py", why[0])

    def test_a_deleted_protected_file_is_a_touched_path(self):
        self.sh("rm", "-q", "tools/merge_policy.py")
        self.assertEqual(self.paths(self.head()), ["tools/merge_policy.py"])

    def test_more_than_a_hundred_files_are_all_seen(self):
        for i in range(150):
            self.write(f"content/filler/{i:03}.json", f"{i}\n")
        self.write("tools/merge_policy.py", "print('weakened')\n")
        sha = self.head()
        got = self.paths(sha)
        self.assertEqual(len(got), 151)
        p = pr(headRefOid=sha, comments=[review(sha=sha)])
        m.use_git_files(p, self.REF)
        self.assertIn("touches paths the owner merges: tools/merge_policy.py",
                      m.reasons_not(p, BOT, []))

    def test_names_git_would_quote_come_back_whole(self):
        self.write("content/caf\u00e9 menu.json", "{}\n")
        got = self.paths(self.head())
        self.assertEqual(len(got), 1)
        self.assertTrue(got[0].startswith("content/caf\u00e9 "), got)

    def test_only_allowed_paths_is_eligible(self):
        self.write("src/a.ts", "export const a = 2;\n")
        sha = self.head()
        p = pr(headRefOid=sha, comments=[review(sha=sha)], files=[{"path": "tools/x.py"}])
        m.use_git_files(p, self.REF)                      # git's list replaces the API's
        self.assertEqual(p["files"], [{"path": "src/a.ts"}])
        self.assertEqual(m.reasons_not(p, BOT, []), [])

    def test_a_head_that_moved_fails_closed(self):
        self.write("src/a.ts", "export const a = 2;\n")
        self.head()
        with self.assertRaises(RuntimeError):
            m.changed_files(self.REF, HEAD)
        p = pr()
        m.use_git_files(p, self.REF)
        why = m.reasons_not(p, BOT, [])
        self.assertEqual(p["files"], [])
        self.assertTrue(any("could not read its changed paths" in w for w in why), why)

    def test_a_missing_ref_fails_closed(self):
        p = pr()
        m.use_git_files(p, self.REF)
        self.assertTrue(any("could not read its changed paths" in w
                            for w in m.reasons_not(p, BOT, [])))


class Run(unittest.TestCase):
    """main()'s loop over the open pull requests, with GitHub and git stubbed out."""

    def run_policy(self, prs, *flags, bulk=lambda n: []):
        calls = []

        def gh(*a):
            calls.append(a)
            if a[:2] == ("pr", "list"):
                return json.dumps(prs)
            if a[0] == "api" and "--jq" in a:
                return "OWNER\n"
            return ""

        files = {p["number"]: p["files"] for p in prs}
        out = io.StringIO()
        with mock.patch.object(m, "gh", gh), \
                mock.patch.object(m, "bulk_problems", bulk), \
                mock.patch.object(m, "is_behind", lambda ref: False), \
                mock.patch.object(m, "use_git_files",
                                  lambda p, ref: p.update(files=files[p["number"]])), \
                mock.patch.object(m.subprocess, "run", lambda *a, **k: None), \
                mock.patch.object(sys, "argv", ["merge_policy", "--reviewer", BOT, *flags]), \
                contextlib.redirect_stdout(out):
            self.assertEqual(m.main(), 0)
        return calls, out.getvalue()

    def test_a_bulk_check_that_cannot_decode_fails_closed(self):
        # The message holds a surrogate-escaped byte, as a name read with
        # surrogateescape would: the reason must show it escaped, never raw.
        def bulk(n):
            raise UnicodeError("cannot read caf\udce9.png")
        calls, out = self.run_policy([pr(number=1)], "--apply", bulk=bulk)
        self.assertEqual(self.merged(calls), [])
        self.assertIn("#1: owner:", out)
        self.assertIn("could not check (cannot read caf\\xe9.png)", out)
        self.assertNotIn("\udce9", out)
        out.encode("utf-8")                    # strict: raises if a surrogate got through

    def test_any_failure_of_the_bulk_check_fails_closed_and_the_run_goes_on(self):
        # An unexpected error type in one PR's check refuses that PR only;
        # the next PR is still judged (and merged).
        def bulk(n):
            if n == 1:
                raise OSError("git not found")
            return []
        calls, out = self.run_policy([pr(number=1), pr(number=2)], "--apply", bulk=bulk)
        self.assertIn("could not check (git not found)", out)
        self.assertEqual(self.merged(calls), ["2"])

    @staticmethod
    def merged(calls):
        return [a[2] for a in calls if a[:2] == ("pr", "merge")]

    def test_one_merge_per_main(self):
        calls, out = self.run_policy([pr(number=1), pr(number=2), pr(number=3)], "--apply")
        self.assertEqual(self.merged(calls), ["1"])
        self.assertIn("#1: merged", out)
        self.assertIn("#2: owner: behind main", out)
        self.assertIn("#3: owner: behind main", out)

    def test_an_ineligible_pull_request_does_not_use_up_the_merge(self):
        calls, _ = self.run_policy([pr(number=1, isDraft=True), pr(number=2), pr(number=3)],
                                   "--apply")
        self.assertEqual(self.merged(calls), ["2"])

    def test_the_merge_matches_the_listed_head(self):
        calls, _ = self.run_policy([pr(number=7)], "--apply")
        self.assertIn(("pr", "merge", "7", "--merge", "--match-head-commit", HEAD), calls)

    def test_a_deploying_merge_starts_the_site_build_once(self):
        calls, _ = self.run_policy([pr(number=1), pr(number=2)], "--apply")
        self.assertEqual([a for a in calls if a[0] == "workflow"],
                         [("workflow", "run", m.DEPLOY_WORKFLOW, "--ref", "main")])

    def test_dry_run_and_trial_merge_nothing(self):
        for flags in (("--dry-run",), ()):
            calls, out = self.run_policy([pr(number=1), pr(number=2)], *flags)
            self.assertEqual(self.merged(calls), [])
            self.assertIn("#1: ELIGIBLE", out)
            self.assertIn("#2: ELIGIBLE", out)                # nothing merged: main did not move
        self.assertEqual(len([a for a in calls if a[:2] == ("pr", "comment")]), 2)

class Pause(unittest.TestCase):
    def test_only_the_owners_issues_pause(self):
        issues = [{"number": 7, "author": {"login": "Owner"}}, {"number": 8, "author": {"login": "stranger"}}]
        self.assertEqual(m.owner_pauses(issues, "owner"), [7])
        self.assertEqual(m.owner_pauses(issues[1:], "owner"), [])
        self.assertEqual(m.owner_pauses(issues, ""), [])

    def test_pause_check_fails_closed(self):
        real = m.gh
        try:
            def broken(*a):
                raise RuntimeError("network")
            m.gh = broken
            self.assertIn("could not check", m.pause_reason())
            m.gh = lambda *a: "owner" if a[0] == "api" else '[{"number": 3, "author": {"login": "owner"}}]'
            self.assertIn("#3", m.pause_reason())
            m.gh = lambda *a: "owner" if a[0] == "api" else "[]"
            self.assertIsNone(m.pause_reason())
            m.gh = lambda *a: "" if a[0] == "api" else '[{"number": 3, "author": {"login": ""}}]'
            self.assertIn("owner", m.pause_reason())   # an empty login fails closed
            calls = []
            m.gh = lambda *a: calls.append(a) or ("owner" if a[0] == "api" else "[]")
            m.pause_reason()
            listing = calls[-1]
            self.assertEqual(listing[listing.index("--author") + 1], "owner")   # never paged out
        finally:
            m.gh = real


if __name__ == "__main__":
    unittest.main()
