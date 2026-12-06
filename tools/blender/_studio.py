"""Shared helpers for studio Blender scripts. Runs inside Blender (bpy), started by
`python tools/blender.py`. Import with:

    import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent)); import _studio as st

Palette colours come from src/render/palette.ts, the game's single source of colour. Meshes carry
vertex colours (no textures); exports are GLB; evidence is a turntable and a silhouette sheet.
"""
from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
PALETTE_TS = ROOT / "src" / "render" / "palette.ts"


def args() -> list[str]:
    """The script's own arguments: what follows `--` on Blender's command line."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def palette() -> dict[str, tuple[float, float, float]]:
    """name -> linear RGB (Blender's colour space), from src/render/palette.ts."""
    out = {}
    for name, hexv in re.findall(r"^\s*(\w+):\s*0x([0-9a-fA-F]{6})", PALETTE_TS.read_text(encoding="utf-8"), re.M):
        srgb = [int(hexv[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        out[name] = tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)
    return out


def empty_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def paint(obj, rgb) -> None:
    """Give every face corner of a mesh one colour, in the active colour attribute `Col`."""
    me = obj.data
    attr = me.color_attributes.get("Col") or me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    me.color_attributes.active_color = attr
    for d in attr.data:
        d.color = (*rgb, 1.0)


def vertex_colour_material(name="vertex-colour"):
    """A material that shows the `Col` attribute, so the GLB carries COLOR_0 and looks right anywhere."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.9
    col = nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Col"
    links.new(col.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def join(objects, name):
    """Join meshes into one object, flat-shaded, with the vertex-colour material."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = obj.data.name = name
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.materials.clear()
    obj.data.materials.append(vertex_colour_material())
    return obj


def triangles(obj) -> int:
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def export_glb(path: Path, objects=None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects or [o for o in bpy.context.scene.objects if o.type in ("MESH", "ARMATURE")]:
        o.select_set(True)
    kw = dict(filepath=str(path), export_format="GLB", use_selection=True, export_apply=True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if "export_vertex_color" in props:      # Blender 4.2+: export the active colour attribute
        kw["export_vertex_color"] = "ACTIVE"
    bpy.ops.export_scene.gltf(**kw)


def _bounds(objects):
    pts = [o.matrix_world @ Vector(c) for o in objects for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def _enum(struct, prop, want):
    """An enum identifier that exists in this Blender, from a list of candidates."""
    ids = [i.identifier for i in struct.bl_rna.properties[prop].enum_items]
    return next(w for w in want if w in ids)


def _render_views(objects, out_dir: Path, tag: str, views, size, silhouette: bool) -> list[Path]:
    scene = bpy.context.scene
    try:                                   # the engine enum under-reports: assign, don't look up
        scene.render.engine = "BLENDER_WORKBENCH"
    except TypeError as e:
        raise RuntimeError(f"no Workbench engine in this Blender: {e}") from e
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = False
    # Palette colours must come out as written: no tone mapping (Blender defaults to AgX).
    try:                                   # like the engine, this enum is read only by assigning
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
    except TypeError as e:
        raise RuntimeError(f"no Standard view transform in this Blender: {e}") from e
    sh = scene.display.shading
    sh.light = "FLAT" if silhouette else "STUDIO"
    if silhouette:
        sh.color_type = "SINGLE"
        sh.single_color = (0, 0, 0)
    else:
        sh.color_type = _enum(sh, "color_type", ["VERTEX", "ATTRIBUTE"])
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.color = (1, 1, 1) if silhouette else (0.55, 0.55, 0.58)

    lo, hi = _bounds(objects)
    centre = (lo + hi) / 2
    radius = max((hi - lo).length / 2, 0.01)
    cam_data = bpy.data.cameras.get("studio-cam") or bpy.data.cameras.new("studio-cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = radius * 2.2
    cam = bpy.data.objects.get("studio-cam") or bpy.data.objects.new("studio-cam", cam_data)
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    scene.camera = cam

    paths = []
    for name, yaw in views:
        d = Vector((math.sin(yaw), -math.cos(yaw), 0.0))
        cam.location = centre + d * radius * 4
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        p = out_dir / f"{tag}-{name}.png"
        scene.render.filepath = str(p)
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    return paths


def _sheet(paths: list[Path], out: Path) -> Path:
    """Tile same-sized PNGs left to right into one image."""
    imgs = [bpy.data.images.load(str(p)) for p in paths]
    w, h = imgs[0].size
    sheet = np.ones((h, w * len(imgs), 4), dtype=np.float32)
    for i, im in enumerate(imgs):
        px = np.empty(w * h * 4, dtype=np.float32)
        im.pixels.foreach_get(px)
        sheet[:, i * w:(i + 1) * w, :] = px.reshape(h, w, 4)
    out_img = bpy.data.images.new(out.stem, w * len(imgs), h, alpha=True)
    out_img.pixels.foreach_set(sheet.ravel())
    out_img.filepath_raw = str(out)
    out_img.file_format = "PNG"
    out_img.save()
    for p in paths:
        p.unlink(missing_ok=True)
    return out


TURNTABLE = [("front", 0.0), ("three-quarter", math.radians(40)), ("side", math.radians(90)), ("back", math.radians(180))]


def evidence(objects, out_dir: Path, name: str, size=384) -> dict:
    """Render the turntable and silhouette sheets for a PR. Returns their paths."""
    out_dir.mkdir(parents=True, exist_ok=True)
    turn = _sheet(_render_views(objects, out_dir, f"{name}-t", TURNTABLE, size, False), out_dir / f"{name}-turntable.png")
    sil = _sheet(_render_views(objects, out_dir, f"{name}-s", TURNTABLE[:1] + TURNTABLE[2:3], size, True), out_dir / f"{name}-silhouette.png")
    return {"turntable": shown(turn), "silhouette": shown(sil)}


def shown(p: Path) -> str:
    """A path for reports: relative to the repository when inside it."""
    p = Path(p).resolve()
    return p.relative_to(ROOT).as_posix() if ROOT in p.parents else str(p)


def report(**fields) -> None:
    """One machine-readable line for the PR body and tests."""
    print("STUDIO-REPORT " + json.dumps(fields, sort_keys=True))
