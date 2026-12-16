# v0.9.35 · Physical Canopy Light Cookies, Volumetric Sunshafts, Warm Bounce Fill & Optical Lantern Gobos

[Drive Route de Lignières](https://cdlm-driver.vercel.app/?drive&place=south) · [Drive Rue de Tours](https://cdlm-driver.vercel.app/?drive&place=tours) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.35/compare.html)

[![Rue de Tours in Langeais with canopy-filtered dappled sunflecks, diagonal crepuscular shafts, and warm sub-canopy bounce across grass, sidewalk slabs, and the RIVE 37 GT (v0.9.35)](https://cdlm-driver.vercel.app/releases/v0.9.35/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.35/compare.html)

Drag across all three matched native 1080p WebGPU views — Rue de Tours, Route de Lignières, and Rue Thiers at night — to inspect physically carved tree-crown light cookies, aligned volumetric sun shafts, warm sub-canopy diffuse bounce, and optical wrought-iron street-lantern gobos.

### What changed

| Lighting gap addressed | Technique | Visible & FPS impact |
|---|---|---|
| Opaque, monolithic cool shadows beneath overhanging roadside tree canopies | Shadow-camera crown light cookies (`src/light-gobos.js`, `src/sun-splits.js`) with sun-aligned two-octave wind-swayed leaf-gap openings on tree crowns only, plus chlorophyll penumbra tinting strictly on partial transmission | Naturalistic warm dappled sunflecks across verges, sidewalks, asphalt, and vehicle bodywork with zero light leaks through solid buildings, bridges, or vehicles and zero open-sunlight darkening |
| Flat shaded undergrowth and overly thick clear-day canopy rays once sunflecks opened | Surveyed sub-canopy warm bounce fill (`src/light-gobos.js`, `src/skylight.js`) paired with calibrated clear-day canopy volumetric scatter (`src/volumetric-light.js`) | Airy, aligned diagonal crepuscular shafts piercing roadside canopies and warm stone/foliage bounce on shaded surfaces while preserving deep foliage blacks |
| Azimuthally uniform point street-lantern cones on close limestone facades | Trig-free 4-rib wrought-iron cage, lower bezel collar, and beveled-glass prism optical gobo (`lanternGobo` in `src/light-gobos.js`, `src/clustered-lights.js`, bounded 0.48–1.10, energy-conserving mean 0.973, fading cleanly over 4.9–8.25 m) | Subtle architectural lantern-frame sculpting near street lamps while preserving nocturnal limestone roll-off, LTC shopfront lights, and zero night-rain GPU cost regression |

Verified on native 1920×1080 WebGPU (4× MSAA): `269/269` unit tests pass (including deterministic cookie/gobo energy and gating tests in `tests/light-gobos.test.js`), `0` static violations across `164` source modules, `0` lazy runtime pipeline compilations across all 12 state transitions, `0` transition hitches `> 50 ms`, `100.29 fps` live night-rain soak (`p95 14.0 ms`), native 1080p GPU medians `7.81 ms` (`thiers`) and `13.60 ms` (`at1464nightrain`, `0` frames `> 16.67 ms`, identical draw budget `562`/`310`), and a clean 60 s live fuzz pass (`119` actions, `7,440` frames, `maxDt 48.6 ms`, `0` hitches `> 50 ms`, `dom 380→380`, `0` errors).

### Trade-offs and next steps

* Clear-afternoon volumetric sunbeams over the darkest tree crowns keep a gentle neutral scatter tint relative to warm ground sunflecks; subtle golden tinting and further raymarch smoothing can refine them in a future polish pass.
* Bright dappled sunlight grazing foreground bush silhouettes can make pre-existing foliage LOD alpha edges slightly more noticeable than under uniform shade.
* Nocturnal wrought-iron lantern gobos remain deliberately restrained on cobblestones so road legibility stays silky smooth.

[Source changes · v0.9.34...v0.9.35](https://github.com/xLillium/cdlm-driver/compare/v0.9.34...v0.9.35)
