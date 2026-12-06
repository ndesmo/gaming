"""Example and end-to-end check for `/model`: a carved-toy child built from primitives.

    python tools/blender.py tools/blender/example_figure.py [out_dir]

Builds one flat-shaded, vertex-coloured mesh in palette colours, with the art direction's big
head and hands. It exports a GLB and renders a turntable and a silhouette sheet into out_dir
(default .captures/blender/example-figure/). Nothing goes into assets/: this is the pipeline's
smoke test, and the pattern a real character script follows.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _studio as st  # noqa: E402

import bpy  # noqa: E402

a = st.args()
out = Path(a[0]) if a else st.ROOT / ".captures" / "blender" / "example-figure"
if not out.is_absolute():
    out = st.ROOT / out
P = st.palette()
st.empty_scene()

parts = []


def part(op, colour, location, scale, **kw):
    getattr(bpy.ops.mesh, op)(location=location, **kw)
    o = bpy.context.active_object
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    st.paint(o, P[colour])
    parts.append(o)
    return o


# Proportions as carved toys (design/ART_DIRECTION.md, People): the head is about a third of the
# height, the hands are oversized, and the tunic flares so the silhouette reads at a distance.
part("primitive_cylinder_add", "tunicDark", (-0.08, 0, 0.14), (0.07, 0.08, 0.14), vertices=6)   # legs
part("primitive_cylinder_add", "tunicDark", (0.08, 0, 0.14), (0.07, 0.08, 0.14), vertices=6)
part("primitive_cone_add", "tunic", (0, 0, 0.42), (0.24, 0.2, 0.2), vertices=8, radius1=1, radius2=0.62)   # tunic skirt
part("primitive_cylinder_add", "tunic", (0, 0, 0.66), (0.16, 0.13, 0.1), vertices=8)                  # chest
part("primitive_cylinder_add", "tunic", (-0.22, 0, 0.58), (0.05, 0.05, 0.13), vertices=6)            # arms
part("primitive_cylinder_add", "tunic", (0.22, 0, 0.58), (0.05, 0.05, 0.13), vertices=6)
part("primitive_ico_sphere_add", "skin", (-0.23, 0, 0.42), (0.075, 0.075, 0.075), subdivisions=1)   # big hands
part("primitive_ico_sphere_add", "skin", (0.23, 0, 0.42), (0.075, 0.075, 0.075), subdivisions=1)
part("primitive_ico_sphere_add", "skin", (0, 0, 0.94), (0.2, 0.19, 0.21), subdivisions=2)           # big head
part("primitive_ico_sphere_add", "hair", (0, 0.05, 1.0), (0.215, 0.205, 0.2), subdivisions=1)      # hair, longer at the back

figure = st.join(parts, "example-figure")
glb = out / "example-figure.glb"
st.export_glb(glb, [figure])
sheets = st.evidence([figure], out, "example-figure")
lo = min((figure.matrix_world @ v.co).z for v in figure.data.vertices)
hi = max((figure.matrix_world @ v.co).z for v in figure.data.vertices)
st.report(name="example-figure", triangles=st.triangles(figure), height_m=round(hi - lo, 3),
          glb=st.shown(glb), glb_bytes=glb.stat().st_size, **sheets)
