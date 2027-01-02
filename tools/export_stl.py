#!/usr/bin/env python3
"""Write files/<name>.stl next to each model's .blend, in millimeters with Z up.

  pip install bpy numpy
  python3 tools/export_stl.py               every model
  python3 tools/export_stl.py kh-69 n036    only these

The STL shows the model as the .blend opens, without studio, cameras and hidden parts. STL has no colors or
see-through materials, so list what should stay out (clear film, flat lettering) in model.json. Each entry is
a pattern for an object, parent or material name:
  "stl": {"skip": ["Film", "*_Print"], "tolerance": 0.02}
Two more settings are optional. "tolerance" thins out triangles without moving the surface more than that many
millimeters. "set" changes an object's custom properties first, for a file that was saved half-folded:
  "stl": {"set": {"S-71M_Zhuhai_root": {"wing_sweep_deg": 19}}}
"""
import fnmatch, json, math, random, sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent.parent
STUDIO = ("*studio*", "*backdrop*", "lights", "cameras")


def matches(names, patterns):
    return any(fnmatch.fnmatchcase(n.lower(), p.lower()) for n in names for p in patterns)


def weld(v, f, step=1e-3):
    """Join points closer than about 0.001 mm and drop triangles without area."""
    _, first, back = np.unique(np.round(v / step).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    f = back.reshape(-1)[f]
    return v[first], f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]


def groups(count, links):
    """Number the groups of things that are linked; links has one row per link."""
    up = np.arange(count)
    while True:
        low, new = up[links].min(1), up.copy()
        for k in range(links.shape[1]):
            np.minimum.at(new, up[links[:, k]], low)
            np.minimum.at(new, links[:, k], low)
        new = new[new]
        if (new == up).all():
            return np.unique(up, return_inverse=True)[1].reshape(-1)
        up = new


def patches(f):
    """Number the patches of triangles that already face the same way; they end where the direction flips."""
    ends = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    owner, ahead = np.tile(np.arange(len(f)), 3), ends[:, 0] < ends[:, 1]
    _, edge, count = np.unique(np.sort(ends, 1), axis=0, return_inverse=True, return_counts=True)
    edge = edge.reshape(-1)
    order = np.argsort(edge, kind="stable")
    order = order[count[edge[order]] == 2].reshape(-1, 2)
    order = order[ahead[order[:, 0]] != ahead[order[:, 1]]]
    return groups(len(f), owner[order])


def collect(blend, skip, pose):
    bpy.ops.wm.open_mainfile(filepath=str(blend), use_scripts=False)
    for name, values in pose.items():
        o = bpy.data.objects[name]
        for key, value in values.items():
            o[key] = type(o[key])(value)
        o.update_tag()
    bpy.context.view_layer.update()
    scene, graph = bpy.context.scene, bpy.context.evaluated_depsgraph_get()
    unit = scene.unit_settings
    mm = 1000 * (unit.scale_length if unit.system != "NONE" else 1)
    vs, fs, n = [], [], 0
    for o in scene.objects:
        if o.type not in ("MESH", "CURVE", "FONT", "SURFACE", "META") or o.hide_render or not o.visible_get():
            continue
        names, p = [o.name], o.parent
        while p:
            names, p = names + [p.name], p.parent
        if matches(names + [c.name for c in o.users_collection], STUDIO) or matches(names, skip):
            continue
        e = o.evaluated_get(graph)
        m = e.to_mesh()
        m.calc_loop_triangles()
        t = len(m.loop_triangles)
        v, f, slot = np.empty(len(m.vertices) * 3, np.float32), np.empty(t * 3, np.int32), np.empty(t, np.int32)
        m.vertices.foreach_get("co", v)
        m.loop_triangles.foreach_get("vertices", f)
        m.loop_triangles.foreach_get("material_index", slot)
        out = [i for i, x in enumerate(s.material for s in e.material_slots) if x and matches([x.name], skip)]
        w = np.array(o.matrix_world)
        e.to_mesh_clear()
        f = f.reshape(-1, 3)[~np.isin(slot, out)]
        if not len(f):
            continue
        if np.linalg.det(w[:3, :3]) < 0:
            f = f[:, ::-1]
        v, f = weld((v.reshape(-1, 3).astype(float) @ w[:3, :3].T + w[:3, 3]) * mm, f)
        if not len(f):
            continue
        vs.append(v), fs.append(f + n)
        n += len(v)
    return np.concatenate(vs), np.concatenate(fs)


