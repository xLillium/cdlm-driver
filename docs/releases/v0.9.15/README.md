# Where the gravel meets the grass

[Drive La Levée](https://cdlm-driver.vercel.app/?drive&place=bridge) · [Watch Scenic Tour](https://cdlm-driver.vercel.app/?tour) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.15/compare.html)

[![The RIVE on La Levée, with limestone gravel under the tall grass on the right and the Loire meadows opening out on the left.](https://cdlm-driver.vercel.app/releases/v0.9.15/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.15/compare.html)

Drive off the Pont suspendu onto *La Levée / Les Quais* and follow the pale gravel along the right edge of the bend. Turn towards the SNCF railway underpass at *Le Passage* and look for the twin tracks at the foot of the bank.

### What changed along the Loire

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Horizontal stripes ran across the meadows from La Levée to the far side of the bridge. | Use stochastic sampling at several scales in the WebGPU landscape layers to break up repeating turf tiles. | From the road and through the bridge cables, the bands disappear across the floodplain. The three views ran at **5.14–6.69 ms** (~150–195 fps). |
| Straight cream ribbons edged La Levée and the lake road. Beige paths looked pasted onto the grass below Le Passage and beside the bridge. | Feather Touraine *grave calcaire* into the verge, compact the gravel along the tyre line and bed limestone pebbles into the shoulder. Wear two tracks into the towpaths. | At driving speed the asphalt gives way to loose gravel, then tufts of grass. From the bridge you can pick out the grassy strip between the tracks. |
| The railway banks were bare and the concrete underpass looked flat. | Blend limestone scree and earth by slope and vertex colour. Pick out formwork seams and rain streaks on the poured concrete, with ambient occlusion under the soffit. Add parallax to the crushed-granite ballast, model rail fastenings, instance scrub and rocks and fade 3D grass smoothly over 94 m. | On the approach to Le Passage, stone shows through the steeper banks and the shaded underside of the deck stands out from the abutments. **6.24 ms** (~160 fps). |

### How it ran

Median GPU time · native **1920 × 1080** · WebGPU · RTX 2080 Ti. The fps figures are estimates from GPU time. All **188 of 188** tests pass.

| Matched view | v0.9.14 → v0.9.15 | Change |
|---|---:|---:|
| La Levée / Les Quais (`at737`) | 5.72 → 6.69 ms | +0.97 ms |
| Le Passage (`at879`) | 6.27 → 6.24 ms | −0.03 ms |
| Pont suspendu · La rive droite (`at500`) | 5.66 → 5.14 ms | −0.52 ms |

### Where the illusion thins

* On the right slope at Le Passage and along the north bank, some small bushes and pale stones still sit at regular intervals. The brambles could gather in tighter, uneven patches.
* On the left of La Levée the middle distance still looks a little smooth beyond the tall verge grass.
* The wooded lake approach (`lake`) took about **11.1 ms** of GPU time, well above the three open views.

[Source changes · v0.9.14...v0.9.15](https://github.com/xLillium/cdlm-driver/compare/v0.9.14...v0.9.15) · 5 source files changed, 1,014 insertions(+), 75 deletions(-)

`src/landscape-craft.js` · `src/terrain.js` · `src/grass.js` · `src/plaza-craft.js` · `src/stage.js`
