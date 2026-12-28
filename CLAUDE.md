# 3D model collection

This repository holds 3D models and the gallery website that shows them. GitHub Pages serves it from the `main` branch.

## Adding or changing a model

1. Use `models/<aircraft>/<type>/<model>/`, for example `models/su-35s/radars/irbis-e/`. Both lists are in `categories.json`:
   - Aircraft: `su-35s`, `su-57`, `shared` (used on both, so it isn't stored twice), `other`. For a new aircraft, add it to the list.
   - Type: `radars`, `infrared-targeting`, `weapons`, `other`.

   Name the model folder in lower case with hyphens. If the model already has a folder, update it instead of making a second one.
2. Put these in the folder:
   - `model.json`: `name`, `summary` (one or two plain sentences) and `updated` (YYYY-MM-DD). Optional: `made_with`, `dimensions` (label to value), `estimates` (list of what isn't confirmed), `sources` (list).
   - `preview.glb`: a light version for the browser, ideally under 25 MB. Don't use Draco compression; meshopt (`gltfpack -c -ce ext`) works. Procedural Blender materials don't export, so bake their colors first (vertex colors are fine).
   - `files/`: the full files, such as `.blend`, `.step` or `.stl`. Pack textures into the `.blend`.
   - `images/`: renders. The first by name is the cover, so start names with `01-`, `02-`.
   - `videos/`: `.mp4` (H.264) or `.webm`, if there are any.
   If the model has moving parts, keep each one under its own named node in `preview.glb` (with gltfpack, use `-kn`) and add sliders to `model.json`. Angles are in degrees from the pose in the file. `axis` is the node's own axis in glTF, where Y is up: Blender's X stays `x`, Blender's Z becomes `y`, and Blender's Y becomes `z` with the sign flipped.

   ```json
   "controls": [{"id": "swivel", "label": "Swivel", "node": "CTRL_swivel", "axis": "y", "min": -60, "max": 60}],
   "poses": [{"label": "Left", "at": {"swivel": 60}}]
   ```
   `view` sets the angle the model opens at, as a model-viewer camera orbit such as `"48deg 76deg auto"`. 0deg looks at the side facing Blender's -Y, 90deg at the side facing +X.
3. Run `python3 tools/build_catalog.py`. It checks everything, then rewrites `catalog.json` and the README files, so don't edit those by hand.
4. Commit and push to `main`. The website updates by itself after a minute or two.

When a model changes, replace its files under the same names and update the preview, images and `updated` date too. Git keeps the old versions, so don't add copies like `model-v2.blend`.

## Large files

GitHub refuses files over 100 MB. For a full file in `files/` that is larger, run `git lfs track "<exact path>"` before adding it. Previews, images and videos can't use LFS, because the website can't show them from there. Make those smaller instead.

This repository is public. Don't add private information.
