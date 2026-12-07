"""Concept images for the studio's own reference, made locally with FLUX.1 [schnell] (`/concept`).

    python tools/concept.py tools/concept/prompts/<name>.json [out_dir]
    python tools/concept.py --check            # are ComfyUI and the four model files here?

It starts the installed ComfyUI's own `main.py` from ComfyUI's Python environment, windowless,
on 127.0.0.1 and a free port, with only the `gguf` loader add-on and no web front end. It sends
the committed workflow (`tools/concept/flux-schnell.workflow.json`) once per seed, waits for the
images, writes a manifest and stops the server. Output goes to `.captures/concept/<name>/`, which
is git-ignored: concept images are never committed, attached to GitHub or shipped.

Only the four allowed model files run. Prompt files are refused when they name another work,
artist or studio (`design/PRIOR_ART.md`). One generation runs at a time. No network request
leaves localhost; nothing is downloaded. Paths: COMFYUI_DIR (ComfyUI's data folder, default
~/Documents/ComfyUI2) and COMFYUI_APP (the desktop install's resources/ComfyUI). Standard
library only.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONCEPT = ROOT / "tools" / "concept"
PROMPTS = CONCEPT / "prompts"
WORKFLOW = CONCEPT / "flux-schnell.workflow.json"
CAPTURES = ROOT / ".captures" / "concept"

# The only model files that run, by folder under ComfyUI's models/ (all Apache 2.0). Another is
# added only by the owner, by name and with its licence (#13). FLUX.1 [dev] is never allowed.
MODELS = {
    "unet": ["flux1-schnell-Q4_K_S.gguf"],
    "clip": ["t5xxl_fp8_e4m3fn.safetensors", "clip_l.safetensors"],
    "vae": ["ae.safetensors"],
}
ALLOWED_FILES = {f for files in MODELS.values() for f in files}

# Prompts never name another work, its people or places, an artist or a studio. The critic also
# reads every prompt file; this list catches the obvious ones.
DENY = [
    r"\bstyle of\b", r"\bin the style\b", r"\bartstation\b", r"\btrending on\b", r"\bby the artist\b",
    r"\bzelda\b", r"\bhyrule\b", r"\bocarina\b", r"\bmajora\b", r"\bwind waker\b", r"\bkokiri\b",
    r"\bdeku\b", r"\bnintendo\b", r"\bghibli\b", r"\bmiyazaki\b", r"\bpixar\b", r"\bdisney\b",
    r"\bdreamworks\b", r"\bpok[eé]mon\b", r"\bmario\b", r"\bfinal fantasy\b", r"\bdark souls\b",
    r"\belden ring\b", r"\bfromsoft", r"\bhollow knight\b", r"\bgenshin\b", r"\bfortnite\b",
    r"\bwarcraft\b", r"\bblizzard\b", r"\boverwatch\b", r"\bpeter pan\b", r"\btinker ?bell\b",
    r"\bcaptain hook\b", r"\blost boys\b", r"\bwesteros\b", r"\bice and fire\b", r"\bgame of thrones\b",
    r"\bfeist\b", r"\bbarrie\b", r"\brutkowski\b", r"\bmoebius\b", r"\bunreal engine\b",
]
LINK = re.compile(r"\bLink\b")   # the character; "link" in lower case is an ordinary word

MIN_FREE_BYTES = 2 * 2**30
SIZES = range(512, 1345, 64)
MAX_SEEDS = 8
NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,60}$")


def comfy_dir(env=None) -> Path:
    env = os.environ if env is None else env
    return Path(env.get("COMFYUI_DIR") or Path.home() / "Documents" / "ComfyUI2")


def comfy_app(env=None) -> Path:
    env = os.environ if env is None else env
    if env.get("COMFYUI_APP"):
        return Path(env["COMFYUI_APP"])
    local = env.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    return Path(local) / "Programs" / "ComfyUI" / "resources" / "ComfyUI"


def comfy_python(base: Path) -> Path:
    win = base / ".venv" / "Scripts" / "python.exe"
    return win if win.exists() or os.name == "nt" else base / ".venv" / "bin" / "python"


def missing(env=None) -> list[str]:
    """What is not installed: ComfyUI's app, its Python, and the allowed model files."""
    base, app = comfy_dir(env), comfy_app(env)
    out = []
    if not (app / "main.py").is_file():
        out.append(f"ComfyUI app (main.py) under COMFYUI_APP={app}")
    if not comfy_python(base).is_file():
        out.append(f"ComfyUI's Python under COMFYUI_DIR={base}/.venv")
    for folder, files in MODELS.items():
        for f in files:
            if not (base / "models" / folder / f).is_file():
                out.append(f"models/{folder}/{f}")
    return out


