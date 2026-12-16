# v0.9.29 · Gardens of Langeais & Live Sky Lighting

[Drive Rue Rabelais](https://cdlm-driver.vercel.app/?place=rabelais) · [Drive Chemin de la Motte](https://cdlm-driver.vercel.app/?place=chemin) · [Drive Avenue des Mistrais](https://cdlm-driver.vercel.app/?place=mistrais) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.29/compare.html)

[![The RIVE on Rue Rabelais beside seven pale limestone steps descending from the red door through a shaded garden.](https://cdlm-driver.vercel.app/releases/v0.9.29/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.29/compare.html)

On Rue Rabelais, follow the seven steps down from the red door, then check the left roofline and the hedge on the right as you drive along Chemin de la Motte. On Avenue des Mistrais, look across the grass at the crossing and watch the sky move in the windows of Résidence Racan.

### From the roofline to the kerb

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| A chimney floated above the left gable on Chemin de la Motte. | Surveyed **2,788 chimney shafts** and **1,092 dormers** against the roof pitches and extended **337 bases**. | The chimney meets the slate along the slope. Chemin de la Motte took **10.51 ms** per frame at the median. |
| The red door on Rue Rabelais opened onto a bank of stretched stone. | Confined chalk scree to steep railway cuttings and embankments. Fitted **1,162** *tuffeau* limestone stoops with **2,026 treads**, checking clearance against pavements, roads and landmarks. | Two shrubs flank the new flight of steps on a grassy bank. The railway slopes retain their exposed stone. Rue Rabelais median **9.48 ms**. |
| Pale wall faces showed through hedges and strips of bare soil ran alongside pavements. | Adjusted **1,423 enclosure footings** and **1,296 hedge spans**, split four spans and omitted 17 obstructed sections. Resized oversized flower cutouts and added **450 postboxes** and **782 shrubs**. | Mown grass reaches the kerbs on the plateau. The foreground hedge on Chemin de la Motte hides the wall behind it. Terrain still uses **16 texture bindings**. |
| Apartment windows looked flat in daylight and empty after dark. | Fitted **371 bays** at Résidence Racan and **34** on Allée du Champ de la Motte with angle-dependent Schlick Fresnel reflections, 3D room parallax, curtains and night lighting. Added weathering to the mineral *crépi* and plinths. | Reflections strengthen at grazing angles while rooms show through the glass head-on. Avenue des Mistrais median **8.62 ms** by day and **9.10 ms** at night. |
| Café parasols and awnings picked up a blue-violet cast at dusk and in rain. | WebGPU now captures the physical sky, clouds, sun, moon and ground in HDR for image-based lighting (IBL). Nine GGX roughness levels each have a separate border for bilinear filtering on the octahedral map. Nine RGB coefficients of L2 spherical harmonics carry the diffuse light. | The fixed 8-bit morning sky gives way to cobalt twilight overhead, silver-indigo highlights in moonlight and neutral reflections in storms. Sky updates cost **0.019 ms per frame** on average across the drive. |

### How it ran

On an RTX 2080 Ti at native **1920 × 1080**, WebGPU High, **0 of 840 GPU frames** exceeded the **16.67 ms** budget for 60 FPS. The scene times cover the full frame, with 120 samples per view.

| View | Median | 95th percentile |
|---|---:|---:|
| Chemin de la Motte | 10.51 ms | 10.95 ms |
| Rue Rabelais | 9.48 ms | 9.90 ms |
| Avenue des Mistrais · day | 8.62 ms | 9.05 ms |
| Avenue des Mistrais · night | 9.10 ms | 9.57 ms |

The two railway views recorded medians of **8.21 ms** and **7.36 ms**, and the Mairie recorded **9.60 ms**. Repeat Photo Mode captures matched exactly, with zero unstable pixels. All **218 tests** passed.

The same live sky lights car paint, masonry, foliage and wet streets. Across a separate **9,300-frame evening drive**, probe updates took **0.105 ms** at the median and **0.496 ms** at the 95th percentile. The spherical harmonics agreed with analytical integration to **2.27 × 10⁻⁷**. Peak HDR values stayed below **1.10** for both daylight architecture (**1.077**) and the sky atlas (**1.059**).

### Trade-offs and next steps

* On Rue Rabelais, a narrow wedge of grass separates the lowest tread from the pavement. The steps still lack side kerbs, and the shaded grass beside the risers looks a little smooth.
* On Avenue des Mistrais, the change in the glass is subtle from this distance and angle in daylight. The near edge of the dirt path on the right is still soft.

[Source changes · v0.9.28...v0.9.29](https://github.com/xLillium/cdlm-driver/compare/v0.9.28...v0.9.29)
