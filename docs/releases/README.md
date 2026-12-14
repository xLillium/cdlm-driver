# Langeais on the road

[Play the current build](https://cdlm-driver.vercel.app/) · [Latest release](https://github.com/xLillium/cdlm-driver/releases/latest) · [Download an earlier version](https://github.com/xLillium/cdlm-driver/releases)

Each row links the change you can see or feel to the evidence behind it. The game links follow production. The version links point to the original releases or, for the first preview, the source commit.

| Version | What changed for the driver | Try it | Evidence |
|:---|:---|:---|:---|
| [**0.5.0**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.5.0) | Haze sits low over the Loire, warms towards sunset and thins on the climb. | [Start on the bridge](https://cdlm-driver.vercel.app/?place=bridge&evening) | [30 comparisons](https://cdlm-driver.vercel.app/releases/v0.5.0/light.html#west/sundown) · [16 drives](v0.5.0) · [Data](v0.5.0/checks.json) |
| [**0.4.3**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.4.3) | High can reduce scene size under pressure. All 9,549 new 1080p intervals stayed native and ten missed the budget. | [Auto 60](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit&quality=high) · [Native](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit&quality=native) | [36 drives](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html) · [Image comparison](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/2160/1/rive) · [Results](v0.4.3) |
| [**0.4.2**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.4.2) | Preparing fixed scenery ran 10.8× faster on WebGL2 and 4.7× faster on WebGPU. The cockpit drives gave mixed results. | [Drive Rue Falloux](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit) | [Five views](https://cdlm-driver.vercel.app/releases/v0.4.2/costs.html) · [20 drives](v0.4.2) · [Data](v0.4.2/checks.json) |
| [**0.4.1**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.4.1) | Rue Falloux used 32% fewer JavaScript bytes per frame on WebGPU and 29% fewer on WebGL2. The full tour still has hitches. | [Drive from the cockpit](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit) | [Interactive chart](https://cdlm-driver.vercel.app/releases/v0.4.1/drive.html) · [Results](v0.4.1) · [Data](v0.4.1/checks.json) |
| [**0.4.0**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.4.0) | Headlights sweep across the Pont suspendu and the wet paint of the RIVE. Brake lights turn the paving red. | [Meet an oncoming car](https://cdlm-driver.vercel.app/?place=bridge&night&rain&hood) | [Film and comparisons](v0.4.0) · [Night drives](v0.4.0/checks.json) |
| [**0.3.1**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.3.1) | Less CPU work on the château approach. WebGPU stayed within budget on the measured drives. WebGL2 still had late frames. | [Start at the mairie](https://cdlm-driver.vercel.app/?place=mairie&rain) | [Route chart](v0.3.1) · [Drives and image checks](v0.3.1/checks.json) |
| [**0.3.0**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.3.0) | Rain beads across the RIVE’s paint, follows the door curves and sheds as you accelerate. | [Start in a shower](https://cdlm-driver.vercel.app/?drive&rain&hood) | [Matched views](v0.3.0) · [Frame times](v0.3.0/checks.json) |
| [**0.2.1**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.2.1) | Median first launch improved by 25% on WebGPU and 37% on WebGL2 on the test PC. | [Open the title screen](https://cdlm-driver.vercel.app/) | [24 launches](v0.2.1) · [Measurements](v0.2.1/checks.json) |
| [**0.2.0**](https://github.com/xLillium/cdlm-driver/releases/tag/v0.2.0) | The town centre and heights gained landmarks. The tour, evening weather, lighting and spatial audio follow the drive. | [Ride from the Loire to the château](https://cdlm-driver.vercel.app/?tour&evening) | [Scenes and controls](v0.2.0) · [Measurements](v0.2.0/checks.json) |
| [**0.1.0**](https://github.com/xLillium/cdlm-driver/tree/4072eab85a511ae0f327f2a66a218f75e34ec610) | The first free-roam build opened the roads around Langeais. | [Drive from the south bank](https://cdlm-driver.vercel.app/?drive) | [Checks and limits](../../artifacts/final-evidence.md) · [Captures](../../artifacts/free-roam-01) |

## Reading a performance result

The target is **16.67 ms per frame** at 1920 × 1080 on the RTX 2080 Ti. Check the number over budget and the worst interval alongside the average. Camera, route, weather and traffic affect the result. A run with zero misses describes that run alone.

[Benchmark methodology](../frame-times.md) · [Local setup](../../README.md#run-locally)
