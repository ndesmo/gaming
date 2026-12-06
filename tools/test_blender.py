"""Tests for tools/blender.py.  Run: python -m unittest tools/test_blender.py

The wrapper's rules are tested with stubs; the end-to-end test runs the example script through a
real Blender and is skipped where none is installed (CI has none).
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blender as bl  # noqa: E402

NONE = lambda name: None  # noqa: E731  (no `blender` on PATH)


class FindBlender(unittest.TestCase):
    def test_the_environment_variable_wins(self):
        self.assertEqual(bl.find_blender({"BLENDER": "/x/blender"}, which=lambda n: "/path/blender"), "/x/blender")

    def test_then_the_path(self):
        self.assertEqual(bl.find_blender({}, which=lambda n: "/path/blender", globber=lambda p: ["/opt/x"]), "/path/blender")

    def test_then_the_newest_install(self):
        installs = ["C:/Program Files/Blender Foundation/Blender 4.2/blender.exe",
                    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe",
                    "C:/Program Files/Blender Foundation/Blender 4.10/blender.exe"]
        glob = lambda p: installs if "Blender Foundation" in p else []  # noqa: E731
        self.assertEqual(bl.find_blender({}, which=NONE, globber=glob), installs[1])

    def test_none_when_nothing_is_installed(self):
        self.assertIsNone(bl.find_blender({}, which=NONE, globber=lambda p: []))


class Scripts(unittest.TestCase):
    def test_a_script_in_tools_blender_is_accepted(self):
        p = bl.script_path(str(bl.SCRIPTS / "example_figure.py"))
        self.assertEqual(p.name, "example_figure.py")

    def test_scripts_elsewhere_are_refused(self):
        for bad in ("tools/staffing.py", "tools/blender/../staffing.py", str(Path(tempfile.gettempdir()) / "x.py"),
                    "tools/blender/README.md"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                bl.script_path(str(bl.ROOT / bad) if not Path(bad).is_absolute() else bad)

    def test_a_missing_script_is_refused(self):
        with self.assertRaises(ValueError):
            bl.script_path(str(bl.SCRIPTS / "no_such_script.py"))


class Command(unittest.TestCase):
    def test_always_windowless_without_user_addons_and_failing_on_errors(self):
        cmd = bl.command("blender", Path("/s.py"), ["a", "b"])
        self.assertEqual(cmd[:5], ["blender", "--background", "--factory-startup", "--python-exit-code", "1"])
        self.assertEqual(cmd[5:], ["--python", str(Path("/s.py")), "--", "a", "b"])

    def test_main_runs_the_script_and_returns_blenders_exit_code(self):
        calls = []

        class Done:
            returncode = 3

        def run(cmd, cwd):
            calls.append((cmd, cwd))
            return Done()

        code = bl.main([str(bl.SCRIPTS / "example_figure.py"), "out"], run=run, env={"BLENDER": "stub-blender"})
        self.assertEqual(code, 3)
        cmd, cwd = calls[0]
        self.assertEqual(cmd[0], "stub-blender")
        self.assertIn("--factory-startup", cmd)
        self.assertEqual(cmd[-2:], ["--", "out"])
        self.assertEqual(cwd, bl.ROOT)

    def test_main_fails_clearly_without_blender(self):
        old_which, old_globs = bl.shutil.which, bl.INSTALL_GLOBS
        bl.shutil.which, bl.INSTALL_GLOBS = NONE, []
        try:
            self.assertEqual(bl.main([str(bl.SCRIPTS / "example_figure.py")], env={}), 1)
        finally:
            bl.shutil.which, bl.INSTALL_GLOBS = old_which, old_globs

    def test_main_refuses_a_script_outside_tools_blender(self):
        self.assertEqual(bl.main([str(bl.ROOT / "tools" / "staffing.py")], run=None, env={"BLENDER": "x"}), 2)


@unittest.skipUnless(bl.find_blender(), "no Blender installed here")
class EndToEnd(unittest.TestCase):
    def test_the_example_figure_exports_a_coloured_glb_and_evidence(self):
        with tempfile.TemporaryDirectory() as out:
            r = subprocess.run([sys.executable, str(bl.ROOT / "tools" / "blender.py"),
                                str(bl.SCRIPTS / "example_figure.py"), out],
                               capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
            self.assertEqual(r.returncode, 0, r.stdout[-2000:] + r.stderr[-2000:])
            line = next(l for l in r.stdout.splitlines() if l.startswith("STUDIO-REPORT "))
            rep = json.loads(line.split(" ", 1)[1])
            self.assertLess(rep["triangles"], 3000)
            glb = Path(out) / "example-figure.glb"
            data = glb.read_bytes()
            n = int.from_bytes(data[12:16], "little")
            gltf = json.loads(data[20:20 + n])
            self.assertIn("COLOR_0", gltf["meshes"][0]["primitives"][0]["attributes"])
            for sheet in ("example-figure-turntable.png", "example-figure-silhouette.png"):
                self.assertTrue((Path(out) / sheet).stat().st_size > 1000, sheet)


if __name__ == "__main__":
    unittest.main()
