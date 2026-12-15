# Ville Fleurie

[Drive Place du 14 Juillet](https://cdlm-driver.vercel.app/?drive&quality=native&place=mairie) · [Drive Rue Thiers](https://cdlm-driver.vercel.app/?drive&quality=native&place=thiers) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.13/compare.html)

[![The teal RIVE 37 GT on Place du 14 Juillet beside fresh red and lavender municipal flowerbeds, a scrolled lamp hanging basket, timber bench, slatted bin and flush cast-iron drains.](https://cdlm-driver.vercel.app/releases/v0.9.13/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.13/compare.html)

Start on Place du 14 Juillet beside the curbed lawns and follow the lamp-post basket, oak bench and cast-iron grates across the cobbles. Turn onto [Rue Thiers](https://cdlm-driver.vercel.app/?drive&quality=native&place=thiers) for the first-floor window boxes and blue enamel street plaque, then head up to [Place Pierre de Brosse](https://cdlm-driver.vercel.app/?drive&quality=native&place=chateau) above *Pâtissier Chocolatier*.

### What lines the streets now

| What looked bare | Technique | Visible & FPS impact |
|---|---|---|
| The curbed turf islands on Place du 14 Juillet were empty flat lawns with bare verges and lamp poles. | Surveyed 3D obstacle clearance scans all landmark meshes, batches and quarter solids before planting curved-blade seasonal flowerbeds (*Carmin*, *Corail*, *Alysse*, *Lavande*, *Buis*) in cut mulch beds, scrolled wrought-iron lamp baskets, slatted oak benches and civic litter bins. | Vibrant seasonal colour fills both square islands with contact-grounded furniture and zero pole or hedge clipping. Place du 14 Juillet took **7.88 ms** (+0.23 ms vs `v0.9.12`). |
| Rue Thiers lacked residential floral detail, street signage and carriageway hardware. | Ray-verified balcony *jardinières* seat directly onto surveyed iron guardrails and stone sills, joined by a lamp hanging basket, a canvas-baked blue enamel `RUE THIERS` plaque, bay-tree terracotta shopfront pots and flush cast-iron manholes and kerb storm grates seated to the local surface tangent. | Commercial facades read as a lived-in Touraine town street while keeping every doorway, guardrail and downpipe clear. Rue Thiers took **8.22 ms** (+0.43 ms). |
| Place Pierre de Brosse's cobbles and upper balconies had no drainage hardware or floral accents. | Flush embossed `L` cast-iron manhole covers, slatted cobblestone gutter grates, a wrought-iron wall hanging basket and terracotta balcony/windowsill troughs dress the approach without crowding the Château bollards. | Ground-level cobbles gain crisp ironwork punctuation and upper facades gain warm floral rhythm. Château took **6.68 ms** (+0.50 ms). |

All new props share instanced WebGPU batches per district with procedural iron/terracotta/oak roughness variation, wetness sync, wind-swayed foliage and soft contact-shadow discs — running right on top of `v0.9.12`'s real-time WebGPU global illumination.

### How it ran

Native **1920 × 1080** · WebGPU · 4× MSAA · RTX 2080 Ti. Matched whole-frame GPU medians: **7.88 ms** (`mairie`, ~127 fps), **8.22 ms** (`thiers`, ~122 fps), and **6.68 ms** (`chateau`, ~150 fps) — adding **0.23–0.50 ms** over `v0.9.12`. All **188 of 188** unit tests passed.

### Where the illusion thins

* Close to the foreground curb on Place du 14 Juillet, the dark oval mulch patches under the nearest flower drifts read slightly crisp against the bright turf.
* Adding subtle ivy and seasonal boxes along Rue Gambetta and the station parvis is left for a later pass.

[Source changes · v0.9.12...v0.9.13](https://github.com/xLillium/cdlm-driver/compare/v0.9.12...v0.9.13) · [src/streetscape-craft.js](https://github.com/xLillium/cdlm-driver/blob/v0.9.13/src/streetscape-craft.js) · 2 source files changed, 938 insertions(+)
