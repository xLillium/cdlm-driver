<h1 align="center">Langeais · RIVE 37 GT</h1>

<p align="center">Explore my hometown in France’s Loire Valley.<br>A free-roam driving game built with Three.js and WebGPU.</p>

<p align="center">
  <a href="https://cdlm-driver.vercel.app/?drive"><strong>Play in your browser</strong></a> &nbsp; · &nbsp;
  <a href="https://cdlm-driver.vercel.app/?car=clio&amp;place=bridge&amp;cockpit"><strong>Drive the Clio</strong></a> &nbsp; · &nbsp;
  <a href="https://cdlm-driver.vercel.app/?tour&amp;evening"><strong>Evening tour</strong></a><br>
  <a href="#controls">Controls</a> &nbsp; · &nbsp;
  <a href="https://cdlm-driver.vercel.app/releases/">Release gallery</a> &nbsp; · &nbsp;
  <a href="https://github.com/xLillium/cdlm-driver/releases/latest">Latest release</a> &nbsp; · &nbsp;
  <a href="#run-locally">Run locally</a>
</p>

<a href="https://cdlm-driver.vercel.app/?place=gambetta&amp;night&amp;rain"><img src="docs/images/langeais-at-night.webp" width="100%" alt="The teal RIVE 37 GT on rain-soaked Rue Gambetta, with the château lit up at the end of the street"></a>

<p align="center"><em>“I know a shortcut. I never take it.”</em></p>

Start on the south bank of the Loire. Listen for the double thump as the wheels cross a joint in the suspension bridge. Follow the railway into town, find the château by its roofline, then park and walk up to the drawbridge.

