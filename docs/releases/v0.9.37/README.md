# v0.9.37 · WebGPU Multi-Scale GTAO, Multi-Bounce AO & Micro-Crevice Contact Grounding

[Drive Château de Langeais](https://cdlm-driver.vercel.app/?drive&place=chateau) · [Drive Rue Falloux in rain](https://cdlm-driver.vercel.app/?drive&place=falloux&weather=rain) · [Matched views](https://cdlm-driver.vercel.app/releases/v0.9.37/compare.html)

[![Château de Langeais approach and shadowed café terrace with multi-scale WebGPU GTAO and micro-crevice contact grounding (v0.9.37)](https://cdlm-driver.vercel.app/releases/v0.9.37/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.37/compare.html)

Drag across the frame on the Château de Langeais approach (`chateau`), overcast rainy Rue Falloux (`fallouxrain`), and golden-hour Place du 14 Juillet (`pelletdusk`) to inspect three-slice analytic Ground-Truth Ambient Occlusion (GTAO), native-resolution micro-crevice contact grounding, Jimenez multi-bounce color preservation, and wet-cavity specular occlusion—while eliminating wide-radius halo bleed across plaster facades, parked coachwork, and tree canopies.

### What changed

| What looked ungrounded or muddy | Technique | Visible & 1080p60 impact |
|---|---|---|
| Half-resolution blurred sky occlusion left café furniture, bollards, doorsteps, parked-car undersides, and hero rear diffuser slightly floating while smearing wide grey halos across plaster walls, parked doors, and foliage | Ground-Truth Ambient Occlusion (`GTAO`, `src/gtao-craft.js`, `src/gi-craft.js`, `src/optics.js`): three-slice analytic cosine-weighted horizon integration with staggered radial strata, thin-silhouette reach falloff, and narrow 3x3 plane/normal edge-stopping bilateral filtering reusing existing StreetGI compute storage | Eliminates muddy outer wall halos and canopy blotching while anchoring parked cars, café chairs, planters, bollards, and architectural reveals into natural 3D depth with 0 new storage allocations and 0 lazy runtime pipelines |
| Sub-meter ground seams, curb gutters, doorstep creases, and tire/diffuser overhangs sat below half-resolution grid detail | Native-Resolution Micro-Crevice Contact Grounding (`Ambient Occlusion (AO)`, `src/gtao-craft.js`): 1080p full-resolution four-sector micro-horizon depth sampling with grazing-angle weighting and silhouette-derivative rejection | Sharpens pixel-exact contact shadows along granite curb gutters, stone bollards, chair legs, doorsteps, bike racks, and vehicle undercarriages while keeping direct sunlight, headlights, and clustered practical lights untouched |
| Linear scalar occlusion dulled pale tuffeau limestone and damp crevices toward flat grey while leaving recessed wet paving slightly bright | Jimenez Multi-Bounce AO & Wet-Cavity Specular Occlusion (`src/gtao-craft.js`, `src/skylight.js`, `src/wet-street.js`): albedo-aware multi-bounce visibility curve plus rough-lobe cavity sheen attenuation gated off open mirror pools and glass | Preserves warm honey-limestone saturation inside deep masonry reveals and deepens damp curb crevices without diminishing wet puddle reflections, taillight glow, or curved automotive glass reflections (`thiers` 8.49 ms, `at1464nightrain` 14.38 ms median, 0 frames > 16.67 ms) |

**Verified:** `verify:fast` clean across 167 modules (0 violations), `286/286` unit tests (8 new GTAO tests covering analytic arc integration, silhouette reach falloff, multi-bounce color preservation, and wet-cavity specular gating), production build clean, `0` lazy runtime WebGPU pipelines (pre-warmed in `src/warmup.js`), Photo Mode `delta=0`/`unstable=0`, HDR peak `1.028`, native 1080p WebGPU GPU `thiers` 8.49 ms / `at1464nightrain` 14.38 ms median (`0/31` frames > 16.67 ms), live driving soak 101.22 fps (`0` >50 ms hitches), and 60 s live stress pass (`117` actions, `8,466` frames, max `34.9 ms`, `0` errors).

### Trade-offs and next steps

* Removing broad-radius AO bleed inside the hero cockpit leaves the cognac leather seat backs slightly warmer/brighter behind the intact rear windscreen in overcast rain and dusk; restoring subtle interior cabin-cavity darkening is queued for a future polish pass.
* Under 200% zoom along the damp dark-grey lower wall plinth on Rue Falloux, very faint low-amplitude AO mottling remains unobtrusive at 100% scale and can be smoothed further with a slightly tighter grazing-plinth bilateral kernel.

[Source changes · v0.9.36...v0.9.37](https://github.com/xLillium/cdlm-driver/compare/v0.9.36...v0.9.37)
