**The RIVE’s run to the château takes less CPU time. WebGPU stayed within budget on all 12,250 measured intervals. WebGL2 still missed frames**, including a 37.5 ms interval.

[**Start at the mairie in rain**](https://cdlm-driver.vercel.app/?place=mairie&rain) &nbsp; · &nbsp; [Try WebGL2](https://cdlm-driver.vercel.app/?place=mairie&rain&webgl) &nbsp; · &nbsp; [Download the frame logs and 28 full-resolution views](https://github.com/xLillium/cdlm-driver/releases/download/v0.3.1/Langeais-v0.3.1-captures-and-timings.zip)

Press **T** twice to reach night. Leave the square along Rue Gambetta and look for the towers above the shops. The test starts on the square, covers 295 m and ends at Place Pierre de Brosse.

| Place du 14 Juillet | Rue Gambetta | The château approach |
|:---:|:---:|:---:|
| ![RIVE beside the bandstand](https://cdlm-driver.vercel.app/releases/v0.3.1/place-du-14-juillet.jpg) | ![Turning towards the illuminated shopfronts](https://cdlm-driver.vercel.app/releases/v0.3.1/rue-gambetta.jpg) | ![RIVE and the towers above the end of the street](https://cdlm-driver.vercel.app/releases/v0.3.1/chateau.jpg) |

### Where the time went

At the 95th percentile, the game’s CPU work fell **11% on WebGPU** and **6% on WebGL2**. The measurements include traffic, rain, reflections and live audio. Both versions ran locally at 1920 × 1080 on High, using Chromium 160 and an RTX 2080 Ti.

![CPU work by distance with before and after counts for every missed frame](https://cdlm-driver.vercel.app/releases/v0.3.1/timings.jpg)

Each line shows the median of three drives per version and renderer, in 10 m sections. The final section covers 5 m. The numbers below the lines include every measured interval. More frames over the same drive mean higher throughput.

**The 60 fps check** uses the whole interval between browser animation callbacks, including time outside the game loop. WebGL2 recorded 18 misses across three drives, up from four in v0.3.0. Sixteen occurred on one drive. Its longest interval included a 26.3 ms gap between game callbacks. The two repeats missed once each and did not reproduce that cluster.

**Six extra WebGL2 runs** alternated the releases in pairs. In this set the 95th-percentile CPU time fell from 10.6 to 9.6 ms. The previous build missed 14 intervals and this one missed four, all in the first metre. Across both sets the counts were 18 of 22,569 before and 22 of 23,107 after. The CPU saving repeated. The game still falls short of a consistent 60 fps minimum on WebGL2.

### What changed along the way

- **Stonework and shopfronts.** The renderer keeps unchanged material data for masonry, roofs, roadside planting and parked cars. The sun, wind, wet surfaces and illuminated windows can still change. Switching quality while taking a photo exposed a stale setting for wet roads. That switch now updates the whole camera view.
- **Corners and doorways.** Small camera movements can reuse the previous list of visible street geometry. Buildings close to the edge of the frame still get an exact visibility test. Mirrors, water and shadows keep independent lists.
- **Neighbourhoods.** The game reads a compact table of 4,988 map tiles and rebuilds the nearby list only when membership or shadow casting changes. The distances at which detailed façades give way to the skyline are unchanged.

### Did anything disappear?

On each renderer the test compared **174,138 draw ranges** against a full recalculation. Geometry order and sort positions matched. We also compared **21,619 material updates** against the full renderer while changing weather and quality. No updates were missed.

Across 28 matched images at 1080p, 1,365 of 58,060,800 pixels changed. The largest change was one colour level out of 255. The download includes every view, the per-image comparison and the raw timing records. All 124 automated tests and the map checks passed.

[All checks and individual misses](https://github.com/xLillium/cdlm-driver/releases/download/v0.3.1/checks.json) &nbsp; · &nbsp; [Repeat the tests](https://github.com/xLillium/cdlm-driver/blob/v0.3.1/docs/frame-times.md#compare-two-builds-through-the-centre) &nbsp; · &nbsp; [Source changes](https://github.com/xLillium/cdlm-driver/compare/v0.3.0...v0.3.1) &nbsp; · &nbsp; [Release history](https://github.com/xLillium/cdlm-driver/blob/master/docs/releases/README.md)

The game links open current production. Tag `v0.3.1` preserves this build and its test tools.
