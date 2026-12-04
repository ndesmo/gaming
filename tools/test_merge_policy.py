# Adapted from tools/test_merge_policy.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Tests for tools/merge_policy.py.  Run: python -m unittest tools/test_merge_policy.py"""
import sys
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
        finally:
            m.gh = real


if __name__ == "__main__":
    unittest.main()
