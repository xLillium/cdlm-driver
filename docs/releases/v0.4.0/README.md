**A van behind you lights the stripes on the RIVE. In front, a pair of white streaks runs towards you along the wet bridge.** An oncoming car passes on your left about six seconds into the drive.

[**Try the crossing**](https://cdlm-driver.vercel.app/?place=bridge&night&rain&hood) &nbsp; · &nbsp; [Watch the 12-second film with sound](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.0/Langeais-v0.4.0-Crossing.mp4) &nbsp; · &nbsp; [Ride all the way to the château](https://cdlm-driver.vercel.app/?tour&rain&night)

![An oncoming car moves through the rain on the Pont suspendu and passes the RIVE](https://cdlm-driver.vercel.app/releases/v0.4.0/passing.webp)

Leave the RIVE still with traffic enabled. Press **C** to change the view, **O** to stop the action for a photograph or **↑** to follow the road into town. Under the railway, watch the light travel along the concrete. In Rue Falloux, look for the red on the road when a car brakes.

| Lamp glow alone | Light cast across the street |
|:---:|:---:|
| ![Bridge with glowing headlamps](https://cdlm-driver.vercel.app/releases/v0.4.0/bridge-original.jpg) | ![Light stretching down the opposite lane](https://cdlm-driver.vercel.app/releases/v0.4.0/bridge-lit.jpg) |
| ![Underpass before the passing beam](https://cdlm-driver.vercel.app/releases/v0.4.0/underpass-original.jpg) | ![The passing beam reaches the wall on the left](https://cdlm-driver.vercel.app/releases/v0.4.0/underpass-lit.jpg) |

Each pair shows the same instant in this version. The camera, traffic, weather and exposure stay fixed. Only the new lighting changes. [Compare the brake lights released](https://cdlm-driver.vercel.app/releases/v0.4.0/braking-original.jpg) and [applied](https://cdlm-driver.vercel.app/releases/v0.4.0/braking-lit.jpg).

### What reaches the road

The beams start at the actual lenses on all four traffic models. Their heights follow the grade. Parked cars, other moving vehicles, walls and the bridge parapets block the beams. Rain, spray and the water on the RIVE pick up the light as a car draws alongside.

The nearest **two, four or six** cars cast light on Performance, High and Ultra. The rest keep their visible lamps. The cut-offs and brightness are estimates. Thin railings, pedestrians, foliage and the crest of a hill can still let light through.

![The approaching van lights the RIVE’s wet teal paint and ivory stripes](https://cdlm-driver.vercel.app/releases/v0.4.0/rive.jpg)

### Did it hold 60 fps?

**10 of 60,258 intervals exceeded 16.67 ms** on the six v0.4.0 drives. Both bridge runs stayed within budget. The town run on WebGL2 missed twice in the first centimetre as the RIVE set off. The two complete tours missed eight times. The worst was **135 ms** on WebGL2, including a 132.5 ms gap between game callbacks. A steady 60 fps is still an open target.

| Route | Mean fps | 99th percentile | Over budget | Worst |
|:---|---:|---:|---:|---:|
| Pont suspendu · WebGPU | 132.8 | 7.7 ms | **0 / 2,083** | 15.0 ms |
| Pont suspendu · WebGL2 | 131.6 | 15.0 ms | **0 / 2,063** | 15.1 ms |
| Town centre · WebGPU | 132.2 | 7.7 ms | **0 / 4,097** | 15.2 ms |
| Town centre · WebGL2 | 124.2 | 15.0 ms | **2 / 3,842** | 22.5 ms |
| Full night tour · WebGPU | 132.0 | 7.9 ms | **5 / 24,386** | 45.1 ms |
| Full night tour · WebGL2 | 128.7 | 15.0 ms | **3 / 23,787** | 135.0 ms |

Chromium 160 on the RTX 2080 Ti, 1920 × 1080, High, rain at night, traffic and audio on. The 243 m bridge run uses bonnet view. The 295 m town run starts at Place du 14 Juillet. Each uninterrupted tour drives from Route de Lignières to the château and hands back control. Timings count every consecutive game callback, including long waits in the browser. The chart marks the slowest interval per five metres. The CSVs retain all intervals, even when several fall in one bar.

![Night tour by distance with all intervals above 16.67 ms marked in orange](https://cdlm-driver.vercel.app/releases/v0.4.0/tour.png)

<details>
<summary>Cost, controls and reproducible evidence</summary>

- The same bridge drive in v0.3.1 also had zero misses on both renderers. In a separate stationary bridge view, the median of 120 GPU timings rose from **2.12 to 2.25 ms** on WebGPU and **5.50 to 5.72 ms** on WebGL2. These measure rendering alone.
- The light visibility map takes 2,240 bytes. All 24 paired views on High retained their draw counts, triangles and shader program counts when the effect switched on. The daylight and empty-road controls matched within one colour step. Another 28 pairs covered Performance and Ultra.
- 132 tests passed. Both night tours finished with zero collisions and no browser errors. The film uses five in-game camera shots from one encounter and a stereo mix of the game’s synthesisers. Its 720 frames were captured at a fixed 60 Hz. The timings come from separate real-time runs.
- The [capture bundle](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.0/Langeais-v0.4.0-captures-and-timings.zip) contains the full-resolution image pairs, raw CSVs for all eight drives, GPU samples and verification logs. The [measurements](https://github.com/xLillium/cdlm-driver/blob/v0.4.0/docs/releases/v0.4.0/checks.json) list every late frame by distance and renderer.

</details>

[Reproduce the crossing](https://github.com/xLillium/cdlm-driver/blob/v0.4.0/docs/lighting.md#passing-cars) · [Code changes](https://github.com/xLillium/cdlm-driver/compare/v0.3.1...v0.4.0) · [Progress by version](https://github.com/xLillium/cdlm-driver/tree/master/docs/releases)
