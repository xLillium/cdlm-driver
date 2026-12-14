**4.36 seconds saved on WebGPU. 9.11 seconds saved on WebGL2.** That’s the median improvement from opening the game to an interactive title on the test PC.

[**Start the game**](https://cdlm-driver.vercel.app/) &nbsp; · &nbsp; [Try WebGL2](https://cdlm-driver.vercel.app/?webgl) &nbsp; · &nbsp; [View the changes](https://github.com/xLillium/cdlm-driver/compare/v0.2.0...v0.2.1)

![The RIVE 37 GT on the right bank of the Loire, with the bridge across the background](https://cdlm-driver.vercel.app/releases/v0.2.1/arrival.jpg)

### How long until you can drive?

| Visit | v0.2.0 | v0.2.1 | Wait reduced | Longest loading gap |
|:---|---:|---:|---:|---:|
| WebGPU first | 17.63 s | **13.27 s** | 25% | 3.38 → 0.70 s |
| WebGPU revisit | 17.59 s | **12.70 s** | 28% | 3.34 → 0.61 s |
| WebGL2 first | 24.50 s | **15.38 s** | 37% | 8.81 → 1.28 s |
| WebGL2 revisit | 14.92 s | **13.14 s** | 12% | 3.62 → 0.49 s |

Each version ran in three fresh Chromium sessions per renderer, with two visits per session. Each table row compares the medians of three visits. The last column tracks the longest gap between animation callbacks during loading. The local preview transferred about 323 MB on each visit. An internet connection adds its own transfer time.

### What changed

- **From the first frame** · A view of the RIVE by the Pont suspendu now appears as the world loads. We shot wide, square and phone versions in the game. A gold line tracks progress.
- **Under the cover** · The game decodes materials alongside the map, writes landmark vertices directly to the street and shadow buffers and builds the road contact grid on a worker. Graphics preparation now includes the river view, nearby traffic and the actual dashboard before you take the wheel.
- **Fidelity** · In 28 matched 1080p captures, the largest channel difference across 58,060,800 pixels was 1 step out of 255. The worker and its fallback matched all 1,732,500 road lookup cells and 10,583,570 triangle references. Street geometry and driving physics are unchanged.

### Did the shorter wait move stutter into the drive?

Press **Enter** as soon as the menu appears. We measured time from the keypress to the first frame submission, then timed the following 119 intervals in each fresh session. Every interval above 16.67 ms counts as a miss.

| First visit | Enter to submission | Late intervals | Worst in v0.2.1 |
|:---|---:|---:|---:|
| WebGPU | 20.1 → 21.5 ms | 8 → **0** of 357 | 15.1 ms |
| WebGL2 | 18.3 → 16.9 ms | 22 → **10** of 357 | 45.1 ms |

**The game still drops below 60 fps.** The first WebGPU submission took 1.4 ms longer at the median. On WebGL2 there were fewer misses, but the longest interval rose from 41.6 to 45.1 ms. The second visits to this build recorded zero misses in 714 intervals across both renderers.

For a separate driving test we ran the same 130 m section of Rue Falloux from the cockpit in night rain, with traffic and the mirror active. Both runs finished without collisions, errors or warnings.

| Drive | Mean fps | 99th percentile | Over budget | Worst |
|:---|---:|---:|---:|---:|
| WebGPU | 131.7 | 14.9 ms | 0 of 2,004 | 15.1 ms |
| WebGL2 | 110.8 | 15.1 ms | 5 of 1,683 | 22.5 ms |

**Test bench** · RTX 2080 Ti, Chromium 160, 1920 × 1080, High, local production builds. 115 automated tests passed along with the map checks, 23 screen sizes and a reload test after a simulated server error. Browser callbacks are a proxy for display timing.

[Measurements](https://github.com/xLillium/cdlm-driver/blob/v0.2.1/docs/releases/v0.2.1/checks.json) · [Run the comparison](https://github.com/xLillium/cdlm-driver/blob/v0.2.1/docs/frame-times.md#time-a-launch) · [Previous release](https://github.com/xLillium/cdlm-driver/releases/tag/v0.2.0)

Open **launches.csv** in the ZIP for all 24 visits. The same archive includes raw launch samples, both frame logs, the three cover images and layout checks. Live links follow production. The source archive stays tied to this version.
