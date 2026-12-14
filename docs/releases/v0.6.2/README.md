[![The same windows in two builds. Above, the original lit panes. Below, books, a hanging lamp, a piano and flowers.](https://cdlm-driver.vercel.app/releases/v0.6.2/details.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.2/rooms.html#chambre)

**Watch the little sun above the piano.** Move down Rue Gambetta and the picture slips behind a wooden bar. The flowers by the glass barely move. In the top row you can see the same four windows in the previous release.

[**Move the camera**](https://cdlm-driver.vercel.app/releases/v0.6.2/rooms.html#chambre) &nbsp; · &nbsp; [**Drive Rue Gambetta at night**](https://cdlm-driver.vercel.app/?place=gambetta&night) &nbsp; · &nbsp; [**Try it in daylight**](https://cdlm-driver.vercel.app/?place=gambetta)

### Three things to find

| Stop | Where to look |
|:---|:---|
| [Maison De Loof](https://cdlm-driver.vercel.app/releases/v0.6.2/rooms.html#comptoir) | Above the amber canopy, follow the hanging lamp past the dark beams. Drag left to see the wall on the right. |
| [Duo Coiffure](https://cdlm-driver.vercel.app/releases/v0.6.2/rooms.html#livres) | Find the red armchair behind the plant. Press **B** anywhere in the viewer to switch builds at exactly the same camera position. |
| [Café du Château](https://cdlm-driver.vercel.app/releases/v0.6.2/rooms.html#cafe) | In daylight, the sky reflected in the kitchen window ends at the roofline across the street. |

[![Three lights above Duo Coiffure, captured in WebGPU](https://cdlm-driver.vercel.app/releases/v0.6.2/roumer.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.2/rooms.html#salon)

### What stayed fixed

All **67 openings** match the previous exported positions and sizes within 0.1 mm. That checks the model against the previous model. The real frontage measurements remain estimates. We kept the same 25 lit panes, all 31 wall segments, closed shutters, road surfaces, collisions and rooflines. The light volume was rebuilt.

The rooms are original imagined sets. One Blender file holds eight sets with 81 editable objects. They furnish the windows on 28 façades, including 11 dormers. The game places the furniture, lamps and curtains at three depths inside a five-sided room. The small reflections use the mapped street and follow the viewpoint. They omit moving cars and people. A close side view can reveal the flat edges of the layers.

### Did the rooms stay in place?

We triangulated two details using the final WebGPU pictures. A bulb set 0.904 m behind the glass measured **0.903 m**. The sun on the rear wall at 3.120 m measured **3.116 m**. The [stereo check](https://github.com/xLillium/cdlm-driver/blob/v0.6.2/qa/window-depth.mjs) uses visible pixels, camera positions and window geometry. The original PNG pairs are in the archive.

[![The RIVE approaching the lit château along wet Rue Gambetta](https://cdlm-driver.vercel.app/releases/v0.6.2/soir.jpg)](https://cdlm-driver.vercel.app/?place=gambetta&night&rain)

### Frame pacing on the RTX 2080 Ti

**The 60 fps minimum remains open.** Each entry is the number of frame intervals over 16.67 ms divided by all recorded intervals. Both versions ran at native 1920 × 1080 High on WebGPU, with a Ryzen 7 3800X, live audio and traffic. No collisions or resolution reductions occurred.

| Camera and conditions | v0.6.1 | v0.6.2 | Longest in v0.6.2 |
|:---|---:|---:|---:|
| Day · chase | 3 / 5,257 | **1 / 5,552** | 20.5 ms |
| Night rain · cockpit | 4 / 10,747 | **13 / 10,414** | 48.6 ms |
| Dusk into rain · bonnet | 0 / 5,871 | **3 / 5,994** | 20.8 ms |
| All 11 drives | 7 / 21,875 | **17 / 21,960** | 48.6 ms |

**Returning players** get the new windows on the next page load without waiting an hour for an old file to expire. The model, two textures and light data have separate content keys. The last three matched drives used those URLs and recorded 1 / 6,018 late intervals on this build. The table includes all runs.

A rainy cockpit run hit **48.6 ms**. Two extra passes in alternating build order showed 2 / 4,329 late intervals on this build and 4 / 4,102 on the previous build. All four passed the same 10 m section within budget. The cause of the original hitch is unresolved.

The median of eight fixed-view GPU medians moved from **2.855 to 2.873 ms**. The two textures add 1.30 MB to the download and about 49 MiB to the renderer’s memory estimate. The near frontage adds two material draws and sheds 660 triangles. The full room geometry stays in Blender.

### Reproduce the comparison

The map checks and 163 tests passed. All 56 packaged landmarks decoded correctly. Automatic WebGL2 fallback passed a smoke test with WebGPU hidden. The gallery pairs **485 camera positions** across five moves. Its 24 fps video uses 1080p game captures reduced to 720p per view. Some cameras are above street level to show the furnishings.

[**Download the offline viewer and data**](https://github.com/xLillium/cdlm-driver/releases/download/v0.6.2/Langeais-v0.6.2-captures-and-timings.zip) and open **stills/rooms.html** after extracting. The archive includes 42 pairs of stills, all 43,835 driving intervals and 1,920 separate GPU samples.

[Measurements](https://github.com/xLillium/cdlm-driver/blob/v0.6.2/docs/releases/v0.6.2/checks.json) · [Editable rooms](https://github.com/xLillium/cdlm-driver/blob/v0.6.2/blender_out/logis.blend) · [Survey and build steps](https://github.com/xLillium/cdlm-driver/blob/v0.6.2/docs/geography.md#behind-the-glass) · [Changes since 0.6.1](https://github.com/xLillium/cdlm-driver/compare/v0.6.1...v0.6.2)
