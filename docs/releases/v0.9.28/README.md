# v0.9.28 · Living Loire Valley Octahedral Woodland & Far Canopy Shadows

[Drive Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.28/compare.html)

[![The RIVE on the Pont suspendu as golden light filters through the wooded banks of the Loire.](https://cdlm-driver.vercel.app/releases/v0.9.28/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.28/compare.html)

From the bridge, follow the treeline down to its reflection in the Loire, then [return at golden hour](https://cdlm-driver.vercel.app/?place=bridge&dusk) to catch the light between the branches left of the arch. On [Allée du Lac](https://cdlm-driver.vercel.app/?place=lake), watch the shrubs beside the white outbuilding as you approach the bend.

### How the woodland holds its shape

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Five repeating cutouts turned the distant woods into rows of round puffs. | The GPU bakes an 8 × 8 octahedral atlas for each of five tree and three shrub species. From **512 views**, it blends the three closest angles for each plant, using depth to shift overlapping branches. | Gaps show through the crowns from **127 to 1,650 m**. The Loire and cockpit mirrors pick up the same trees. Daylight bridge median **6.562 ms** (+0.276 ms). |
| Low sun lit trunks and leaves alike, and the far banks lacked shadows. | Baked normals and interior shading guide the sunlight. Only leaves transmit warm light. From **113 to 139 m**, shadows blend into the existing 2 m horizon survey without adding a terrain texture. | Light catches the edges of crowns through the mist, with shade beneath them on both banks. Golden hour bridge median **6.823 ms** (+0.171 ms). |
| Yellow and black shrub domes changed shape abruptly on approach. | Match each plant’s rotation to its close-up 3D model and use the same sky, ground and cloud lighting across the transition. | Branches keep their orientation through the **26 m** handoff. The new shrub views extend to **149 m**. Allée du Lac median **11.769 ms** (+0.197 ms). |

### How it ran

On an RTX 2080 Ti at native **1920 × 1080** in WebGPU, all **720 GPU samples** stayed within the **16.67 ms** budget for 60 FPS. Times above cover the full update against v0.9.27, with 240 samples per view. The browser recorded **0 late frames in 360**, with a worst interval of **14.1 ms**.

Repeat Photo Mode captures matched exactly across eight scenes, with zero unstable pixels. All **206 tests** passed, including three new checks for plant transforms, tile order and shrub projections.

### Trade-offs and next steps

* The atlases use about **85 MiB** of GPU memory. The startup bake took **23.9 ms** for CPU submission and **29.35 ms** for GPU execution.
* At golden hour, shadows on the distant right bank still pool beneath the crowns. They should stretch farther away from the sun.
* The shrubs immediately left of the white outbuilding on Allée du Lac still have a slightly level top edge and evenly spaced peaks.
* The separate cubemap for vehicle paint still uses the previous atlas.

[Source changes · v0.9.27...v0.9.28](https://github.com/xLillium/cdlm-driver/compare/v0.9.27...v0.9.28)
