# v0.9.34 · Studio Craft Sweep: Optical Rear Glass, Matte Dusk Asphalt, Flush Limestone Stoops, Transit Markings, Night Practical Roll-Off & Golden-Hour Riverbank Shadows

[Drive Château (Dusk)](https://cdlm-driver.vercel.app/?drive&place=chateau&dusk) · [Drive Rue Rabelais](https://cdlm-driver.vercel.app/?drive&place=rabelais) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.34/compare.html)

[![Château de Langeais at golden-hour dusk with crystal-clear RIVE 37 GT rear windscreen over saddle leather and matte dry curving asphalt (v0.9.34)](https://cdlm-driver.vercel.app/releases/v0.9.34/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.34/compare.html)

Drag across all eight matched native 1080p WebGPU views — from golden-hour dusk at the Château and Pont suspendu to Rue Rabelais, Avenue des Mistrais, Place Joseph Martin, Kiosque, Rue Thiers, and Cinéma Jean-Hugues Anglade — to inspect five targeted visual craft refinements built with zero performance regressions.

### What changed

| Visual gap addressed | Craft upgrade | Measured impact |
|---|---|---|
| Cool-blue Fresnel haze over cabin seats & silvery grazing sheen on dry dusk asphalt | Calibrated grazing-angle solar glass transmission (`src/solar-glass.js`, `src/coachwork.js`) and raised dry-asphalt grazing roughness (`src/road-craft.js`) while preserving wet-street puddles | Crystal-clear warm saddle leather across dusk/night views; authentically matte dry tarmac next to cobblestones |
| Hillside staircase ending short of the sidewalk on smooth turf & fuzzy footpath / flat oblique glazing | Extended surveyed limestone stoops flush to the sidewalk with chamfered *tuffeau* cheek curbs and tread wear (`src/stone-steps.js`, `src/residential-craft.js`), populated shaded bank grass (`src/grass.js`), deepened *Résidence Racan* oblique glazing (`src/civic-craft.js`), and sculpted compacted gravel footpath edges (`src/footpath.js`) | Flush stair-to-sidewalk masonry grounding across 1,162 stoops / 2,026 treads; crisp footpath borders and deeper apartment glazing |
| Off-center bright yellow `BUS` stencil & uniform repair-patch outlines | Centered the *Place Joseph Martin* `BUS` stencil inside the zigzag bay with matched asphalt-grain patina (`src/plaza-craft.js`) and modulated bituminous tar-seal mastic width organically around repair patches (`src/road-craft.js`) | Authentic Code de la route transit-bay framing and hand-poured mastic patch rims |
| Clipped pale limestone near bright emitters & subtle cinema movie-poster glow | Refined near-emitter limestone highlight shoulder rolloff (`src/stone-light.js`, `src/clustered-lights.js`) and added localized color-tinted LTC spill from backlit *Cinéma* movie posters (`src/poster-spill.js`, `src/practical-survey.js`) | Crisp paving-slab joints at *La Fringale* and ashlar mortar behind *Rue Thiers* wall lanterns; color-accurate cyan/rose/amber poster bounce with zero light leaks |
| Compact radial riverbank tree shadows at golden hour & flat-topped bend shrubs | Projected far-field canopy shadows directionally down-sun (`src/skylight.js`) and varied mid-distance shrub crown profiles (`src/thicket.js`, `src/woodland.js`) | Elongated rightward golden-hour shadows along the Loire right bank matching the low sun angle while keeping valley haze and scale intact |

Verified on native 1920×1080 WebGPU (4× MSAA): `263/263` unit tests pass, `0` violations across `163` source modules, `0` lazy runtime pipeline compilations across all 12 state transitions, `0` transition hitches `> 50 ms`, `111.09 fps` live night-rain soak (`p95 13.9 ms`, `0` frames `> 50 ms`), native 1080p GPU medians `7.78 ms` (`thiers`) and `13.59 ms` (`at1464nightrain`, `0` frames `> 16.67 ms`), Photo Mode `delta=0`/`unstable=0`, and a clean 60 s live fuzz pass (`116` actions, `8,624` frames, `0` errors, `0` hitches `> 50 ms`).

### Trade-offs and next steps

* Rear windscreen center glass is very transparent at golden hour while keeping rim reflections; a faint center-pane grazing sky tint could add subtle glass thickness in a future pass.
* Oblique *Résidence Racan* glazing gains stronger recession depth, with room for per-window blind/curtain variation later.
* Freestanding *ÉCLIPSE* poster amber spill stays gentler than the wall-mounted *LUEURS* and *LES ÎLES* stone-pier bounce.

[Source changes · v0.9.33...v0.9.34](https://github.com/xLillium/cdlm-driver/compare/v0.9.33...v0.9.34)