def face_outward(v, f):
    """Turn patches whose back sees more open space than their front, so every surface faces out."""
    tree = BVHTree.FromPolygons(v.tolist(), f.tolist())
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    cross = np.cross(b - a, c - a)
    area = np.linalg.norm(cross, axis=1)
    normal, middle = cross / np.maximum(area, 1e-12)[:, None], (a + b + c) / 3
    ids = patches(f)
    order = np.argsort(ids, kind="stable")
    rng, turned = random.Random(1), 0
    f = f.copy()
    for part in np.split(order, np.flatnonzero(np.diff(ids[order])) + 1):
        w = area[part]
        if w.sum() <= 0:
            continue
        seen = [0, 0]
        for i in rng.choices(part.tolist(), w.tolist(), k=24):
            for s, side in enumerate((1, -1)):
                d = Vector(normal[i] * side)
                start = Vector(middle[i]) + d * 0.02
                for _ in range(10):
                    ray = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized() + d
                    if ray.length > 1e-3 and tree.ray_cast(start, ray.normalized())[0] is None:
                        seen[s] += 1
        x = v[f[part]] - v[f[part[0], 0]]
        inside_out = np.einsum("ij,ij->", x[:, 0], np.cross(x[:, 1], x[:, 2])) < 0
        if seen[1] > 1.1 * seen[0] + 4 or (sum(seen) == 0 and inside_out and closed(f[part])):
            f[part] = f[part][:, ::-1]
            turned += 1
    return f, turned


def closed(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    return (np.unique(e, axis=0, return_counts=True)[1] == 2).all()


def thin_out(v, f, tolerance):
    import meshoptimizer  # pip install meshoptimizer
    out, err = np.empty(f.size, np.uint32), np.zeros(1, np.float32)
    n = meshoptimizer.simplify(out, f.astype(np.uint32).reshape(-1), v.astype(np.float32), target_index_count=0,
                               target_error=tolerance, options=meshoptimizer.SIMPLIFY_ERROR_ABSOLUTE,
                               result_error=err)
    return out[:n].reshape(-1, 3).astype(np.int64)


def write(path, v, f):
    t = np.zeros(len(f), np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("x", "<u2")]))
    t["v"] = v[f]
    p = t["v"].astype(float)
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    t["n"] = n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    with open(path, "wb") as h:
        h.write(f"{path.stem}, millimeters, Z up".encode("ascii", "replace").ljust(80)[:80])
        h.write(np.uint32(len(t)).tobytes() + t.tobytes())


folders = {p.parent.name: p.parent for p in sorted((ROOT / "models").glob("*/*/*/model.json"))}
wrong = [x for x in sys.argv[1:] if x not in folders]
if wrong:
    sys.exit("No such model: " + ", ".join(wrong))
for folder in [folders[x] for x in sys.argv[1:] or folders]:
    options = json.loads((folder / "model.json").read_text("utf-8")).get("stl", {})
    for blend in sorted((folder / "files").glob("*.blend")):
        v, f = collect(blend, options.get("skip", []), options.get("set", {}))
        f, turned = face_outward(v, f)
        before = len(f)
        if options.get("tolerance"):
            f = thin_out(v, f, options["tolerance"])
        target = blend.with_suffix(".stl")
        write(target, v, f)
        p = v[np.unique(f)]
        size = " x ".join(f"{x:,.0f}" for x in p.max(0) - p.min(0))
        print(f"{target.relative_to(ROOT)}: {size} mm, {len(f):,} triangles (of {before:,}), "
              f"{turned} patches turned, {target.stat().st_size / 1048576:.1f} MB", flush=True)
