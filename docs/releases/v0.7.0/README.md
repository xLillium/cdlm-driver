# Au volant

[**Drive the bridge**](https://cdlm-driver.vercel.app/?place=bridge) · [**Turn into Rue Gambetta**](https://cdlm-driver.vercel.app/?place=gambetta) · [Watch the 11-second comparison](https://cdlm-driver.vercel.app/releases/v0.7.0/drive.mp4)

[![The same RIVE driving the same line, original camera on the left and Dynamic on the right](https://cdlm-driver.vercel.app/releases/v0.7.0/pass.jpg)](https://cdlm-driver.vercel.app/releases/v0.7.0/drive.mp4)

Hold the throttle between the bridge towers. The chase camera drops and opens up as the RIVE accelerates. Lift, brake and turn in. The camera settles forward and looks into the bend. On WebGPU, scenery sweeps past the edges of the screen while the road ahead stays sharp.

- **Quicker hands.** At 43 km/h a released steering key takes **142 ms** to unwind from full lock to 10%, down from **225 ms** in a fixed-speed test. Same maximum steering angle.
- **Your choice.** Switch between Dynamic and Steady in Pause → Driving camera. Steady keeps the lens fixed and disables motion blur. It’s the default with reduced motion.
- **A continuous street.** Pass the worn stone gutters and sunken cellar steps on Rue Gambetta. The new pavement closes gaps at seven façades. Road geometry and building locations are unchanged. Stone finishes and step heights are estimates.

### How it ran

Chromium on an RTX 2080 Ti and Ryzen 7 3800X, 1080p High, WebGPU. One live drive per build on each route, with traffic and audio. Each column counts frame intervals **over 16.67 ms** out of all intervals.

| Route | 0.6.3 | 0.7.0 |
|:--|--:|--:|
| Bridge · chase | 0 / 2,450 | 0 / 2,359 |
| Gambetta · chase | 0 / 1,890 | 0 / 1,917 |
| Night rain · cockpit | 7 / 1,993 | 0 / 2,001 |

The longest interval in this build was **14.2 ms**. All 6,277 met the budget on these runs. This sample can’t establish a 60 fps floor everywhere. All six drives finished without collisions or console errors. The silent comparison uses separate fixed-step captures at 30 fps. Blur estimates scenery motion, so a moving vehicle at the edge can streak.

[Download the film and frame timings](https://github.com/xLillium/cdlm-driver/releases/download/v0.7.0/Langeais-v0.7.0-captures-and-timings.zip) · [Checks and map comparison](https://github.com/xLillium/cdlm-driver/blob/v0.7.0/docs/releases/v0.7.0/checks.json)
