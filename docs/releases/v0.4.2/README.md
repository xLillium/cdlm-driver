**Shader updates for fixed scenery ran 10.8× faster on WebGL2 and 4.7× faster on WebGPU.** That saved 0.619 ms and 0.259 ms per frame across five views. We found no evidence of a 10× speedup for the whole game.

[**Explore all five views**](https://cdlm-driver.vercel.app/releases/v0.4.2/costs.html) &nbsp; · &nbsp; [Drive Rue Falloux](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit) &nbsp; · &nbsp; [Open the route chart](https://cdlm-driver.vercel.app/releases/v0.4.2/comparison.jpg)

[![The château view with the time spent preparing scenery and sending vehicle lights, plus the complete cockpit test](https://cdlm-driver.vercel.app/releases/v0.4.2/costs.jpg)](https://cdlm-driver.vercel.app/releases/v0.4.2/costs.html#webgl/castle)

Switch between WebGPU and WebGL2 in the report. Try the **[bridge](https://cdlm-driver.vercel.app/releases/v0.4.2/costs.html#webgpu/bridge)** with the river reflection, then the **[cockpit in the rain](https://cdlm-driver.vercel.app/releases/v0.4.2/costs.html#webgl/falloux)** with a rear-view mirror and wheel spray. The road test below each view stays on the same 183 m route.

### Where the extra work came from

On Rue Gambetta, the RIVE faces the château through a street full of shopfronts. The previous WebGL2 build sent **41 copies** of the same vehicle lighting data to the graphics card. Roads, shopfronts and the RIVE now share one copy per view. That cut CPU submission for those writes from **15.00 to 0.31 µs**. Even a **48.0×** gain there saves just **0.0147 ms**.

The bigger saving came from skipping repeated calculations for buildings and trees. The renderer used to look up material values on every draw even when it could reuse data already on the GPU. It still refreshes the data when a road gets wet, a shop lights up or a shadow map changes. Moving vehicles keep their full updates.

| CPU time preparing fixed scenery | v0.4.1 | v0.4.2 | Time saved per frame |
|:---|---:|---:|---:|
| WebGPU | 0.330 ms | 0.071 ms | **0.259 ms** |
| WebGL2 | 0.682 ms | 0.063 ms | **0.619 ms** |

These times cover the CPU work to prepare shaders for fixed scenery with reusable material data. Each location gets equal weight. The game still has to prepare the moving actors, draw the geometry, shade the pixels and present the frame.

### The drive from Rue Pierre de Ronsard to Rue Falloux

| 183 m in the rain | Median fps | CPU P95 | Late / total | Worst |
|:---|---:|---:|---:|---:|
| WebGPU · v0.4.1 | 138.16 | 9.1 ms | 10 / 8,385 | 20.9 ms |
| WebGPU · **v0.4.2** | 133.73 | 10.0 ms | 44 / 8,122 | 27.8 ms |
| WebGL2 · v0.4.1 | 100.15 | 13.2 ms | 579 / 5,853 | 34.7 ms |
| WebGL2 · **v0.4.2** | 104.65 | 10.8 ms | 563 / 6,133 | 34.9 ms |

**The 60 fps floor still fails.** WebGL2’s 95th-percentile game time fell by 18%. WebGPU’s rose by 10%. Five runs per version and renderer showed enough variation that these figures alone cannot establish a lasting change in frame rate.

The slowest WebGL2 drive in v0.4.2 had **103 consecutive late frames** across 43 m of Rue Falloux. That stretch lasted **2.53 seconds**. Only five of the 510 late intervals on this drive followed a game callback longer than 16.67 ms. Delays between callbacks matter too.

The first two v0.4.2 drives account for **554 of the new build’s 607 late intervals**. The GPU still showed 48% usage just after the first two baseline drives ended. Other workloads may have affected these numbers. We kept every interval. The next four WebGPU drives stayed in budget for all 7,019 intervals.

### A second test matched the RIVE’s position step by step

In a separate test, both versions stayed in memory. They took turns driving 60 simulation ticks at a time. Speed, route distance and triangle counts matched at **all 1,544 steps** on each renderer.

| Median game callback | v0.4.1 | v0.4.2 | Blocks that got faster |
|:---|---:|---:|---:|
| WebGPU | 7.1 ms | **6.7 ms** | 18 of 26 |
| WebGL2 | 7.5 ms | **6.4 ms** | 23 of 26 |

The WebGPU build submitted one extra draw on 751 steps, an increase of 0.11% over the route. WebGL2 draw counts matched exactly. Two copies of v0.4.2 also differed by one draw on 47 WebGPU steps with identical triangle counts. The paired test uses a synthetic clock and cannot measure delivered fps.

<details>
<summary>Image checks, test conditions and downloads</summary>

- All 20 production drives finished with no collisions, console warnings or errors. Both builds used the RIVE, traffic, sound, rain, a cockpit mirror and High at 1920 × 1080 on Chromium 160 with an RTX 2080 Ti and Ryzen 7 3800X.
- Each pair ran on the same road. The order of the builds reversed between pairs. FPS is the median of five averages. CPU P95 is the median of five 95th-percentile game callback times. The worst interval and late count include all five drives. Browser callbacks are a proxy for displayed frames.
- In separate diagnostics, each view uses the median of three sessions. Each scenery session timed 180 frames after 32 warm-up frames. The CPU submission test replayed every captured vehicle lighting write on its original buffer. It excludes GPU execution. These tests are separate from the driving results.
- Across **36 image pairs**, 1,983 of 74,649,600 pixels changed by one level out of 255. None changed by more. **43,238** full rechecks of scenery draws found no unexpected changes to the graphics buffers. Another 24 lighting scenes checked the RIVE’s beams, oncoming cars, brake lights, daylight and empty streets.
- All **141 unit tests** passed, along with map, traffic, walking and route checks. Resolution, traffic density, weather and the simulation rate are unchanged.

[Download the offline report and every timing row](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.2/Langeais-v0.4.2-captures-and-timings.zip) · [Check the numbers](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.2/checks.json) · [Reproduce the tests](https://github.com/xLillium/cdlm-driver/blob/v0.4.2/docs/frame-times.md#measure-one-change-at-three-scales) · [Compare the code](https://github.com/xLillium/cdlm-driver/compare/v0.4.1...v0.4.2)

Open `stills/costs.html` beside its images for the interactive report. The `timings` folder holds the 20 CSVs. The `instruments` folder separates the measured subsystems from the complete game.

</details>
