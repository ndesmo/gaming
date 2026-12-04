"""Tests for tools/claims.py.  Run: python -m unittest tools/test_claims.py"""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import claims as cl  # noqa: E402

NOW = dt.datetime(2026, 12, 10, 12, 0, tzinfo=dt.timezone.utc)


def iso(hours_ago):
    return (NOW - dt.timedelta(hours=hours_ago)).isoformat().replace("+00:00", "Z")


def event(body="/claim", login="forkdev", assoc="NONE", labels=("approved",), assignees=(),
          state="open", pr=False, user_type="User", action="created"):
    issue = {"number": 42, "state": state, "labels": [{"name": l} for l in labels],
             "assignees": [{"login": a} for a in assignees]}
    if pr:
        issue["pull_request"] = {"url": "https://api.github.com/repos/o/r/pulls/42"}
    return {"action": action, "issue": issue, "repository": {"full_name": "o/r"},
            "comment": {"body": body, "author_association": assoc,
                        "user": {"login": login, "type": user_type}}}


def ctx(**over):
    c = {"now": NOW, "parent_approved": False, "holder_activity": {}, "open_claims": 0}
    c.update(over)
    return c


def ops(actions):
    return [a["op"] for a in actions]


def text(actions):
    return "\n".join(a.get("body", "") for a in actions if a["op"] == "comment")


class IsStale(unittest.TestCase):
    def test_threshold(self):
        self.assertFalse(cl.is_stale(iso(47), None, NOW))
        self.assertFalse(cl.is_stale(iso(48), None, NOW))
        self.assertTrue(cl.is_stale(iso(49), None, NOW))

    def test_latest_activity_counts(self):
        self.assertFalse(cl.is_stale(iso(100), iso(10), NOW))
        self.assertFalse(cl.is_stale(iso(10), iso(100), NOW))
        self.assertTrue(cl.is_stale(iso(100), iso(60), NOW))

    def test_long_haul(self):
        self.assertFalse(cl.is_stale(iso(100), None, NOW, long_haul=True))
        self.assertFalse(cl.is_stale(iso(7 * 24), None, NOW, long_haul=True))
        self.assertTrue(cl.is_stale(iso(7 * 24 + 1), None, NOW, long_haul=True))

    def test_unknown_activity_is_not_stale(self):
        self.assertFalse(cl.is_stale(None, None, NOW))
        self.assertFalse(cl.is_stale("garbage", "", NOW))
        self.assertFalse(cl.is_stale(iso(100), None, None))
        self.assertTrue(cl.is_stale("garbage", iso(100), NOW))

    def test_accepts_datetimes_and_naive_text(self):
        self.assertTrue(cl.is_stale(NOW - dt.timedelta(days=3), None, NOW))
        self.assertTrue(cl.is_stale("2026-12-01T00:00:00", None, NOW.isoformat()))


class Command(unittest.TestCase):
    def test_exact_first_line(self):
        self.assertEqual(cl.command("/claim"), "/claim")
        self.assertEqual(cl.command("  /claim  \nI'd like this one."), "/claim")
        self.assertEqual(cl.command("\n/release\n"), "/release")
        for body in ("/claim please", "I /claim this", "/Claim", "/claims", "", None, "  ",
                     "hello\n/claim", 5):
            self.assertEqual(cl.command(body), "", body)


class Ignored(unittest.TestCase):
    def test_other_comments_silent(self):
        self.assertEqual(cl.decide(event(body="Nice idea!"), ctx()), [])
        self.assertEqual(cl.decide(event(body="please /claim"), ctx()), [])

    def test_pull_request_comments_ignored(self):
        self.assertEqual(cl.decide(event(pr=True), ctx()), [])
        self.assertEqual(cl.decide(event(body="/release", pr=True, assignees=("forkdev",)), ctx()), [])

    def test_bots_ignored(self):
        self.assertEqual(cl.decide(event(user_type="Bot"), ctx()), [])
        self.assertEqual(cl.decide(event(login="github-actions[bot]"), ctx()), [])

    def test_edits_ignored(self):
        self.assertEqual(cl.decide(event(action="edited"), ctx()), [])
        self.assertEqual(cl.decide(event(action="deleted"), ctx()), [])

    def test_malformed_events(self):
        for e in ({}, None, [], {"issue": {}, "comment": None},
                  {"issue": {"number": 1}, "comment": {"body": "/claim", "user": {}}}):
            self.assertEqual(cl.decide(e, ctx()), [], e)


