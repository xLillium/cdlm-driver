# v0.9.45 · From Les Halles to the Loire

[Visit the guinguette](https://cdlm-driver.vercel.app/?place=guinguette) · [Watch the nine comparisons](https://cdlm-driver.vercel.app/releases/?v=v0.9.45&scene=1&motion=1)

[![The timber guinguette and its string lights beside the towpath in Langeais](https://cdlm-driver.vercel.app/releases/v0.9.45/hero.jpg)](https://cdlm-driver.vercel.app/?place=guinguette)

### Two stops on the Loire

Pick **Guinguette Langeais-Loire** on the map. The car stops on the road above the river. Press **F** and follow the path down to the wooden steps. From the bar you can look across the towpath to the smaller terrace. [Come back after dark](https://cdlm-driver.vercel.app/?place=guinguette&night) to see the lights along the roof and over the tables.

At the [Cale du port de Langeais](https://cdlm-driver.vercel.app/?car=clio&place=cale), walk down the levée to the slipway. A *toue cabanée* and a smaller *futreau* share a mooring downstream of the bridge. Watch the two hulls rock at different rates against the stone towers.

### From the stalls to the lake

At the [Sunday market](https://cdlm-driver.vercel.app/?place=marche), look for the red enamel scale beside the pears, baskets of baguettes and checked linen hanging over the bakery counter. Across town, look at what people carry, from a shopping bag or a book to an espresso cup.

Walk behind reception at the [municipal campsite](https://cdlm-driver.vercel.app/?place=camping) to find a two-tone caravan, folding chairs, a camp kitchen and two tents. The bicycle outside the [pool](https://cdlm-driver.vercel.app/?place=piscine) now has a fitted saddle, mudguards and a leather pannier. At La Fourchine, follow the hoses around the [fuel pumps](https://cdlm-driver.vercel.app/?car=clio&place=station) and look through the wire baskets under the [trolley shelter](https://cdlm-driver.vercel.app/?place=carrefour).

Use WebGPU for the new river stops, campsite pitches and Sunday market. Keep traffic on to see the visitors. We used Baku and Blender to make the models offline. The paths and sites follow the survey. The boats, furniture, merchandise and other movable details are our interpretation. [Modelling notes and references](https://github.com/xLillium/cdlm-driver/blob/v0.9.45/blender_src/baku/README.md)

### Checks

All 384 tests and the map checks passed. Both cars have routes to the new stops, and the walking tests cover the trip from each car to each destination and back. The nine gallery clips use identical camera paths for all 1,013 frames per version on WebGPU Ultra at 1920 × 1080.

In 11 short WebGPU checks at 1920 × 1080 on an RTX 2080 Ti, the slowest scene averaged 85.6 fps at native resolution and 68.6 fps on Ultra. Frame times exceeded 16.67 ms on 15 of 3,673 frames at native resolution and 27 of 2,329 on Ultra. The campsite was the heaviest scene, with a 95th percentile frame time of 22.4 ms on Ultra.

[Changes since v0.9.44](https://github.com/xLillium/cdlm-driver/compare/v0.9.44...v0.9.45)
