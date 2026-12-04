# Adapted from tools/test_boredom.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Tests for tools/boredom.py.  Run: python -m unittest tools/test_boredom.py"""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import boredom as b  # noqa: E402

NOW = dt.datetime(2026, 11, 29, 12, 0, tzinfo=dt.timezone.utc)


def days_ago(d: float) -> dt.datetime:
    return NOW - dt.timedelta(days=d)


class Score(unittest.TestCase):
    def test_fresh_target_is_not_boring(self):
        self.assertEqual(b.score([], "maker", NOW), 0)

    def test_units_add_up_and_yield_weighs_less(self):
        self.assertEqual(b.score([(NOW, False)] * 3, "maker", NOW), 3.0)
        self.assertEqual(b.score([(NOW, True)] * 3, "maker", NOW), 1.8)

    def test_rest_restores_interest(self):
        self.assertEqual(b.score([(days_ago(b.HALF_LIFE_DAYS), False)], "maker", NOW), 0.5)
        self.assertLess(b.score([(days_ago(30), False)] * 3, "maker", NOW), 0.1)

    def test_productive_work_still_bores_eventually(self):
        self.assertGreaterEqual(b.score([(days_ago(i * 0.3), True) for i in range(6)], "maker", NOW),
                                b.BORED)

    def test_three_dry_units_bore_even_after_decay(self):
        evening = NOW + dt.timedelta(hours=11)
        units = [(days_ago(d), False) for d in (2, 1, 0)]
        self.assertLess(b.score(units, "maker", evening), b.BORED)
        self.assertTrue(b.is_bored(units, "maker", evening))
        self.assertFalse(b.is_bored([(days_ago(d), True) for d in (2, 1, 0)], "maker", evening))
        self.assertFalse(b.is_bored([(days_ago(2), False), (days_ago(1), False), (NOW, True)],
                                    "maker", evening))

    def test_dry_run_order_is_by_time(self):
        units = [(NOW, False), (days_ago(3), True), (days_ago(1), False), (days_ago(2), False)]
        self.assertTrue(b.dry_run(units, NOW))

    def test_rest_clears_a_dry_run(self):
        old = [(days_ago(d), False) for d in (62, 61, 60)]
        self.assertFalse(b.is_bored(old, "maker", NOW))
        recent = [(days_ago(d), False) for d in (6, 5, 4)]
        self.assertTrue(b.dry_run(recent, NOW))
        self.assertFalse(b.dry_run(recent, NOW + dt.timedelta(days=2)))


class Records(unittest.TestCase):
    def test_parse_yield(self):
        self.assertTrue(b.parse_yield("text\nYield: yes\n"))
        self.assertFalse(b.parse_yield("- **Yield:** no"))
        self.assertIsNone(b.parse_yield("no marker here"))
        self.assertIsNone(b.parse_yield(None))

    def test_pr_yield_defaults(self):
        self.assertTrue(b.pr_yield({"state": "MERGED", "body": ""}))
        self.assertTrue(b.pr_yield({"state": "OPEN", "body": None}))
        self.assertFalse(b.pr_yield({"state": "CLOSED", "body": ""}))
        self.assertFalse(b.pr_yield({"state": "MERGED", "body": "Yield: no"}))

    def test_refs(self):
        self.assertEqual(b.pr_refs({"body": "Closes #125. Part of #21.", "title": "x (#9)"}), [125, 21])
        self.assertEqual(b.pr_refs({"body": "nothing", "title": "Dash attack (#142)"}), [142])

    def test_maker_branches(self):
        self.assertTrue(b.is_maker_branch("agent/Ada/dash-attack", "ada"))
        self.assertFalse(b.is_maker_branch("agent/bob/dash", "ada"))
        self.assertFalse(b.is_maker_branch("agent/adam/dash", "ada"))
        self.assertFalse(b.is_maker_branch("dream/ada/x", "ada"))
        self.assertFalse(b.is_maker_branch("", "ada"))

    def test_targets(self):
        self.assertTrue(b.is_target([{"name": "feature"}]))
        self.assertTrue(b.is_target(["weakness", "priority:high"]))
        self.assertFalse(b.is_target(["bug"]))
        self.assertFalse(b.is_target(None))

    def test_maker_units_map_to_targets(self):
        prs = [{"headRefName": "agent/ada/a", "body": "Closes #125. Part of #21.", "state": "MERGED",
                "createdAt": "2026-11-29T10:00:00Z"},
               {"headRefName": "dream/ada/x", "body": "Closes #142", "state": "MERGED",
                "createdAt": "2026-11-29T10:00:00Z"},
               {"headRefName": "agent/ada/b", "body": "Part of #23\nYield: no", "state": "OPEN",
                "createdAt": "2026-11-28T10:00:00Z"},
               {"headRefName": "agent/ada/c", "body": "Closes #999", "state": "OPEN",
                "createdAt": "2026-11-28T10:00:00Z"}]
        parents = {125: 21, 21: 21, 23: 23, 142: 21}
        units = b.maker_units(prs, "ada", parents.get)
        self.assertEqual(len(units[21]), 1)        # one PR, counted once for its target
        self.assertEqual(units[23][0][1], False)
        self.assertEqual(set(units), {21, 23})    # the dreamer's PR and the non-target are ignored


