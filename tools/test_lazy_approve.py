# Adapted from tools/test_lazy_approve.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Tests for tools/lazy_approve.py.  Run: python -m unittest tools/test_lazy_approve.py"""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lazy_approve as la  # noqa: E402

NOW = dt.datetime(2026, 12, 8, 12, 0, tzinfo=dt.timezone.utc)
TRUSTED = {"owner"}
CRITIC = "studio-critic"


def issue(hours_old=60, author="owner", labels=("feature",), created=None):
    when = created or (NOW - dt.timedelta(hours=hours_old))
    return {"number": 1, "author": {"login": author}, "labels": [{"name": l} for l in labels],
            "createdAt": when.isoformat().replace("+00:00", "Z")}


class Due(unittest.TestCase):
    def test_due_after_the_wait(self):
        self.assertTrue(la.due(issue(), NOW, TRUSTED, False))
        self.assertTrue(la.due(issue(labels=("feature", "polish")), NOW, TRUSTED, False))
        self.assertFalse(la.due(issue(hours_old=47), NOW, TRUSTED, False))
        self.assertTrue(la.due(issue(hours_old=48), NOW, TRUSTED, False))

    def test_objection_and_state(self):
        self.assertFalse(la.due(issue(labels=("feature", "rejected")), NOW, TRUSTED, False))
        self.assertFalse(la.due(issue(labels=("feature", "approved")), NOW, TRUSTED, False))

    def test_owner_only_labels_never_auto_approved(self):
        for label in ("canon", "major-creative", "governance", "asset-request", "needs-human"):
            self.assertFalse(la.due(issue(labels=("feature", label)), NOW, TRUSTED, False), label)
            self.assertFalse(la.due(issue(hours_old=24 * 30, labels=(label,)), NOW, TRUSTED, False))

    def test_staffing_titles_never_auto_approved(self):
        for title in ("Staffing: implement art direction", "staffing:x", "  STAFFING: y"):
            i = dict(issue(hours_old=24 * 30), title=title)
            self.assertFalse(la.due(i, NOW, TRUSTED, False), title)
        self.assertTrue(la.due(dict(issue(), title="Staff the glade"), NOW, TRUSTED, False))

    def test_only_trusted_authors(self):
        self.assertFalse(la.due(issue(author="stranger"), NOW, TRUSTED, False))
        self.assertTrue(la.due(issue(author="Owner"), NOW, TRUSTED, False))

    def test_backlog_and_sub_issues_excluded(self):
        old = issue(created=la.START - dt.timedelta(hours=1))
        self.assertFalse(la.due(old, NOW, TRUSTED, False))
        self.assertTrue(la.due(issue(created=la.START), NOW, TRUSTED, False))
        self.assertFalse(la.due(issue(), NOW, TRUSTED, True))

    def test_start_date(self):
        self.assertEqual(la.START, dt.datetime(2026, 12, 4, tzinfo=dt.timezone.utc))

    def test_bad_dates_never_raise(self):
        bad = issue()
        bad["createdAt"] = "yesterday"
        self.assertFalse(la.due(bad, NOW, TRUSTED, False))
        del bad["createdAt"]
        self.assertFalse(la.due(bad, NOW, TRUSTED, False))
        self.assertIsNone(la.parse_time(None))


class Dreams(unittest.TestCase):
    def test_dream_must_be_merged_and_promising(self):
        body = ("Dream: `dreams/2026-12-05-shadow-thief.md` (branch `dream/2026-12-05`). "
                "Part of #15.")
        path = "dreams/2026-12-05-shadow-thief.md"
        self.assertEqual(la.dream_paths(body), [path])
        self.assertEqual(la.dream_paths("no dream here"), [])
        self.assertEqual(la.dream_paths(None), [])
        self.assertIn("not on main", la.dream_problem(path, None))
        self.assertEqual(la.dream_problem(path, "---\nverdict: promising\n---\n"), "")
        self.assertEqual(la.dream_problem(path, "---\nverdict: `Adopted`\n---\n"), "")
        self.assertIn("unclear", la.dream_problem(path, "---\nverdict: unclear\n---\n"))
        self.assertIn("discarded", la.dream_problem(path, "---\nverdict: discarded\n---\n"))
        self.assertIn("missing", la.dream_problem(path, "no front matter"))

    def test_several_dreams_deduplicated(self):
        body = "dreams/a.md and dreams/b.md, again dreams/a.md"
        self.assertEqual(la.dream_paths(body), ["dreams/a.md", "dreams/b.md"])


class RelayLabels(unittest.TestCase):
    def filed(self, body, author=CRITIC, labels=()):
        return {"author": {"login": author}, "body": body, "labels": [{"name": l} for l in labels]}

    def test_relays_requested_labels(self):
        body = "Text.\n<!-- labels: weakness, severity:major, playtest -->\n"
        self.assertEqual(la.relay_labels(self.filed(body), CRITIC),
                         ["playtest", "severity:major", "weakness"])

    def test_every_relayable_label(self):
        body = "<!-- labels: " + ", ".join(sorted(la.RELAYABLE)) + " -->"
        self.assertEqual(la.relay_labels(self.filed(body), CRITIC), sorted(la.RELAYABLE))

    def test_never_approved_focus_or_priority(self):
        body = ("<!-- labels: approved, focus, priority:high, canon, governance, "
                "needs-human, correction -->")
        self.assertEqual(la.relay_labels(self.filed(body), "Studio-Critic"), ["correction"])

    def test_only_the_critic_account(self):
        body = "<!-- labels: correction -->"
        self.assertEqual(la.relay_labels(self.filed(body, author="stranger"), CRITIC), [])
        self.assertEqual(la.relay_labels(self.filed(body), ""), [])

    def test_skips_labels_already_there(self):
        body = "<!-- labels: follow-up, correction -->"
        self.assertEqual(la.relay_labels(self.filed(body, labels=("follow-up",)), CRITIC),
                         ["correction"])
        self.assertEqual(la.relay_labels(self.filed("no marker"), CRITIC), [])


if __name__ == "__main__":
    unittest.main()
