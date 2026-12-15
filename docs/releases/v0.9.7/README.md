# Loire skies and Langeais stone

[Drive Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.7/compare.html)

[![A teal RIVE approaches the stone arch of the Pont suspendu as the evening clouds catch the last gold light over the Loire.](https://cdlm-driver.vercel.app/releases/v0.9.7/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.7/compare.html)

On the bridge, drag across the clouds between the cables, then follow their colour down to the Loire. Switch to [the Mairie](https://cdlm-driver.vercel.app/?place=mairie) for the afternoon light on limestone and slate, then to [the Château](https://cdlm-driver.vercel.app/?place=chateau) to watch the sky open above the Saint-Jean spire.

### From the clouds to the cobbles

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| At sunset, horizontal bands cut through the clouds. In rain, the sky blurred into one dark layer. | A half-float sky cache updates in 96 strips. Per-pixel noise offsets the ray samples to break up bands. Worley–Perlin noise shapes the billows, short rays towards the sun trace their shadows, and two scattering lobes bring out the silver edges. | Gold rims stand out against cool lavender undersides. Fine cirrus sits above the cumulus, and light breaks through the rain in layers. **+0.292 ms** on average, from **5.421 to 5.713 ms** (≈184 to 175 fps). |
| Mortar joints looked painted on, slate roofs had an even sheen and bridge iron caught the light like polished metal. | Height and cavity maps reconstructed from the baked landmark textures give nearby stone parallax and fine shadows in raking light. Surveyed heights guide damp staining at the base of walls. Slate, satin iron, woven linen and glass each respond to light differently. | Shadows pick out the joints in the château wall. Individual slate courses catch the sky, while sunlight filters through the café parasols. **+0.28 ms** on average, with full views at **4.06–5.75 ms** (≈174–246 fps). |

Both changes are **WebGPU only**. The two passes were measured separately at native **1920 × 1080**. The sky run on an RTX 2080 Ti recorded **0 of 1,152 frames over 16.67 ms**. The fps estimates divide 1,000 by GPU milliseconds. CPU work and display limits also affect driving frame rates.

### Where the illusion thins

* Small wisps above the left treeline can look jagged at golden hour, and shadows on the right can look too strong. The upper-left cirrus is a little sharp in daylight.
* More scattered light reaches the upper-left rain clouds. The scene feels like a shower already starting to pass.
* Thin bridge hangers, dark cast-iron lamp posts and carved garden urns still catch sharp highlights. A slightly rougher finish would soften them.

[Source changes · v0.9.6...v0.9.7](https://github.com/xLillium/cdlm-driver/compare/v0.9.6...v0.9.7) · 7 source files changed, 802 insertions(+), 26 deletions(-)
