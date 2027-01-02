#!/usr/bin/env python3
"""Check every model folder, then rebuild catalog.json, each model's README and the main README.

Run from anywhere after adding or changing a model:  python3 tools/build_catalog.py
Folder layout:
  models/<aircraft>/<type>/<model>/model.json      name, summary, updated (YYYY-MM-DD); optional:
                                            made_with, dimensions {label: value}, estimates [], sources [],
                                            view, views, controls, paints, switches (see CLAUDE.md)
  models/<aircraft>/<type>/<model>/preview.glb     light version for the browser
  models/<aircraft>/<type>/<model>/files/          full files (.blend, .step, .stl ...)
  models/<aircraft>/<type>/<model>/images/         pictures; the first by name is the cover
  models/<aircraft>/<type>/<model>/videos/         .mp4 or .webm
"""
import datetime, hashlib, json, re, struct, sys
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://robin-vdl.github.io/Su-35S-and-Su-57/"
MB = 1024 * 1024
IMAGES = {".png", ".jpg", ".jpeg", ".webp"}
VIDEOS = {".mp4", ".webm"}
errors, warnings = [], []


def lfs_size(p):
    """Size of the real file if p is a Git LFS pointer, else None."""
    if p.stat().st_size < 1024:
        t = p.read_bytes()
        if t.startswith(b"version https://git-lfs"):
            return int(re.search(rb"size (\d+)", t).group(1))
    return None


def lfs_tracked(p):
    ga = ROOT / ".gitattributes"
    rel = p.relative_to(ROOT).as_posix()
    if not ga.exists():
        return False
    return any(l.split()[0].lstrip("/") == rel and "filter=lfs" in l
               for l in ga.read_text().splitlines() if l.strip() and l[0] != "#")


def files_in(folder, kinds=None):
    if not folder.is_dir():
        return []
    return sorted((p for p in folder.iterdir()
                   if p.is_file() and not p.name.startswith(".")
                   and (kinds is None or p.suffix.lower() in kinds)), key=lambda p: p.name.lower())


def entry(p):
    size = lfs_size(p)
    lfs = size is not None or lfs_tracked(p)
    size = size or p.stat().st_size
    rel = p.relative_to(ROOT).as_posix()
    if size > 100 * MB and not lfs:
        errors.append(f"{rel}: over 100 MB, GitHub will refuse it. Track this exact path with Git LFS.")
    e = {"path": rel, "name": p.name, "bytes": size, "v": hashlib.sha256(p.read_bytes()).hexdigest()[:10]}
    if lfs:
        e["lfs"] = True
    return e


def web_entry(p, limit):
    e = entry(p)
    if e.get("lfs"):
        errors.append(f"{e['path']}: shown on the website, so it can't be in Git LFS. Make it smaller.")
    elif e["bytes"] > limit * MB:
        warnings.append(f"{e['path']}: {e['bytes'] / MB:.0f} MB will load slowly, aim for under {limit} MB.")
    return e


