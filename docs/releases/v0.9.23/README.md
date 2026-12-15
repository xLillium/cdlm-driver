# v0.9.23 · Living Rain-Soaked Langeais: Optical Cockpit Rain Glass, Wiper Refraction & Weather VFX

[Drive Rue Thiers](https://cdlm-driver.vercel.app/?place=thiers) · [Drive Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.23/compare.html)

[![The lit shelves of Concept Optique through the wet door glass, with an amber streetlamp and a clear view down Rue Thiers between sweeps.](https://cdlm-driver.vercel.app/releases/v0.9.23/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.23/compare.html)

In daylight, drag from the drops above the left mirror to the grey sky, then switch to night rain and trace the edge of the sweep behind the raised blades. On Rue Thiers, drag from the lit shelves of *Concept Optique* through the clear patch around the tail lights to the amber streetlamp on the right.

### What changed on the glass and behind the wheels

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Flat white beads sat on the glass like stickers, even under a streetlamp. | Replace the `MeshBasicMaterial` beads with 3D water lenses on the curved panes. Each drop refracts the street in linear HDR. Gravity draws rivulets down the glass and airflow pulls them rearwards as speed rises. | Streetlamps and shop windows cast small, bright caustics in the drops. Streaks lengthen along the door glass. The full glass pass took **0.220–0.229 ms** on the GPU at the median, **0.000 ms** in dry weather or exterior views. |
| Drops stayed in the path of the wipers. | Synchronise the two opposing arcs with the blades. Each blade pushes a ridge of water ahead of it and clears the glass behind it. | The road stays clear between sweeps while drops gather at the edges. **9 mask checks** found no rain on the cabin trim, gauges or mirrors. |
| The tyres threw no individual drops. Even on dry roads, a `Float64Array` age mismatch wrote `NaN` into all **432** droplet slots. | Keep particle ages in step with the simulation. Give spray and limestone chips ballistic trajectories. Check for shelter before raising 3D splash crowns at rain impacts. | Drops break away from the wake, gravel skips off the road and rain splashes on exposed paving. The exterior effects together added **0.065–0.095 ms** of GPU time. |
| Spray and tyre smoke looked flat in the brake lights. | Bake a **16-frame** volumetric flipbook atlas on the GPU. Curl noise carries the volume through each frame. Soft particles follow two aerodynamic wakes and scatter directional sunlight, skylight and ruby brake light. Bilateral upsampling uses scene depth to preserve edges. | Brake light catches the spray behind each wheel. **11 of 11** plume poses passed, with no cockpit bleed or collisions in the exterior checks. |

### How it ran

WebGPU · RTX 2080 Ti · native **1920 × 1080**. In the cockpit, **0 of 420** stationary GPU frames and **0 of 384** driving GPU frames exceeded **16.67 ms**. On the Pont suspendu in night rain, the car accelerated from rest to **73–82 km/h** without a collision. All **203 unit tests** passed.

### Where the illusion thins

* Against the overcast sky, sunlit cream stucco or the bright shelves inside *Concept Optique*, some medium drops have a charcoal rim where the sky should shine through.
* At **0 km/h**, rivulets on the left window already lean **20–25°** rearwards. They should hang almost vertically until the car picks up speed. The ridge ahead of each blade is hard to see without direct backlighting.
* At speed, faint parallel streaks remain along the outer edges of heavy spray. On dry roads, the core of the tyre smoke under handbraking could cast a deeper shadow on itself.

[Source changes · v0.9.22...v0.9.23](https://github.com/xLillium/cdlm-driver/compare/v0.9.22...v0.9.23)
