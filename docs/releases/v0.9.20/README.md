# v0.9.20 · Cinema WebGPU Photo Mode Depth of Field, Bladed Bokeh & Lens Distortion

[Drive Château Night Rain](https://cdlm-driver.vercel.app/?place=chateau&night&rain) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.20/compare.html)

[![The teal RIVE outside the Café du Château, its headlights reflected on the rain-soaked street.](https://cdlm-driver.vercel.app/releases/v0.9.20/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.20/compare.html)

Press **O** for Photo Mode, set the lens to **58 mm** and open the aperture to **f/1.2–f/2.0**. Click the RIVE, then click down Rue du Château to rack focus and watch the headlight rings soften as the distant traffic comes into focus.

### What changed behind the lens

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Falling rain broke into strings of dots. The RIVE’s headlights and amber fog lamps blurred into beaded rings. | Filter light through a seven-blade aperture in linear HDR. Towards the frame edges, the lens clips highlights into a cat’s-eye shape. | At 6.9 m focus, the rain falls in smooth streaks. Pull focus to 180 m and the lamps spread into soft, continuous rings. Night rain took **13.58 ms** (≈74 fps). |
| Hard halos outlined the pedestrian and café parasols against the distant street. | Separate near and far layers. Find the largest blur circle in each 16 × 16 tile, expand foreground coverage and fill gaps in the background from nearby pixels. | The foreground fades gradually over the street while the *Office de Tourisme* sign and oncoming traffic stay sharp. This work is included in the night rain timing above. |
| Thin cables on [Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge) split into two or three parallel lines. | Blur the distant cables separately from the in-focus car, using depth to limit how far sky light spreads across the rail. | Each cable forms one soft line. The RIVE 37 GT keeps a crisp roofline and less sky spills over the upper rail. Daylight on the bridge took **9.19 ms** (≈109 fps). |

Try a lens **below 32 mm** to see a gentle barrel curve, or go **above 85 mm** for subtle pincushion distortion. Click-to-focus compensates for the curve. The **45–65 mm** range stays neutral, including all three comparison shots.

### How it ran

WebGPU · native **1920 × 1080** · RTX 2080 Ti. The eight depth-of-field compute passes together took **0.65–1.00 ms** at the median across the standard scenes and **2.36 ms** in a 180 mm telephoto stress test. The table gives whole-view GPU medians and their equivalent frame rates. Rue Thiers at dusk took **11.49 ms** and the rain scene took **7.42 ms**. **0 of 240 frames** exceeded the 16.67 ms budget for 60 fps.

WebGPU loads the **3.79 kB** gzipped module on demand in Photo Mode. It added **0.00 ms** while driving. The WebGL2 fallback is unchanged. All **188 tests** passed and the production build succeeded. Repeat captures were identical, focus distance increased in order across the test targets, and exposure and white balance passed in every scene.

### Where the illusion thins

The blind visual review scored the result **8/10** and found no severe defects.

* The seven sides are easiest to see on small, distant lights above 85 mm. A longer-lens comparison would show the aperture shape more clearly.
* The camera can only estimate what sits behind a heavily blurred foreground silhouette. A useful next test would move a nearby pedestrian across detailed lettering to check how well the hidden strokes hold together.

[Source changes · v0.9.19...v0.9.20](https://github.com/xLillium/cdlm-driver/compare/v0.9.19...v0.9.20)
