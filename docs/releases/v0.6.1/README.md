[![Before and after from the same three camera positions. Slate hips above two shops, the butcher’s amber canopy and scrollwork above Les Halles.](https://cdlm-driver.vercel.app/releases/v0.6.1/details.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#lucarnes)

**Look up as you pass the green shop on Rue Gambetta.** Two sharp gables used to stick out over the street. Now a small dormer rises behind a continuous band of carved limestone. Keep driving and the real gable beside Maison de Rabelais stands out again.

[**Drive towards the château**](https://cdlm-driver.vercel.app/?place=gambetta) &nbsp; · &nbsp; [**Compare 30 views**](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#boucher) &nbsp; · &nbsp; [See the street after dark](https://cdlm-driver.vercel.app/?place=gambetta&night&rain)

### A short walk down the street

| Stop | Where to look |
|:---|:---|
| [Café du Château](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#cafe) | Over the parasols, three projecting window hoods sit under a band of stone teeth. Watch the shadows break at the drainpipe. |
| [Maison De Loof](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#boucher) | Look underneath the canopy to see its amber ribs and dark metal frame. Two rows of carving throw different shadows onto the wall. |
| [Au Coin des Halles](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#pluie) | Choose **2×** and drag the image to the closed shutter on the right. Follow the iron bar from the little heart down to the ring at the foot of the rail. |
| [Duo Coiffure at 19:40](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#salon) | The low light picks out the scalloped blinds, the thin edges of the stonework and the heavier sills. |

[![Across the shade on Rue Gambetta from the RIVE 37 GT, looking along both lines of shops to the château](https://cdlm-driver.vercel.app/releases/v0.6.1/chateau.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#chateau)

### What stayed fixed

All **31 wall segments** kept their original building ID, edge, position, angle, length and ground profile. The road, collision and terrain data are unchanged. Of 1,907 town building batches, 10 changed. The roof fix also removes six automatic dormer placements where the street survey called for a different silhouette.

The two short slate hips follow the IGN LiDAR HD survey. The mean absolute height difference over the first three metres fell from **32 to 25 cm** at the [green shop](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#vert) and **56 to 49 cm** at the [insurance office](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#taille). This checks the fit against the same 438 returns that informed the work. Heights at 2,800 samples farther back stayed the same.

The stone profiles, ironwork, blinds and paint are estimates from street photography. The original Blender file reopens with 134 editable parts and 28 packed textures. The eight repeating strips of stone share one material. The close model grew from 18 to 20 draws and from 112,380 to 123,912 triangles. The distant version still uses one draw. Both packaged models and the new maps together add 1,024,590 bytes before transfer compression.

### The 60 fps check

On this 118 m section of Rue Gambetta, **WebGPU missed 6 of 11,953 intervals**. **WebGL2 missed 84 of 11,681**. The target of 16.67 ms on every frame is still open.

| Late intervals / total | v0.6.0 | v0.6.1 | Worst in v0.6.1 |
|:---|---:|---:|---:|
| WebGPU · Day · chase | 2 / 3,521 | **0 / 3,725** | 14.1 ms |
| WebGPU · Night rain · cockpit | 19 / 3,887 | **6 / 4,333** | 21.0 ms |
| WebGPU · Dusk into rain · bonnet | 2 / 3,926 | **0 / 3,895** | 14.1 ms |
| WebGL2 · Day · chase | 11 / 3,394 | **20 / 3,270** | 34.9 ms |
| WebGL2 · Night rain · cockpit | 39 / 3,441 | **28 / 3,373** | 20.9 ms |
| WebGL2 · Dusk into rain · bonnet | 38 / 5,426 | **36 / 5,038** | 222.3 ms |

**The longest hitch was 222.3 ms.** On the first WebGL2 drive from dusk into rain, ten consecutive intervals exceeded 60 ms near 1,530 m on the bridge route. Time rose both inside the game and between updates. In the same seven metres the next two runs peaked at 14.0 and 20.8 ms. The cause remains unconfirmed. The full sequence is in the download under **WebGL2-adeve061webgl.csv**, starting at frame 1419.

The 26 drives used Chromium at 1920 × 1080 on an RTX 2080 Ti and Ryzen 7 3800X, with High quality, live sound and traffic. Every drive finished without contact or console errors. WebGPU ran the scene at native resolution throughout this release’s six drives. WebGL2 reduced scene size for 970 frames. These runs begin after the crossing where the test driver had trouble in [v0.6.0](https://github.com/xLillium/cdlm-driver/releases/tag/v0.6.0). That junction still needs a separate fix.

In a separate GPU check, the median of eight camera medians went from 2.80 to 2.83 ms on WebGPU and 6.07 to 6.19 ms on WebGL2. Repeating WebGL2 in reverse order gave 6.06 ms for this version and 6.73 ms for the earlier one. These timestamps measure GPU work separately from frame pacing.

### Files and checks

The map checks and 161 tests passed. We decoded all 56 packaged landmarks and checked their geometry, attributes and textures against the Blender exports. The viewer uses WebGPU game captures with traffic hidden. Camera, lens, weather and time match across each pair. The archive contains **47,229 consecutive driving intervals**, all 5,760 GPU samples and the camera records from both renderers. Open **stills/walk.html** after extracting the archive.

[**Get the offline comparison and timing data**](https://github.com/xLillium/cdlm-driver/releases/download/v0.6.1/Langeais-v0.6.1-captures-and-timings.zip) · [Results](https://github.com/xLillium/cdlm-driver/blob/v0.6.1/docs/releases/v0.6.1/checks.json) · [Editable Blender file](https://github.com/xLillium/cdlm-driver/blob/v0.6.1/blender_out/landmark_gambetta.blend) · [Survey, credits and build steps](https://github.com/xLillium/cdlm-driver/blob/v0.6.1/docs/geography.md#rue-gambetta) · [Changes since 0.6.0](https://github.com/xLillium/cdlm-driver/compare/v0.6.0...v0.6.1)
