# Lessons from earlier models

Read this before starting or changing a model. After a model is finished, add what went wrong and what would have caught it sooner.

How to keep it useful:

- Only add a lesson that would change how the next model is made. "Be more careful" isn't one.
- Write what to do, then in brackets which model taught it.
- If a lesson is already here, sharpen that line instead of adding another. Remove a line that turns out wrong or no longer matters.
- Keep it under 25 lessons. This page is public, so nothing private.

## Photos and measuring

- Find a photo of both end positions before modeling anything that folds or turns. The tail fins were first folded by guesswork, and it was wrong. (Kh-69)
- A line in a photo can be a seam between two parts, not the edge of one. Check it in a second photo. The folded wings came out 180 mm wide instead of 243 mm because a seam was read as a gap. (Kh-69)
- Check which unit each photo shows. Two units at shows had a hatch 34 mm apart, different bands and different lettering. If each paint scheme belongs to its own unit, give each one its own markings and switch them together with the paint. (Kh-69)
- List the sides with no photo at the start and ask for them. The underside, rear and nozzle had to be taken from other artists' renders and a related missile. (Kh-69)
- Don't correct something measured in a blurred part of a photo. Write it down as uncertain and look for another photo. The tail block looked 7 to 10 mm too narrow, but three other photos showed it was right. (Kh-69)
- A sharp change of color can be a shadow. Check whether white markings darken across it too before painting it. The orange test round looked two-tone because of the aircraft's wing. (S-71M)
- When a review stalls, search for new photos. The wrong tail end and paint pattern got through two review rounds, and new photos showed them. (Kh-69)
- Before modeling a cover, find a photo of a unit where the opening underneath is bare. It shows what the cover has to close. The test cap was built as a plain disc and left part of the opening uncovered. (101KS-V)
- When an outline looks cut off, check whether another part stands in front of it. Trace it on a plane further back: if it becomes a full circle, it is hidden, not cut. (101KS-V)
- Work out small parts in 3D from the photo before naming them. Two "wire loops" turned out to be round screw heads, and two "clips" were pins. (101KS-V)

## Order of work

- Make videos and final renders last. Several clips ended up showing old folding because the model changed after they were made. (Kh-69)
- After the last change, review again. Changes made after the final review were never scored. (Kh-69)
- Fit windows and covers to the real skin, not to a flat plane, and measure the step and the gap all the way round. A flat ring stood 3 mm out on a belly that looked flat. (Kh-69)
- Look at the model from free angles too, not only from the photo's viewpoint. Gaps, loose ends and steps were hidden from the photo cameras. (101KS-V)

## Moving parts

- Test the whole range for parts running into each other, not only the two ends. Measure how deep an overlap is too, because small ones don't show in renders: the folded wings cut up to 10 mm into each other at the roots. Include shape keys in the test, and check that they play on the website: leaving them out gave a false alarm of wings cutting into the body. (Kh-69, Irbis-E, S-71M)
- To copy a speed from a video, measure it in every shot. Close-ups can be slow motion: 60 fps footage played at 25 fps turns 2.4 times too slowly. Look for a shot where all speeds appear without a cut. (101KS-O)
- Cables that cross a joint don't bend with it, so check how they look at the end positions. (Irbis-E)

## Adding a paint scheme

- The old scheme is also baked into the roughness, metal, specular and normal maps, and shows as faint marks. Switch those together with the color. Give seams and screws under a sticker the sticker's color. (S-71M)
- Solve the camera position from known corners of the model and place markings from two photos at once. Then render from that same position and blend it with the photo. That showed a top panel 45% too wide. (S-71M)

## Web preview

- Procedural Blender materials don't survive the export. Bake the colors first. (Irbis-E)
- The browser shows no contact shadows or tinted film, so deep slots look flat. Darken them in the preview's colors, or bake the shading into an occlusion map for the big parts. (Irbis-E, 101KS-O)
- Two things look right in Blender and break in the browser: refracting glass turns white and blurs what is inside, so use plain see-through glass, and printed layers closer than about 0.2 mm to their plate flicker, so lift them in the preview. (101KS-O)
- Baked shading on strips narrower than about a texel picks up the shade of hidden faces. Use fewer, wider segments on small fillets. (101KS-V)
- A small file can still lag. Textures of 4096 and 8192 pixels took 1 GB of graphics memory in a 10 MB file, and phones couldn't show it. Shrinking them to 84 MB made no visible difference. Test with phone settings before uploading, and open several models in a row. (S-71M)
- Compare the web preview with a Blender render from the same angle before uploading. (Irbis-E)
- Check see-through glass from flat angles too. In Blender, a Fresnel node needs an IOR of 1/1.5 on back faces when the rays aren't bent, or the pane turns into a black mirror beyond about 42 degrees. (Kh-69)
