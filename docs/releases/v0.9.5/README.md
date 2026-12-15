# Living Touraine Carriageways, Wheel-Track Wear & Sculpted Cobblestones

[Drive Pont Suspendu](https://cdlm-driver.vercel.app/?drive&quality=native&place=bridge) · [Rue Thiers](https://cdlm-driver.vercel.app/?drive&quality=native&place=thiers) · [Château](https://cdlm-driver.vercel.app/?drive&quality=native&place=chateau) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.5/compare.html)

[![A teal RIVE 37 GT crosses the Pont Suspendu de Langeais. Two worn strips of asphalt catch the sky beneath the arches.](https://cdlm-driver.vercel.app/releases/v0.9.5/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.5/compare.html)

Follow the twin ribbons of light under the arches of the Pont Suspendu, then look for the same tyre paths in the shade of Rue Thiers. At the Château de Langeais, drag across the cobbles between the rear wheels and the café planters to see how the stone edges catch the sun.

### From the bridge deck to Place Pierre de Brosse

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| The bridge deck was an even grey, with a freshly painted centre line. | Wheel tracks follow the surveyed lanes. Fine cracks and variations in asphalt tone break up the repeating texture. Wear thins the paint and joints mark the deck. | **Pont Suspendu** · Two polished paths pick up the sky, with pale limestone grit along the kerbs. **2.30 → 2.38 ms** (≈420 fps). |
| In the shade, the road and gutters blended together and granite setts looked flat. | Vary the asphalt roughness across each lane, gather grit in the gutters and give the paving stones relief. | **Rue Thiers** · Patches show through the wheel tracks and dark joints separate the setts beside the shops. **3.67 → 3.79 ms** (≈264 fps). |
| The plaza looked like a printed sheet beneath the car. | Parallax occlusion mapping (POM) uses a binary search to refine where the eye meets each stone. Directional micro-shadows trace the recessed mortar. | **Château de Langeais** · Sunlight picks out bevelled edges around the tyres and planter bases. **3.36 → 3.15 ms** (≈317 fps). |

Timings are median GPU times for each complete view in **v0.9.4 → v0.9.5**, measured on an RTX 2080 Ti with WebGPU at native **1920 × 1080** and 4× MSAA. The fps estimates divide 1,000 by the new GPU time in milliseconds. Actual driving frame rates also depend on CPU work and display limits.

### Where the illusion thins

Dry wheel tracks still look a little too silky in the foreground on Rue Thiers and around the bend beyond the plaza. A slightly higher minimum roughness and more visible grains of aggregate would give those strips a drier finish.

The stones take their apparent depth from the existing textures. To keep the paving stable in motion, the effect fades at shallow viewing angles and disappears beyond **21 m**.

All **188 of 188** tests passed. [Source changes · v0.9.4...v0.9.5](https://github.com/xLillium/cdlm-driver/compare/v0.9.4...v0.9.5) · 4 files changed, 527 insertions(+), 5 deletions(-)