The whole map is open from the start. The [cinematic tour](https://cdlm-driver.vercel.app/?tour) follows the RIVE through live traffic in 22 shots. **Steer or touch a pedal** to take the wheel at any point.

For the best experience, use desktop Chrome or Edge with hardware acceleration. The first drive downloads a few hundred megabytes.

**[New in v0.9.47](docs/releases/v0.9.47)** · Smaller downloads and earlier shader preparation help you get on the road sooner. Try [High · Auto 120 on a rainy night](https://cdlm-driver.vercel.app/?tour&quality=high&night&rain) or [High · Native](https://cdlm-driver.vercel.app/?drive&quality=native) for a fixed scene resolution.

## Pick a drive

The **RIVE 37 GT** is the default. Choose **Switch to Clio I Chipie** during loading or on the title screen to drive the red 1994 Renault. You can also pause and select **Change car**. The scene reloads with the other car stopped at your location.

### An evening at the guinguette

| ![The driver plants a boot on the road and steps out of the red Clio](docs/images/clio-guinguette.jpg) | ![The driver at a guinguette table facing another guest, with the Loire beyond](docs/images/terrasse-loire.jpg) |
|:---:|:---:|
| **D 952 · Above the Loire** | **Guinguette Langeais-Loire · On the terrace** |

1. Start on the south bank in either car. Press **E** for the evening drive. Open the atlas with **M**, search for `guinguette` and choose **Set GPS**.
2. Cross the suspension bridge and stop by the river. Leave enough room to swing the driver’s door open. Switch off the engine with **U** and press **F** to step out.
3. Follow the dotted gold line on the minimap down to the terrace. Walk up beside the empty chair and press **Enter** to sit. Press **C** for the view from your seat. The evening continues while you watch the lights come on.
4. Press **Enter** to stand. Walk back to the driver’s door, press **F** to climb in and **U** to start the engine. If you skip **U** when parking, the driver handles the ignition in both directions.

Try a café table in town or approach a bench from the front. For an indoor stop, search the atlas for `visit`. Follow the last stretch on foot and press **Enter** at the door. The château, station, bakery and optician each have one furnished room imagined for the game. Try opening the coffer, stamping a ticket, weighing a loaf or lifting a pair of glasses. Click an object or face it and press **Enter**. Turn back towards the entrance to leave.

### More drives

In the Clio, press **C** twice for the cockpit. Hold **I** to glance at the five-speed lever, then accelerate or tap **Space**. Watch the right glove leave the wheel, work the control and return to the turning rim. Release **I** to look ahead. [See the gear change and handbrake in motion](https://cdlm-driver.vercel.app/releases/?v=v0.9.40&scene=2&motion=1).

**Eleven new stops in v0.9.41.** Walk under the brick arches of [Les Halles](https://cdlm-driver.vercel.app/?place=halles), follow the path from the [municipal pool](https://cdlm-driver.vercel.app/?place=piscine) to the [timber shelter](https://cdlm-driver.vercel.app/?place=preau), then take the Clio to [La Fourchine after dark](https://cdlm-driver.vercel.app/?car=clio&place=carrefour&night). [Compare the four locations in motion](https://cdlm-driver.vercel.app/releases/?v=v0.9.41&scene=1&motion=1).

**Sunday in town.** Choose [Marché du dimanche](https://cdlm-driver.vercel.app/?place=marche) on WebGPU and press **F** to walk between the stalls. Leave by the library, follow the path to the mairie and watch the crossing on Rue Thiers. Select **Les Halles** on the map to return to the everyday square. [Watch the town wake up](https://cdlm-driver.vercel.app/releases/?v=v0.9.43&scene=1&motion=1).

**By the water.** Watch a rally at [Tennis du lac](https://cdlm-driver.vercel.app/?place=tennis), then press **G** for rain and follow the walkers to the [wooden shelter](https://cdlm-driver.vercel.app/?place=preau). On the way home, look for shoppers carrying groceries at [Carrefour](https://cdlm-driver.vercel.app/?place=carrefour) and the [optician’s shop](docs/brosse.md) opposite the château.

**Below the château.** Start outside [Marguerite](https://cdlm-driver.vercel.app/?place=marguerite) and press **F** to explore the shopfronts on Rue Anne de Bretagne. Look up at the gable of [Maison Renaissance](https://cdlm-driver.vercel.app/?place=renaissance), then head to [Rue Foulques Nerra](https://cdlm-driver.vercel.app/?place=foulques_nerra) for the cellars cut into the hillside. [Compare the town and its residents](https://cdlm-driver.vercel.app/releases/?v=v0.9.46&scene=1&motion=1).

**A walk along the Loire.** Park by the [guinguette](https://cdlm-driver.vercel.app/?place=guinguette) and press **F** to walk down to the tables. At the [slipway](https://cdlm-driver.vercel.app/?place=cale), watch the two wooden boats rock below the suspension bridge. [See the riverbank after dark](https://cdlm-driver.vercel.app/releases/?v=v0.9.45&scene=9&motion=1).

Click a photo to start nearby. These are in-game captures from v0.9.38.

| [![RIVE 37 GT crossing the Loire between the stone towers at sunset](docs/images/pont-suspendu.webp)](https://cdlm-driver.vercel.app/?place=bridge&evening) | [![Sunlight through the trees on the bend along Allée du Lac](docs/images/allee-du-lac.webp)](https://cdlm-driver.vercel.app/?place=lake) |
|:---|:---|
| **[Pont suspendu · Golden hour](https://cdlm-driver.vercel.app/?place=bridge&evening)**<br>Press **E** to hold the sunset over the Loire. Press it again to let night fall. | **[Allée du Lac · Daylight](https://cdlm-driver.vercel.app/?place=lake)**<br>Ease a wheel onto the verge. Watch the grass bend and spring back. |
| [![The château through the rain on the windscreen, with a wiper mid-sweep](docs/images/rue-gambetta.webp)](https://cdlm-driver.vercel.app/?place=gambetta&night&rain&cockpit) | [![The driver standing beside the RIVE at the foot of the château drawbridge](docs/images/chateau-a-pied.webp)](https://cdlm-driver.vercel.app/?place=chateau) |
| **[Rue Gambetta · Night rain](https://cdlm-driver.vercel.app/?place=gambetta&night&rain&cockpit)**<br>Look out the side window. Stop and reverse to see the drops change direction. | **[Château de Langeais · On foot](https://cdlm-driver.vercel.app/?place=chateau)**<br>Park and press **F** to get out. Press **C** for a first-person walk up the steps. |

**Know the town?** Press **M** and search for a street, landmark or house number. Try `Rue de Tours` or `Champ de la Motte`. **Set GPS** plots the route. **Start here** moves the car to a public approach. The marker stays at the address, so you might walk the last few metres.

<details>
<summary>Open the atlas and jump to more places</summary>

[Station](https://cdlm-driver.vercel.app/?place=gare) · [Place Saint-Jean](https://cdlm-driver.vercel.app/?place=eglise) · [La Roumer](https://cdlm-driver.vercel.app/?place=river) · [Cinéma](https://cdlm-driver.vercel.app/?place=cinema) · [Le Kiosque](https://cdlm-driver.vercel.app/?place=kiosque&night) · [Champ de la Motte](https://cdlm-driver.vercel.app/?place=motte) · [Les Mistrais](https://cdlm-driver.vercel.app/?place=mistrais) · [Collège](https://cdlm-driver.vercel.app/?place=college)

![The in-game atlas with a route from the south bank of the Loire to Château de Langeais](docs/images/atlas.jpg)

</details>

## Along the way

- **A trail on the bridge.** Pull the handbrake with **Space**, then hold **Shift** to look back at the rubber left by the rear wheels. Press **G** for rain and watch water return to the tyre tracks. In town, listen to the horn with **B** and watch for amber signals as traffic turns. [See the tracks and signals in motion](https://cdlm-driver.vercel.app/releases/?v=v0.9.39&scene=1&motion=1)
- **The RIVE under braking.** Watch the nose dip as the weight shifts forward. A brief skid on dry asphalt gives a wisp of smoke. Hold the slide and the plume builds. [Compare the suspension](https://cdlm-driver.vercel.app/releases/v0.9.26/compare.html) · [Compare smoke, glass and wet streets](https://cdlm-driver.vercel.app/releases/v0.9.38/compare.html)
- **The V8 under the railway.** Lift off as you enter the underpass. The exhaust note fills the arch, then opens out again. Inside the car the rain softens and the wipers come forward. [Listen to three matched recordings](https://cdlm-driver.vercel.app/releases/v0.9.25/compare.html)
- **The last light over town.** Start the [evening drive](https://cdlm-driver.vercel.app/?drive&evening). In about two and a half minutes the shadows lengthen, shop windows light the pavement and the first drops reach the glass. [See the valley haze](https://cdlm-driver.vercel.app/releases/v0.9.36/compare.html) · [See the café lights](https://cdlm-driver.vercel.app/releases/v0.9.31/compare.html)

[Explore the release guide](docs/releases/README.md) · [All GitHub releases](https://github.com/xLillium/cdlm-driver/releases)

## Controls

Use **W A S D**, the arrow keys or **Z Q S D** on a French AZERTY keyboard. Press **K** for the in-game guide.

| Action | Keyboard and mouse | Xbox layout |
|:---|:---|:---|
| Accelerate · brake and reverse | **W** · **S** | RT · LT |
| Steer · look around | **A D** · drag | Left stick · right stick |
| Handbrake · look behind | **Space** · **Shift** | A · B |
| Sound the horn while driving | Hold **B** | — |
| Chase → bonnet → cockpit → wide chase | **C** | Y |
| Cockpit · look at the console | Hold **I** or drag down and right | Right stick down and right |
| Open car controls · browse · use | **Tab** · **← →** · **Enter** | D-pad ↓ · ← → · ↑ |
| Ignition · driver and passenger doors | **U** · **1** and **2** | Car controls |
| Driver and passenger windows | **3** and **4** | Car controls |
| Hazards · wipers (auto, on, off) | **5** · **6** | Car controls |
| Get out when stopped · get back in | **F** | LB |
| Walk · run · switch perspective | **W A S D** · **Shift** · **C** | Left stick · A · Y |
| Use a control or object · enter or leave · sit or stand | **Enter** or click the prompt | D-pad ↑ |
| Recover the car or return to it | **R** | X |
| Atlas · clear route | **M** · **X** | View opens the atlas |
| Minimap · full HUD | **N** · **H** | Right stick click toggles HUD |
| Day, dusk, night · rain · headlights | **T** · **G** · **L** | Left stick click toggles lights |
| Start, hold or resume the evening | **E** | Menu → Evening drive |
| Start or leave the tour | **J** | Menu → Bridge to château |
| Photo Mode · save | **O** · **Enter** | RB · A |
| Mute · adjust the mix | **V** · **Esc** → Sound | Menu → Sound |
| Pause and settings | **Esc** | Menu |

Both cars have clickable cockpit controls. Press **C** twice from chase view, hold **I** and click a switch. Close both front doors before driving away.

### Photograph the drive

Photo Mode works outdoors while driving, walking or sitting.

Try the cover shot. [Start near the château in the rain](https://cdlm-driver.vercel.app/?place=gambetta&night&rain), press **O** and swing the camera low behind the RIVE. Set the lens to **32 mm** at **ƒ/4**, focus on the car and leave room for the reflections. Press **Enter** to save a PNG without the controls.

<details>
<summary>Camera, focus and framing shortcuts</summary>

- In the tour, Photo Mode keeps the current shot. In free roam it opens on the car or walker. **F** switches between the original view and the orbit camera.
- Drag to orbit and scroll to move closer. Hold **Shift** while dragging to pan or while scrolling to change focal length. On touchscreens, pan with two fingers and pinch to zoom.
- Click or tap a focal point. **Auto** tracks the subject and **Deep** keeps the scene sharp. Try a wider aperture to turn distant lamps into [soft circles of light](https://cdlm-driver.vercel.app/releases/v0.9.20/compare.html).
- Use **← →** to select a dial and **↑ ↓** to adjust it, or use the D-pad. **C** toggles the grid, **R** resets the camera and **H** hides the controls. Tap the image to bring them back.

</details>

## How Langeais was built

| Mapped area | Public road centre lines | Searchable address points | Driving simulation |
|:---:|:---:|:---:|:---:|
| **6.3 × 4.4 km** | **[102.6 km](artifacts/streets.json)** | **[2,167](artifacts/address-navigation.json)** | **[120 Hz](src/driving.js)** |

One world unit is one metre. The map covers the historic centre, the southern bridge approach and the hills north of the railway. The car, traffic and route planner share a street network, including nearby connectors.

Laser survey data supplied the [roof shapes](artifacts/roof-survey.json) for 4,063 of 4,522 building footprints. The château, church, station and suspension bridge have their own editable Blender models. Street photographs guided the shopfronts. Some street widths, gardens and architectural details are estimates. [Read the survey notes](docs/geography.md).

The [water left on the road](src/weather.js) affects tyre grip, reflections, spray and sound. [Stop beside the château in the rain](https://cdlm-driver.vercel.app/?place=chateau&rain), press **G** to clear the sky and watch the reflection of the red sign fade as the gutter dries.

## Run locally

Use Node.js 22 and npm. The map and models are included. You can play without API keys or Blender.

```sh
git clone https://github.com/xLillium/cdlm-driver.git
cd cdlm-driver
npm ci
npm run dev
```

Open the URL Vite prints. For a production build and the project checks, run these from the repository root.

```sh
npm run verify:fast
npm test
npm run check:map
npm run build
npm run preview
```

For the local evening drive, append `?drive&car=clio&evening` or `?drive&car=rive&evening` to the URL. Replace `drive` with `place=guinguette` to start at the riverside stop.

The [journey tests](tests/player-journey.test.js) drive both cars across the bridge, walk to the table and return after dark using the fixed-step simulation. For in-game checks with Playwright Chromium, set `QA_URL` to the running server URL including the trailing slash and run `node qa/immersion.mjs`. Set `QA_PARAM` to `car=clio&evening` or `car=rive&night&rain`. Append `&webgl` to test WebGL2. The script captures each interaction at a repeatable position, then tests pause, re-entry and acceleration in real time.

<details>
<summary>Graphics, performance and camera comfort</summary>

- Three.js uses WebGPU when available, with a [WebGL2 fallback](https://cdlm-driver.vercel.app/?webgl).
- In **Esc → Graphics**, **High · Auto 120** targets 120 fps on high-refresh WebGPU displays. It adjusts the scene resolution under load and keeps the interface at full size. Frame rate depends on hardware, traffic, weather and the view.
- Choose [High · Native](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit&quality=native) for fixed resolution or [Performance](https://cdlm-driver.vercel.app/?drive&quality=performance) for lighter rendering. Photo Mode uses the full output size of the selected preset.
- Under **Driving camera**, **Dynamic** follows braking and cornering. **Steady** fixes the field of view and disables peripheral motion blur. Reduced motion starts in Steady.

</details>

<details>
<summary>Explore the engine, editable assets and measurements</summary>

| Area | Source and notes |
|:---|:---|
| Survey and street network | [Data pipeline](scripts) · [Map checksums](artifacts/map-release.json) · [Roads](src/network.js) · [Atlas and routing](src/navigation.js) |
| Landmarks | [Measurements](docs/landmarks.md) · [Editable scenes](blender_out) · [Blender generators](blender_src) |
| RIVE, people and trains | [Rig and materials](docs/vehicles.md) · [Contact and animation tests](qa/vehicle/README.md) |
| Weather and sound | [Road water and evening light](src/weather.js) · [Rain on glass](src/rain-glass.js) · [Tyre plumes](src/tyre-plumes.js) · [Spatial audio](docs/sound.md) |
| Rendering | [Three.js scene](src/stage.js) · [WebGPU passes](src/optics.js) · [Wet reflections](src/wet-depth.js) · [Contact shadows](src/gtao-craft.js) · [Local lights](src/clustered-lights.js) |
| Cinematic tour | [Camera positions](src/promenade.js) · [Driving controller](src/pilot.js) · [Route checks](qa/tour-route.mjs) |
| Photography | [Virtual lens](src/photo-lens.js) · [Framing checks](qa/photo-layout.mjs) · [Controls and export](qa/viewfinder.mjs) |
| Light and reflections | [Lighting the valley](docs/lighting.md) · [Light transport](docs/transport.md) · [Coachwork reflections](docs/reflections.md) |
| Performance | [WebGPU launch and 120 Hz results](docs/webgpu-driving.md) · [Frame times](docs/frame-times.md) · [Night drive](https://cdlm-driver.vercel.app/releases/v0.4.1/drive.html) · [Matched WebGPU checks](docs/iteration.md) |

</details>

---

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), IGN and [Base Adresse Nationale](https://adresse.data.gouv.fr/). [Full credits and data terms](docs/geography.md) · [Street photography references](docs/photo-credits.json). The RIVE 37 GT is the owner's original model. The geographic data licences apply to their respective datasets.
