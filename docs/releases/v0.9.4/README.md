# Summer on the verge

[Drive Route de Lignières](https://cdlm-driver.vercel.app/?drive&place=south) · [Allée du Lac](https://cdlm-driver.vercel.app/?drive&place=lake) · [Allée du Champ de la Motte (dusk)](https://cdlm-driver.vercel.app/?drive&place=motte&evening) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.4/compare.html)

[![A teal RIVE 37 GT on Route de Lignières, with summer grass rising from the edge of the road into the shade of the trees.](https://cdlm-driver.vercel.app/releases/v0.9.4/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.4/compare.html)

On Route de Lignières, ease a wheel onto the verge and watch the grass bend under the car and spring up behind it. Follow the tall seed heads around the bend on Allée du Lac, then switch to dusk on Allée du Champ de la Motte to see how low the grass grows beside the houses.

### From the asphalt to the hedge

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| The verge looked flat even close to the car. | **Grass instancing** draws tufts of curved, tapered 3D blades at several levels of detail. Summer seed heads mix with white wild carrot umbels (*Daucus carota*), yellow *Hypericum* flecks and blue chicory (*Cichorium*). | Individual blades break up the edge of the sandy shoulder. **125.0 fps** on Allée du Lac. |
| A mown lawn and a wild roadside had much the same profile. | **Procedural scattering and biome rules** follow *fauchage raisonné*, keeping the asphalt margin short and letting grass grow taller in steps towards the hedge. Residential lawns stay cropped. `net.contact` checks the surveyed triangle beneath each tuft. | A short strip runs along the road with taller growth behind it. **105.4 fps** on Route de Lignières. |
| The verge stood still as the car passed. | **Vertex wind** carries gusts across the Loire valley in two dimensions, in sync with `stage.wind`. **Grass interaction** bends blades around the RIVE 37 GT’s chassis and wheels. | Gusts travel through patches of grass and the wheels part the blades. **103.5 fps** driving on Route de Lignières. |
| Grass in the shade looked painted onto the ground. | **Terrain blending** matches the tufts to the ground beneath them. Translucent blades let low sunlight through from behind. | Backlit tips stand out against the darker turf beside the houses. **224.0 fps** on Allée du Champ de la Motte at dusk. |

These are full-build frame rates measured over **360 frames per spot** with WebGPU at native **1920 × 1080** on an RTX 2080 Ti. The Mairie measured **181.9 fps**, the Château **134.6 fps** and the bridge **229.3 fps**. The runs produced no errors or warnings.

All **183 of 183** unit tests passed. All **159,487** submitted grass instances landed on surveyed `ground` triangles (`code === 1`), keeping roads, curbs, sidewalks, walls, bridges and riverbanks clear.

### Where the illusion thins

Dense 3D blades fade into the terrain by about **72 m**. The grass springs back immediately behind the wheels, so tyres leave no lasting tracks.

- **Allée du Lac** has a wide, smooth apron of bare sand near the bend and around the lone dark trunk. A few tufts creeping in from the meadow would soften that boundary.
- **Route de Lignières** has a slightly straight left verge. Stop the car and a faint repeating pattern emerges in the nearest blades.
- **Allée du Champ de la Motte** loses some detail in the foreground at dusk. The turf in deep hedge shadow could use a little more light.

[Source changes · v0.9.3...v0.9.4](https://github.com/xLillium/cdlm-driver/compare/v0.9.3...v0.9.4) · [src/grass.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.4/src/grass.js) · [src/terrain.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.4/src/terrain.js) · [src/woodland.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.4/src/woodland.js) · [src/foliage-shading.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.4/src/foliage-shading.js) · [src/stage.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.4/src/stage.js) · 5 files changed, 635 insertions(+), 31 deletions(-)
