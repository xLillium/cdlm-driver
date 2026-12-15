# The colour of shade

[Drive Rue Thiers](https://cdlm-driver.vercel.app/?drive&quality=native&place=thiers) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.12/compare.html)

[![The teal RIVE 37 GT on Rue Thiers, with the shopfronts on the left in shade and Le Reinitas in full sun on the right.](https://cdlm-driver.vercel.app/releases/v0.9.12/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.12/compare.html)

On Rue Thiers, look up at the sunlit *tuffeau* above Le Reinitas, then across at the same pale stone in the shade above Concept Optique. Follow the colour of the paving up the walls of the [Mairie de Langeais](https://cdlm-driver.vercel.app/?drive&quality=native&place=mairie), then compare the warm plaster opposite the church on [Place Saint-Jean](https://cdlm-driver.vercel.app/?drive&quality=native&place=eglise) with the cool tops of the window sills.

### How sunlight crosses the street

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| On Rue Thiers the shaded shops and cobbles shared a cold blue-grey cast, even opposite a wall in full sun. | Half-resolution horizon-based indirect lighting (HBIL) tracks visible directions with a bitmask. It picks up reflected light from the nearest kerb out to **38 m**. | The stone above Allianz, Concept Optique and Audilab picks up the warmth of the opposite wall. The blue SPORT and LOTO signs stay crisp against the stone. Rue Thiers took **7.47 ms** on the GPU. |
| The long front of the Mairie looked slate-blue above a square of golden cobbles. | Four scales of radiance and linear depth let the same trace cover a doorway or a whole square. A second bounce spreads the reflected light further. | The paving warms the façade and the undersides of the trees on Place du 14 Juillet. The mansard roof keeps its cool slate colour. Mairie took **6.75 ms**. |
| Across from Saint-Jean-Baptiste, the house looked olive-grey even where it faced the sunlit church. | Bent normals track which parts of the sky are open to each surface. Horizon-based skylight occlusion replaces GTAO so the surveyed 3D skylight field is shaded only once. | The plaster between the shutters picks up the gold of the church wall. The sills and shaded asphalt still catch the blue of the sky. Église took **7.11 ms**. |

Real-time global illumination on **WebGPU** reuses the linear HDR colour, depth and bounce buffers. The compute passes build a screen-space pyramid at ½, ¼, ⅛ and ¹⁄₁₆ resolution without adding render targets. Three edge-aware cross-bilateral à-trous passes smooth the plaster without smearing light across the shutters or carrying old frames into the next turn. **ACES Filmic** and the WebGL2 fallback are unchanged.

### How it ran

Native **1920 × 1080** · WebGPU · 4× MSAA · RTX 2080 Ti. The table gives whole-frame GPU medians. Across town and bridge views those medians ranged from **4.72 to 7.93 ms**, including **6.03 ms** at the Château. The lighting passes alone took **0.71–1.36 ms** at the median and peaked at **2.242 ms** across 480 samples.

Town and bridge runs recorded **87–117 fps**. On the wooded southern approach the GPU median rose to **12.74 ms**. GPU work stayed below 16.67 ms, but the browser still presented some frames late on that approach. Across all runs **83 of 3,360 intervals exceeded 16.67 ms**. All 188 unit tests passed.

### Where the illusion thins

* On tall shaded walls the warmth reaches the top floor a little too evenly. More cool skylight near the eaves and chimneys would give the upper storeys more depth.
* The shade under the RIVE, inside doorways and beneath the eaves is still gentle. The vivid shop signs lend very little of their colour to the surrounding stone.

[Source changes · v0.9.11...v0.9.12](https://github.com/xLillium/cdlm-driver/compare/v0.9.11...v0.9.12) · 2 source files changed, 442 insertions(+), 27 deletions(-)
