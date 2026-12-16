# v0.9.33 · Fast Cold Boot, Zero-Hitch PSO Precaching, Draw Batching & Render-Graph Optimization

[Drive Rue Thiers in daylight](https://cdlm-driver.vercel.app/?drive&place=thiers) · [Drive Pont suspendu at dusk](https://cdlm-driver.vercel.app/?drive&place=bridge&evening) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.33/compare.html)

[![The RIVE 37 GT parked beside Place du Kiosque and La Fringale at night, preserving full clustered LTC and practical lighting at nearly half the draw calls.](https://cdlm-driver.vercel.app/releases/v0.9.33/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.33/compare.html)

Load directly into [Place du Kiosque at night](https://cdlm-driver.vercel.app/?drive&place=kiosque&night) to feel the near-2× faster cold boot and responsive loading bar with zero browser freezes, then toggle rain with **G**, cycle cameras with **C**, and cross town down Rue Gambetta in native 1080p WebGPU with zero lazy pipeline stalls.

### What changed under the hood

| Bottleneck | Technique | Measured impact (native 1080p WebGPU) |
|---|---|---|
| Cold start took nearly a minute and locked the main thread for 13.8 s during world assembly. | Offload procedural surface rasters, verge fields, and triangle coverage into Web Workers (`raster-worker`, `coverage-worker`) with cooperative frame-budgeted survey yielding. | Cold ready fell **59.60 s → 31.41 s** (**-47.3%**); FCP **-60.5%**; longest loader freeze **13,840 → 645 ms** (**-95.3%**); longest boot task **13,824 → 357 ms** (**-97.4%**). |
| Heavy TSL lighting shaders bloated fragment WGSL and triggered lazy pipeline compilation on rain/mode switches. | Compact Vogel PCSS (`sun-splits`), forward clustered LTC (`clustered-lights`), and sky SH (`sky-ibl`) into literal WGSL helpers, deduplicate shared landmark finishes, and precompile real camera/HDR/rain kernels at startup. | Sync startup PSOs cut **97 → 28** (**-71.1%**), startup programs **641 → 605**, and runtime lazy shaders/PSOs dropped to **0** across launch, all 12 transitions, and 180 s of driving. |
| Downtown views submitted 660–1,066 separate draw calls and shaded hidden fragments behind foreground walls and coachwork. | Batch visible surveyed street triangles (`street-batch`), prime opaque vehicle depth before forward lighting (`vehicle-depth`), sort static street tiles front-to-back, and preselect shared survey uniform groups (`site-bindings`). | Draw calls dropped **45.7%–65.7%** (`thiers` **1,066 → 562**, `kiosquenight` **660 → 285**, `at1464nightrain` **898 → 308**), cutting night-rain `street` pass GPU time **11.29 → 9.69 ms**. |
| Inactive compute/RTT passes, automatic level-zero mipmap encoders, and unbounded WebGPU submissions caused stalls in rain. | Disable automatic mipmaps on level-zero compute `StorageTexture`s, fuse wet-depth Hi-Z dispatches, conservatively cull unseen Loire river reflection captures, reuse stationary practical clusters, skip zero-weight clearcoat/volumetric work, and bound in-flight WebGPU submissions to three frames. | 180 s live night-rain soak jumped **66.35 → 86.10 fps** (**+29.8%**), P95 fell **20.9 → 15.1 ms**, `>50 ms` stalls dropped **16 → 1** (**-93.8%**), and max hitch fell **305.6 → 52.6 ms** (**-82.8%**). |

### Cold start & mode transitions

| Metric | v0.9.32 | v0.9.33 | Change |
|---|---:|---:|---:|
| First Contentful Paint | 3,792 ms | **1,496 ms** | **-60.5%** |
| Cold boot ready | 59.60 s | **31.41 s** | **-47.3%** |
| Longest loader freeze | 13,840 ms | **645 ms** | **-95.3%** |
| Longest boot task | 13,824 ms | **357 ms** | **-97.4%** |
| Title → Play first submit / max | 81.2 / 69.4 ms | **32.6 / 29.9 ms** | **-59.9% / -56.9%** |
| Transition freezes >50 ms / worst | 1 (69.5 ms) | **0 (37.5 ms)** | **-100% / -46.0%** |
| Transition frames >16.67 ms | 238 | **42** | **-82.4%** |
| Runtime lazy pipelines (transitions + soak) | 1 | **0** | **Eliminated** |

### Three-minute live night-rain drive & native 1080p GPU

| Live 180 s night-rain soak | v0.9.32 | v0.9.33 | Change |
|---|---:|---:|---:|
| Average framerate (frames) | 66.35 fps (11,942) | **86.10 fps (15,498)** | **+29.8%** |
| P95 frame interval | 20.9 ms | **15.1 ms** | **-27.8%** |
| Longest hitch | 305.6 ms | **52.6 ms** | **-82.8%** |
| Gaps >16.67 ms / >25 ms / >50 ms | 2,855 / 97 / 16 | **335 / 76 / 1** | **-88.3% / -21.6% / -93.8%** |
| CPU callback median / P95 / max | 9.2 / 14.6 / 43.0 ms | **7.5 / 10.9 / 31.0 ms** | **-18.5% / -25.3% / -27.9%** |
| Steady-state VRAM / geometries | 2,873 MB / 501 | **2,850 MB / 493** | **Flat (-23 MB / -8)** |

| Native 1080p WebGPU view | Median GPU | P95 GPU | Draw calls | Frames >16.67 ms |
|---|---:|---:|---:|---:|
| [Rue Thiers · daylight](https://cdlm-driver.vercel.app/?drive&place=thiers) | 8.41 → **7.47 ms** (-11.2%) | 8.93 → **7.86 ms** | 1,066 → **562** (-47.3%) | **0** |
| [Pont suspendu · dusk](https://cdlm-driver.vercel.app/?drive&place=bridge&evening) | 7.17 → **6.48 ms** (-9.6%) | 7.63 → **7.12 ms** | 411 → **223** (-45.7%) | **0** |
| [Place du Kiosque · night](https://cdlm-driver.vercel.app/?drive&place=kiosque&night) | 11.71 → **9.39 ms** (-19.8%) | 12.20 → **9.77 ms** | 660 → **285** (-56.8%) | **0** |
| Rue Gambetta / Château · night rain | 15.66 → **13.34 ms** (-14.8%) | 16.22 → **13.69 ms** | 898 → **308** (-65.7%) | 1 → **0** |

Independent blind verification confirmed strict visual parity across all three matched native 1080p views with zero severe defects and zero prior-pillar regressions (**8/10**). All **261/261** unit tests passed, repeat Photo Mode captures matched **4/4** (`delta=0`, `unstable=0`), and a 60-second randomized live input stress test executed **124** actions across **8,660** frames with **0** console/WebGPU errors, **0** frames over 50 ms (**34.6 ms** max), and flat DOM count (**378 → 378**).

### Trade-offs and next steps

* One residual **52.6 ms** hitch occurred at 105.1 s on Rue Falloux during the 180 s night-rain soak (down from 16 hitches up to 305.6 ms in v0.9.32), and the densest 120–150 s Rue Gambetta window still produced localized 30–37.5 ms frames (while lifting average speed from 55.6 to 66.0 fps).
* Initial pre-GC JavaScript heap headroom starts higher (~440–480 MB during startup worker handoff) before settling cleanly to **301–321 MB** (**314 MB** at minute 3) with zero memory or resource growth.
* With the 3-pass performance campaign complete, the next cycle shifts back to a focused studio visual polish sweep across town micro-details.

[Source changes · v0.9.32...v0.9.33](https://github.com/xLillium/cdlm-driver/compare/v0.9.32...v0.9.33)
