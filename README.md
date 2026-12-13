<a href="https://cdlm-driver.vercel.app/"><img src="docs/images/langeais.jpg" alt="The petrol-teal RIVE 37 GT on the Pont suspendu de Langeais" width="100%"></a>

<h1 align="center">Langeais · RIVE 37 GT</h1>
<p align="center">
  <strong>37130 &nbsp; / &nbsp; Indre-et-Loire, France</strong><br>
  A free drive from the south bank of the Loire to the streets above the château.
</p>
<p align="center">
  <a href="https://cdlm-driver.vercel.app/"><strong>Play in your browser</strong></a> &nbsp; · &nbsp;
  <a href="#take-the-long-way-home">Choose a starting point</a> &nbsp; · &nbsp;
  <a href="#controls">Controls</a> &nbsp; · &nbsp;
  <a href="docs/geography.md">How the map was made</a>
</p>

## Take the long way home

Start on the [Route de Lignières](https://cdlm-driver.vercel.app/?drive). Press **C** twice to settle behind the wheel, then **N** to put the minimap away. Cross the Loire and see if you can find the château by its roofline. Park on the square, press **F** and take the steps up to the drawbridge.

The whole map is open from the first drive. Each photograph below is an in-game capture. Click one to put the RIVE there.

| [![Looking north through the stone towers at sunset](docs/images/loire.jpg)](https://cdlm-driver.vercel.app/?place=bridge) | [![Café tables and slate roofs on Rue Gambetta](docs/images/gambetta.jpg)](https://cdlm-driver.vercel.app/?place=gambetta) |
|:---|:---|
| **Le pont suspendu** · Press **T** for golden hour. | **Rue Gambetta** · Follow the shopfronts to the château. |
| [![Driver's view across the bridge, with rear-view mirror and gauges](docs/images/cockpit.jpg)](https://cdlm-driver.vercel.app/?place=south) | [![Hedges and houses along Allée du Champ de la Motte](docs/images/motte.jpg)](https://cdlm-driver.vercel.app/?place=motte) |
| **Rive sud** · Try the crossing in the rain with **G**. | **Champ de la Motte** · Wind back down to the old town. |

[Château](https://cdlm-driver.vercel.app/?place=chateau) &nbsp; / &nbsp; [Place Saint-Jean](https://cdlm-driver.vercel.app/?place=eglise) &nbsp; / &nbsp; [Gare](https://cdlm-driver.vercel.app/?place=gare) &nbsp; / &nbsp; [La Roumer](https://cdlm-driver.vercel.app/?place=river) &nbsp; / &nbsp; [Les Mistrais](https://cdlm-driver.vercel.app/?place=mistrais) &nbsp; / &nbsp; [Collège](https://cdlm-driver.vercel.app/?place=college)

### Find a familiar street

Press **M** and type `champ`, `rue de tours` or a house number and street. Accents are optional. **Set GPS** plots the drive from your current position. **Start here** moves the car straight to a public approach. The address marker stays at the recorded location, so the last stretch may be on foot.

<details>
<summary>Open the in-game atlas</summary>

![The atlas with the route from the south bank to the château](docs/images/atlas.jpg)

</details>

## Controls

| Action | Keyboard / mouse | Xbox layout |
|:---|:---|:---|
| Drive, brake and reverse | **W S** or **↑ ↓** | RT / LT |
| Steer and look | **A D** or **← →**, drag to look | Left / right stick |
| Handbrake · look behind | **Space** · **Shift** | A · B |
| Chase, hood, cockpit, wide chase | **C** | Y |
| Get out when stopped · get back in | **F** | LB |
| Walk · run | **W A S D** · **Shift** | Left stick · A |
| Recover the car or return to it | **R** | X |
| Atlas · clear route | **M** · **X** | View |
| Minimap · full HUD | **N** · **H** | Right stick click for HUD |
| Day, dusk, night · rain · headlights | **T** · **G** · **L** | Left stick click for lights |
| Photo mode · save | **J** · **Enter** | RB · A |
| Pause and settings · controls | **Esc** · **K** | Menu |

On French AZERTY keyboards, use **Z Q S D** for movement. In photo mode, drag to orbit, scroll to zoom and press **H** for a clean frame.

## Inside this preview

| 6.3 × 4.4 km | 102.4 km | 2,167 | 120 Hz |
|:---|:---|:---|:---|
| Mapped extent | Public road centre lines, including nearby connectors | Searchable address points | Fixed simulation rate |

The roads, traffic and route planner share a street network. The RIVE runs on the same road surfaces you see, with suspension travel, weight transfer and wet grip. Its original body and cabin are joined by moving instruments, mirrors, wipers and a driver rig. The château, church, station and suspension bridge have their own editable Blender assemblies.

**Version 0.1.0** focuses on free exploration. One world unit is one metre. Street widths, building details and planting still include estimates. The map covers urban Langeais and its approaches, with less detail at the edges. This build has manual weather, lighting and photo mode. Audio, an automated cinematic tour and race events are absent.

**For the first drive** use desktop Chrome or Edge with hardware acceleration. Allow roughly 330 MB for a cold load. Three.js starts with WebGPU and falls back to WebGL2. Try [Performance quality](https://cdlm-driver.vercel.app/?quality=performance) or [force WebGL2](https://cdlm-driver.vercel.app/?webgl) on slower hardware. Frame rate varies with the view, weather and hardware.

## Run locally

Use Node.js 22 and npm. The repository includes the playable map and models. No API keys, Blender installation or data downloads beyond the checkout and npm dependencies are needed to play.

```sh
git clone git@github.com:xLillium/cdlm-driver.git
cd cdlm-driver
npm ci
npm run dev
```

Open the local URL printed by Vite. To verify and serve the production bundle, run the following from the project root.

```sh
npm test
npm run check:map
npm run build
npm run preview
```

### Explore the build

| Area | Source and notes |
|:---|:---|
| Survey, road geometry, roofs and addresses | [Data sources and estimates](docs/geography.md) · [Python pipeline](scripts) · [Published map checksums](artifacts/map-release.json) |
| Bridge, château, church and public spaces | [Dimensions and references](docs/landmarks.md) · [Editable scenes](blender_out) · [Blender generators](blender_src) |
| RIVE 37 GT, pedestrians and train | [Rig and materials](docs/vehicles.md) · [Contact and animation tests](qa/vehicle/README.md) |
| Runtime | [Simulation](src/driving.js) · [Street network](src/network.js) · [Atlas and routing](src/navigation.js) · [Rendering](src/stage.js) |
| Release checks | [Test results and limits](artifacts/final-evidence.md) · [Chromium captures](artifacts/free-roam-01) |

---

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), IGN and [Base Adresse Nationale](https://adresse.data.gouv.fr/). [Full credits and data terms](docs/geography.md) · [Street photography references](docs/photo-credits.json). The RIVE 37 GT is the owner's original model. The geographic data licences apply to their respective datasets.
