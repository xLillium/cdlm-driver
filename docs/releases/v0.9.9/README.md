# After nightfall

[Drive Rue Thiers at night](https://cdlm-driver.vercel.app/?place=thiers&night) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.9/compare.html)

[![The RIVE passes the lit shelves of Concept Optique and a pool of amber light outside Le Reinitas on Rue Thiers.](https://cdlm-driver.vercel.app/releases/v0.9.9/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.9/compare.html)

On [Rue Thiers](https://cdlm-driver.vercel.app/?place=thiers&night), drag across the shelves at *Concept Optique*, then look for the narrow strip of royal blue beside the shutter at *Le Reinitas*. Pick out the panels of the green door in the headlights at the [Château de Langeais](https://cdlm-driver.vercel.app/?place=chateau&night), then follow the silver edges of the clouds between the cables of the [Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge&night).

### From the shop windows to the Loire

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| White patches of glare hung around the lanterns. The blue `SPORT / LOTO` banner at *Le Reinitas* turned salmon. | The surveyed lanterns cast amber light at about 2400–2700 K. A Type V distribution shapes the pool below each lamp, with a soft halo in the humid air. | Light catches the edges of the cobbles and the banner keeps its royal blue. Rue Thiers averaged **7.892 ms** (≈127 fps), peaking at 8.795 ms. |
| Shop windows and upstairs rooms glowed the same flat orange. | Shelves, counters and rooms sit at different depths behind the glass. Their lights vary in colour temperature. | Look for the lit shelves at *Concept Optique*, the light behind the glass at *Allianz* and the warm counter behind the parasol at *Pâtissier Chocolatier*. |
| The headlights bleached the green door on Place Pierre de Brosse white. | The brightest part of the beam falls off more gently at close range. A depth test limits light scattering to the visible part of each beam. | The door panels show through the light. A faint red haze and a little reflected light soften the tail lights. The Château averaged **6.438 ms** (≈155 fps), peaking at 7.308 ms. |
| Clouds above the Loire looked flat against the night sky. | Light scatters through the volumetric clouds according to the direction of the moon. Each star takes its colour from its spectrum. | Silver-blue rims pick out the clouds around the bridge towers, with pinpoints of starlight in the gaps. The bridge averaged **5.095 ms** (≈196 fps), peaking at 5.915 ms. |

These changes are **WebGPU only**. The WebGL2 fallback is unchanged. In the daytime check, about 70 pixels differed by at most 1/255. All others matched. At native **1920 × 1080** on an RTX 2080 Ti, we measured 120 live frames per view. **0 of 360 exceeded 16.67 ms**. The table gives whole-view GPU times. The fps estimates divide 1,000 by the average GPU time in milliseconds. CPU work and display limits also affect driving frame rates.

### Where the illusion thins

* The clouds catch more moonlight than the Loire below them. Little of that silver-blue sheen reaches the water beside the bridge.
* Very little light bounces from the shop windows onto the café tables outside *Pâtissier Chocolatier*. The *Concept Optique* fascia and the *LOTO* sign also sit deep in shadow.
* The Type V IES curve approximates how the lanterns spread light. It may differ from a profile measured by the manufacturer.
* The bridge survey lists no hanging lanterns. The towers still rely on baked floodlighting.

[Source changes · v0.9.8...v0.9.9](https://github.com/xLillium/cdlm-driver/compare/v0.9.8...v0.9.9) · 12 source files changed, 566 insertions(+), 21 deletions(-)
