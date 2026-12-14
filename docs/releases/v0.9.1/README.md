# Faster answers from the same driving tests

**Testing tools only.** The [playable build](https://cdlm-driver.vercel.app/) is unchanged from [v0.9.0](https://github.com/xLillium/cdlm-driver/releases/tag/v0.9.0). The rebuilt HTML, JavaScript and CSS match the deployed files byte for byte.

[Run the tools](https://github.com/xLillium/cdlm-driver/blob/v0.9.1/docs/iteration.md) · [Audit data](https://github.com/xLillium/cdlm-driver/releases/download/v0.9.1/audit.json) · [WebGPU results](https://github.com/xLillium/cdlm-driver/releases/download/v0.9.1/webgpu.json) · [Raw samples](https://github.com/xLillium/cdlm-driver/releases/download/v0.9.1/WebGPU-v0.9.1-samples.zip)

## How to read a drive in two lines

```sh
node qa/brief.mjs
```

```text
v0.9.0 · ad5ab81751f6 · 179 tests · 10 other runs excluded
WebGPU 1920×1080 high 3 runs 3/6058 over 16.67ms worst 21ms scaled 0 incomplete 0 collisions 0 errors 0 warnings 0
```

That example shows why the build label matters. The archive has 13 drives. Only three measured the default v0.9.0 game.

## What earned its place

We replayed **259 recorded drives from 16 releases**. The audit independently reconstructed the 121 shipping runs, parsed the printed text and checked nine facts in each of 31 groups. All **279 values** matched. These include run and interval counts, late frames, worst interval, scaling, incomplete runs, collisions, errors and warnings.

| If we drop this information | What goes wrong |
|---|---|
| Build and experiment labels | 27 groups get different counts. One changes whether it passes. |
| Renderer | 26 groups get different counts. Three change whether they pass. |
| Resolution | Six groups combine unlike workloads. |
| Individual budget misses | Average FPS passes 71 of the 72 runs with misses. Even p99 passes 54. |
| Whether scale was recorded | 20 groups have incomplete scale evidence. Four others contain reduced-resolution frames. |

The selected JSON columns measured 19,611 tokens. The short reports measured **1,761**, down **91%** for this specific lookup using `o200k_base`. The test measures evidence retained for these questions. Full samples remain available for investigating individual routes, spikes and visual changes.

## Compare a graphics change

```sh
python qa/pair.py oldGlass newGlass --rive --capture reflect=ref default
python qa/pair.py oldGlass newGlass --rive
```

On the RTX 2080 Ti, the first command took **75.4 seconds** to capture and compare two reflection settings of one build. Each setting covered eight frozen views with 72 samples apiece plus 84 moving frames. The second command rechecked the saved evidence in **6.6–7.5 seconds**. Use fresh captures for changed code or settings.

The new checks caught a stale image at index 42 even though its camera coordinates matched. They also rejected unequal sample counts, missing simulation time, a different capture mode and an attempt to reuse an output folder.

**Verification** · 183 tests passed. [Reproduce the audit](https://github.com/xLillium/cdlm-driver/blob/v0.9.1/qa/context-audit.py) · [Review the changes](https://github.com/xLillium/cdlm-driver/compare/v0.9.0...v0.9.1)
