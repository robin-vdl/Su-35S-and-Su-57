# Lessons from earlier models

Read this before starting or changing a model. After a model is finished, add what went wrong and what would have caught it sooner.

How to keep it useful:

- Only add a lesson that would change how the next model is made. "Be more careful" isn't one.
- Write what to do, then in brackets which model taught it.
- If a lesson is already here, sharpen that line instead of adding another. Remove a line that turns out wrong or no longer matters.
- Keep it under 25 lessons. This page is public, so nothing private.

## Photos and measuring

- Find a photo of both end positions before modeling anything that folds or turns. The tail fins were first folded by guesswork, and it was wrong. (Kh-69)
- A line in a photo can be a seam between two parts, not the edge of one. Check it in a second photo. The folded wings came out 180 mm wide instead of 243 mm because a seam was read as a gap. Trace the front and rear edge of a housing separately as well: one was built as a wedge but has the same thickness all round. Check the gaps where background shows through: they showed a rear part 70 mm too deep that six review rounds missed. (Kh-69, N036)
- Check which unit each photo shows. Two units at shows had a hatch 34 mm apart, different bands and different lettering. If each paint scheme belongs to its own unit, give each one its own markings and switch them together with the paint. Ask which photo is the main reference before building: the first version followed the wrong show unit. (Kh-69, N036)
- List the sides with no photo at the start and ask for them. The underside, rear and nozzle had to be taken from other artists' renders and a related missile. (Kh-69)
- Don't correct something measured in a blurred part of a photo. Write it down as uncertain and look for another photo. The tail block looked 7 to 10 mm too narrow, but three other photos showed it was right. (Kh-69)
- A sharp change of color can be a shadow. Check whether white markings darken across it too before painting it. The orange test round looked two-tone because of the aircraft's wing. On clear film or glass, a dark streak is a fold that faces away from the lights: tilt a small facet of the same clear film. Tinting it or stacking layers left a stain in every other view. (S-71M, N036)
- When a review stalls, search for new photos. The wrong tail end and paint pattern got through two review rounds, and new photos showed them. (Kh-69)
- Before modeling a cover, find a photo of a unit where the opening underneath is bare. It shows what the cover has to close. The test cap was built as a plain disc and left part of the opening uncovered. (101KS-V)
- When an outline looks cut off, check whether another part stands in front of it. Trace it on a plane further back: if it becomes a full circle, it is hidden, not cut. (101KS-V)
- Work out small parts in 3D from the photo before naming them. Two "wire loops" turned out to be round screw heads, and two "clips" were pins. (101KS-V)
- No published size? Scale from a pattern shared with a related part, then check with a second ruler such as standard nuts. Measure how much of that part the pattern really covers: assuming all of it made the first estimate 9% too big. If a count in the photos differs from a published number, ask which one to use before building. (N036B, N036)

## Order of work

- Make videos and final renders last, and review again after the last change. Several clips ended up showing old folding, and the final changes were never scored. (Kh-69)
- Look at the model from free angles too, not only from the photo's viewpoint. Gaps, loose ends and steps were hidden from the photo cameras. Where a window or cover meets the skin, measure the step and gap all the way round: a flat ring stood 3 mm out on a belly that looked flat. (101KS-V, Kh-69)

## Moving parts

- Test the whole range for parts running into each other, not only the two ends. Measure how deep an overlap is too, because small ones don't show in renders: the folded wings cut up to 10 mm into each other at the roots. Include shape keys in the test, and check that they play on the website: leaving them out gave a false alarm of wings cutting into the body. (Kh-69, Irbis-E, S-71M)
- To copy a speed from a video, measure it in every shot. Close-ups can be slow motion: 60 fps footage played at 25 fps turns 2.4 times too slowly. Look for a shot where all speeds appear without a cut. (101KS-O)
- Cables that cross a joint don't bend with it, so check how they look at the end positions. (Irbis-E)

## Adding a paint scheme

- The old scheme is also baked into the roughness, metal, specular and normal maps, and shows as faint marks. Switch those together with the color. Give seams and screws under a sticker the sticker's color. (S-71M)
- Solve the camera position from known corners of the model, or better from a regular grid such as antenna slots, which gives proportions to about 1%. Place markings from two photos at once. Then render from that same position and blend it with the photo. That showed a top panel 45% too wide. Compare crops at the photo's full resolution: small renders hid folds that were too narrow and dots in the wrong place. (S-71M, N036B, N036)

## Web preview

- Procedural Blender materials don't survive the export. Bake the colors first. (Irbis-E)
- The browser shows no contact shadows or tinted film, so deep slots look flat. Darken them in the preview's colors, or bake the shading into an occlusion map for the big parts. (Irbis-E, 101KS-O)
- Two things look right in Blender and break in the browser: refracting glass turns white and blurs what is inside, so use plain see-through glass, and printed layers closer than about 0.2 mm to their plate flicker, so lift them in the preview. Check glass from flat angles in Blender too: a Fresnel node on unbent rays needs an IOR of 1/1.5 on back faces, or the pane turns into a black mirror. A Layer Weight node does the same when the normals point inward, so include a tilted view in every review. (101KS-O, Kh-69, N036)
- Baked shading on strips narrower than about a texel picks up the shade of hidden faces. Use fewer, wider segments on small fillets. Bake with removable parts hidden, and include every object that shares the material: a hidden plate and the screws came out black. Faces that point inward also bake black, though normal renders look fine. Check plates whose front, back and sides aren't joined, and turn only those. (101KS-V, N036B, N036)
- A small file can still lag. Textures of 4096 and 8192 pixels took 1 GB of graphics memory in a 10 MB file, and phones couldn't show it. Shrinking them to 84 MB made no visible difference. Test with phone settings before uploading, and open several models in a row. (S-71M)
- Compare the web preview with a Blender render from the same angle before uploading, and click every button. A switch did nothing because its part had a space in its name. (Irbis-E, N036B)
