# v0.9.21 · Cinema WebGPU Driving Motion Blur, Per-Object Traffic/Wheel Velocity & Motion Vectors

[Drive Pont suspendu](https://cdlm-driver.vercel.app/?drive&place=bridge) · [Drive Rue Gambetta](https://cdlm-driver.vercel.app/?drive&place=gambetta) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.21/compare.html)

[![The teal RIVE 37 GT crossing Pont suspendu de Langeais at 114 km/h, with the bridge railings streaking past its right rear wheel.](https://cdlm-driver.vercel.app/releases/v0.9.21/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.21/compare.html)

In chase view at **114 km/h** on Pont suspendu, drag across the asphalt just below the exhausts, then compare the spinning spokes with the sharp **37 · GT** plate. On Rue Gambetta, follow the cobblestones back from the tyres, then switch to night rain and watch the oncoming headlights as the cars close in.

### What changed behind the lens

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| A sharp rectangle of road seemed to travel with the RIVE under the rear diffuser. | Use motion vectors to separate the movement of the road from the movement of the bodywork. | Asphalt and cobblestones streak all the way up to the car. The RIVE badge and plate stay sharp. The three live drives ran at **63.6–73.4 fps**. |
| Railings and shopfronts appeared twice in the same frame. | Replace four samples with **17** along each motion vector for a **180° shutter**. Sample in linear HDR after indirect lighting, wet reflections and night haze. | At **76 km/h**, the lettering on *FÉMININ* and *Café du Château* trails smoothly past the camera. The complete blur pass took **0.445–0.522 ms** at the median. |
| Passing cars blurred like stationary scenery, and the alloy spokes looked frozen. | Track each vehicle’s velocity relative to the camera and include wheel rotation in the motion vectors. | Oncoming lights streak with the approaching car. At **82–114 km/h** the spokes soften while the wheel arches stay crisp. Draw calls and triangle counts stayed the same. |

### How it ran

WebGPU · native **1920 × 1080** · RTX 2080 Ti. The highest 95th-percentile time for motion blur was **0.78 ms**. The pass needs no extra render target attachments. When stationary, in Photo Mode, on foot or at the title screen, it issued **zero compute dispatches** and took **0.00 ms**.

Pont suspendu at 114 km/h used **305** draw calls, Rue Gambetta at 76 km/h used **695** and the bridge in night rain at 82–91 km/h used **303**. All **194 tests** passed. Repeat photography captures showed zero difference and no unstable pixels. The wet-street check passed.

### Where the illusion thins

* On Rue Gambetta at 76 km/h, a few dark pixels show through the blurred orange and pink petals in the café planter at the far right. The petal cutouts are the first place to check next.
* At full zoom, the nearest vertical bridge hanger has a faint feathered edge against the sky. A denser sample pattern could help on thin silhouettes.
* At high closing speeds, the oncoming car’s bright daytime running lights thicken slightly. Watch the width of those strips on the next night crossing.

[Source changes · v0.9.20...v0.9.21](https://github.com/xLillium/cdlm-driver/compare/v0.9.20...v0.9.21)
