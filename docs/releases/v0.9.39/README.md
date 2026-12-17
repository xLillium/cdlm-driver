# v0.9.39 · Tyre tracks, turn signals and the voice of the RIVE

[Start on the bridge](https://cdlm-driver.vercel.app/?place=bridge) · [Drive Rue Gambetta in rain](https://cdlm-driver.vercel.app/?place=gambetta&rain) · [Matched views](https://cdlm-driver.vercel.app/releases/v0.9.39/compare.html)

[![Two dark skid marks curve behind the turquoise RIVE 37 GT on the suspension bridge at Langeais](https://cdlm-driver.vercel.app/releases/v0.9.39/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.39/compare.html)

Pull the handbrake on the bridge and look back as the smoke clears. Two dark curves show exactly where the rear wheels slid. Switch on the rain and the tyres leave a different trace, pressing water aside for a few seconds before the road shines again.

### What to try

| Where | What to look or listen for |
|---|---|
| Suspension bridge | Hold **Space** to start a slide. Dry rubber fades over 36 seconds. At low speed, cross the expansion joints in either direction and listen for the thump as you feel the wheels pass over them. |
| Rue Gambetta | Press **G** for rain. Watch the narrow tracks beside the red taillight reflections. Try reversing over the wet stones. |
| Junctions and roundabouts | Traffic signals before turns and roundabout exits. Cars waiting in a queue keep their brake lights on. Drivers approaching a roundabout now account for the RIVE already on the circle. |
| Railway underpass | Hold **B** on the keyboard to sound the two-tone horn. Compare its echo under the railway with the open bridge, then press **C** to listen from inside the cockpit. |
| Along the kerb | Listen for a selector click as you shift into reverse. Crossing a kerb slowly produces a small bump and a sound on the side that made contact. |

### A closer look

Tyre smoke no longer breaks into diagonal rows of dots. Spray softens at the outer edges of the camera, low mist leaves more detail in the river, and chimney smoke blends more gently into the trees. In town, look for different blind heights at Résidence Racan and the warmer pool of light beneath the cinema poster.

### Performance

The release build averaged 80.0 fps over three minutes of night driving in rain on an RTX 2080 Ti at native 1920 × 1080 with WebGPU High. The longest driving frame took 48.6 ms. All 12 camera, weather and travel transitions stayed under 50 ms.

Frame pacing varied. The 95th percentile reached 20.8 ms on the release build, above our 16.67 ms target. Two earlier runs averaged 82.3 and 79.9 fps with a 95th percentile of 15.1 ms, but recorded individual frames of 75 and 90 ms. The second run also exceeded our 28 ms target at the 99th percentile, reaching 29.9 ms. A separate trace caught a browser garbage collection pause on Rue Gambetta.

### Trade-offs and next steps

* Tyre tracks are available on WebGPU outside the Performance preset. Only the RIVE leaves tracks. The history uses 400 KiB and resets when you recover the car or travel to another location.

[Source changes · v0.9.38...v0.9.39](https://github.com/xLillium/cdlm-driver/compare/v0.9.38...v0.9.39)
