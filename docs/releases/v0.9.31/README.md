# v0.9.31 · Forward Clustered Practicals & LTC Area Lights

[Drive Place du Kiosque at night](https://cdlm-driver.vercel.app/?drive&place=kiosque&night) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.31/compare.html)

[![Warm light from La Fringale’s conservatory reaches across the wooden terrace and catches the emerald rear wing of the RIVE 37 GT.](https://cdlm-driver.vercel.app/releases/v0.9.31/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.31/compare.html)

Follow the light from *La Fringale*’s glass conservatory across the wooden terrace to the emerald haunch of the RIVE 37 GT. On Rue Thiers, look for the gleam on the manhole cover, kerb grates and corrugated steel shutter at *Le Reinitas*, then watch the five-globe lamp on Place Léon Boyer pick out bright rims in the parked cars’ clearcoat above the dry, matte gravel.

### From the shop windows to the road

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| The light on the street stopped short of the details on the cars and shopfronts. | WebGPU keeps practical lighting **100% forward**. A **16×9×21** grid divides the camera frustum into clusters. Materials share one read-only storage buffer to find nearby lights. The baked `lamplight.bin` stays in place. | Light follows the surfaces without screen-space ripples. Foliage keeps its **4× MSAA** `alphaToCoverage` opacity. Daylight skips the cluster compute pass and took **8.31 ms** on Rue Thiers. |
| The conservatory glowed behind a dark terrace. | **LTC Area Lights** use Heitz’s clipped GGX integral over the surveyed shop windows, *La Fringale*’s conservatory, the glazed entrance to *Cinéma Jean-Hugues Anglade* and its backlit posters. | Warm light reaches the chair seats, boards and pavement outside *La Fringale*. Place du Kiosque took **11.52 ms** at the median. |
| The ironwork in the road almost disappeared under the street lamps. | Heritage lanterns and Belle Époque five-globe lamps have a finite radius for GGX specular highlights on cast-iron covers and grates, corrugated galvanised shutters and vehicle clearcoat. | The pattern on the manhole and the ridges of the shutter catch the light. The gravel stays matte. Rue Thiers took **10.82 ms** at night. |
| Light leaked through walls and shutters and lit the ground beneath parked cars. | An analytical **64-sector** grid checks walls, shutters, parasols and conservatory roofs. The parking survey supplies under-chassis occlusion for **all 240 parked vehicles**. | Roofs and walls cut off the spill, and the cars sit in shadow underneath. Place Léon Boyer took **12.99 ms** at the median. |

### How it ran

On an RTX 2080 Ti at native **1920 × 1080**, WebGPU High with **4× MSAA**, **0 of 960 live frames** exceeded the **16.67 ms** budget for 60 FPS. We measured 120 live frames per view. Timings cover the whole scene in this release.

| View | Median | 95th percentile |
|---|---:|---:|
| [Place du Kiosque · night](https://cdlm-driver.vercel.app/?drive&place=kiosque&night) | 11.52 ms | 12.30 ms |
| [Rue Thiers · night](https://cdlm-driver.vercel.app/?drive&place=thiers&night) | 10.82 ms | 11.58 ms |
| [Cinéma Jean-Hugues Anglade · night](https://cdlm-driver.vercel.app/?drive&place=cinema&night) | 12.99 ms | 13.63 ms |
| [Rue Thiers · daylight](https://cdlm-driver.vercel.app/?drive&place=thiers) | 8.31 ms | 9.06 ms |

At dusk the Château recorded a median of **9.82 ms** and the bridge **6.88 ms**. In night rain, Rue Thiers took **11.65 ms** and the `at1464nightrain` view **15.32 ms**. All four stayed within budget.

In daylight on Rue Thiers, the largest RGBA difference from v0.9.30 was **1/255**. **0.0%** of pixels differed by more than one level. Repeat Photo Mode captures matched exactly in **7/7** views (`delta=0`, `unstable=0`). All **234/234** unit tests passed.

Independent blind visual review preferred all three new views (**7/10**, with no severe defects or regressions reported).

### Trade-offs and next steps

* Highlights come close to compressing into warm white on the pale pavement at the front-left corner of *La Fringale*’s glazing and around the right-hand wall lantern bracket on Rue Thiers. A gentler highlight shoulder would help retain the fine contrast between paving joints right at the glass edge.
* The backlit posters at *Cinéma Jean-Hugues Anglade* cast very little light onto the adjacent masonry piers and kerbs compared with the conservatory and the shop windows on Rue Thiers.

[Source changes · v0.9.30...v0.9.31](https://github.com/xLillium/cdlm-driver/compare/v0.9.30...v0.9.31) · 11 files changed, 1,353 insertions(+), 83 deletions(-)