def prompt_problems(text: str) -> list[str]:
    """Deny-list hits in a prompt."""
    hits = [m.group(0) for p in DENY for m in [re.search(p, text, re.I)] if m]
    if LINK.search(text):
        hits.append("Link")
    return hits


def load_prompt(path: Path) -> dict:
    """A prompt file, validated: it must live in tools/concept/prompts/ and pass every rule."""
    path = Path(path).resolve()
    if PROMPTS.resolve() not in path.parents or path.suffix != ".json":
        raise ValueError(f"prompt files live in tools/concept/prompts/*.json, not {path.name}")
    data = json.loads(path.read_text(encoding="utf-8"))
    for key in ("name", "prompt", "seeds", "width", "height"):
        if key not in data:
            raise ValueError(f"{path.name}: missing {key!r}")
    if not NAME.match(str(data["name"])):
        raise ValueError(f"{path.name}: name must be lower-case letters, digits and hyphens")
    if not isinstance(data["prompt"], str) or not data["prompt"].strip():
        raise ValueError(f"{path.name}: prompt must be text")
    seeds = data["seeds"]
    if not (isinstance(seeds, list) and 1 <= len(seeds) <= MAX_SEEDS
            and all(isinstance(s, int) and s >= 0 for s in seeds)):
        raise ValueError(f"{path.name}: seeds must be 1 to {MAX_SEEDS} non-negative integers")
    for k in ("width", "height"):
        if data[k] not in SIZES:
            raise ValueError(f"{path.name}: {k} must be a multiple of 64 from 512 to 1344")
    hits = prompt_problems(data["prompt"])
    if hits:
        raise ValueError(f"{path.name}: the prompt names another work, artist or studio: {', '.join(hits)}")
    return data


def workflow(prompt: dict, seed: int, template: dict | None = None) -> dict:
    """The committed workflow with this prompt, seed and size filled in; refuses other models."""
    wf = json.loads(json.dumps(template if template is not None else json.loads(WORKFLOW.read_text(encoding="utf-8"))))
    fill = {"$PROMPT": prompt["prompt"], "$SEED": seed, "$WIDTH": prompt["width"],
            "$HEIGHT": prompt["height"], "$PREFIX": f"{prompt['name']}-{seed}"}
    for node in wf.values():
        for k, v in node["inputs"].items():
            if isinstance(v, str) and v in fill:
                node["inputs"][k] = fill[v]
            elif k in ("gguf_name", "unet_name", "ckpt_name", "clip_name", "clip_name1", "clip_name2",
                       "vae_name", "lora_name") and v not in ALLOWED_FILES:
                raise ValueError(f"model file not allowed: {v}")
    return wf


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def server_command(base: Path, app: Path, port: int, out: Path, frontend: Path) -> list[str]:
    return [str(comfy_python(base)), str(app / "main.py"), "--base-directory", str(base),
            "--listen", "127.0.0.1", "--port", str(port), "--disable-auto-launch",
            "--disable-all-custom-nodes", "--whitelist-custom-nodes", "gguf",
            "--front-end-root", str(frontend), "--output-directory", str(out)]


