[![The RIVE 37 GT in the shade on Rue Gambetta, framed by warm shopfronts and the towers of the château](https://cdlm-driver.vercel.app/releases/v0.6.0/gambetta-day.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#gambetta/day)

**Look at the strip of petrol teal just above the tail lights.** On Rue Gambetta at 19:40, that panel used to disappear into the road. Now the curve of the wing catches the sky, the ivory stripes hold their colour and you can still pick out the château between the roofs.

[**Drive Rue Gambetta**](https://cdlm-driver.vercel.app/?place=gambetta&evening) &nbsp; · &nbsp; [**Compare 49 views**](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#gambetta/gold) &nbsp; · &nbsp; [Try the cockpit in the rain](https://cdlm-driver.vercel.app/?place=bridge&rain&cockpit)

[**Watch Bleu paon · 14 seconds, 1080p60 with sound**](https://github.com/xLillium/cdlm-driver/releases/download/v0.6.0/Langeais-0.6.0-Bleu-paon.mp4)

The film cuts between two drives on the mapped route, with the original engine, road and weather synthesis. It uses a faster sky clock, two camera angles per drive and no traffic. We recorded one frame at a time. The real-time results appear below.

### What to look for

| Where | What changes |
|:---|:---|
| [The shopfronts in daylight](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#gambetta/day) | Warm tuffeau faces cooler blue shade. The upper sky takes on a stronger blue while the far side of the valley keeps its haze. |
| [The café at golden hour](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#ailes/gold) | Follow the band of light over the RIVE’s front wings and across the stripes. In the rain, individual drops bend that reflection. |
| [The bridge at 19:40](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#pont/gold) | The dry deck catches a soft reflection ahead. As rain settles, the wet road takes over and carries the colour of lamps and traffic. |
| [The church at blue hour](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#clocher/blue) | The spire rises over the rows of slate. As the sun drops, the lighting turns towards the street lamps and windows. |

The five palettes follow the sun, cloud cover and rain. The map, buildings, camera positions and original RIVE model are unchanged. The lighting is an artistic interpretation. Performance mode gets the scene lighting and reflections on the paint, while High and Photo also get the depth-dependent colour treatment.

### Colour you can check

Open the comparison and choose a row under **Lightness**. A marker lands on the measured pixels. Drag the divider or use **Before** and **After** to see either full frame. Each reading covers 24 × 16 pixels in the original 1080p output. CIE L* runs from black at 0 to white at 100.

| Rue Gambetta · WebGPU | v0.5.0 | v0.6.0 |
|:---|---:|---:|
| Sunlit wall at 11:20 | 80.1 | 79.6 |
| Shaded wall across the street | 51.9 | 40.8 |
| Teal tail panel at 19:40 | 3.1 | 12.3 |
| Asphalt beside the RIVE at 19:40 | 6.3 | 6.1 |

The daytime gap between the walls grew from **28.2 to 38.8 points**. At 19:40 the teal sits above the road in lightness. Across 196 samples in the new build, WebGPU and WebGL2 differed by 0.05 points on average. The largest difference was 2.12 points on the wet setts by Saint-Jean.

[![The RIVE 37 GT passes the Café du Château in soft evening light](https://cdlm-driver.vercel.app/releases/v0.6.0/ailes-gold.jpg)](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#ailes/gold)

### The 60 fps check

**WebGPU missed 1 of 10,769 intervals. WebGL2 missed 55 of 9,631.** The 16.67 ms target still fails on individual frames. The cockpit drive in town was the slowest section.

| Late intervals / total | v0.5.0 | v0.6.0 | Worst in v0.6.0 |
|:---|---:|---:|---:|
| Bridge · WebGPU | 0 / 5,502 | **0 / 5,514** | 14.0 ms |
| Station · WebGPU | 0 / 1,760 | **0 / 1,797** | 14.0 ms |
| Château approach · WebGPU | 4 / 3,277 | **1 / 3,458** | 20.9 ms |
| Bridge · WebGL2 | 6 / 5,363 | **4 / 5,439** | 20.9 ms |
| Station · WebGL2 | 19 / 1,318 | **19 / 1,387** | 27.7 ms |
| Château approach · WebGL2 | 27 / 3,003 | **32 / 2,805** | 27.8 ms |

We measured two 375 m crossings, a 183 m trip past the station in the rain and a 170 m cockpit approach for each build and renderer. Chromium ran at 1920 × 1080 on an RTX 2080 Ti and Ryzen 7 3800X. The High preset kept the new WebGPU scene at native resolution throughout. WebGL2 reduced scene size for 1,295 frames and reached 75% in town. Its longest sequence over budget lasted five intervals.

**Known junction issue** &nbsp; The test driver made contact with crossing traffic on the château approach in both versions, on both renderers. All station and bridge runs were clear. The archive keeps four extra drives from before the low sun adjustment under a separate trial label. Those 12,128 intervals are excluded from the table.

A separate test timed nine fixed cameras, 120 samples each. In the first pass, the median of those camera medians went from 2.57 to 2.58 ms on WebGPU and 5.86 to 6.69 ms on WebGL2. We repeated the test with the final build first. Against v0.5.0, that gave **2.61 versus 2.60 ms** on WebGPU and **5.65 versus 6.06 ms** on WebGL2. On Rue Gambetta at dusk the final WebGL2 result was still slower, at 6.93 versus 6.48 ms. The two orders give different overall results on WebGL2.

The map checks and 159 tests passed. The archive includes every timing row from all 20 drives, all 8,640 fixed-camera samples and the colour readings. Open **stills/colour.html** to use the comparison offline.

The 49 pairs share their camera positions, lenses, weather and in-game clock. The stills use WebGPU with traffic disabled. All drives kept traffic and sound on.

[**Download the offline viewer and every frame interval**](https://github.com/xLillium/cdlm-driver/releases/download/v0.6.0/Langeais-v0.6.0-captures-and-timings.zip) · [Lightness readings](https://github.com/xLillium/cdlm-driver/blob/v0.6.0/docs/releases/v0.6.0/readings.json) · [Driving results](https://github.com/xLillium/cdlm-driver/blob/v0.6.0/docs/releases/v0.6.0/checks.json) · [Lighting notes and reproduction steps](https://github.com/xLillium/cdlm-driver/blob/v0.6.0/docs/lighting.md#bleu-paon) · [Source changes](https://github.com/xLillium/cdlm-driver/compare/v0.5.0...v0.6.0)
