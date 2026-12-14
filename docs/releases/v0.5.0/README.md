[![The RIVE 37 GT on the Pont suspendu, looking towards the north bank in golden light](https://cdlm-driver.vercel.app/releases/v0.5.0/rive.jpg)](https://cdlm-driver.vercel.app/releases/v0.5.0/light.html#rive/gold)

**Look west from the suspension bridge at 20:30.** The ridge catches the last light, a thin veil hangs over the Loire and the stonework beside the car stays clear. Climb towards Champ de la Motte and look back over the roofs to see the haze settle below you.

[**Drive the bridge at golden hour**](https://cdlm-driver.vercel.app/?place=bridge&evening) &nbsp; · &nbsp; [**Compare 30 views**](https://cdlm-driver.vercel.app/releases/v0.5.0/light.html#west/sundown) &nbsp; · &nbsp; [Open the cockpit in rain](https://cdlm-driver.vercel.app/?place=bridge&rain&cockpit)

### Three ways to see the difference

| Look here | What to watch for |
|:---|:---|
| [The northbound arches in rain](https://cdlm-driver.vercel.app/releases/v0.5.0/light.html#north/rain) | Watch how the far tower loses contrast through the opening of the nearer one. The first 18 m around the RIVE stay clear. |
| [Rue Gambetta at 19:40](https://cdlm-driver.vercel.app/releases/v0.5.0/light.html#towers/gold) | The same low sun that fills the river view reaches a narrow street through gaps between the roofs. Follow the shadow line up to the château. |
| [Above Champ de la Motte](https://cdlm-driver.vercel.app/releases/v0.5.0/light.html#heights/gold) | A raised camera looks over the canopy towards the opposite slope. Compare the rooftops with the trees behind the river. |

Drag the divider in the gallery, or choose **Before** and **After** for an unobstructed view. Each pair uses the same camera, lens, weather and in-game clock. The gallery includes a link to drive from the nearest bookmark. In game, **E** holds the evening light and **O** opens photo mode.

### What the light costs

On the bridge, **all 8,348 WebGPU frames** stayed within 16.67 ms over three crossings. WebGL2 missed eight. In town both renderers missed more often than in the previous test. **The 60 fps minimum remains unmet.**

| Late intervals / all intervals | v0.4.3 | v0.5.0 | Longest in v0.5.0 |
|:---|---:|---:|---:|
| Bridge · WebGPU | 4 / 8,219 | **0 / 8,348** | 15.8 ms |
| Bridge · WebGL2 | 41 / 7,586 | **8 / 7,988** | 21.0 ms |
| Château approach · WebGPU | 2 / 3,634 | 3 / 3,499 | 21.0 ms |
| Château approach · WebGL2 | 15 / 3,067 | 25 / 2,965 | 27.7 ms |

All 16 drives used Chromium at 1920 × 1080 on an RTX 2080 Ti and Ryzen 7 3800X, with High, traffic and audio enabled. Each build ran three 375 m crossings and a 170 m cockpit approach per renderer. The new bridge runs stayed at full scene size. In the WebGL2 town run the scene fell to 87.5% for 697 frames. Its longest streak was seven late intervals.

In a separate GPU test with nine fixed views, the median of the view medians went from **2.48 to 2.58 ms** on WebGPU and **5.77 to 5.68 ms** on WebGL2. On Rue Gambetta in daylight the WebGL2 result rose from 6.10 to 6.69 ms. The drives varied with system load and resolution. A quicker crossing alone can’t establish a rendering speedup.

### Known issue on the approach

The test driver made contact with a crossing car near Rue Gambetta on both new cockpit drives. Both previous live runs cleared the junction. In a separate [controlled replay](https://github.com/xLillium/cdlm-driver/blob/v0.5.0/qa/junction-replay.mjs), both builds behaved identically with all four timing traces. Starting traffic alongside the RIVE produced contact around 1,414.7 m. Giving traffic a 125 or 250 ms lead cleared it. The driving planner still needs work at this junction. All bridge crossings were collision-free.

### How to check it

The light model uses the mapped terrain, the Loire’s slope and the same sky table as the horizon. At golden hour a 400 m horizontal path four metres above the water loses about **40%** of its contrast to haze. At 54 m it loses about **13%**. Those densities are artistic estimates. The view reflected on the water counts only the air above the surface.

Both renderers passed 36 light-path checks apiece within one level out of 255, 157 water views apiece and 48 sunset views apiece. All 155 tests and the map checks passed. The measured drives logged no browser errors or warnings.

[**Download the offline gallery and timings**](https://github.com/xLillium/cdlm-driver/releases/download/v0.5.0/Langeais-v0.5.0-captures-and-timings.zip) · [Every late frame](https://github.com/xLillium/cdlm-driver/blob/v0.5.0/docs/releases/v0.5.0/checks.json) · [Lighting model and reproduction steps](https://github.com/xLillium/cdlm-driver/blob/v0.5.0/docs/lighting.md#valley-haze) · [Compare source](https://github.com/xLillium/cdlm-driver/compare/v0.4.3...v0.5.0)
