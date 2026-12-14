# The town in the glass

[Drive Rue Gambetta](https://cdlm-driver.vercel.app/?place=gambetta) · [Drag between identical shots](https://cdlm-driver.vercel.app/releases/v0.9.0/compare.html) · [Watch the matched drive](https://cdlm-driver.vercel.app/releases/v0.9.0/drive.mp4)

[![The RIVE from the same camera in Rue Gambetta. Compare the rear window and the line of light across the wing.](https://cdlm-driver.vercel.app/releases/v0.9.0/rive.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.0/compare.html)

Look through the rear window at the cognac seats, then follow the edge of the roofline across the teal wing. As the car passes a building, the open-sky highlight now breaks where the building blocks it. **ACES Filmic stays on.** The car asset, lighting grade and street layout are unchanged.

### Where the old light came from

The RIVE uses a tiny six-sided camera to reflect Langeais. It saw sun on shaded ground, counted too much light from street lamps and missed small pavement triangles. From Rue Gambetta the bottom face averaged **0.125** in linear RGB. A full render of the street measured **0.029**. The correction gets it to **0.034**.

[![Matched reflections from the two builds compared to full street renders. The lower faces are on the right of each group.](https://cdlm-driver.vercel.app/releases/v0.9.0/light.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.0/light.jpg)

| Decision | Evidence on the RTX 2080 Ti |
|---|---|
| Reuse the two sun maps, correct incident light and retain nearby stonework | Mean HDR error against the full game street fell **55%**, from 0.370 to 0.165 across six locations. Local capture cost rose from 0.065 to 0.094 ms. Doubling resolution alone cost 0.102 ms and increased error to 0.380. |
| Correct reflections at each panel | A second distance sample and a midpoint reduced placement error from 0.246 to 0.224 across 18 displaced views. The filtered sky mask reduced sky visibility error from 0.447 to 0.040. |
| Replace the metallic window tint with angle-dependent glass | Kept 59.5% straight-through transmission. The cabin stays visible while shallow angles pick up more of the street. |
| Reuse static scenery data in auxiliary cameras | 16,160 rendering checks across eight views, including 1,404 rear-view checks, found zero unexpected updates. More aggressive mirror culling doubled draw calls and took more CPU time. It stays off. |

The 55% describes internal light agreement. The visible change is strongest on the glass and bonnet, smaller in a wide chase shot. The dashboard reflection and staggered paint updates remain available for testing. Staggering reduced simultaneous captures but missed 25 intervals over two drives against 21 without it.

### The driving test

* **1080p High, WebGPU, 4× MSAA.** Eight fixed views, 72 samples each, with fresh reflection captures forced every frame. The median of view medians for GPU passes went from **3.52 to 3.67 ms**. In the 84-frame replay, large tracked brightness changes over the rear deck and glass went from 6.61% to 5.05% in rain and 5.13% to 4.96% in daylight. Real reflections and compression also contribute.
* **Live play.** With traffic and audio on, 3 of 6,058 intervals exceeded 16.67 ms. The bridge accounted for 0, Gambetta 2 and the rainy cockpit 1. Worst interval 21 ms. All three stayed at native resolution. No collisions, console errors or warnings. The strict 60 fps floor remains unmet. All 179 automated tests passed.
* **Data quality.** A busy GPU distorted four control timings. They are in the archive alongside their reruns. One stale image in a prototype's replay failed a new background check and the whole run was repeated. All live intervals are retained.

[Experiment switches and reproduction](https://github.com/xLillium/cdlm-driver/blob/v0.9.0/docs/reflections.md) · [Checks and all late frames](https://github.com/xLillium/cdlm-driver/releases/download/v0.9.0/checks.json) · [Original frames, HDR samples, GPU timings and drive CSVs](https://github.com/xLillium/cdlm-driver/releases/download/v0.9.0/Langeais-v0.9.0-captures-and-timings.zip) · [Source changes](https://github.com/xLillium/cdlm-driver/compare/v0.8.0...v0.9.0)
