# Where the rain settles

[Drive Château de Langeais](https://cdlm-driver.vercel.app/?place=chateau&rain) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.8/compare.html)

[![The red château sign catches in a kerbside puddle as the teal RIVE passes the café on Place Pierre de Brosse.](https://cdlm-driver.vercel.app/releases/v0.9.8/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.8/compare.html)

At the Château, drag across the red sign reflected in the gutter, then look under the café parasols for a patch of drier stone. Follow the strips of sky along the left lane of the [Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge&rain), then switch to [Rue Thiers at night](https://cdlm-driver.vercel.app/?place=thiers&night&rain) and trace the gold lantern light between the cobbles.

### From the crown of the road to the kerb

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| On the bridge, the whole road acted like one mirror. | A drainage model follows the crown of each road mapped in OpenStreetMap. Water collects in wheel ruts and gutters. | Dark stretches of damp tarmac break up the reflection of the arch. The bridge averaged **5.06 ms** (≈198 fps), peaking at 5.60 ms. |
| The RIVE left an upside-down copy of its `37 · GT` plate and tail-light rings on the road. | A WebGPU compute pass builds a hierarchical depth map (Hi-Z) for screen-space reflections. The cone used to blur each reflection widens with surface roughness. | Two soft streaks of red trail the car. At the Château the full view averaged **6.53 ms** (≈153 fps), peaking at 7.14 ms. |
| Exposed *pavés* looked as dry as the stones under the awning. | Porous stone darkens where rain reaches it. Water pools in mortar joints, wind slants the rain and drops send small ripples across deeper pools. | On Rue Thiers, lantern light picks out the wet joints along the pavement. The night view averaged **8.23 ms** (≈122 fps), peaking at 8.34 ms. |

These changes are **WebGPU only**. Dry scenes are unchanged. At native **1920 × 1080** on an RTX 2080 Ti, the rain effects together added **0.25–0.52 ms** on average over v0.9.7 depending on the view. We measured 60 live frames per view. **0 of 180 exceeded 16.67 ms**. The table gives whole-view GPU times. The fps estimates divide 1,000 by the average GPU time in milliseconds. CPU work and display limits also affect driving frame rates.

### Where the illusion thins

* The deepest pools can look too still in heavy rain. Look at the lower-left gutter by the Château, the left lane of the bridge and the near right pavement on Rue Thiers.
* Halfway across the bridge, the bright sky in the puddles can cut sharply into the darker tarmac.
* In the shadow of the bollard outside *Le Reinitas*, the wet stone goes almost charcoal.
* Screen-space reflections lose anything that slips out of the camera’s view.

[Source changes · v0.9.7...v0.9.8](https://github.com/xLillium/cdlm-driver/compare/v0.9.7...v0.9.8) · 5 source files changed, 312 insertions(+), 86 deletions(-)
