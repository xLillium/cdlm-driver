# v0.9.32 · Frame-Budget Pacing, Zero-Churn Streaming & Long-Play Smoothness

[Drive Place du Kiosque at night](https://cdlm-driver.vercel.app/?drive&place=kiosque&night) · [Drive Rue Thiers in daylight](https://cdlm-driver.vercel.app/?drive&place=thiers) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.32/compare.html)

[![The RIVE 37 GT approaches the stone arch of the Pont suspendu as the railings cast long shadows across the road.](https://cdlm-driver.vercel.app/releases/v0.9.32/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.32/compare.html)

On the [Pont suspendu at dusk](https://cdlm-driver.vercel.app/?drive&place=bridge&evening), press **O** as the first long shadow crosses the RIVE’s roof to catch it in Photo Mode. Back on Place du Kiosque, switch to the bonnet camera with **C**, bring in the rain with **G** and watch the light from *La Fringale* slide across the paint as you pull away.

### Where the frame time went

| What hitched or churned | Technique | Measured impact |
|---|---|---|
| The first photograph could stop the car for nearly half a second. | Warm up the rendering paths for mode changes before the first switch. | The first frame in Photo Mode fell from **402.7 to 13.9 ms**. The longest took **27.7 ms**. |
| Several auxiliary cameras could ask for a fresh view on the same frame. | Stagger captures against the frame budget and reuse storage for WebGPU uniform ranges. | Across the drive, the longest main-thread callback fell from **138.2 to 37.8 ms**. |
| New traffic and grass added work as the car crossed town. | Use spatial grids to find nearby objects, reuse grass buffers and allocate the traffic pool up front. | The geometry count held at **501** through the middle of the drive. The previous build added **11**. |
| The HUD and minimap kept the browser busy between turns. | Reuse display elements and skip updates when their values stay put. | Style recalculations fell **99.0%**. The drive ended with **918 DOM nodes** after a peak of **954**. |
| Engine and road sounds kept adding targets to the Web Audio timeline. | Hold the current parameter value with `cancelAndHoldAtTime` before setting each new target. | `setTargetAtTime` calls fell from **67,160 to 20,041**. Each new target had one matching hold. AudioWorklet output stayed bit-identical in the determinism tests. |

### The first time you switch

We measured the production build on an RTX 2080 Ti at native **1920 × 1080**, WebGPU High with **4× MSAA**. Across the first-use checks, freezes over **50 ms** fell from **4 to 0**.

| Action | v0.9.31 | v0.9.32 | Reduction |
|---|---:|---:|---:|
| Title → Play · first submit | 52.7 ms | 25.6 ms | 51.4% |
| Open Photo Mode · **O** | 402.7 ms | 27.7 ms | 93.1% |
| Fast travel to the Château | 319.4 ms | 34.7 ms | 89.1% |
| Wet weather · **G** | 69.4 ms | 34.7 ms | 50.0% |
| Bonnet camera · **C** | 48.7 ms | 20.9 ms | 57.1% |
| Golden hour · **T** | 41.7 ms | 20.9 ms | 49.9% |

The longest launch frame fell from **48.6 to 27.8 ms**. Peak CPU time at launch fell from **47.2 to 20.5 ms**.

### Three minutes in the rain

We drove continuously at night for **180 seconds** with live audio, traffic, residents and trains running. Over **11,588 frames**, the number of gaps above **50 ms** fell **57.9%**. In the first minute it fell from **8 to 1**, and in the last from **8 to 0**.

| Live drive | v0.9.31 | v0.9.32 |
|---|---:|---:|
| Gaps over 50 ms | 19 | 8 |
| Gaps over 25 ms | 169 | 194 |
| Longest gap | 263.8 ms | 187.5 ms |
| Longest gap · first / last minute | 263.8 / 166.7 ms | 55.6 / 48.7 ms |
| CPU callback · median / P95 / P99 | 10.2 / 16.0 / 19.8 ms | 9.2 / 14.9 / 18.7 ms |
| Peak DOM nodes | 3,737 | 954 |
| Style recalculations / layouts | 11,538 / 3,885 | 111 / 775 |
| Peak JavaScript heap | 472.75 MB | 317.80 MB |
| Heap swing | 183 MB | 32 MB |
| Sampled allocations per frame | 452,125 B | 224,507 B |

### What the GPU drew

With the camera locked, **0 of 60 GPU frames** exceeded **16.67 ms** in each view. Timings are for v0.9.32. Draw calls and triangles run from v0.9.31 to v0.9.32.

| View | Median | P95 | Draw calls | Triangles |
|---|---:|---:|---:|---:|
| [Rue Thiers · daylight](https://cdlm-driver.vercel.app/?drive&place=thiers) | 8.21 ms | 8.72 ms | 1,160 → 1,064 | 6.90M → 4.63M |
| [Pont suspendu · dusk](https://cdlm-driver.vercel.app/?drive&place=bridge&evening) | 7.03 ms | 7.58 ms | 433 → 411 | 2.16M → 1.81M |
| [Place du Kiosque · night](https://cdlm-driver.vercel.app/?drive&place=kiosque&night) | 11.65 ms | 12.47 ms | 708 → 607 | 3.66M → 2.78M |
| Rue Gambetta / Château · night rain | 15.62 ms | 16.31 ms | 990 → 898 | 5.53M → 3.48M |

Repeat Photo Mode captures matched exactly in **4/4** checks (`delta=0`, `unstable=0`). Independent blind review found no visible regressions or severe defects in the three matched views (**7/10**). All **243/243** unit tests passed. The run logged no errors or warnings.

### Trade-offs and next steps

* On Rue Falloux the GPU queue stalled in bursts from **86.3 to 87.1 seconds**. The longest gap reached **187.5 ms** while CPU callbacks took **9.4–16.6 ms**.
* In the last minute downtown, gaps above **25 ms** rose from **121 to 152**. At 144 Hz, missing one more refresh takes a frame from **20.8 to 27.8 ms**. In the rainy Château view, fragment shading still limits the main `street` pass, which took **11.34 ms**.
* Warming up the renderer added **9 textures** and **47–49 MB** of video memory (**1.7%**). Video memory stayed flat during the drive. A cold start took **44.9 seconds**, about **21 seconds** of it compiling shaders and reflection pipelines.

First we’ll shorten cold starts by caching shaders and pipeline state ahead of time. Then we’ll batch draw calls and cut the work each fragment and each render pass has to do.

[Source changes · v0.9.31...v0.9.32](https://github.com/xLillium/cdlm-driver/compare/v0.9.31...v0.9.32) · 40 files changed, 986 insertions(+), 330 deletions(-)
