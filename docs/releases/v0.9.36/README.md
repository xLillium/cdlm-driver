# v0.9.36 · Loire River-Basin Exponential Height Fog, Surveyed Chimney Woodsmoke & Golden-Hour Valley Haze

[Drive Pont suspendu at dusk](https://cdlm-driver.vercel.app/?drive&place=bridge&time=dusk) · [Drive Route de Nantes at dusk](https://cdlm-driver.vercel.app/?drive&place=loire&time=dusk) · [Matched views](https://cdlm-driver.vercel.app/releases/v0.9.36/compare.html)

[![Pont suspendu de Langeais at golden hour with layered Loire river-basin height mist and sunlit valley haze (v0.9.36)](https://cdlm-driver.vercel.app/releases/v0.9.36/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.36/compare.html)

Drag across the frame on the Pont suspendu (`bridgedusk`), Route de Nantes floodplain (`loiredusk`), and Kiosque / La Fringale (`kiosquenight`) to inspect the wind-drifted exponential height mist over the Loire basin, golden-hour sunlit valley aerosol haze, surveyed rooftop hearth woodsmoke plumes, and cool-night twin exhaust condensation—while foreground bridge masonry, asphalt, RIVE 37 GT curved rear glass, and distant Loire coteaux ridges stay razor-crisp.

### What changed

| What looked flat or static | Technique | Visible & 1080p60 impact |
|---|---|---|
| Uniform river-valley air over the Loire channel and floodplain meadows without low-lying water-hugging mist ribbons | Exponential Height Fog & Height Fog (`src/valley-mist.js`, `src/optics.js`): 3D-turbulence-sculpted, wind-advected mist stratified strictly below 9.5 m over the sloping Loire plane and permeable floodplain hollows with Henyey-Greenstein forward solar scatter, 18–38 m near-camera clear zone, and zero thinning of distant ridge aerial perspective | Luminous golden mist hugs the sunlit left Loire reach, weaves softly past bridge piers and shoreline poplars, and pools across the Route de Nantes meadow hollow at 0.08–0.10 ms on dusk/night views and 0.000 ms in downtown night-rain |
| Bare rooftop brick chimneys across Langeais at dusk and night with no hearth life or cool-air exhaust presence | Smoke / Fire Simulation (`src/chimney-smoke.js`, `src/roof-seams.js`, `src/mist.js`): single-draw instanced curl-advected woodsmoke plumes anchored to 31.3% of real surveyed residential chimney flues (including La Fringale and hillside cottages) plus restrained cool-night RIVE 37 GT twin exhaust condensation, soft depth-faded and capped below bloom | Golden-backlit hearth plumes rise from hillside and distant town chimneys at dusk, moonlit/lamp-warmed woodsmoke curls above La Fringale at night, and subtle asymmetrical exhaust wisps drift behind the quad tailpipes without obscuring badging or diffuser fins |
| Dry sunlit valley corridors lacking low-angle golden atmospheric aerosol layering | Dust / Haze (`src/valley-mist.js`): warm golden-hour valley aerosol veil integrated with river-basin height stratification and sub-bloom HDR clamping (< 1.05) | Deepens multi-plane separation across the Loire valley and floodplain horizon while keeping foreground deck shadows, RIVE coachwork, rear glass reflections, and nocturnal practical lighting completely intact |

**Verified:** `verify:fast` clean across 166 modules (0 violations), `278/278` unit tests (9 new tests covering height-fog stratification, clear-zone gating, chimney flue extraction/sparsity determinism, and sub-bloom clamping), production build clean, `0` lazy runtime WebGPU pipelines (warmed in `src/warmup.js`), `4/4` Photo Mode checks `delta=0`/`unstable=0`, native 1080p WebGPU GPU `thiers` 8.08 ms / `bridgedusk` 6.91 ms / `loiredusk` 9.92 ms / `kiosquenight` 9.97 ms / `at1464nightrain` 14.08 ms median (`0/35` frames > 16.67 ms), live soak 107.24 fps (`0` >50 ms hitches), and 60 s live stress pass (`115` actions, `8,471` frames, max `27.8 ms`, `0` errors).

### Trade-offs and next steps

* Where the foreground-left Route de Nantes chimney plume crosses sunlit hillside tree foliage, faint single-pixel depth stipple from alpha-tested leaves can peek through the smoke bend under close zoom.
* On the shadowed right side of the Pont suspendu, the river-basin mist softly extends across the nearer water band slightly muting foreground ripple contrast; tightening near-water roll-off will keep foreground ripples even crisper.
* At La Fringale night, the lowest few pixels of the chimney plume right at the terracotta flue mouth stay slightly narrow and warm-tinted before fanning into the moonlit clouds.

[Source changes · v0.9.35...v0.9.36](https://github.com/xLillium/cdlm-driver/compare/v0.9.35...v0.9.36)