def image_size(d):
    """Width and height of a PNG or JPEG, or None."""
    if d[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", d[16:24])
    i = 2
    while d[:2] == b"\xff\xd8" and i + 9 < len(d):
        if d[i] != 0xFF:
            break
        if d[i + 1] in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", d[i + 5:i + 9])
            return w, h
        i += 2 + struct.unpack(">H", d[i + 2:i + 4])[0]
    return None


def check_textures(rel, glb):
    """Textures unpack in graphics memory, so a small file can still lag."""
    data = glb.read_bytes()
    n = struct.unpack("<I", data[12:16])[0]
    gltf, body = json.loads(data[20:20 + n]), data[28 + n:]
    total = 0
    for i in gltf.get("images", []):
        if "bufferView" in i:
            v = gltf["bufferViews"][i["bufferView"]]
            o = v.get("byteOffset", 0)
            w, h = image_size(body[o:o + v["byteLength"]]) or (0, 0)
            total += w * h * 16 / 3
    if total > 350e6:
        warnings.append(f"{rel}: preview.glb needs {total / 1e6:.0f} MB of graphics memory for textures and will lag. "
                        "Shrink them until it is under 350 MB.")


def check_controls(rel, m, glb):
    """Everything the page offers to move, paint or hide must exist in the preview."""
    if not any(m.get(k) for k in ("controls", "paints", "views", "switches")):
        return
    data = glb.read_bytes()
    gltf = json.loads(data[20:20 + struct.unpack("<I", data[12:16])[0]])
    names = {n.get("name") for n in gltf.get("nodes", [])}
    clips = {a.get("name") for a in gltf.get("animations", [])}
    variants = {v["name"] for v in gltf.get("extensions", {}).get("KHR_materials_variants", {}).get("variants", [])}

    def need(item, keys, what):
        gone = [k for k in keys if k not in item]
        if gone:
            errors.append(f"{rel}: {what} is missing {', '.join(gone)}")
        return not gone

    for c in m.get("controls", []):
        if "speeds" in c:
            if need(c, ("id", "label", "node", "axis"), "a control"):
                if c["node"] not in names:
                    errors.append(f"{rel}: preview.glb has no part called {c['node']}")
                if c["axis"] not in ("x", "y", "z") or not c["speeds"] or c.get("ramp", 0) < 0:
                    errors.append(f"{rel}: control {c['id']} needs axis x, y or z, at least one speed and no negative ramp")
                for q in c["speeds"]:
                    if need(q, ("label", "rate"), "a speed") and not q["rate"]:
                        errors.append(f"{rel}: speed {q['label']} needs a rate other than 0, in turns per second")
        elif "animation" in c:
            if need(c, ("id", "label"), "a control"):
                if c["animation"] not in clips:
                    errors.append(f"{rel}: preview.glb has no animation called {c['animation']}")
                part = c.get("span", [0, 100])
                if len(part) != 2 or not 0 <= part[0] < part[1] <= 100:
                    errors.append(f"{rel}: control {c['id']} needs a span of two rising percentages, such as [0, 50]")
        elif need(c, ("id", "label", "node", "axis", "min", "max"), "a control"):
            if c["node"] not in names:
                errors.append(f"{rel}: preview.glb has no part called {c['node']}")
            if c["axis"] not in ("x", "y", "z") or not c["min"] <= 0 <= c["max"]:
                errors.append(f"{rel}: control {c['id']} needs axis x, y or z and a range that includes 0")
    for p in m.get("paints", []):
        if need(p, ("label", "variant"), "a paint") and p["variant"] not in variants:
            errors.append(f"{rel}: preview.glb has no material variant called {p['variant']}")
    for p in m.get("views", []):
        need(p, ("label", "orbit"), "a view")
    for p in m.get("switches", []):
        if need(p, ("label", "node"), "a switch") and p["node"] not in names:
            errors.append(f"{rel}: preview.glb has no part called {p['node']}")


def size_text(b):
    return f"{b / MB:.1f} MB" if b >= MB / 10 else f"{max(1, round(b / 1024))} KB"


groups = json.loads((ROOT / "categories.json").read_text("utf-8"))
aircraft, types = groups["aircraft"], groups["types"]
folders = []
for a_dir in sorted(p for p in (ROOT / "models").iterdir() if p.is_dir()):
    if a_dir.name not in aircraft:
        errors.append(f"models/{a_dir.name}: not an aircraft in categories.json")
        continue
    for t_dir in sorted(p for p in a_dir.iterdir() if p.is_dir()):
        if t_dir.name not in types:
            errors.append(f"models/{a_dir.name}/{t_dir.name}: not a type in categories.json. "
                          "Models go in models/<aircraft>/<type>/<model>/")
            continue
        folders += [(a_dir.name, t_dir.name, d) for d in sorted(t_dir.iterdir()) if d.is_dir()]

models, seen = [], {}
for craft, kind, d in folders:
    rel = d.relative_to(ROOT).as_posix()
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", d.name):
        errors.append(f"{rel}: folder names use lower-case letters, digits and single hyphens")
    if d.name in seen:
        errors.append(f"{rel}: same folder name as {seen[d.name]}")
    seen[d.name] = rel
    try:
        info = json.loads((d / "model.json").read_text("utf-8"))
    except FileNotFoundError:
        errors.append(f"{rel}: model.json is missing"); continue
    except json.JSONDecodeError as x:
        errors.append(f"{rel}/model.json: {x}"); continue
    missing = [k for k in ("name", "summary", "updated") if not info.get(k)]
    if missing:
        errors.append(f"{rel}/model.json: missing {', '.join(missing)}"); continue
    try:
        datetime.date.fromisoformat(info["updated"])
    except ValueError:
        errors.append(f"{rel}/model.json: updated must be YYYY-MM-DD")
    if len(info["summary"]) > 45:
        warnings.append(f"{rel}: summary is {len(info['summary'])} characters. Keep it to a few words, under 45.")
    m = {"id": d.name, "aircraft": craft, "type": kind, "folder": rel}
    m.update({k: info[k] for k in ("name", "summary", "updated", "made_with", "dimensions",
                                  "estimates", "sources", "controls", "paints",
                                  "views", "switches", "view") if info.get(k)})
    glb = d / "preview.glb"
    if glb.exists():
        m["preview"] = web_entry(glb, 25)
        check_controls(rel, m, glb)
        check_textures(rel, glb)
    else:
        errors.append(f"{rel}: preview.glb is missing")
    m["images"] = [web_entry(p, 5) for p in files_in(d / "images", IMAGES)]
    m["videos"] = [web_entry(p, 50) for p in files_in(d / "videos", VIDEOS)]
    m["files"] = [entry(p) for p in files_in(d / "files")]
    if not m["images"]:
        warnings.append(f"{rel}: no images")
    if not m["files"]:
        warnings.append(f"{rel}: no full file in files/")
    models.append(m)

# Every English text on the page needs a Russian one in assets/ru.json.
russian = json.loads((ROOT / "assets/ru.json").read_text("utf-8"))
script = (ROOT / "assets/app.js").read_text("utf-8")
texts = {t: "app.js" for t in re.findall(r"\b(?:tr|look|tell|part|button|row)\('([^']+)'", script)}
texts.update({t: "categories.json" for t in aircraft.values()})
for m in models:
    found = [m["name"], m["summary"], *m.get("estimates", []), *m.get("dimensions", {}), *map(str, m.get("dimensions", {}).values())]
    found += [s for s in m.get("sources", []) if not re.fullmatch(r"https?://\S+", s)]
    for k in ("controls", "paints", "views", "switches"):
        for c in m.get(k, []):
            found += [c["label"], *([c["button"]] if "button" in c else []), *(q["label"] for q in c.get("speeds", []))]
    texts.update({t: m["folder"] for t in found if t not in texts})
for t, where in texts.items():
    t = t.replace("\\u2019", "\u2019")
    if t not in russian and re.search(r"[A-Za-z]", t):
        warnings.append(f"{where}: no Russian for \"{t}\" in assets/ru.json")

for w in warnings:
    print("warning:", w)
if errors:
    for e in errors:
        print("ERROR:", e)
    sys.exit("Nothing written. Fix the errors above and run again.")

a_order, t_order = list(aircraft), list(types)
models.sort(key=lambda m: (a_order.index(m["aircraft"]), t_order.index(m["type"]), m["name"].lower()))
(ROOT / "catalog.json").write_text(
    json.dumps({"aircraft": aircraft, "types": types, "models": models}, indent=1, ensure_ascii=False) + "\n", "utf-8")

page = ROOT / "index.html"
html = page.read_text("utf-8")
for name in ("app.js", "style.css"):
    mark = hashlib.sha256((ROOT / "assets" / name).read_bytes()).hexdigest()[:10]
    html = re.sub(rf'assets/{re.escape(name)}\?v=\w+', f"assets/{name}?v={mark}", html)
page.write_text(html, "utf-8")

def file_label(e, every):
    kind = lambda x: "." + x["name"].rsplit(".", 1)[-1].lower()
    return kind(e) if [kind(x) for x in every].count(kind(e)) == 1 else e["name"]


def part(title, lines):
    return [f"**{title}**", ""] + [f"- {x}" for x in lines] + [""]


for m in models:
    d = ROOT / m["folder"]
    link = lambda e: quote(e["path"][len(m["folder"]) + 1:])
    every = m["files"] + [m["preview"]]
    L = [f"# {m['name']}", "", m["summary"], ""]
    if m["images"]:
        L += [f"[![{m['name']}]({link(m['images'][0])})]({SITE}#{m['id']})", ""]
    L += [" · ".join([f"[View in 3D]({SITE}#{m['id']})"]
                     + [f"[{file_label(e, every)}]({link(e)}) ({size_text(e['bytes'])})" for e in every]), ""]
    more = []
    if m.get("dimensions"):
        more += part("Dimensions", [f"{k}: {v}" for k, v in m["dimensions"].items()])
    if m.get("estimates"):
        more += part("Notes", m["estimates"])
    if m.get("sources"):
        more += part("Sources", m["sources"])
    if more:
        L += ["<details>", "<summary>Details</summary>", ""] + more + ["</details>"]
    (d / "README.md").write_text("\n".join(L).rstrip() + "\n", "utf-8")

L = ["# 3D models", "", f"[Open the gallery]({SITE})", ""]
for c, label in aircraft.items():
    rows = [m for m in models if m["aircraft"] == c]
    if rows:
        L += [f"## {label}", ""] + [f"- [{m['name']}]({m['folder']}): {m['summary']}" for m in rows] + [""]
L = L[:-1]
(ROOT / "README.md").write_text("\n".join(L) + "\n", "utf-8")
print(f"OK: {len(models)} model(s) in the catalog.")
