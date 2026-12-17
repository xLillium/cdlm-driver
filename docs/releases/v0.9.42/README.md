# v0.9.42 · One town on every visit

[Take the Clio to the courts](https://cdlm-driver.vercel.app/?car=clio&place=tennis) · [See the three comparisons](https://cdlm-driver.vercel.app/releases/v0.9.42/compare.html)

[![Tennis du lac seen from the Clio](https://cdlm-driver.vercel.app/releases/v0.9.42/hero.jpg)](https://cdlm-driver.vercel.app/?car=clio&place=tennis)

### The missing pool

A returning player could get the new Clio and an old map in the same session. We reproduced it by visiting with v0.9.40 map files already in the browser cache. On that visit the game had none of the five new landmark groups. With this update it loaded all five, including the [pool](https://cdlm-driver.vercel.app/?place=piscine), [timber shelter](https://cdlm-driver.vercel.app/?place=preau) and tennis club.

Map archives, models, their distance variants and textures now get a new URL when their contents change. Unchanged files stay reusable. Open the game normally or reload an open tab to pick up the update.

### From the bridge to the lake

On WebGPU, fast travel under the same sky now spreads cloud updates across frames. Planar reflections use elapsed time on fast displays. A new light or a still photograph still gets a full refresh.

The game also skips groups of objects hidden behind walls, keeps unchanged parking spaces in GPU memory and moves grass preparation away from busy frames. Paint reflections have time to blend between captures. In heavy rain at night the distant shadow map can wait one more 60 Hz tick. The near shadow map still updates every frame.

### Driving checks

All 355 automated tests passed. We measured three-minute rainy night drives at native 1920 × 1080 on an RTX 2080 Ti.

- The final RIVE run averaged 80.3 fps. The 95th percentile was 15.1 ms and the 99th was 22.6 ms. Two frames took longer than 50 ms, with a peak of 60.1 ms. Earlier builds recorded 22.4–22.5 ms at the 95th percentile.
- The Clio averaged 82.2 fps on the earlier cache and reflection build. The 95th percentile was 15.1 ms on that drive and on three lake runs.

The heaviest stretch remains the town centre in wet night traffic. The first jump to the château can also take longer than one frame.

[Changes since v0.9.41](https://github.com/xLillium/cdlm-driver/compare/v0.9.41...v0.9.42)
