"""Tests for tools/concept.py.  Run: python -m unittest tools/test_concept.py

ComfyUI's HTTP API and process are stubbed. The end-to-end test makes one small image through the
real ComfyUI and runs only where ComfyUI and the four model files are installed (CI has none).
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import concept as cc  # noqa: E402

EXAMPLE = cc.PROMPTS / "example-child.json"


def write_prompt(tmpdir: Path, **over) -> Path:
    data = {"name": "t", "prompt": "a stout cook, plain grey background", "seeds": [1], "width": 512, "height": 512}
    data.update(over)
    p = tmpdir / "t.json"
    p.write_text(json.dumps(data), encoding="utf-8")
    return p


class Prompts(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(dir=cc.PROMPTS)
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_the_example_is_valid(self):
        self.assertEqual(cc.load_prompt(EXAMPLE)["name"], "example-child")

    def test_prompt_files_outside_the_prompts_folder_are_refused(self):
        with tempfile.TemporaryDirectory() as d, self.assertRaises(ValueError):
            cc.load_prompt(write_prompt(Path(d)))

    def test_other_works_artists_and_studios_are_refused(self):
        for bad in ("a hero in the style of Studio Ghibli", "Link in a green tunic", "Hyrule castle",
                    "trending on ArtStation", "a fairy like Tinker Bell", "Pokémon trainer"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                cc.load_prompt(write_prompt(self.dir, prompt=bad))

    def test_link_in_lower_case_is_an_ordinary_word(self):
        self.assertEqual(cc.prompt_problems("a chain link fence"), [])

    def test_sizes_seeds_and_names_are_checked(self):
        for over in ({"width": 500}, {"height": 2048}, {"seeds": []}, {"seeds": list(range(9))},
                     {"seeds": [-1]}, {"name": "Bad Name"}, {"prompt": ""}):
            with self.subTest(over=over), self.assertRaises(ValueError):
                cc.load_prompt(write_prompt(self.dir, **over))


class Workflow(unittest.TestCase):
    def test_fills_prompt_seed_size_and_prefix(self):
        p = cc.load_prompt(EXAMPLE)
        wf = cc.workflow(p, 7)
        self.assertEqual(wf["4"]["inputs"]["text"], p["prompt"])
        self.assertEqual(wf["7"]["inputs"]["seed"], 7)
        self.assertEqual((wf["6"]["inputs"]["width"], wf["6"]["inputs"]["height"]), (768, 1024))
        self.assertEqual(wf["9"]["inputs"]["filename_prefix"], "example-child-7")
        self.assertEqual(wf["7"]["inputs"]["steps"], 4)

    def test_only_the_allowed_model_files_load(self):
        bad = json.loads(cc.WORKFLOW.read_text(encoding="utf-8"))
        bad["1"]["inputs"]["gguf_name"] = "flux1-dev-Q4_K_S.gguf"
        with self.assertRaises(ValueError):
            cc.workflow(cc.load_prompt(EXAMPLE), 1, template=bad)


class Server(unittest.TestCase):
    def test_localhost_only_gguf_only_no_front_end(self):
        cmd = cc.server_command(Path("/b"), Path("/a"), 8190, Path("/o"), Path("/f"))
        self.assertIn("127.0.0.1", cmd[cmd.index("--listen") + 1])
        self.assertIn("--disable-all-custom-nodes", cmd)
        self.assertEqual(cmd[cmd.index("--whitelist-custom-nodes") + 1], "gguf")
        self.assertEqual(cmd[cmd.index("--front-end-root") + 1], str(Path("/f")))
        self.assertIn("--disable-auto-launch", cmd)

    def test_missing_lists_what_is_not_installed(self):
        with tempfile.TemporaryDirectory() as d:
            gone = cc.missing({"COMFYUI_DIR": d, "COMFYUI_APP": d})
        self.assertTrue(any("main.py" in g for g in gone))
        self.assertIn("models/unet/flux1-schnell-Q4_K_S.gguf", gone)
        self.assertEqual(len([g for g in gone if g.startswith("models/")]), 4)

    def test_generate_refuses_without_the_models(self):
        with tempfile.TemporaryDirectory() as d, self.assertRaises(RuntimeError) as e:
            cc.generate(EXAMPLE, Path(d) / "out", env={"COMFYUI_DIR": d, "COMFYUI_APP": d})
        self.assertIn("owner action", str(e.exception))


class Lock(unittest.TestCase):
    def test_one_generation_at_a_time(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / ".lock"
            with cc.Lock(path):
                with self.assertRaises(RuntimeError):
                    with cc.Lock(path):
                        pass
            self.assertFalse(path.exists())
            with cc.Lock(path):     # free again
                pass


class Api(unittest.TestCase):
    def test_run_one_waits_and_returns_the_saved_images(self):
        class Fake:
            polls = 0

            def post(self, path, body):
                self.body = body
                return {"prompt_id": "p1"}

            def get(self, path):
                Fake.polls += 1
                if Fake.polls < 3:
                    return {}
                return {"p1": {"status": {"completed": True, "status_str": "success"},
                               "outputs": {"9": {"images": [{"filename": "t-1_00001_.png"}]}}}}

        f = Fake()
        self.assertEqual(cc.run_one(f, {"x": 1}, sleep=lambda s: None), ["t-1_00001_.png"])
        self.assertEqual(f.body["prompt"], {"x": 1})

    def test_run_one_reports_a_failed_generation(self):
        class Fake:
            def post(self, path, body):
                return {"prompt_id": "p1"}

            def get(self, path):
                return {"p1": {"status": {"status_str": "error", "messages": ["oom"]}}}

        with self.assertRaises(RuntimeError):
            cc.run_one(Fake(), {}, sleep=lambda s: None)


@unittest.skipIf(cc.missing(), "ComfyUI or the FLUX.1 [schnell] files are not installed here")
class EndToEnd(unittest.TestCase):
    def test_one_small_image(self):
        with tempfile.TemporaryDirectory(dir=cc.PROMPTS) as pd, tempfile.TemporaryDirectory() as out:
            p = write_prompt(Path(pd), name="e2e-test")
            m = cc.generate(p, Path(out))
            self.assertEqual(len(m["images"]), 1)
            img = Path(out) / m["images"][0]
            self.assertGreater(img.stat().st_size, 10_000)
            self.assertTrue((Path(out) / "manifest.json").is_file())


if __name__ == "__main__":
    unittest.main()
