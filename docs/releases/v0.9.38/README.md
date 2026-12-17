# v0.9.38 · Wet streets, reverse rain and tyre smoke

[Drive to the château in rain](https://cdlm-driver.vercel.app/?place=chateau&rain) · [Cross the bridge at night](https://cdlm-driver.vercel.app/?place=bridge&rain&night&cockpit) · [Matched views](https://cdlm-driver.vercel.app/releases/v0.9.38/compare.html)

[![The RIVE 37 GT on rain-soaked paving below the Château de Langeais](https://cdlm-driver.vercel.app/releases/v0.9.38/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.38/compare.html)

Round the bend below the château in the rain. The shop windows now stay clearer in the wet road ahead, while the paving stones and the reflection beside the drain keep their detail. At night, follow the headlights of an oncoming car across the bridge.

### What changed

Select **Motion** in any of the six comparisons to play a magnified detail. Use **Still** for the full frame. Each pair isolates a change on the same drive, from the same camera. The [side window in reverse](https://cdlm-driver.vercel.app/releases/?v=v0.9.38&scene=4&motion=1) and the [first wisp of smoke](https://cdlm-driver.vercel.app/releases/?v=v0.9.38&scene=5&motion=1) are easiest to see at quarter speed.

| Where to look | What changed |
|---|---|
| Wet roads | Reflections follow the same depth samples as the camera. Shallow angles produce less flicker and fewer speckles on distant paving. |
| Suspension bridge | Night lighting and spray stay continuous across the road. At reduced scene resolutions, contact shadows follow the correct depth sample. |
| Parked cars | Bay stains preserve the light bouncing off the road. Wet reflections fade into the shadow under each car without a rectangular cutout. |
| Glass and paint | Droplets respond to the direction of travel. Watch the side windows and bonnet as you slow down, stop and reverse. |
| Tyre smoke | A brief correction makes a wisp. Sustained wheel slip builds a larger, softer cloud. Wet spray keeps its own response. |
| RIVE interior | The headrests and rear shelf pick up less stray light. The rear glass catches more of the sky at dusk. |

### Try it

Press **C** twice from chase view for the cockpit. Use **G** to toggle rain and **T** to cycle between daylight, dusk and night. In the comparison, each pair isolates one change under matching camera and lighting conditions.

### Performance

On an RTX 2080 Ti at native 1920 × 1080 with WebGPU High, two three-minute night drives in rain on the release build averaged 80.76 and 80.28 fps. Frame time at the 95th percentile was 20.8 ms in both runs, above the 16.67 ms target for 60 fps. Two earlier tests of the same game code measured 15.1 ms. Expect occasional slower frames in dense traffic and a brief hitch near Rue Falloux.

Fast travel to the château took 55.6 ms on the first frame in one test. On a fresh start the longest frame during that transition was 41.7 ms. All 512 GPU samples across the four separate scene tests stayed within 16.67 ms.

### Trade-offs and next steps

* Preparing hedge transforms while the map loads saves work during the drive at the cost of about 4.2 MiB of memory and 36 ms of startup time on the test machine.

[Source changes · v0.9.37...v0.9.38](https://github.com/xLillium/cdlm-driver/compare/v0.9.37...v0.9.38)