class Claim(unittest.TestCase):
    def test_success(self):
        acts = cl.decide(event(), ctx())
        self.assertEqual(acts[:2], [{"op": "assign", "login": "forkdev"},
                                    {"op": "add_label", "label": "in-progress"}])
        self.assertEqual(ops(acts), ["assign", "add_label", "comment"])
        self.assertEqual(text(acts), "Claimed by forkdev (via /claim). Stale after 48 hours "
                                     "without activity; see CONTRIBUTING.md.")
        self.assertNotIn("@", text(acts))

    def test_long_haul_message(self):
        acts = cl.decide(event(labels=("approved", "long-haul")), ctx())
        self.assertIn("Stale after 7 days", text(acts))

    def test_in_progress_not_added_twice(self):
        acts = cl.decide(event(labels=("approved", "in-progress")), ctx())
        self.assertEqual(ops(acts), ["assign", "comment"])

    def test_closed(self):
        acts = cl.decide(event(state="closed"), ctx())
        self.assertEqual(ops(acts), ["comment"])
        self.assertIn("closed", text(acts))

    def test_needs_approval(self):
        acts = cl.decide(event(labels=()), ctx())
        self.assertEqual(ops(acts), ["comment"])
        self.assertIn("not approved", text(acts))

    def test_parent_approval_counts(self):
        acts = cl.decide(event(labels=()), ctx(parent_approved=True))
        self.assertEqual(ops(acts), ["assign", "add_label", "comment"])

    def test_blocked(self):
        acts = cl.decide(event(labels=("approved", "blocked")), ctx())
        self.assertEqual(ops(acts), ["comment"])
        self.assertIn("blocked", text(acts))

    def test_held_and_fresh(self):
        c = ctx(holder_activity={"claimed_at": iso(100), "last_comment_at": iso(5)})
        acts = cl.decide(event(assignees=("agent-a",)), c)
        self.assertEqual(ops(acts), ["comment"])
        self.assertIn("held by agent-a", text(acts))
        self.assertNotIn("@", text(acts))

    def test_held_with_unknown_activity_is_not_taken(self):
        acts = cl.decide(event(assignees=("agent-a",)), ctx(holder_activity={}))
        self.assertEqual(ops(acts), ["comment"])

    def test_stale_takeover(self):
        c = ctx(holder_activity={"claimed_at": iso(100), "last_comment_at": iso(60)})
        acts = cl.decide(event(assignees=("agent-a",), labels=("approved", "in-progress")), c)
        self.assertEqual(acts[:2], [{"op": "assign", "login": "forkdev"},
                                    {"op": "unassign", "login": "agent-a"}])
        self.assertEqual(ops(acts), ["assign", "unassign", "comment"])
        body = text(acts)
        self.assertTrue(body.startswith("Claimed by forkdev (via /claim)."))
        self.assertIn("agent-a", body)
        self.assertNotIn("@", body)

    def test_long_haul_takeover_needs_a_week(self):
        c = ctx(holder_activity={"claimed_at": iso(100)})
        labels = ("approved", "long-haul")
        self.assertEqual(ops(cl.decide(event(assignees=("agent-a",), labels=labels), c)),
                         ["comment"])
        c = ctx(holder_activity={"claimed_at": iso(200)})
        self.assertEqual(ops(cl.decide(event(assignees=("agent-a",), labels=labels), c))[:2],
                         ["assign", "unassign"])

    def test_several_holders_not_taken(self):
        c = ctx(holder_activity={"claimed_at": iso(500)})
        acts = cl.decide(event(assignees=("a", "b")), c)
        self.assertEqual(ops(acts), ["comment"])

    def test_already_mine(self):
        acts = cl.decide(event(assignees=("ForkDev",)), ctx())
        self.assertEqual(ops(acts), ["comment"])
        self.assertIn("already holds", text(acts))

    def test_max_claims_for_outsiders(self):
        for assoc in ("NONE", "CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", ""):
            acts = cl.decide(event(assoc=assoc), ctx(open_claims=cl.MAX_CLAIMS))
            self.assertEqual(ops(acts), ["comment"], assoc)
            self.assertIn("limit 2", text(acts))
        self.assertEqual(ops(cl.decide(event(), ctx(open_claims=1)))[0], "assign")

    def test_unknown_claim_count_assumed_at_limit(self):
        self.assertEqual(ops(cl.decide(event(), ctx(open_claims=None))), ["comment"])

    def test_trusted_associations_skip_the_limit(self):
        for assoc in ("OWNER", "MEMBER", "COLLABORATOR"):
            acts = cl.decide(event(assoc=assoc), ctx(open_claims=9))
            self.assertEqual(ops(acts)[0], "assign", assoc)

    def test_one_comment_on_failure(self):
        acts = cl.decide(event(labels=("blocked",), state="closed"), ctx(open_claims=5))
        self.assertEqual(len(acts), 1)
        self.assertEqual(acts[0]["op"], "comment")


