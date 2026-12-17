# v0.9.40 · Renault Clio I Chipie

[Drive the Clio](https://cdlm-driver.vercel.app/?car=clio&place=bridge) · [Start in the cockpit](https://cdlm-driver.vercel.app/?car=clio&place=bridge&cockpit) · [Watch the gear change](https://cdlm-driver.vercel.app/releases/?v=v0.9.40&scene=2&motion=1) · [Compare both cars](https://cdlm-driver.vercel.app/releases/v0.9.40/compare.html)

[![Red 1994 Renault Clio I Chipie on the Langeais suspension bridge](https://cdlm-driver.vercel.app/releases/v0.9.40/hero.jpg)](https://cdlm-driver.vercel.app/?car=clio&place=bridge)

Take the red three-door across the Loire. Listen to the four-cylinder engine wind up in first gear, then hold **I** in the cockpit. The right glove leaves the wheel, draws the lever back into second and finds the rim again. The left hand keeps steering.

### Behind the wheel

| Try it | What to notice |
|---|---|
| [Cross the bridge](https://cdlm-driver.vercel.app/?car=clio&place=bridge&cockpit) | Accelerate with **W**, **Z** or **↑**. The five-speed gearbox shifts automatically. Hold **I** to glance down, or move the right stick down and right. Release to look ahead. |
| Pull the handbrake | Hold **Space** and watch the right hand reach behind the gear lever. Release it and the hand returns to the moving wheel. |
| Back up | Hold **S** from a stop. The collar lifts into reverse and the reversing lamp comes on. |
| [Drive Rue Gambetta in rain](https://cdlm-driver.vercel.app/?car=clio&place=gambetta&evening&rain) | Watch the intermittent wiper on the hatch. Press **B** for the Clio’s single-tone horn and listen for the echo between the shops. |
| [Take the night crossing](https://cdlm-driver.vercel.app/?car=clio&place=bridge&cockpit&night&rain) | Look for the amber instruments, working clock and two wipers sweeping in parallel. |

### Choosing a car

The RIVE 37 GT remains the default. Choose **Switch to Clio I Chipie** during loading or on the title screen. From the chase view, press **C** twice for the cockpit.

Use **Pause → Change car** during a drive. The game reloads with the other car stopped at your location and restores the camera, time and weather. Each load keeps one player car in memory.

The Clio’s front-wheel-drive handling, 1.2-litre engine sound, finish and patterned upholstery are reconstructions. The four gallery scenes pair the RIVE from v0.9.39 with the Clio from v0.9.40. The cars start in the same places and respond differently to the same pedal inputs.

### Driving checks

All 330 automated tests passed. The Clio completed six GPS drives and six cinematic tours with traffic across dry and wet roads without a collision.

On an RTX 2080 Ti at native 1920 × 1080 with WebGPU High, a three-minute Clio drive at night in rain averaged 86.6 fps. The 95th percentile was 15.1 ms and the 99th percentile was 22.5 ms. Two of 15,586 driving frames exceeded 50 ms, both on Rue Falloux. The longest took 52.6 ms.

In a separate check, switching on rain produced a 52.6 ms frame, missing our 50 ms transition target. The other eleven transitions stayed under 50 ms. The earlier Clio test also showed a short hitch when rain started.

[Source changes · v0.9.39...v0.9.40](https://github.com/xLillium/cdlm-driver/compare/v0.9.39...v0.9.40)
