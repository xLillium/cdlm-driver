**The Rue Falloux drive allocated 32% fewer JavaScript bytes per frame on WebGPU and 29% fewer on WebGL2.** All three WebGPU cockpit runs stayed within the 60 fps budget. The long night tours still hit visible pauses.

[**Drive Rue Falloux**](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit) &nbsp; · &nbsp; [Inspect the night tours](https://cdlm-driver.vercel.app/releases/v0.4.1/drive.html) &nbsp; · &nbsp; [Ride to the château](https://cdlm-driver.vercel.app/?tour&rain&night)

The new link puts you behind the wheel at 23:30 with the wipers running. Hold **↑** to roll past the lit windows and press **C** for a view of the spray behind the RIVE. **O** freezes the car for a photograph.

[![Frame intervals along the route from the south bank to the château, with late frames in orange](https://cdlm-driver.vercel.app/releases/v0.4.1/tour.jpg)](https://cdlm-driver.vercel.app/releases/v0.4.1/drive.html)

**Open the chart** to switch between WebGPU and WebGL2. Select a version to jump to its longest frame. **Next late** visits every interval over 16.67 ms, even if several fall in one bar. The arrow keys step a single frame at a time.

### Behind the wheel for 183 metres

| Cockpit run | Bytes allocated / frame | CPU time at P95 | Late / total | Worst |
|:---|---:|---:|---:|---:|
| WebGPU · v0.4.0 | 390,069 | 9.2 ms | **0 / 4,972** | 15.1 ms |
| WebGPU · v0.4.1 | 263,373 | 8.4 ms | **0 / 5,060** | 15.1 ms |
| WebGL2 · v0.4.0 | 479,775 | 10.5 ms | **31 / 9,985** | 125.5 ms |
| WebGL2 · v0.4.1 | 338,952 | 11.7 ms | **32 / 9,687** | 29.9 ms |

The table uses the median allocation rate and the median of each run’s 95th-percentile game time. The last two columns include every timed drive. We repeated the WebGL2 test in alternating pairs after seeing large differences at launch. In v0.4.1, **18 of 32** misses happened in the first metre.

WebGL2 had a median of three misses per drive in both builds. The median of the seven average frame rates fell from **112.4 to 105.7 fps**. A single burst of eleven consecutive intervals above 33.33 ms around 1,234–1,244 m pushed the old worst case to 125.5 ms. The allocation savings did not yield a consistent WebGL2 speedup.

### Did it hold 60 fps?

**No.** The two complete tours recorded **21 late intervals out of 48,085**, up from eight out of 48,173 in v0.4.0. All four tours reached the château without a collision. One run per renderer and version cannot establish how often a hitch will recur.

| Night tour | Late / total | 99th percentile | Worst |
|:---|---:|---:|---:|
| WebGPU · v0.4.0 | 5 / 24,386 | 7.9 ms | 45.1 ms |
| WebGPU · **v0.4.1** | 7 / 24,484 | 7.7 ms | 45.0 ms |
| WebGL2 · v0.4.0 | 3 / 23,787 | 15.0 ms | 135.0 ms |
| WebGL2 · **v0.4.1** | 14 / 23,601 | 15.0 ms | 142.5 ms |

Seven of the WebGL2 misses occurred in the first 0.27 s. Near Rue Falloux, [frame **12,046**](https://cdlm-driver.vercel.app/releases/v0.4.1/drive.html#webgl/v0.4.1/12046) followed a **69.9 ms** game callback. At [frame **12,902**](https://cdlm-driver.vercel.app/releases/v0.4.1/drive.html#webgl/v0.4.1/12902) the game had returned in **10.6 ms** and waited **127.6 ms** for the next callback.

In separate instrumented drives of v0.4.0, a 22.7 ms garbage collection overlapped one WebGPU stall. A Chromium graphics task called `GetDawnInfo` occupied 100.6 ms during a WebGL2 stall. The data from those diagnostics cannot identify the cause of an individual spike in a clean run.

### What stayed the same

The suspension, pedestrians, tyre spray and headlamps still follow the same road. Each wheel now asks directly for the height beneath it. Traffic cars reuse their position data and build a route index once when they turn. The renderer reuses unchanged texture settings and tracks uniform updates in place.

- **139,010** ground queries returned exactly the same heights, including kerbs, the bridge deck and overlapping roads.
- A repeatable drive over **22,175 physics steps** matched the earlier build bit for bit across five streams. Those include 37 traffic cars, 80,419 pedestrian poses and 11,087 samples of spray and headlight visibility.
- **36 image pairs** covered the bridge, the railway, the town centre and the heights. Across 74,649,600 pixels the largest difference was one level in an 8-bit colour channel. There were no cuts to traffic density, resolution or the lighting settings.

<details>
<summary>Test conditions and downloads</summary>

Chromium 160 on the RTX 2080 Ti at 1920 × 1080, High, rain at night, sound and traffic enabled. The two v0.4.0 tours are the recordings from that release. The cockpit tests use fresh production runs of both versions. Each version has three timed WebGPU drives, seven timed WebGL2 drives and six separate allocation samples over the same 183 m. The direct link starts about 4.5 m into that section.

The memory figures are medians of three independent Chromium sampling sessions per renderer and version. They estimate the JavaScript bytes allocated per frame, including short-lived objects and the recorder. They cannot measure the size of the live heap or video memory. Every interval in the timing runs counts, including the first one. Browser callbacks are a proxy for display timing.

- **137 tests passed.** The renderer also passed 21,619 checks of retained uniform data on each backend. The Rue Falloux link was tested on both renderers with keyboard controls, photo mode, traffic and audio.
- [Capture bundle](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.1/Langeais-v0.4.1-captures-and-timings.zip) with all 24 timing CSVs, 12 allocation profiles, six full-resolution image pairs and the offline chart. Extract it and open `stills/drive.html`.
- [Checks and individual late frames](https://github.com/xLillium/cdlm-driver/blob/v0.4.1/docs/releases/v0.4.1/checks.json) · [Reproduce the drive](https://github.com/xLillium/cdlm-driver/blob/v0.4.1/docs/frame-times.md#night-drive-on-rue-falloux)

</details>

[Code changes](https://github.com/xLillium/cdlm-driver/compare/v0.4.0...v0.4.1) · [Progress by version](https://github.com/xLillium/cdlm-driver/tree/master/docs/releases)
