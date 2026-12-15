# v0.9.19 · Cinema-grade WebGPU optical camera, local exposure, 3D filmic LUT & CAS

[Drive Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.19/compare.html)

[![The teal RIVE under the stone arch of Pont suspendu, with amber mist on the Loire and long blue shadows across the road.](https://cdlm-driver.vercel.app/releases/v0.9.19/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.19/compare.html)

Cross the Loire at dusk and follow the light from the mist on the left bank into the RIVE’s cabin. Slide across the rear glass outside *École Henry Pellet*, then look into the shaded shop windows on *Rue Thiers*.

### What changed behind the lens

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| A violet cast ran through the evening clouds, river mist and even the kerbs. | Set white balance with the Touraine 32³ filmic lookup table and roll off bright highlights while preserving their hue. | Amber light separates from slate-blue shadows. The mortar in the bridge piers stays visible and the cables cut cleanly across the sky. Pont suspendu went from 5.255 to **5.307 ms** (+0.052 ms, ≈188 fps). |
| A white disc covered much of the rear window in direct sun. | Apply a physical brightness threshold to diffraction glare and keep the anamorphic glint narrow. | On [Place du 14 Juillet](https://cdlm-driver.vercel.app/?place=pellet), a small glint leaves the seats and roof stripes visible. Glare eases on the asphalt and detail returns under the trees. The square went from 7.981 to **8.040 ms** (+0.059 ms, ≈124 fps). |
| Exposing for the sunny side of the street left the opposite shops in gloom. | Meter the scene in EV100 and adjust local exposure at three scales with edge-aware bilateral filters. | On [Rue Thiers](https://cdlm-driver.vercel.app/?place=thiers), the shelves at Concept Optique and the *Bleu Paon* paint emerge from shade. Shadows stay deep under the tyres and sunlit *tuffeau* keeps its ivory colour. The street went from 8.174 to **8.768 ms** (+0.594 ms, ≈114 fps). |
| Fine lettering softened and smooth gradients could show bands. | Run FidelityFX Contrast Adaptive Sharpening (CAS) at full resolution and add fine sensor grain. | The letters on Le Reinitas stay crisp without bright outlines. Sharpening and grain together took **0.043 ms**. |

Driving and Photo Mode share the WebGPU camera. Exposure adapts entirely on the GPU, with no readback to the CPU. Cuts and frozen shots settle immediately. A cosine⁴ vignette gently darkens the corners, where a slight radial colour separation is most visible. **ACES Filmic stays on.** The WebGL2 fallback is unchanged.

### How it ran

WebGPU · native **1920 × 1080** · 4× MSAA · RTX 2080 Ti. Each row with a location reports the median GPU time for the whole view over 60 frames. The fps figures are GPU-time equivalents. All three medians fit inside the **16.67 ms** budget for 60 fps.

Metering, adaptation, local exposure and glare took **0.127 ms** together. The filmic grade took **0.076 ms** and CAS with grain took **0.043 ms**, for **0.246 ms** across the camera stages. All **188 of 188** tests passed and the production build completed cleanly.

### Where the illusion thins

The independent visual review favoured the new camera in **all three views**, with no severe defects or distracting trade-offs.

* The distant trees on the left bank lose a little contrast through the mist. The next pass could test a slightly deeper shadow there while keeping the veil over the river.
* The sun sits just outside the bridge frame. Atmospheric light carries the horizon, so this crop shows no added flare. A wider shot would let us judge the glare as the sun enters the frame.

[Source changes · v0.9.18...v0.9.19](https://github.com/xLillium/cdlm-driver/compare/v0.9.18...v0.9.19)