class Lock:
    """One generation at a time on this machine: a lock file holding the owner's pid."""

    def __init__(self, path: Path, stale_s: float = 3600):
        self.path, self.stale_s = path, stale_s

    def __enter__(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if self.path.exists() and time.time() - self.path.stat().st_mtime < self.stale_s:
            raise RuntimeError(f"another concept generation is running (lock {self.path.name}); try later")
        self.path.write_text(str(os.getpid()), encoding="utf-8")
        return self

    def __exit__(self, *exc):
        self.path.unlink(missing_ok=True)


class Server:
    """ComfyUI's HTTP API on localhost."""

    def __init__(self, port: int):
        self.url = f"http://127.0.0.1:{port}"

    def get(self, path: str):
        with urllib.request.urlopen(self.url + path, timeout=10) as r:
            return json.loads(r.read())

    def post(self, path: str, body: dict):
        req = urllib.request.Request(self.url + path, data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            raise RuntimeError("ComfyUI refused the workflow: " + e.read().decode("utf-8", "replace")[:1500]) from e


def wait_ready(server, alive, timeout=240, sleep=time.sleep):
    t0 = time.time()
    while True:
        try:
            server.get("/system_stats")
            return
        except (OSError, ValueError):
            if not alive() or time.time() - t0 > timeout:
                raise RuntimeError("ComfyUI did not start; see comfyui.log in the output folder")
            sleep(2)


def run_one(server, wf: dict, timeout=900, sleep=time.sleep) -> list[str]:
    """Queue one workflow, wait for it, return the image file names it saved."""
    pid = server.post("/prompt", {"prompt": wf, "client_id": str(uuid.uuid4())})["prompt_id"]
    t0 = time.time()
    while True:
        h = server.get(f"/history/{pid}")
        if pid in h:
            st = h[pid].get("status", {})
            if st.get("status_str") == "error":
                raise RuntimeError("generation failed: " + json.dumps(st)[:1500])
            if st.get("completed"):
                return [img["filename"] for node in h[pid].get("outputs", {}).values()
                        for img in node.get("images", [])]
        if time.time() - t0 > timeout:
            raise RuntimeError("generation timed out")
        sleep(1)


def stop(proc, run=subprocess.run) -> None:
    """Stop the server and its children. On Windows a venv's python.exe is a launcher that starts
    the real interpreter as a child, which outlives a plain terminate(): end the whole tree."""
    if os.name == "nt":
        run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True)
        time.sleep(1.5)   # a killed child lets go of its files (the log) a moment later
    else:
        proc.terminate()
    try:
        proc.wait(30)
    except Exception:
        proc.kill()


def generate(prompt_file: Path, out: Path | None = None, env=None, popen=subprocess.Popen,
             server_cls=Server, disk_free=None) -> dict:
    prompt = load_prompt(prompt_file)
    gone = missing(env)
    if gone:
        raise RuntimeError("not installed here: " + "; ".join(gone) + ". Agents never download models: "
                           "this is an owner action (staffing/2026-12-05-change-concept-sdxl.md).")
    base, app = comfy_dir(env), comfy_app(env)
    free = (disk_free or (lambda p: shutil.disk_usage(p).free))(base)
    if free < MIN_FREE_BYTES:
        raise RuntimeError(f"under 2 GB free on the model drive ({free / 2**30:.1f} GB); not starting")
    out = Path(out) if out else CAPTURES / prompt["name"]
    out.mkdir(parents=True, exist_ok=True)
    frontend = CAPTURES / ".empty-frontend"
    frontend.mkdir(parents=True, exist_ok=True)
    with Lock(CAPTURES / ".lock"):
        port = free_port()
        log = open(out / "comfyui.log", "w", encoding="utf-8")
        srv = popen(server_command(base, app, port, out, frontend), cwd=str(app), stdout=log,
                    stderr=subprocess.STDOUT)
        try:
            server = server_cls(port)
            t0 = time.time()
            wait_ready(server, alive=lambda: srv.poll() is None)
            started = time.time() - t0
            images, times = [], []
            for seed in prompt["seeds"]:
                t1 = time.time()
                images += run_one(server, workflow(prompt, seed))
                times.append(round(time.time() - t1, 1))
        finally:
            stop(srv)
            log.close()
    manifest = {
        "prompt_file": Path(prompt_file).resolve().relative_to(ROOT).as_posix(),
        "prompt": prompt["prompt"], "seeds": prompt["seeds"],
        "size": [prompt["width"], prompt["height"]],
        "model": "FLUX.1 [schnell] (Apache 2.0), " + ", ".join(sorted(ALLOWED_FILES)),
        "steps": 4, "images": images, "server_start_s": round(started, 1), "image_s": times,
        "out": out.resolve().relative_to(ROOT).as_posix() if ROOT in out.resolve().parents else str(out),
        "note": "Reference only: never commit, attach to GitHub or ship these images.",
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__.strip())
        return 0 if argv else 2
    if argv[0] == "--check":
        gone = missing()
        print("concept: ready" if not gone else "concept: missing " + "; ".join(gone))
        return 0 if not gone else 1
    try:
        m = generate(Path(argv[0]), Path(argv[1]) if len(argv) > 1 else None)
    except (ValueError, RuntimeError) as e:
        print(e, file=sys.stderr)
        return 1
    print("CONCEPT-REPORT " + json.dumps({k: m[k] for k in ("prompt_file", "out", "images", "image_s")}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
