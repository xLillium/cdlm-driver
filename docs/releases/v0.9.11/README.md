# From the station to the woods

[Drive Gare de Langeais](https://cdlm-driver.vercel.app/?place=gare) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.11/compare.html)

[![A leafy shrub follows the curve of the kerb on Place Joseph Martin, across the road from the arched windows of the Gare de Langeais.](https://cdlm-driver.vercel.app/releases/v0.9.11/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.11/compare.html)

At the [Gare de Langeais](https://cdlm-driver.vercel.app/?place=gare), follow the leaves down to the kerb on your left, then look for the uneven line of the hedge against the pale stone on [Rue Gambetta](https://cdlm-driver.vercel.app/?place=gambetta). Take the [Route de Lignières at golden hour](https://cdlm-driver.vercel.app/?place=south&evening) and watch the last light come through the treetops on the left.

### How the light gets through

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| A smooth dome mottled with brown filled the corner of Place Joseph Martin. | Several layers of leaves wrap around a recessed woody core that blocks light deep inside the shrub. | You can follow overlapping sprays of leaves right down to the pavement. The station averaged **9.15 ms** (15.0 ms p95, ≈109 fps). |
| The clipped hedges on Rue Gambetta broke into solid green blocks. | The trained hedges use the same layered planting, with the leaves extending beyond the faces of the core. | Light catches individual tips along the wall. The hedge meets the paving cleanly and stays clear of the railing. Rue Gambetta averaged **9.62 ms** (15.1 ms p95, ≈104 fps). |
| A four-step checkerboard showed through the crowns at dusk. The undergrowth bled through the leaves. | Interleaved gradient noise varies coverage per pixel as trees change level of detail. Sharper leaf cutouts in the smaller mip levels preserve the gaps between sprays. | On the Route de Lignières the gaps against the sky follow the branches. Deeper shadows separate the distant crowns on the Loire hillsides. The evening view averaged **13.22 ms** (15.0 ms p95, ≈76 fps). |
| Leaves looked opaque against the sun and stayed dull in rain. | Directional subsurface scattering lets light through backlit leaves. Specular anti-aliasing softens the glint on their waxy surface as rain brings up the sheen. | The edges of the crowns glow in low sun. Back at the station in rain, the view averaged **10.31 ms** (15.1 ms p95, ≈97 fps). |
| Trunks looked smooth and whole trees swayed in step. | A procedural bark pattern in world space cuts fissures into the surface and adds damp moss around the roots. Wind bends the trunk slowly, carries gusts through the branches and flutters the twigs. | Watch the tips stir while the trunk is still leaning into the wind. A woodland drive at 116 km/h averaged **≈79 fps**. |

These changes are **WebGPU only**. The WebGL2 fallback is unchanged. Timings cover whole views at native **1920 × 1080** on an RTX 2080 Ti, with 240 frames per run.

| Elsewhere in Langeais | Mean | p95 | Approx. fps |
|---|---:|---:|---:|
| Pont suspendu | 7.53 ms | 7.6 ms | 133 |
| Place Léon Boyer · Cinéma | 7.88 ms | 14.9 ms | 127 |
| Place du 14 Juillet · Mairie | 8.03 ms | 15.0 ms | 125 |

Across all nine runs, **3 of 2,160 frames exceeded 16.67 ms**. The longest interval was 37.5 ms. All 188 automated tests passed.

### Where the illusion thins

* Beside the RIVE on Rue Gambetta and Place Joseph Martin, the nearest leaves share much the same dark green. A few lighter tips and glimpses of woody twigs would give the eye more to pick out.
* Step back on Place Joseph Martin and the shrub still forms one large dome. Two or three uneven tiers would sit more naturally along the curve of the kerb.
* At golden hour on the Route de Lignières, the shadows at the far left and right run deep enough that the lowest branches are hard to separate from the undergrowth.

[Source changes · v0.9.10...v0.9.11](https://github.com/xLillium/cdlm-driver/compare/v0.9.10...v0.9.11) · 6 source files changed, 443 insertions(+), 70 deletions(-)
