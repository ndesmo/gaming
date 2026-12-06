"""Trim the shared rig to the clips the game plays (issue #147).

The Universal Animation Library glTF carries 46 clips; the game plays the dozen named in
src/render/rig-clips.ts. This writes a copy with the mesh, the skin and only those clips, so the
opening stays inside its download budget (QUALITY.md: 3 MB gzip).

    python tools/trim_rig.py            # rewrite assets/models/ual/UAL_Player.gltf and .bin
    python tools/trim_rig.py --check    # exit 1 if the committed copy is not what this produces

Deterministic: the same source and clip table always give the same bytes.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/models/ual/AnimationLibrary_Godot_Standard.gltf'
OUT = ROOT / 'assets/models/ual/UAL_Player.gltf'
TABLE = ROOT / 'src/render/rig-clips.ts'


def table_clips(text: str) -> list[str]:
    """Clip names the table asks for, in first-mention order."""
    seen: list[str] = []
    for name in re.findall(r"clip:\s*'([^']+)'", text):
        if name not in seen:
            seen.append(name)
    return seen


def trim(src: Path, keep: list[str], bin_name: str) -> tuple[dict, bytes]:
    g = json.loads(src.read_text(encoding='utf8'))
    data = (src.parent / g['buffers'][0]['uri']).read_bytes()
    names = {a['name'] for a in g['animations']}
    missing = [k for k in keep if k not in names]
    if missing:
        raise SystemExit(f'clips not in the rig: {", ".join(missing)}')
    order = {k: i for i, k in enumerate(keep)}
    anims = sorted((a for a in g['animations'] if a['name'] in order), key=lambda a: order[a['name']])

    # Accessors still referenced, in a stable order: meshes, skins, then the kept clips.
    used: list[int] = []
    def use(i: int) -> None:
        if i not in used:
            used.append(i)
    for m in g['meshes']:
        for p in m['primitives']:
            for i in p['attributes'].values():
                use(i)
            if 'indices' in p:
                use(p['indices'])
    for s in g['skins']:
        if 'inverseBindMatrices' in s:
            use(s['inverseBindMatrices'])
    for a in anims:
        for s in a['samplers']:
            use(s['input'])
            use(s['output'])

    out = bytearray()
    views, accessors, remap = [], [], {}
    for i in used:
        acc = dict(g['accessors'][i])
        bv = g['bufferViews'][acc['bufferView']]
        start = bv.get('byteOffset', 0)
        chunk = data[start:start + bv['byteLength']]
        while len(out) % 4:
            out.append(0)
        view = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(chunk)}
        if 'target' in bv:
            view['target'] = bv['target']
        out += chunk
        acc['bufferView'] = len(views)
        views.append(view)
        remap[i] = len(accessors)
        accessors.append(acc)
    while len(out) % 4:
        out.append(0)

    for m in g['meshes']:
        for p in m['primitives']:
            p['attributes'] = {k: remap[v] for k, v in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = remap[p['indices']]
    for s in g['skins']:
        if 'inverseBindMatrices' in s:
            s['inverseBindMatrices'] = remap[s['inverseBindMatrices']]
    for a in anims:
        for s in a['samplers']:
            s['input'] = remap[s['input']]
            s['output'] = remap[s['output']]

    g['animations'] = anims
    g['accessors'] = accessors
    g['bufferViews'] = views
    g['buffers'] = [{'uri': bin_name, 'byteLength': len(out)}]
    g['asset'] = dict(g['asset'], extras={'trimmedBy': 'tools/trim_rig.py', 'from': src.name})
    return g, bytes(out)


def render(g: dict) -> bytes:
    # One line, no newline: nothing for a checkout's line-ending conversion to change.
    return json.dumps(g, separators=(',', ':')).encode('utf8')


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args(argv)
    keep = table_clips(TABLE.read_text(encoding='utf8'))
    bin_path = OUT.with_suffix('.bin')
    g, data = trim(SRC, keep, bin_path.name)
    text = render(g)
    if args.check:
        ok = OUT.exists() and bin_path.exists() and OUT.read_bytes() == text and bin_path.read_bytes() == data
        print('trim_rig: up to date' if ok else 'trim_rig: stale; run python tools/trim_rig.py')
        return 0 if ok else 1
    OUT.write_bytes(text)
    bin_path.write_bytes(data)
    print(f'trim_rig: {len(keep)} clips, {OUT.name} {len(text)} bytes, {bin_path.name} {len(data)} bytes')
    return 0


if __name__ == '__main__':
    sys.exit(main())
