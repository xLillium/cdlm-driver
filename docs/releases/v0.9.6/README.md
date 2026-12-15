# Living Touraine Townhouse Architecture

[Drive Rue Anne de Bretagne](https://cdlm-driver.vercel.app/?drive&quality=native&place=anne) · [Place Saint-Jean](https://cdlm-driver.vercel.app/?drive&quality=native&place=eglise) · [Château](https://cdlm-driver.vercel.app/?drive&quality=native&place=chateau) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.6/compare.html)

[![A teal RIVE 37 GT on Rue Anne de Bretagne, with a plant behind the nearest window on the right and slate roofs ahead.](https://cdlm-driver.vercel.app/releases/v0.9.6/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.6/compare.html)

On Rue Anne de Bretagne, drag across the window on the right, then drive past to see the plant shift against the room behind it. At Place Saint-Jean, follow the shutter slats down to the cobbles, then switch to the Château and look at the slate roofs beneath the spire.

### From the window sill to the roofline

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Windows looked like dark cutouts in daylight. | Interior parallax places curtains and sill plants at different depths inside recessed rooms. Fresnel reflections blend in the live sky and light bouncing off the street as the viewing angle changes. | **Rue Anne de Bretagne** · You can see into the nearest room while the panes down the street catch the sky. **5.90 ms** median (≈169 fps), 5.95 ms p95. |
| Blotchy plaster seemed to float above the paving. Shutters and door fittings looked flat. | Surveyed RG16F heights fit the plinth to the pavement. Shadows under the eaves frame cleaner lime render. Shutter louvres gain relief and door fittings use brushed brass. | **Place Saint-Jean** · A narrow shadow anchors the wall to the cobbles, and light picks out individual slats and the door handle. **6.22 ms** median (≈161 fps), 6.27 ms p95. |
| The same slate pattern repeated across every roof. | Staggered courses of cleaved *ardoise d’Anjou* cast fine shadows. Each slate varies in sky sheen and weathering. | **Château de Langeais** · The roofs across Place Pierre de Brosse catch the light in broken rows of blue-grey slate. **4.46 ms** median (≈224 fps), 4.88 ms p95. |

The townhouse pass added **0.16 ms** on average across the three median GPU times. The table reports complete views on an RTX 2080 Ti running WebGPU at native **1920 × 1080** with 4× MSAA. Estimated fps divide 1,000 by the median GPU time in milliseconds. CPU work and display limits also affect driving frame rates.

**v0.9.6** also includes Loire Valley volumetric sunlight, PCSS soft shadows and screen-space contact grounding, with full views in the separate lighting benchmarks ranging from **3.93 to 10.84 ms** at native 1080p on WebGPU.

### Where the illusion thins

* At Place Saint-Jean, the sunlit tuffeau wall opposite can turn shaded panes a pale beige-grey at grazing angles. The white mullions then stand out less clearly.
* Broad stretches of shaded plaster look a little uniform up close. Gentle variations in limewash tone would bring back warmth without the old blotches.
* Rooms use layered projections and existing reflection probes. Get close enough and you can see the limits of the textures. The shader supports 28 shopfront designs, of which the current town survey places 12.

All **188 of 188** tests passed. [Source changes · v0.9.5...v0.9.6](https://github.com/xLillium/cdlm-driver/compare/v0.9.5...v0.9.6) · 7 source files changed, 1,016 insertions(+), 22 deletions(-)
