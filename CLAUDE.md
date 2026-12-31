# 3D model collection

This repository holds 3D models and the gallery website that shows them. GitHub Pages serves it from the `main` branch.

## Before and after modeling

Read `LESSONS.md` before making or changing a model. When the model is finished, update it as that file describes and push it together with the model.

## Adding or changing a model

1. Use `models/<aircraft>/<type>/<model>/`, for example `models/su-35s/radars/irbis-e/`. Both lists are in `categories.json`:
   - Aircraft: `su-35s`, `su-57`, `shared` (used on both, so it isn't stored twice), `other`. For a new aircraft, add it to the list.
   - Type: `radars`, `infrared-targeting`, `weapons`, `other`.

   Name the model folder in lower case with hyphens. If the model already has a folder, update it instead of making a second one.
2. Put these in the folder:
   - `model.json`: `name`, `summary` (what it is in a few words, such as "PESA nose radar", under 45 characters) and `updated` (YYYY-MM-DD). Optional: `made_with`, `dimensions` (label to value), `estimates` (what isn't confirmed and which real example a paint copies, shown folded away as "Notes"), `sources` (list).
   - `preview.glb`: a light version for the browser, ideally under 25 MB. Don't use Draco compression; meshopt (`gltfpack -c -ce ext`) works. Procedural Blender materials don't export, so bake their colors first (vertex colors are fine). Textures unpack in graphics memory, about 85 MB for each 4096 x 4096 one, so keep them at 1024 or less except for the main body color, and aim for about 100 MB in all so phones can cope.
   - `files/`: the full files, such as `.blend`, `.step` or `.stl`. Pack textures into the `.blend`.
   - `images/`: renders. The first by name is the cover, so start names with `01-`, `02-`.
   - `videos/`: `.mp4` (H.264) or `.webm`, if there are any.

   Keep the page bare: no instructions, no text that repeats what a button or picture already shows.

   Buttons and sliders are optional and go in `model.json`. Use one or two words, the correct technical term, and the same names on every model: views are Front, Side (or Left and Right), Rear, Top and Bottom, folding parts are Deployed and Folded, a sensor turned away is Stow, speeds are in rpm.


   ```json
   "view": "48deg 76deg auto",
   "views": [{"label": "Side", "orbit": "0deg 85deg auto"}],
   "controls": [
     {"id": "swivel", "label": "Swivel", "node": "CTRL_swivel", "axis": "y", "min": -60, "max": 60},
     {"id": "wings", "label": "Wings", "animation": "Wings", "rest": 100},
     {"id": "spin", "label": "Spin", "node": "Spin", "axis": "y", "ramp": 0.2,
      "speeds": [{"label": "60 rpm", "rate": 1}, {"label": "300 rpm", "rate": 5}]}
   ],
   "poses": [{"label": "Left", "at": {"swivel": 60}}],
   "paints": [{"label": "Camo", "variant": "Camouflage"}],
   "switches": [{"label": "Stand", "node": "Stand"}]
   ```

   - `view` is the angle the model opens at, and `views` are buttons for other angles. Both are model-viewer camera orbits. 0deg looks at the side facing Blender's -Y, 90deg at the side facing +X. For a close-up of one part, add `"target": "3.841m -0.21m 0m"` (the spot in glTF axes) to the view and give `orbit` a distance in meters.
   - A control either turns a named node, in degrees from the pose in the file, or holds an animation from the file at 0 to 100 percent, shape keys included. `rest` is where an animation starts, and `"reverse": true` runs it the other way. If the animation goes there and back again, use only the first half with `"span": [0, 50]`. Add `"button": "Stow"` to show one button that swings between the two ends instead of a slider.
   - A control with `speeds` keeps a part turning. It shows a Stop button and one button per speed. `rate` is in turns per second, positive is counterclockwise seen from the + end of the axis, and `ramp` is the time in seconds from standstill to the highest speed. Poses don't affect it.
   - `axis` is the node's own axis in glTF, where Y is up: Blender's X stays `x`, Blender's Z becomes `y`, and Blender's Y becomes `z` with the sign flipped.
   - `paints` are material variants in the GLB (`KHR_materials_variants`). List the one the file opens with first. `"paints_label": "Coating"` renames the row, which is otherwise "Paint".
   - `switches` show and hide a named node.
   - With gltfpack, use `-kn` so named nodes survive.
3. Run `python3 tools/build_catalog.py`. It checks everything, then rewrites `catalog.json`, the README files and the version marks in `index.html`, so don't edit those by hand.
4. Commit and push to `main`. The website updates by itself after a minute or two.

When a model changes, replace its files under the same names and update the preview, images and `updated` date too. Git keeps the old versions, so don't add copies like `model-v2.blend`.

## Large files

GitHub refuses files over 100 MB. For a full file in `files/` that is larger, run `git lfs track "<exact path>"` before adding it. Previews, images and videos can't use LFS, because the website can't show them from there. Make those smaller instead.

This repository is public. Don't add private information.