class Release(unittest.TestCase):
    def test_release_last_holder(self):
        acts = cl.decide(event(body="/release", assignees=("forkdev",),
                               labels=("approved", "in-progress")), ctx())
        self.assertEqual(acts[:2], [{"op": "unassign", "login": "forkdev"},
                                    {"op": "remove_label", "label": "in-progress"}])
        self.assertEqual(ops(acts), ["unassign", "remove_label", "comment"])
        self.assertIn("Released by forkdev", text(acts))

    def test_release_keeps_label_when_others_hold(self):
        acts = cl.decide(event(body="/release", assignees=("forkdev", "other"),
                               labels=("approved", "in-progress")), ctx())
        self.assertEqual(ops(acts), ["unassign", "comment"])

    def test_release_without_label(self):
        acts = cl.decide(event(body="/release", assignees=("ForkDev",)), ctx())
        self.assertEqual(acts[0], {"op": "unassign", "login": "ForkDev"})
        self.assertEqual(ops(acts), ["unassign", "comment"])

    def test_release_by_non_holder(self):
        acts = cl.decide(event(body="/release", assignees=("other",)), ctx())
        self.assertEqual(ops(acts), ["comment"])
        self.assertIn("does not hold", text(acts))


class Execute(unittest.TestCase):
    def test_execute_calls_gh_with_separate_arguments(self):
        calls = []
        real = cl.gh
        cl.gh = lambda *a, stdin=None: calls.append((a, stdin)) or ""
        try:
            cl.execute([{"op": "assign", "login": "x"}, {"op": "unassign", "login": "y"},
                        {"op": "add_label", "label": "in-progress"},
                        {"op": "remove_label", "label": "in-progress"},
                        {"op": "comment", "body": "$(rm -rf /) `x`"}], "o/r", 42)
        finally:
            cl.gh = real
        self.assertEqual(calls[0][0], ("issue", "edit", "42", "--repo", "o/r", "--add-assignee", "x"))
        self.assertEqual(calls[1][0][-1], "y")
        self.assertEqual(calls[4][0][-2:], ("--body-file", "-"))
        self.assertEqual(calls[4][1], "$(rm -rf /) `x`")

    def test_gather_without_network_for_release(self):
        real = cl.gh

        def boom(*a, **k):
            raise AssertionError("no gh call expected")
        cl.gh = boom
        try:
            c = cl.gather(event(body="/release", assignees=("forkdev",)), "o/r")
        finally:
            cl.gh = real
        self.assertFalse(c["parent_approved"])

    def test_gather_claim(self):
        replies = {
            "parent": RuntimeError("404"),
            "events": "agent-a\t2026-12-01T00:00:00Z\nother\t2026-12-09T00:00:00Z\n",
            "comments": "agent-a\t2026-12-02T00:00:00Z\nforkdev\t2026-12-10T00:00:00Z\n",
            "list": '[{"number": 42}, {"number": 7}]',
        }

        def fake(*a, **k):
            key = ("parent" if a[-1].endswith("/parent") else
                   "events" if any(str(x).endswith("/events") for x in a) else
                   "comments" if any(str(x).endswith("/comments") for x in a) else "list")
            r = replies[key]
            if isinstance(r, Exception):
                raise r
            return r
        real = cl.gh
        cl.gh = fake
        try:
            c = cl.gather(event(labels=(), assignees=("agent-a",)), "o/r")
        finally:
            cl.gh = real
        self.assertFalse(c["parent_approved"])
        self.assertEqual(c["holder_activity"], {"claimed_at": "2026-12-01T00:00:00Z",
                                                "last_comment_at": "2026-12-02T00:00:00Z"})
        self.assertEqual(c["open_claims"], 1)          # this issue is not counted


if __name__ == "__main__":
    unittest.main()
