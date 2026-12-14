**You can watch the rain stop before the RIVE dries.** Accelerate across the Loire and the larger drops travel up the bonnet. Park and look at the water tracing the edge of the 37.

[**Drive in the rain**](https://cdlm-driver.vercel.app/?drive&rain&hood) &nbsp; · &nbsp; [Watch the 13-second clip](https://github.com/xLillium/cdlm-driver/releases/download/v0.3.0/Langeais-v0.3.0-apres-averse.mp4) &nbsp; · &nbsp; [Try WebGL2](https://cdlm-driver.vercel.app/?drive&rain&hood&webgl)

![Low sun on the wet RIVE near the Pont suspendu in Langeais](https://cdlm-driver.vercel.app/releases/v0.3.0/grille-after.jpg)

### Look closely

Press **G** to clear the shower, then **O** for a photograph. The camera can move while the water stays frozen. Resume and drive to shed the last beads more quickly. Under the railway, the roof of the car determines where the rain stops landing.

| Paint response off | Paint response on |
|:---:|:---:|
| ![Dry 37](https://cdlm-driver.vercel.app/releases/v0.3.0/door-before.jpg) | ![Beads and trails on the number 37](https://cdlm-driver.vercel.app/releases/v0.3.0/door-after.jpg) |
| ![Clean bonnet and pinstriping](https://cdlm-driver.vercel.app/releases/v0.3.0/bonnet-before.jpg) | ![Beads across enamel, stripes and pinstriping](https://cdlm-driver.vercel.app/releases/v0.3.0/bonnet-after.jpg) |

The two columns use identical lighting, reflections and cameras in this build. The original RIVE file is untouched. A visibility bake traces 64 directions at each of 16,538 enamel vertices. Glass and bodywork shelter the cabin while drops bend the reflections outside. The Performance preset keeps the beads and skips the running layer. Droplet sizes and drying rates are estimates.

### Frame budget

Local production builds on the RTX 2080 Ti, Chromium 160, High, 1920 × 1080 with traffic. Each interval over 16.67 ms counts as a miss. The bridge run switches rain three times. Rue Falloux uses chase view at night in heavy rain.

| Drive | Mean fps | 99th percentile | Misses in v0.2.1 | Misses in v0.3.0 | Worst in v0.3.0 |
|:---|---:|---:|---:|---:|---:|
| Bridge · WebGPU | 133.3 | 7.7 ms | 0 / 2,965 | **0 / 2,979** | 9.2 ms |
| Bridge · WebGL2 | 132.7 | 7.6 ms | 1 / 2,959 | **0 / 2,960** | 15.1 ms |
| Rue Falloux · WebGPU | 126.3 | 15.1 ms | 0 / 1,884 | **0 / 1,914** | 15.2 ms |
| Rue Falloux · WebGL2 | 129.3 | 15.0 ms | 0 / 2,013 | **1 / 1,971** | 22.5 ms |

**9,823 of 9,824 intervals met the budget.** WebGL2 missed once as the car set off in Rue Falloux. The 60 fps minimum remains open. An earlier build also recorded 14 late intervals at one stop in Rue Falloux, peaking at 114.3 ms. Two fresh repeats of that build had zero misses across 3,908 intervals. The stall did not recur on the final drive. We kept the original logs because its cause remains unresolved.

- **Cost** · In the wet bonnet view, median WebGPU render time went from 2.21 to 2.29 ms across 180 samples per version. The rain data adds 800 KB to the download and about 5 MiB of graphics memory. All 28 High comparisons retained the same draws, triangles and programs. In 16 dry views against v0.2.1, the largest difference was one colour step out of 255.
- **Checks** · 119 tests passed, including frame-rate independence and isolation of the wheel finishes. The ceiling and gauges stayed dry. Another 15 views passed on Performance, including the WebGL2 logarithmic depth fallback. The mapped railway checks covered 828 positions. Both renderer paths completed the driving runs without collisions or browser errors.
- **Evidence** · The [ZIP](https://github.com/xLillium/cdlm-driver/releases/download/v0.3.0/Langeais-v0.3.0-captures-and-timings.zip) contains the paired 1080p views, frame-by-frame CSVs, GPU samples and diagnostic run. The MP4 uses four in-game cameras and the game’s engine and rain synthesizers, captured at a fixed 60 Hz. Timing tests ran separately.

[Measurements](https://github.com/xLillium/cdlm-driver/blob/v0.3.0/docs/releases/v0.3.0/checks.json) · [Reproduce the views](https://github.com/xLillium/cdlm-driver/blob/v0.3.0/docs/vehicles.md#water-on-the-rive) · [Code changes](https://github.com/xLillium/cdlm-driver/compare/v0.2.1...v0.3.0) · [Progress by version](https://github.com/xLillium/cdlm-driver/tree/master/docs/releases)
