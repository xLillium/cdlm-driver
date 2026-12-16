# v0.9.26 · Forza-Grade RIVE 37 GT Driving Feel, Multi-Stage Suspension & Cinema Camera

[Drive Pont suspendu](https://cdlm-driver.vercel.app/?drive&place=bridge) · [Drive Place du 14 Juillet](https://cdlm-driver.vercel.app/?drive&place=mairie) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.26/compare.html)

[![The teal RIVE 37 GT leans into the left turn from Place du 14 Juillet onto Rue Gambetta, with tyre smoke over the cobbles and the towers of the Château de Langeais ahead.](https://cdlm-driver.vercel.app/releases/v0.9.26/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.26/compare.html)

Launch on the Pont suspendu, feel the nose nod on the shift into second, then brake hard after the double tap of a bridge joint. Turn left off Place du 14 Juillet at **36 km/h**, watch the rear lamps tilt against the kerb, then [try the same turn from the cockpit](https://cdlm-driver.vercel.app/?drive&place=mairie&cockpit) and follow the château down Rue Gambetta.

### How the RIVE carries its weight

| What felt flat | Technique | Visible & FPS impact |
|---|---|---|
| The body barely moved as the V8 pulled through the gears. | Tune compression and rebound separately, with progressive bump stops and front and rear anti-roll bars. | Full-throttle squat grew from **+1.33° to +3.01°**. As torque cuts, the nose nods **1.31°** into second and **0.92°** into third, up from 0.44° and 0.32°. |
| Hard braking and a brisk turn looked much like cruising. | Let the suspension compress under braking and settle as the load comes off. A critically damped spring lets the chase camera close in and trail back over **5.24–7.13 m**. | At **61 km/h** the camera closes on the rear plate. Peak dive went from **−1.80° to −3.40°**, with a **+0.24°** rebound at rest. Cornering roll grew from **1.77° to 2.84°**. Braking distance held at **49.012 m** and top speed at **309.49 km/h**. |
| Steel joints, granite setts and gravel felt too similar. | Each wheel samples the road at its own contact point. Bridge joints sit **24 m** apart, so the rear axle hits each one **2.613 m** after the front. Wheel speeds also drive slip feedback under traction control and ABS. | Peak wheel velocity on the bridge rose from **0.29 to 0.775 m/s**. On the cobbles, RMS wheel travel grew from **3.40 to 10.07 mm**. Maximum kerb contact error was **0.008 mm**. |
| The chase camera tucked inside the bend and the driver looked past the turn. | Swing outside the corner and use steering input to look **10.34°** into the turn in chase view and **11.40°** in the cockpit. Separate low-speed scenery blur from wheel and traffic blur. | The chase view moved from **0.214 m inside to 0.636 m outside** in the matched turn. The château comes into view sooner. Cobbles and the *TOUTES DIRECTIONS* sign stay legible at **36 km/h** under TAA. Full scenery blur returns above **50 km/h**. |
| The driver seemed insulated from the road. | Feed impacts into steering kickback, camera shake and dual-motor rumble. Acceleration tilts the helmet and braking tips it forward. | The steering rim kicks over rough ground and the driver moves with the car. Across the update, measured GPU time increased by **0.00 ms**. |

### How it ran

Native **1920 × 1080** WebGPU median GPU times were **6.12 ms** in bridge chase view and **8.70 ms** in the town cockpit. The driving clips recorded no collisions or errors. Repeated Photo Mode captures matched exactly, with zero unstable pixels. **203/203** unit tests passed.

An independent blind review of two matched **720p, 30 FPS** drives and three locked **1080p** views scored the update **8/10**. Reviewers found no severe defects or regressions in previously tested features.

### What still needs tuning

* At full left look-ahead, about **40%** of the far-right *ESSENCE* dial slips off-screen. The speedometer, tachometer and oil gauges stay visible. A slightly smaller **9–10°** peak angle or a small sideways shift of the driver’s viewpoint could keep the fuel dial in frame.
* Clip CPU time rose from **8.1 to 8.9 ms** at the median and **12.4 to 14.0 ms** at the 95th percentile. Both remain within the **16.67 ms** budget for 60 FPS.
* A mock actuator verified both rumble motors’ signals. Vibration strength still needs tuning on a physical controller.

[Source changes · v0.9.25...v0.9.26](https://github.com/xLillium/cdlm-driver/compare/v0.9.25...v0.9.26) · 9 files changed · 607 insertions · 148 deletions
