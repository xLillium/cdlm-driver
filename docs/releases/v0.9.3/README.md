# A current under the bridge

[Drive Pont suspendu](https://cdlm-driver.vercel.app/?drive&place=bridge) · [Golden hour crossing](https://cdlm-driver.vercel.app/?drive&place=bridge&evening) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.3/compare.html)

[![The RIVE heading north over the Pont suspendu de Langeais at dusk, with pink clouds reflected in the Loire beyond the right rail.](https://cdlm-driver.vercel.app/releases/v0.9.3/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.3/compare.html)

Drive north across the Pont suspendu de Langeais and look over the right rail where the pale sand slips under the Loire. Halfway across, follow the trees on the opposite bank down into their reflections, then try the same stretch at dusk.

### What moves on the Loire

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| The river held a flat mirror image of the far bank, like a still pond. | **Flow Maps** carry two overlapping phases of ripples downstream. Wind gusts roughen the surface at several scales in patches called *cat’s paws*. Anisotropic ripples break up the Fresnel reflection along the flow, and GGX models the tiny glints of sunlight. | The reflected treeline breaks into short streaks. Turn west at dusk to catch the strongest glitter. |
| Shallows looked like opaque puddles and the sandbars had sharp cutouts. | **Depth-Based Water Color** uses Beer–Lambert absorption. Waves refract the view of the quartz riverbed (`falun`), and **Water Caustics** trace sunlight across the shallows. **Wet Surfaces** model capillary dampness by darkening exposed sand and lowering its roughness. | The bed fades with depth. A thin sheen catches the light on the sand just above the waterline. |
| Straight polygon edges marked the banks and the current passed the piers without a trace. | Animated **Shoreline Waves** leave broken, lacy **Foam** along the banks. The cutwaters of the four modeled masonry piers anchor wakes at their surveyed positions. | The waterline shifts along the sand and narrow wakes trail downstream from the stonework. |
| **Combined rendering cost** | All three changes run in existing shaders with **zero extra scene render passes**. | **137–144 fps** at native 1920 × 1080 on an RTX 2080 Ti using WebGPU. **0 of 600** sampled frames exceeded 16.67 ms. |

The frame rates describe the full build with all three changes active. All **183 of 183** unit tests passed.

### Where the illusion thins

The source elevation model puts most of the submerged Loire bed about **38 cm** below the surface. For deeper channels, the shader estimates optical depth from the surveyed shore and shoal rasters (`greves`). The colour gives a sense of depth where the survey lacks underwater detail.

At dusk, a sliver of shallow water at the extreme right edge of the rail still looks cool teal against the sunset. Only the outer edge of the westward sun glitter reaches the fixed northbound view. The next pass could soften the line where distant trees meet the river and tune the contrast of the streaks across the mid-channel sandbar.

[Source changes · v0.9.2...v0.9.3](https://github.com/xLillium/cdlm-driver/compare/v0.9.2...v0.9.3) · [src/loire.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.3/src/loire.js) · [src/terrain.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.3/src/terrain.js) · 2 files changed, 261 insertions(+), 55 deletions(-)
