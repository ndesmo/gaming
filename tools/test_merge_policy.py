# Adapted from tools/test_merge_policy.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Tests for tools/merge_policy.py.  Run: python -m unittest tools/test_merge_policy.py"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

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
        return sorted(f["path"] for f in m.changed_files(self.REF, sha))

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


if __name__ == "__main__":
    unittest.main()