class Rank(unittest.TestCase):
    def test_bored_falls_behind_within_its_priority(self):
        targets = [{"number": 21, "title": "T1", "labels": ["priority:high"]},
                   {"number": 24, "title": "T4", "labels": ["priority:high"]},
                   {"number": 25, "title": "T5", "labels": ["priority:normal"]}]
        units = {21: [(NOW, False)] * 4}
        rows = b.rank(targets, units, "maker", NOW)
        self.assertEqual([r["number"] for r in rows], [24, 21, 25])     # priority still comes first
        self.assertTrue(rows[1]["bored"])

    def test_focus_comes_first_within_its_priority(self):
        targets = [{"number": 3, "title": "a", "labels": ["feature"]},
                   {"number": 9, "title": "b", "labels": ["feature", "focus"]},
                   {"number": 1, "title": "c", "labels": ["feature", "priority:high"]}]
        self.assertEqual([r["number"] for r in b.rank(targets, {}, "maker", NOW)], [1, 9, 3])

    def test_focus_is_bored_only_by_a_dry_run(self):
        busy = [(NOW - dt.timedelta(hours=h), True) for h in range(8)]       # productive, score > BORED
        self.assertTrue(b.is_bored(busy, "maker", NOW))
        self.assertFalse(b.is_bored(busy, "maker", NOW, focus=True))
        dry = busy + [(NOW + dt.timedelta(minutes=m), False) for m in (1, 2, 3)]
        self.assertTrue(b.is_bored(dry, "maker", NOW + dt.timedelta(minutes=4), focus=True))
        row = b.rank([{"number": 312, "title": "Map", "labels": ["focus"]}], {312: busy}, "maker", NOW)[0]
        self.assertTrue(row["focus"])
        self.assertFalse(row["bored"])

    def test_blocking_rows(self):
        targets = [{"number": 1, "title": "crash on load", "labels": [{"name": "weakness"},
                                                                     {"name": "severity:critical"}]},
                   {"number": 2, "title": "60 fps gate", "labels": ["feature", "gate"]},
                   {"number": 3, "title": "grapple", "labels": ["feature"]}]
        units = {1: [(NOW, False)] * 4}
        rows = {r["number"]: r for r in b.rank(targets, units, "maker", NOW)}
        self.assertTrue(rows[1]["blocking"])
        self.assertTrue(rows[2]["blocking"])
        self.assertFalse(rows[3]["blocking"])
        # a bored blocking target stays in the ranking, still marked blocking: never dropped
        self.assertTrue(rows[1]["bored"])
        self.assertEqual(len(rows), 3)


if __name__ == "__main__":
    unittest.main()
