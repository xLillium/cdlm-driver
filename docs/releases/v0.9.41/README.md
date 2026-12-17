# v0.9.41 · Les Halles, le lac et La Fourchine

[Start at Les Halles](https://cdlm-driver.vercel.app/?place=halles) · [Drive the Clio to the lake](https://cdlm-driver.vercel.app/?car=clio&place=piscine) · [See the four comparisons in motion](https://cdlm-driver.vercel.app/releases/?v=v0.9.41&scene=1&motion=1)

[![Sunlight on the brick arches of Les Halles, with the church spire visible across the square](https://cdlm-driver.vercel.app/releases/v0.9.41/hero.jpg)](https://cdlm-driver.vercel.app/?place=halles)

Park by Place de l’Europe and press **F**. Walk under the arches of Les Halles, look up at the iron trusses, then turn back towards the library. You can now see across the square through a building that used to be a solid block.

### Eleven stops on the map

Press **M** and search for a place. Choose **Set GPS** to drive there or **Start here** to begin on the nearest public approach. Follow the dotted line on foot for the last few metres.

| Where to go | What to look for |
|---|---|
| [Les Halles](https://cdlm-driver.vercel.app/?place=halles) · [Bibliothèque municipale](https://cdlm-driver.vercel.app/?place=bibliotheque) | Find the fountain, then cross the square to the library entrance on the car park side. |
| [Piscine municipale](https://cdlm-driver.vercel.app/?place=piscine) · [Préau du lac](https://cdlm-driver.vercel.app/?place=preau&rain) | Look over the fence in Photo Mode for both 25 m pools. Walk under the timber shelter in rain and watch where the drops stop. |
| [Tennis du lac](https://cdlm-driver.vercel.app/?place=tennis) · [Camping municipal](https://cdlm-driver.vercel.app/?place=camping) | Step through the gate to see the two courts, then find the campsite reception and noticeboard. |
| [Carrefour Market](https://cdlm-driver.vercel.app/?place=carrefour&night) · [Station-service](https://cdlm-driver.vercel.app/?place=station) · [Galerie de la Fourchine](https://cdlm-driver.vercel.app/?place=galerie) | Follow the lights to the curved glass entrance. Drive between the pumps or park and walk past the shop windows. |
| [Mr.Bricolage](https://cdlm-driver.vercel.app/?place=brico) · [Point.P](https://cdlm-driver.vercel.app/?place=pointp) | Compare the retail frontage with the stacks of building supplies in the materials yard. |

The new sites cover 22 surveyed building footprints. Photographs and measurements guided the reconstruction. Some details, including the timber connections and shop interiors, are estimates. The library shows its earlier façade. The forecourt is driveable. Swimming, shopping and refuelling are scenery only.

[Compare with v0.9.40](https://cdlm-driver.vercel.app/releases/v0.9.41/compare.html). Each pair follows the same camera path at the same time of day, with the player car and moving traffic hidden.

### Driving and rendering

- The Clio now draws its coated panels, lamps and plates in one pass to prevent white flashes in motion. A controlled WebGPU test reproduced the pattern on the old build and cleared it on the new one. Direct confirmation in Chrome on a MacBook Pro is still pending.
- Guided driving anticipates tight bends and checks crossing traffic before accelerating. The RIVE completed three test routes and the Clio completed two, all without a collision.
- The renderer skips hidden leaf shading and rules out distant lights earlier. Grass placement reuses terrain calculations. The draw distances are unchanged.

All 350 automated tests passed. In three-minute night drives with traffic and rain at native 1920 × 1080 on an RTX 2080 Ti, the Clio averaged 81.8 fps and the RIVE averaged 78.6 fps on its repeat run. Both recorded 15.1 ms at the 95th percentile and 22.6 ms at the 99th. The first RIVE run missed the 60 fps target at the 95th percentile (22.4 ms). The Clio had one 75 ms frame on the bridge.

[Source changes · v0.9.40...v0.9.41](https://github.com/xLillium/cdlm-driver/compare/v0.9.40...v0.9.41)
