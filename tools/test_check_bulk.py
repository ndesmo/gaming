# Adapted from tools/test_check_bulk.py in the Leaning project (https://github.com/ndesmo/leaning), Apache-2.0.
"""Tests for tools/check_bulk.py.  Run: python -m unittest tools/test_check_bulk.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_bulk as c  # noqa: E402

KB = 1024
MB = 1024 * KB


class Problems(unittest.TestCase):
    def test_ordinary_pr_passes(self):
        self.assertEqual(c.problems([("A", "src/player/dodge.ts", 0, 4 * KB),
                                     ("M", "content/levels/morning.json", 30 * KB, 34 * KB),
                                     ("A", "tests/dodge.test.ts", 0, 2 * KB),
                                     ("D", "src/old.ts", 9 * KB, 0)]), [])

    def test_too_many_files(self):
        rows = [("A", f"content/x/{i}.json", 0, 100) for i in range(c.MAX_FILES + 1)]
        self.assertTrue(any("files" in p for p in c.problems(rows)))

    def test_too_many_bytes(self):
        rows = [("A", f"src/gen/{i}.ts", 0, 900 * KB) for i in range(7)]
        self.assertTrue(any("outside assets/" in p for p in c.problems(rows)))

    def test_growth_counts_not_size(self):
        self.assertEqual(c.problems([("M", "LEDGER.md", 900 * KB, 901 * KB)]), [])

    def test_big_file(self):
        self.assertTrue(c.problems([("A", "content/big.json", 0, 2 * MB)]))

    def test_never_committed(self):
        for path in ("src/run.log", "tools/a.pyc", "src/game.exe",
                     "src/tmp_debug/bad.json", "tools/__pycache__/x.py",
                     "content/temp/x.json", "assets/audio/theme.wav", "assets/audio/x.AIFF",
                     "assets/audio/x.flac", "assets/textures/hero.psd", "assets/video/intro.mov",
                     "assets/video/intro.mp4", "assets/video/intro.avi", "assets/pack.zip",
                     "assets/pack.7z", "assets/pack.rar"):
            self.assertTrue(c.problems([("A", path, 0, 10)]), path)
        self.assertEqual(c.problems([("A", "content/template.json", 0, 10)]), [])
        self.assertEqual(c.problems([("A", "content/tmpl/x.json", 0, 10)]), [])
        for path in ("assets/audio/theme.ogg", "assets/audio/x.opus", "assets/audio/x.mp3",
                     "assets/models/hero.glb", "assets/textures/a.png"):
            self.assertEqual(c.problems([("A", path, 0, 10)]), [], path)

    def test_deleting_is_always_fine(self):
        rows = [("D", f"src/out/{i}.log", 10 * KB, 0) for i in range(5000)]
        self.assertEqual(c.problems(rows), [])

    def test_exempt_build_output(self):
        for prefix in c.EXEMPT:
            rows = [("A", f"{prefix}big.bin.log", 0, 50 * MB)]
            self.assertEqual(c.problems(rows), [], prefix)


class Assets(unittest.TestCase):
    def test_asset_file_may_be_larger(self):
        self.assertEqual(c.problems([("A", "assets/music/theme.ogg", 0, 7 * MB)]), [])
        self.assertEqual(c.problems([("A", "assets/music/theme.ogg", 0, c.MAX_ASSET_FILE)]), [])
        self.assertTrue(c.problems([("A", "src/theme.ogg", 0, 7 * MB)]))

    def test_asset_file_limit(self):
        got = c.problems([("A", "assets/music/theme.ogg", 0, c.MAX_ASSET_FILE + 1)])
        self.assertEqual(len(got), 1)
        self.assertIn("per file under assets/", got[0])

    def test_asset_total_limit(self):
        ok = [("A", f"assets/music/{i}.ogg", 0, 6 * MB) for i in range(4)]       # 24 MB
        self.assertEqual(c.problems(ok), [])
        over = [("A", f"assets/music/{i}.ogg", 0, 6 * MB) for i in range(5)]     # 30 MB
        got = c.problems(over)
        self.assertEqual(len(got), 1)
        self.assertIn("under assets/", got[0])

    def test_budgets_are_separate(self):
        rows = ([("A", f"assets/music/{i}.ogg", 0, 6 * MB) for i in range(4)]
                + [("A", f"src/{i}.ts", 0, 900 * KB) for i in range(5)])         # 4.4 MB code
        self.assertEqual(c.problems(rows), [])
        rows.append(("A", "src/x.ts", 0, 900 * KB))                               # 5.3 MB code
        got = c.problems(rows)
        self.assertEqual(len(got), 1)
        self.assertIn("outside assets/", got[0])

    def test_asset_growth_counts_not_size(self):
        self.assertEqual(c.problems([("M", "assets/music/a.ogg", 7 * MB, 7 * MB + KB)]), [])


class Hook(unittest.TestCase):
    def test_is_push(self):
        for cmd in ("git push -u origin x", "git -C C:/w/studio push origin x",
                    "git add -A && git commit -m x && git push", "cd x; git push"):
            self.assertTrue(c.is_push(cmd), cmd)
        for cmd in ("git status", "git pull", "echo git pushed", "gh pr create", "", None):
            self.assertFalse(c.is_push(cmd), cmd)


if __name__ == "__main__":
    unittest.main()
