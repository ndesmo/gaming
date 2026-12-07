"""Tests for tools/staffing.py.  Run: python -m unittest tools/test_staffing.py"""
import datetime as dt
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import staffing as st  # noqa: E402

GOOD = """# Job req: artist

**Kind:** hire · **Proposed by:** talent · **Date:** 2026-12-04 · **Review by:** 2026-12-11 · **Outcome:** pending

""" + "\n".join(f"## {s}\n\ntext\n" for s in st.SECTIONS)


class ParseCase(unittest.TestCase):
    def test_valid_case(self):
        c = st.parse_case("2026-12-04-hire-artist.md", GOOD)
        self.assertEqual(c["problems"], [])
        self.assertEqual((c["kind"], c["outcome"]), ("hire", "pending"))
        self.assertEqual(c["review_by"], dt.date(2026, 12, 11))

    def test_bad_name_kind_mismatch_and_missing_section(self):
        text = GOOD.replace("## Risks\n", "## Riskz\n")
        c = st.parse_case("2026-12-04-retire-artist.md", text)
        self.assertTrue(any("file name says retire" in p for p in c["problems"]))
        self.assertTrue(any("'## Risks'" in p for p in c["problems"]))
        self.assertTrue(st.parse_case("artist.md", GOOD)["problems"])

    def test_bad_fields(self):
        text = GOOD.replace("2026-12-11", "soon").replace("pending", "great")
        probs = st.parse_case("2026-12-04-hire-artist.md", text)["problems"]
        self.assertTrue(any("Review by" in p for p in probs))
        self.assertTrue(any("Outcome" in p for p in probs))

    def test_readme_and_team_are_not_cases(self):
        with tempfile.TemporaryDirectory() as d:
            for n in ("README.md", "TEAM.md", "2026-12-04-hire-artist.md"):
                (Path(d) / n).write_text(GOOD, encoding="utf-8")
            self.assertEqual([p.name for p in st.case_files(Path(d))],
                             ["2026-12-04-hire-artist.md"])


class Scorecard(unittest.TestCase):
    def case(self, outcome, review="2026-12-11", kind="hire"):
        return {"name": f"{kind}-{outcome}", "kind": kind, "outcome": outcome,
                "review_by": dt.date.fromisoformat(review), "problems": []}

    def test_hit_rate_ignores_pending_and_inconclusive(self):
        s = st.scorecard([self.case("worked"), self.case("did-not-work"), self.case("worked"),
                          self.case("inconclusive"), self.case("pending")], dt.date(2026, 12, 5))
        self.assertAlmostEqual(s["hit_rate"], 2 / 3)
        self.assertEqual(s["cases"], 5)

    def test_no_settled_cases_has_no_rate(self):
        self.assertIsNone(st.scorecard([self.case("pending")], dt.date(2026, 12, 5))["hit_rate"])

    def test_a_pending_case_is_due_on_its_review_date(self):
        s = st.scorecard([self.case("pending", "2026-12-05")], dt.date(2026, 12, 5))
        self.assertEqual(s["overdue_reviews"], ["hire-pending"])

    def test_overdue_only_pending_past_review(self):
        s = st.scorecard([self.case("pending", "2026-12-01"), self.case("pending", "2026-12-20"),
                          self.case("worked", "2026-12-01")], dt.date(2026, 12, 5))
        self.assertEqual(s["overdue_reviews"], ["hire-pending"])


class PrRecord(unittest.TestCase):
    def pr(self, state, *verdicts, head="staff/x/artist", who="critic"):
        return {"headRefName": head, "state": state,
                "comments": [{"author": {"login": who}, "body": f"<!-- critic-loop sha=abcdef1 -->\n{v}"}
                             for v in verdicts]}

    def test_counts_and_first_review(self):
        prs = [self.pr("MERGED", "**Verdict:** 2 blocking findings", "**Verdict:** No blocking findings"),
               self.pr("MERGED", "**Verdict:** No blocking findings"),
               self.pr("CLOSED", "**Verdict:** 1 blocking finding"),
               self.pr("OPEN"),
               self.pr("MERGED", head="agent/x/other")]
        r = st.pr_record(prs, "critic")
        self.assertEqual((r["merged"], r["rejected"], r["open"]), (2, 1, 1))
        self.assertEqual((r["first_review_clean"], r["reviewed"]), (1, 3))

    def test_only_the_named_critic_counts(self):
        r = st.pr_record([self.pr("OPEN", "**Verdict:** No blocking findings", who="someone")],
                         "critic")
        self.assertEqual(r["reviewed"], 0)


if __name__ == "__main__":
    unittest.main()
