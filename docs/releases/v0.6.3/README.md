**Rue Gambetta, at the height of a car window.** Look below the grey shutters. There are two pale repairs in the honey-coloured stone, a zinc pipe with a damp edge and a double line of stone tracing the cellar arch. The top of the wall stays much cooler and cleaner.

[**Explore ten details with the magnifier**](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#cave)  ·  [Drive the RIVE toward the château](https://cdlm-driver.vercel.app/?place=gambetta)  ·  [All releases](https://github.com/xLillium/cdlm-driver/blob/v0.6.3/docs/releases/README.md)

[![Stone doorway and cellar on Rue Gambetta, v0.6.2 on the left and v0.6.3 on the right](https://cdlm-driver.vercel.app/releases/v0.6.3/portes.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#cave)

*Before on the left, after on the right. Both are in-game WebGPU captures from the same camera. Drag or tap the main image in the viewer to move the lens. Press **B** to switch editions.*

### Three details worth a stop

| Where | What to look for |
|:--|:--|
| [The stone steps](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#marche) | Worn treads rise past the downpipe to the ring knocker. The two small [cellar vents](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#soupiraux) have iron bars and stained reveals. |
| [Over the bank](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#banque) | The pink facing has vertical tool marks. The stone below the projecting ledge carries a narrow trace of runoff. |
| [The red carriage gate](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#boucher) | Look for a pedestrian door set into the planks. The old paint breaks at hand height and along the bottom where the timber meets the street. |

[![Red carriage gate with a smaller door and worn paint, the previous version on the left](https://cdlm-driver.vercel.app/releases/v0.6.3/atelier.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#boucher)

### What stayed fixed

The 31 elevations share one stone material. Each has a different pattern of repairs and weathering tied to the slope and the positions of 78 window openings, 29 mouldings and 21 downpipes. The daylight reflections and the night lighting were rebuilt around the new relief.

- All **1,996** distinct wall and base corners checked in the new model coincide with a corner in v0.6.2. All **67** window openings retained their geometry and texture coordinates. Streets, terrain, collision data and the distant roof model stayed unchanged.
- The [ground-level references](https://github.com/xLillium/cdlm-driver/blob/v0.6.3/docs/photo-credits.json) are by atchisson on Panoramax, 27 June 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The geometry and textures are original. Finishes, wear and small dimensions are visual estimates. The alignment check measures consistency between the two game models.
- The pavement still stops short of the wall at the cellar, leaving a narrow strip of ground. The descent below street level is missing. This pass covers the fronts along Gambetta only.

[![The RIVE 37 GT between the shopfronts on the approach to the château](https://cdlm-driver.vercel.app/releases/v0.6.3/rive.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#pave)

### Did it hold 60 fps?

**No.** In the new build **39 of 22,870** consecutive frame intervals exceeded 16.67 ms. The longest was **140.7 ms** on the second dusk pass. The previous callback took 4.5 ms. The measured gap between updates was 136.7 ms. The cause remains open. All seven other dusk trips through those same ten metres stayed at or below 15.1 ms.

| 118 m on Rue Gambetta | v0.6.2 over budget | v0.6.3 over budget | Worst in v0.6.3 |
|:--|--:|--:|--:|
| Daylight · chase | 5 / 7,383 | 3 / 7,122 | 20.9 ms |
| Rain at night · cockpit | 20 / 7,990 | 30 / 7,951 | 27.7 ms |
| Dusk into rain · hood | 5 / 7,917 | 6 / 7,797 | 140.7 ms |
| **All** | **30 / 23,290** | **39 / 22,870** | **140.7 ms** |

One rainy cockpit trip accounts for 22 late intervals, including a run of five. Automatic resolution reduced the 3D scene to 87.5% on each axis for 671 intervals in the new build. The output stayed at 1920 × 1080. All the previous build’s frames ran at native scale.

<details>
<summary>Test conditions and rendering cost</summary>

- RTX 2080 Ti, Ryzen 7 3800X, Chromium 160, WebGPU, High. Same RIVE, live audio and traffic. Four trips per camera per build. All 24 completed with zero collisions and no console warnings or errors.
- The typical browser interval shifted between 6.9 and 7.5 ms. The last two series alternated the versions in opposite orders. Together they recorded 23 late frames in 11,549 on v0.6.2 and 26 in 11,474 on v0.6.3. The table keeps all the runs. The measurements are intervals between game callbacks. Display scanout was outside the test.
- Eight fixed views with 120 GPU readings each, separately from the drives. The median of the eight medians was 2.869 ms before and 2.871 ms after. That comparison covers GPU work only.
- The detailed Blender asset grew by 8,446 triangles and lost one material group. Across the eight complete scene views, each frame submitted between one fewer and three more draw calls and 14,610 to 16,892 extra triangles. Three.js reported 2,160 MiB allocated, up 55 MiB. This estimate covers resources tracked by the renderer.
- 165 tests passed. Map checks and the delivery audit passed for all 56 packaged models. The automatic WebGL2 fallback received a basic startup, photo and driving check with WebGPU hidden.

</details>

### Evidence and editable sources

[**Download the captures and timings**](https://github.com/xLillium/cdlm-driver/releases/download/v0.6.3/Langeais-v0.6.3-captures-and-timings.zip) · [Results and every late frame](https://github.com/xLillium/cdlm-driver/releases/download/v0.6.3/checks.json)

Extract the archive and open `stills/patine.html` for the offline viewer. `poses/` contains all 30 view pairs and their cameras. `full/` contains four original 1080p PNGs. The 24 CSVs in `timings/` contain every recorded interval. The fixed-camera work counts and GPU timestamps live in `submissions/` and `gpu/`.

[Editable Blender scene](https://github.com/xLillium/cdlm-driver/blob/v0.6.3/blender_out/landmark_gambetta.blend) · [Generators and reproduction steps](https://github.com/xLillium/cdlm-driver/blob/v0.6.3/docs/geography.md#patina-on-the-tuffeau) · [Changes since v0.6.2](https://github.com/xLillium/cdlm-driver/compare/v0.6.2...v0.6.3)
