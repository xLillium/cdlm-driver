# v0.9.24 · Motion-Clean Cinema WebGPU TAA, Halton Jitter & Native-Res TSR

[Drive Pont suspendu](https://cdlm-driver.vercel.app/?drive&quality=native&place=bridge) · [Drive Rue Thiers](https://cdlm-driver.vercel.app/?drive&quality=native&place=thiers) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.24/compare.html)

[![The teal RIVE approaching the stone arch of the Pont suspendu de Langeais, framed by suspension cables and steel railings above the Loire.](https://cdlm-driver.vercel.app/releases/v0.9.24/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.24/compare.html)

On the bridge, follow the cables through the arch, then check the fine lines in the grille above the **37 · GT** plate. Switch to Rue Thiers and drag across the shutter under *Le Reinitas* on the right, then try the row of white shutters on the left of Place du 14 Juillet.

### What changes when the car moves

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Distant suspension rods broke into dashes and the diagonal cables climbed in steps. | Shift the camera by a fraction of a pixel over **16 Halton phases**. Native-resolution temporal reconstruction (TSR) combines those samples with Catmull–Rom filtering in Karis-compressed YCoCg colour space. | Cables read as continuous lines and the grille slats stay distinct. The entire TAA pass took **0.168–0.170 ms** at the median, with no extra render targets. |
| Diagonal bands swam across the corrugated shutter and the Mairie’s louvres shimmered. | A directional Laplacian detects alternating detail. The filter keeps up to **16 phases** of history there and discards old samples quickly on moving asphalt and shadows. | The bands disappear even at **13.2 km/h** on Rue Thiers. The shop signs, hanging glasses and iron balconies retain their fine edges. |
| Asphalt streaked and the shadows of the railings blurred together on the bridge. | Use the slope of inverse depth to distinguish silhouettes from continuous road and pavement surfaces before extending motion vectors. Reproject with unjittered camera matrices. | At **37.1 km/h**, the road grain and individual shadows stay clear. Modelled reprojection error was below **0.000028 px**. |
| Ordinary town speeds blurred the whole street. | Control the scenery shutter separately from wheel and traffic motion. | Streets stay crisp through **38 km/h**. Oncoming traffic and spinning spokes still blur, and full scenery blur returns above **50 km/h**, tested at **107.5 km/h**. |

### How it ran

WebGPU · RTX 2080 Ti · native **1920 × 1080**. Median GPU frame times were **6.228 ms** on the bridge, **9.079 ms** on Rue Thiers and **8.861 ms** at the Mairie. **0 of 1,440** frames exceeded the **16.67 ms** budget for 60 FPS. The TAA pass took **0.172–0.567 ms** at the 95th percentile across the three views.

In the six-second driving test, median CPU time rose from **4.75 to 4.85 ms** and the 95th percentile rose from **7.05 to 7.35 ms**. There were no collisions, errors or visible trails behind dark objects.

Photo Mode locks after **16 samples**. Repeated captures showed zero difference and no unstable pixels. All **4 photography checks**, **14 vernis checks** and **203 unit tests** passed.

### Where detail still softens

* Up close, moving cobbles on Rue Thiers lose about **10%** of their fine contrast along the direction of travel compared with the unfiltered image. The difference is hard to see at driving speed.
* Against bright sky, the thinnest prongs of distant rooftop aerials blend into the background. The next challenge is to recover their shape without bringing back the one-pixel sparkle.

[Source changes · v0.9.23...v0.9.24](https://github.com/xLillium/cdlm-driver/compare/v0.9.23...v0.9.24)
