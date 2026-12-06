"""Run a studio Blender script, windowless, the one way agents use Blender (`/model`).

    python tools/blender.py tools/blender/<script>.py [args...]
    python tools/blender.py --where        # print the Blender it would use

Blender is found from $BLENDER, then `blender` on PATH, then the usual install places (the newest
version wins). It always runs with `--background --factory-startup`: no window, and the user's
add-ons and preferences are not loaded, so nothing installed for interactive use (such as an MCP
add-on with network features) runs in an agent's pass. A Python error in the script fails the run
(`--python-exit-code 1`).

Only scripts committed under `tools/blender/` run here: every mesh the studio makes is made by a
script anyone can read and re-run. Standard library only.
"""
from __future__ import annotations

import glob
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "tools" / "blender"
FLAGS = ["--background", "--factory-startup", "--python-exit-code", "1"]

# Usual install places, as glob patterns; on Windows the version is in the folder name.
INSTALL_GLOBS = [
    "C:/Program Files/Blender Foundation/Blender */blender.exe",
    "/Applications/Blender.app/Contents/MacOS/Blender",
    "/snap/bin/blender",
    "/usr/local/bin/blender",
    "/opt/blender*/blender",
]


def _version_key(path: str) -> tuple:
    """Sort key: the numbers in the path, so 'Blender 5.3' beats 'Blender 4.10' beats 'Blender 4.2'."""
    return tuple(int(n) for n in re.findall(r"\d+", path))


def find_blender(env=None, which=shutil.which, globber=glob.glob) -> str | None:
    """The Blender executable to use, or None."""
    env = os.environ if env is None else env
    if env.get("BLENDER"):
        return env["BLENDER"]
    on_path = which("blender")
    if on_path:
        return on_path
    for pattern in INSTALL_GLOBS:
        found = sorted(globber(pattern), key=_version_key, reverse=True)
        if found:
            return found[0]
    return None


def script_path(arg: str, root: Path = ROOT) -> Path:
    """The script as an absolute path, refused unless it is a .py file inside tools/blender/."""
    p = (Path.cwd() / arg).resolve() if not Path(arg).is_absolute() else Path(arg).resolve()
    scripts = (root / "tools" / "blender").resolve()
    if p.suffix != ".py" or scripts not in p.parents:
        raise ValueError(f"only .py scripts under tools/blender/ run here, not {arg}")
    if not p.is_file():
        raise ValueError(f"no such script: {arg}")
    return p


def command(blender: str, script: Path, args: list[str]) -> list[str]:
    return [blender, *FLAGS, "--python", str(script), "--", *args]


def main(argv: list[str] | None = None, run=subprocess.run, env=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__.strip())
        return 0 if argv else 2
    blender = find_blender(env)
    if argv[0] == "--where":
        print(blender or "Blender not found")
        return 0 if blender else 1
    if not blender:
        print("Blender not found: install it, or set BLENDER to its executable. "
              "On the studio machine it is under C:/Program Files/Blender Foundation/.", file=sys.stderr)
        return 1
    try:
        script = script_path(argv[0])
    except ValueError as e:
        print(e, file=sys.stderr)
        return 2
    return run(command(blender, script, argv[1:]), cwd=ROOT).returncode


if __name__ == "__main__":
    sys.exit(main())
