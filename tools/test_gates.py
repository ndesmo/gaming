"""Tests for tools/gates.py.  Run: python -m unittest tools/test_gates.py"""
import copy
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gates as g  # noqa: E402


def gate(**over):
    x = {"id": "G1", "title": "First slice", "milestone": "M1 First slice", "status": "open",
         "criteria": [{"id": "G1.1", "text": "Reaches the ending.", "evidence": "verified"},
                      {"id": "G1.2", "text": "Owner signs off.", "evidence": "human"}],
         "passed_on": None, "evidence_links": []}
    x.update(over)
    return x


PASSED = dict(status="passed", passed_on="2026-12-20",
              evidence_links=["https://github.com/o/r/actions/runs/1"])


def data(*gates):
    return {"version": 1, "gates": list(gates)}


class Validate(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(g.validate(data(gate())), [])
        self.assertEqual(g.validate(data(gate(**PASSED))), [])
        self.assertEqual(g.validate(data(gate(status="reopened"))), [])

    def test_repository_file_is_valid(self):
        loaded, why = g.load(g.GATES_FILE)
        self.assertEqual(why, [])
        self.assertEqual(g.validate(loaded), [])
        ids = [x["id"] for x in loaded["gates"]]
        self.assertEqual(ids, ["G0", "G1"])
        self.assertTrue(all(x["status"] == "open" for x in loaded["gates"]))
        g1 = loaded["gates"][1]
        kinds = {c["evidence"] for c in g1["criteria"]}
        self.assertEqual(kinds, {"verified", "agent-judgment", "human"})
        self.assertTrue(any("300" in c["text"] for c in g1["criteria"]))

    def test_top_level(self):
        self.assertTrue(g.validate(None))
        self.assertTrue(g.validate([]))
        self.assertTrue(g.validate({"version": 2, "gates": []}))
        self.assertTrue(g.validate({"version": 1}))
        self.assertTrue(g.validate(data("x")))

    def test_gate_fields(self):
        for over in (dict(id="1"), dict(id="g1"), dict(id="G1a"), dict(title=""),
                     dict(milestone=None), dict(status="done"), dict(criteria=[]),
                     dict(criteria="x"), dict(passed_on="soon"), dict(evidence_links="x"),
                     dict(evidence_links=[""])):
            self.assertTrue(g.validate(data(gate(**over))), over)

    def test_criteria(self):
        bad = [
            [{"id": "G1.1", "text": "x", "evidence": "vibes"}],
            [{"id": "G2.1", "text": "x", "evidence": "human"}],
            [{"id": "G1.1", "text": "", "evidence": "human"}],
            [{"text": "x", "evidence": "human"}],
            [{"id": "G1.1", "text": "x", "evidence": "human"},
             {"id": "G1.1", "text": "y", "evidence": "human"}],
            ["x"],
        ]
        for criteria in bad:
            self.assertTrue(g.validate(data(gate(criteria=criteria))), criteria)
        for kind in g.EVIDENCE:
            c = [{"id": "G1.1", "text": "x", "evidence": kind}]
            self.assertEqual(g.validate(data(gate(criteria=c))), [], kind)

    def test_passed_needs_date_and_evidence(self):
        no_date = dict(PASSED, passed_on=None)
        no_links = dict(PASSED, evidence_links=[])
        self.assertTrue(any("passed_on" in p for p in g.validate(data(gate(**no_date)))))
        self.assertTrue(any("evidence link" in p for p in g.validate(data(gate(**no_links)))))

    def test_duplicate_gate_ids(self):
        self.assertTrue(any("duplicate" in p for p in g.validate(data(gate(), gate()))))


class Required(unittest.TestCase):
    def test_parse(self):
        body = ("Build level 2.\n\nRequires gate: G1\nrequires GATE: g0\n"
                "- **Requires gate:** G3, G4\nRequires gate: G1 (the first slice)\n")
        self.assertEqual(g.required_gates(body), ["G1", "G0", "G3", "G4"])

    def test_none(self):
        self.assertEqual(g.required_gates(""), [])
        self.assertEqual(g.required_gates(None), [])
        self.assertEqual(g.required_gates("This requires gate G1 to pass, someday."), [])
        self.assertEqual(g.required_gates("Mentions Requires gate: G1 mid-line"), [])

    def test_malformed_kept_as_unknown(self):
        self.assertEqual(g.required_gates("Requires gate: first slice"), ["FIRST SLICE"])
        self.assertEqual(g.required_gates("Requires gate:"), ["(none named)"])
        self.assertEqual(g.required_gates("Requires gate: G1.2"), ["G1.2"])

    def test_crlf(self):
        self.assertEqual(g.required_gates("x\r\nRequires gate: G1\r\n"), ["G1"])


class Unlocked(unittest.TestCase):
    def test_passed_unlocks(self):
        d = data(gate(**PASSED), gate(id="G2", criteria=[{"id": "G2.1", "text": "x",
                                                            "evidence": "human"}]))
        self.assertEqual(g.blocked_by(d, ["G1"]), [])
        self.assertEqual(g.blocked_by(d, []), [])
        self.assertEqual(len(g.blocked_by(d, ["G1", "G2"])), 1)

    def test_open_and_reopened_lock(self):
        for status in ("open", "reopened"):
            why = g.blocked_by(data(gate(status=status)), ["G1"])
            self.assertEqual(len(why), 1)
            self.assertIn(status, why[0])

    def test_unknown_gate_never_unlocked(self):
        why = g.blocked_by(data(gate(**PASSED)), ["G9"])
        self.assertIn("unknown", why[0])
        self.assertTrue(g.blocked_by(data(gate(**PASSED)), ["FIRST SLICE"]))
        self.assertTrue(g.blocked_by(None, ["G1"]))

    def test_passed_without_evidence_does_not_unlock(self):
        self.assertTrue(g.blocked_by(data(gate(**dict(PASSED, evidence_links=[]))), ["G1"]))
        self.assertTrue(g.blocked_by(data(gate(**dict(PASSED, passed_on=None))), ["G1"]))


class Cli(unittest.TestCase):
    def run_cli(self, gates_data, *argv, body=None):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "gates.json"
            f.write_text(json.dumps(gates_data), encoding="utf-8")
            args = ["--file", str(f), *argv]
            if body is not None:
                b = Path(d) / "body.md"
                b.write_text(body, encoding="utf-8")
                args += ["--body-file", str(b)]
            out = io.StringIO()
            with redirect_stdout(out):
                code = g.main(args)
            return code, out.getvalue()

    def test_check(self):
        self.assertEqual(self.run_cli(data(gate()), "check")[0], 0)
        self.assertEqual(self.run_cli(data(gate(status="??")), "check")[0], 1)

    def test_status(self):
        code, out = self.run_cli(data(gate(**PASSED)), "status")
        self.assertEqual(code, 0)
        self.assertIn("G1", out)
        self.assertIn("passed", out)

    def test_unlocked(self):
        passed = data(copy.deepcopy(gate(**PASSED)))
        self.assertEqual(self.run_cli(passed, "unlocked", body="Requires gate: G1")[0], 0)
        self.assertEqual(self.run_cli(data(gate()), "unlocked", body="Requires gate: G1")[0], 1)
        code, out = self.run_cli(passed, "unlocked", body="Requires gate: G1\nRequires gate: G7")
        self.assertEqual(code, 1)
        self.assertIn("G7", out)
        self.assertEqual(self.run_cli(data(gate()), "unlocked", body="No requirements.")[0], 0)

    def test_missing_body_file_is_locked(self):
        out = io.StringIO()
        with redirect_stdout(out):
            code = g.main(["unlocked", "--body-file", str(Path(tempfile.gettempdir()) / "nope-x.md")])
        self.assertEqual(code, 1)


if __name__ == "__main__":
    unittest.main()
