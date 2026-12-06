"""Tests for tools/check_assets.py.  Run: python -m unittest tools/test_check_assets.py"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_assets as ca  # noqa: E402


def entry(**over):
    e = {"id": "hero-model", "path": "assets/models/hero.glb", "kind": "model",
         "title": "Hero", "source": "original", "author": "Claude (AI model)",
         "license": "project-original", "redistribution": "confirmed", "placeholder": True,
         "added": "2026-12-04", "used_by": ["src/player/hero.ts"]}
    e.update(over)
    return e


def reg(*entries):
    return {"version": 1, "assets": list(entries)}


FILES = ["assets/models/hero.glb", "assets/registry.json", "assets/README.md"]


class Validate(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(ca.validate(reg(entry()), FILES), [])
        self.assertEqual(ca.validate(reg(), ["assets/registry.json", "assets/README.md",
                                             "assets/audio/README.md"]), [])

    def test_committed_registry_file(self):
        # The real registry must validate against the files actually under assets/.
        root = Path(__file__).resolve().parent.parent
        data = json.loads((root / "assets" / "registry.json").read_text(encoding="utf-8"))
        self.assertEqual(data["version"], 1)
        self.assertEqual(ca.validate(data, ca.asset_files(root)), [])

    def test_top_level(self):
        self.assertTrue(ca.validate([], []))
        self.assertTrue(ca.validate(None, []))
        self.assertTrue(ca.validate({"version": 2, "assets": []}, []))
        self.assertTrue(ca.validate({"version": 1}, []))
        self.assertTrue(ca.validate({"version": 1, "assets": {}}, []))
        self.assertTrue(ca.validate({"version": 1, "assets": [], "extra": 1}, []))
        self.assertTrue(ca.validate(reg("not an object"), []))

    def test_missing_and_unknown_fields(self):
        for key in ca.REQUIRED:
            e = entry()
            del e[key]
            self.assertTrue(any(f"missing {key}" in p for p in ca.validate(reg(e), FILES)), key)
        got = ca.validate(reg(entry(licence="MIT")), FILES)
        self.assertTrue(any("unknown field" in p for p in got))

    def test_id(self):
        for bad in ("Hero", "hero_model", "-hero", "hero-", "hero--model", "", 3):
            self.assertTrue(ca.validate(reg(entry(id=bad)), FILES), bad)
        self.assertEqual(ca.validate(reg(entry(id="hero2-model-v3")), FILES), [])

    def test_path(self):
        for bad in ("models/hero.glb", "/assets/models/hero.glb", "assets\\models\\hero.glb",
                    "assets/../src/x.ts", "assets/", "assets//x.glb", None):
            self.assertTrue(ca.validate(reg(entry(path=bad)), FILES), bad)
        self.assertTrue(ca.validate(reg(entry(path="assets/registry.json")), FILES))

    def test_kind(self):
        for kind in ca.KINDS:
            self.assertEqual(ca.validate(reg(entry(kind=kind)), FILES), [], kind)
        self.assertTrue(ca.validate(reg(entry(kind="video")), FILES))

    def test_source(self):
        self.assertEqual(ca.validate(reg(entry(source="https://opengameart.org/x")), FILES), [])
        for bad in ("http://example.com/x", "somewhere", "", "https://"):
            self.assertTrue(ca.validate(reg(entry(source=bad)), FILES), bad)

    def test_title_and_author(self):
        self.assertTrue(ca.validate(reg(entry(title="")), FILES))
        self.assertTrue(ca.validate(reg(entry(author="  ")), FILES))
        self.assertTrue(ca.validate(reg(entry(author=None)), FILES))

    def test_license_allowlist(self):
        for lic in ca.LICENSES:
            self.assertEqual(ca.validate(reg(entry(license=lic)), FILES), [], lic)
        for bad in ("CC-BY-NC-4.0", "GPL-3.0", "proprietary", "unknown", "cc0-1.0", None):
            self.assertTrue(ca.validate(reg(entry(license=bad)), FILES), bad)

    def test_redistribution_must_be_confirmed(self):
        for bad in ("unconfirmed", "pending", "yes", True, None):
            got = ca.validate(reg(entry(redistribution=bad)), FILES)
            self.assertEqual(len(got), 1, bad)
            self.assertIn("redistribution", got[0])

    def test_placeholder_bool(self):
        self.assertEqual(ca.validate(reg(entry(placeholder=False)), FILES), [])
        self.assertTrue(ca.validate(reg(entry(placeholder="yes")), FILES))

    def test_added_date(self):
        for bad in ("2026-13-01", "2026-02-30", "04/12/2026", "2026-12-4", 20261204):
            self.assertTrue(ca.validate(reg(entry(added=bad)), FILES), bad)

    def test_used_by(self):
        self.assertEqual(ca.validate(reg(entry(used_by=[])), FILES), [])
        self.assertTrue(ca.validate(reg(entry(used_by="src/a.ts")), FILES))
        self.assertTrue(ca.validate(reg(entry(used_by=[1])), FILES))

    def test_optional_fields(self):
        self.assertEqual(ca.validate(reg(entry(notes="ok", generator="procedural")), FILES), [])
        self.assertEqual(ca.validate(reg(entry(generator="blender-script")), FILES), [])
        self.assertTrue(ca.validate(reg(entry(notes=3)), FILES))
        self.assertTrue(ca.validate(reg(entry(generator="")), FILES))

    def test_suno_needs_terms_checked(self):
        music = dict(kind="music", path="assets/music/theme.ogg", id="theme")
        files = ["assets/music/theme.ogg"]
        got = ca.validate(reg(entry(generator="suno", **music)), files)
        self.assertEqual(len(got), 1)
        self.assertIn("terms_checked", got[0])
        self.assertEqual(ca.validate(reg(entry(generator="suno", terms_checked="2026-12-04",
                                               **music)), files), [])
        self.assertTrue(ca.validate(reg(entry(generator="suno", terms_checked="soon", **music)),
                                    files))

    def test_every_file_registered(self):
        got = ca.validate(reg(entry()), FILES + ["assets/audio/step.ogg"])
        self.assertEqual(len(got), 1)
        self.assertIn("assets/audio/step.ogg", got[0])
        self.assertIn("not in", got[0])
        # READMEs at any depth and the registry itself are not assets.
        self.assertEqual(ca.validate(reg(entry()), FILES + ["assets/models/README.md",
                                                            "assets/a/b/README.md"]), [])
        # A readme with another name is an asset like any other.
        self.assertTrue(ca.validate(reg(entry()), FILES + ["assets/models/readme.txt"]))

    def test_every_registered_path_exists(self):
        got = ca.validate(reg(entry()), ["assets/registry.json"])
        self.assertEqual(len(got), 1)
        self.assertIn("does not exist", got[0])

    def test_unique_ids_and_paths(self):
        a = entry()
        b = entry(path="assets/models/other.glb")
        got = ca.validate(reg(a, b), FILES + ["assets/models/other.glb"])
        self.assertTrue(any("duplicate id" in p for p in got))
        c = entry(id="other")
        got = ca.validate(reg(a, c), FILES)
        self.assertTrue(any("duplicate path" in p for p in got))

    def test_is_exempt(self):
        self.assertTrue(ca.is_exempt("assets/registry.json"))
        self.assertTrue(ca.is_exempt("assets/README.md"))
        self.assertTrue(ca.is_exempt("assets/x/y/README.md"))
        self.assertFalse(ca.is_exempt("assets/x/registry.json"))
        self.assertFalse(ca.is_exempt("README.md"))


class Disk(unittest.TestCase):
    def test_load_and_walk(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            self.assertIsNone(ca.load(root)[0])
            (root / "assets" / "models").mkdir(parents=True)
            (root / "assets" / "registry.json").write_text("{not json", encoding="utf-8")
            reg_, why = ca.load(root)
            self.assertIsNone(reg_)
            self.assertIn("cannot read", why[0])
            (root / "assets" / "registry.json").write_text(json.dumps(reg(entry())),
                                                           encoding="utf-8")
            (root / "assets" / "models" / "hero.glb").write_bytes(b"glTF")
            reg_, why = ca.load(root)
            self.assertEqual(why, [])
            files = ca.asset_files(root)
            self.assertIn("assets/models/hero.glb", files)
            self.assertEqual(ca.validate(reg_, files), [])


if __name__ == "__main__":
    unittest.main()
