# v0.9.42 · One town on every visit

[Take the Clio to the courts](https://cdlm-driver.vercel.app/?car=clio&place=tennis) · [See the three comparisons](https://cdlm-driver.vercel.app/releases/v0.9.42/compare.html)

[![Tennis du lac seen from the Clio](https://cdlm-driver.vercel.app/releases/v0.9.42/hero.jpg)](https://cdlm-driver.vercel.app/?car=clio&place=tennis)

### The missing pool

A returning player could get the new Clio and an old map in the same session. We reproduced it by visiting with v0.9.40 map files already in the browser cache. On that visit the game had none of the five new landmark groups. With this update it loaded all five, including the [pool](https://cdlm-driver.vercel.app/?place=piscine), [timber shelter](https://cdlm-driver.vercel.app/?place=preau) and tennis club.

Map archives, models, their distance variants and textures now get a new URL when their contents change. Unchanged files stay reusable. Open the game normally or reload an open tab to pick up the update.

### From the bridge to the lake

On WebGPU, fast travel under the same sky now spreads cloud updates across frames. Planar reflections on high refresh displays follow a 60 Hz update cadence. Lighting changes and still photographs keep their full refresh.

We tested at native 1920 × 1080 on an RTX 2080 Ti. The Clio averaged 82.2 fps on a three-minute rainy night drive. Its 95th percentile frame took 15.1 ms. The same percentile held across three lake runs. Some transitions still take longer than a frame, especially the first jump to the château.
