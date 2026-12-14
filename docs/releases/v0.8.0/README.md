# A different light on the same roads

[Drive Rue Gambetta](https://cdlm-driver.vercel.app/?place=gambetta) · [Drag across four matched views](https://cdlm-driver.vercel.app/releases/v0.8.0/compare.html) · [Watch the two drives together](https://cdlm-driver.vercel.app/releases/v0.8.0/drive.mp4)

[![Matched crop of the Pont suspendu. In the new view the iron uprights cast separate shadows across the tarmac.](https://cdlm-driver.vercel.app/releases/v0.8.0/bridge.jpg)](https://cdlm-driver.vercel.app/releases/v0.8.0/compare.html)

Drive north over the Loire in the evening. Watch the ironwork cross the road, then look at the stone and recessed windows on the shaded side of Rue Gambetta. In rain, watch how long a reflection stays connected to the building above it. The town, weather, exposure and **ACES Filmic** contrast are unchanged.

### Where each millisecond went

Ranked by visible return for the GPU cost on this drive. Each comparison isolates one change. Areas tell you how much of the frame changed, not how much better it looks.

| Rank | What looked artificial | Change | Extra GPU time |
|:---:|:---|:---|---:|
| 1 | Sunlight and reflections picked up a layer of dirty shading at corners | Occlude only indirect diffuse light. 13.8% of the Gambetta frame changed by at least 6 levels in one channel. | +0.06 ms |
| 2 | Shadowed façades received nearly the same fill as their surroundings | Sample the light at the opposite frontage and the ground. Another 33% of the frame changed at the same threshold. | +0.10 ms |
| 3 | The shadows of thin railings merged into a blur and distant shadows ran out | Two overlapping shadow maps. Local railing contrast rose from 0.56 to 4.34 luma levels. A single 4K map reached 1.95. | +0.27 ms |
| 4 | Road reflections broke apart in motion | 40 samples cut large discrepancies against a 192-step reference by **44%** in the wet moving crops. | +0.12 ms in rain |

The reflection result covers 7.29 million pixel samples, with 68,761 discrepancies of at least six channel levels, down from 123,558. It measures agreement with a denser screen-space trace. Both miss off-camera surfaces.

### Experiments left off

The half-resolution screen-space GI prototype used motion vectors and reprojected history. At **+2.96 ms** against the same buffers it only changed 0.25% of daylight Gambetta at that threshold. The compute depth pyramid trace was slower than the 40-sample version and had 263,988 wet discrepancies. Extra contact rays barely changed the tyre close-ups. Storing surface normals changed 0.75% of this view and gave no clear improvement in the motion test. All remain [available by URL](https://github.com/xLillium/cdlm-driver/blob/v0.8.0/docs/transport.md).

### How it ran

RTX 2080 Ti · Ryzen 7 3800X · Chromium · WebGPU · 1920 × 1080 High. GPU work rose from **2.75 to 3.21 ms**. The slowest of the six view medians was 3.75 ms. On the moving daytime drive, tracked samples changing by over 12 luma levels fell from 7.99% to 7.47%. This includes genuine changes in light and compression noise.

**Every interval over 16.67 ms** is counted below. The reference uses the old lighting on the same day. The next two columns refresh both maps every frame. Reuse keeps nearby shadows at full rate. The default repeats that setting in the release build.

| Route | Reference | Full 1 | Full 2 | Reuse | Default |
|:--|--:|--:|--:|--:|--:|
| Pont suspendu | 1 / 2,361 | 6 / 2,113 | 0 / 2,458 | 0 / 2,421 | 0 / 2,459 |
| Rue Gambetta | 1 / 1,830 | 3 / 1,479 | 2 / 1,486 | 1 / 1,640 | 0 / 1,689 |
| Night rain · cockpit | 10 / 1,764 | 65 / 1,447 | 21 / 1,738 | 14 / 1,925 | 2 / 2,055 |
| **All three** | **12 / 5,955** | **74 / 5,039** | **23 / 5,682** | **15 / 5,986** | **2 / 6,203** |

The final drive set missed the target on **2 of 6,203 intervals**, peaking at 20.8 ms. Every frame stayed at native scale. The earlier 0.7.0 release test had zero misses in 6,277. Conditions varied between runs. In a separate cockpit pair, moving shadow work away from mirror updates gave five misses instead of two. It stays off.

In the 120 Hz replay, reuse refreshed distant depth 168 times over 336 rendered ticks. The comparison images use full refresh to isolate the lighting. The archive includes the release captures and both timing controls. All 20 recorded drives finished without collisions or console errors. 173 unit tests passed.

The 30 fps comparison clip uses a fixed-step replay and two matched 42-frame sequences. Frame pacing uses separate, uncapped drives with traffic and audio on. The frozen GPU data uses a stationary car, fixed sunlight and fixed weather time, no traffic and 4× MSAA. The median is taken over six per-view medians. These samples cannot guarantee a 60 fps floor elsewhere.

[Download the frames, film, raw GPU timings and drive logs](https://github.com/xLillium/cdlm-driver/releases/download/v0.8.0/Langeais-v0.8.0-captures-and-timings.zip) · [Read the evidence](https://github.com/xLillium/cdlm-driver/blob/v0.8.0/docs/releases/v0.8.0/checks.json) · [Reproduce the experiment](https://github.com/xLillium/cdlm-driver/blob/v0.8.0/docs/transport.md)
