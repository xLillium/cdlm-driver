# v0.9.30 · Living Touraine Conifers, Clipped Hedges & Place Joseph Martin Transit Craft

[Drive Place Joseph Martin](https://cdlm-driver.vercel.app/?drive&place=bus) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.30/compare.html)

[![The RIVE approaching the yellow BUS bay beneath blue Atlas cedars at the Kiosque stop on Place Joseph Martin.](https://cdlm-driver.vercel.app/releases/v0.9.30/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.30/compare.html)

At the Arrêt de bus du Kiosque, look up from the glass-covered Rémi timetable to the blue-green cedar branches, then follow the yellow zigzag out into the square. In the comparison, slide across the two hedge ends on the right of Rue de Tours and the low branches on the left of Allée du Champ de la Motte by COSEC.

### From the treetops to the kerb

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Two black squares broke up the clipped hedges on Rue de Tours. | Recessed the solid ends and wrapped the cut faces in foliage across town. | Leaves cover both ends on the right and close the seam in the tall hedge on the left. Rue de Tours took **13.124 ms** at the median. |
| Brown beams stuck out of the cedars above the Kiosque stop like ladder rungs. | Replaced **68 beams** with **136 curved limbs** carrying **1,632 instanced clusters** of blue-green needles. | Tiers of blue Atlas cedar foliage frame the stop. Place Joseph Martin took **11.686 ms** at the median. |
| Drivers approached a broad expanse of unmarked asphalt at the square. | Laid out the zigzag **BUS** bay, **TAXIS** stalls, dividers and arrow from the street survey. Added turning tyre marks, a tactile boarding strip and glass over the Rémi timetable. | The arrow separates through traffic from the bus bay, and the taxi stands are visible across the square. The 95th percentile here was **12.283 ms**. |
| Bare branches met the conifer trunks at right angles near COSEC. | Tapered the limbs, curved them down and back up, and added needle sprays from trunk to tip. Packed branch pivots into all **20 woodland geometry streams** so Pivot Painter can bend each branch relative to its parent. | The new boughs overlap on the left of the road. In motion, wind travels through the joints of **28,537 conifers** across town. COSEC took **10.859 ms** at the median. |
| Long stretches of kerb looked freshly laid and empty. | Added dashed French *lignes de rive*, instanced cast-iron storm grates and small drifts of leaves. Traced irregular asphalt repairs with tar seams. | Look for a flush grate on the right in Rue de Tours and at Kiosque, and on the left by COSEC. All three views stayed within the **16.67 ms** frame budget. |

### How it ran

On an RTX 2080 Ti at native **1920 × 1080**, WebGPU High with **4× MSAA**, **0 of 2,160 live frames** exceeded the 16.67 ms budget for 60 FPS. Timings cover the whole scene in this release. They do not isolate the cost of each change.

| View | Median | 95th percentile |
|---|---:|---:|
| [Rue de Tours](https://cdlm-driver.vercel.app/?drive&place=tours) | 13.124 ms | 13.663 ms |
| [Place Joseph Martin](https://cdlm-driver.vercel.app/?drive&place=bus) | 11.686 ms | 12.283 ms |
| [Allée du Champ de la Motte · COSEC](https://cdlm-driver.vercel.app/?drive&place=cosec) | 10.859 ms | 11.304 ms |

The bridge recorded a median of **6.802 ms** and the Mairie **9.709 ms**. Daylight HDR peaked at **1.004**, below the **1.10** limit. Repeat Photo Mode captures matched exactly across 11 settled views, with zero unstable pixels. All **226 unit tests** passed.

Independent blind visual review preferred all three new views (**7/10**, with no severe defects or regressions reported).

### Trade-offs and next steps

* On Place Joseph Martin, the **BUS** stencil sits close to the dashed divider. Its paint looks a little fresher and brighter than the thin yellow zigzag beside the kerb.
* The tar seam around the left-lane repair stays almost the same width all the way around the patch. A little variation would help it look worn.
* The default station Photo Mode orbit (`garephoto`) intersects nearby foliage. Rotate the camera to clear the leaves. The driving views are unaffected.

[Source changes · v0.9.29...v0.9.30](https://github.com/xLillium/cdlm-driver/compare/v0.9.29...v0.9.30)
