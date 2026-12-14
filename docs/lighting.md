# Lighting Langeais

Every lighting archive is built from the same local metres, road surfaces and landmark transforms as the game. The two bakes have different jobs. The sky field models the open hemisphere above each point. The street field stores light arriving from stationary lamps, including one diffuse reflection. The RIVE, residents, foliage and static façades sample the same fields as they move or change pose.

## Rebuild

Install the tools in `scripts/requirements.txt` in the project virtual environment. From the project root on Windows, the following commands rebake the lights against the currently published map.

```powershell
.venv/Scripts/python scripts/skyfield.py
.venv/Scripts/python scripts/lamplight.py
node qa/skylight.mjs
node qa/lamplight.mjs
```

A normal `scripts/release_map.py` run already performs both bakes after validating the Blender exports. Keep the two compressed files in `public/map` together with `artifacts/map-release.json`. Changes to the survey, terrain or exported landmarks require both steps. Changes to the placement or output of a floodlight only require the second step. `npm run check:map` checks the source hashes, payloads, directional response and brick boundaries.

## The view from the Loire

The game uses a single summer date, 25 August 2026. Day, golden hour and night use 09:20, 17:40 and 21:30 UT. These are art direction choices. The sky does not follow the computer clock or reproduce the historical weather.

[The sky generator](../scripts/ciel.py) asks [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) for the Sun and Moon as seen from the map origin at 45 m. The [observer ephemeris](https://ssd-api.jpl.nasa.gov/doc/horizons.html) supplies azimuth, elevation, apparent angular size and local apparent sidereal time every ten minutes. The game interpolates [the resulting angles](../src/ephemeris.json). Projecting a short segment of the local meridian accounts for the 1.882° difference between true north and Lambert grid north. Direct sunlight dies away before the directional shadow map passes to the Moon.

Stars come from the [ESA Hipparcos Main Catalogue, ESA 1997, I/239/hip_main](https://vizier.cfa.harvard.edu/viz-bin/VizieR?-source=I%2F239%2Fhip_main) via VizieR, CDS, Strasbourg. The generator propagates the catalogue positions with proper motion and uses ERFA to rotate them to the true equator and equinox of the scene date. An equal-area texture stores intensity and colour for 3,424 stars brighter than magnitude 6 within the evening view and its rotation margin. The shader rotates each ray back to the reference time and filters the image for the current lens. Stars and moonlight fade with cloud and rain. Brightness, colour, apparent star widths and lunar glare are artistic approximations. The model omits atmospheric refraction, planets and parallax of the stars.

Run `python scripts/ciel.py` from the repository root with [the generator dependencies](../scripts/requirements.txt) installed. The first run caches numeric observations under `data/gis`. The two generated files are included in the repository. No astronomy service is contacted during play. The browser test checks the rendered centroids of Polaris, Arcturus, Vega, Altair, Deneb and the Moon against their projected positions and checks the overcast case.

## Atmospheric light

[The scattering generator](../scripts/scattering.py) integrates sunlight along curved-Earth sight lines for a ground observer at 55 m. The inputs include a molecular atmosphere, aerosols and an ozone layer. It uses Rayleigh and Cornette–Shanks phase functions, resolves the horizon from either side and integrates light arriving from the sky and terrain over solid angle. Later bounces use an isotropic approximation. The model draws on [Hillaire, 2020, A Scalable and Production Ready Sky and Atmosphere Rendering Technique](https://doi.org/10.1111/cgf.14050). The aerosol loading, ground albedo and display exposure are estimates.

The bake produces a half-float volume with 48 relative azimuths, 72 view elevations and 81 Sun elevations. Half of the viewing samples lie within 15° of the horizon. Near sunset the intervals between Sun elevations are about half a degree. [The direct and diffuse light table](../src/irradiance.json) uses the same solar coordinates. The renderer samples the volume for sky radiance and adjusts the beam colour, ambient fill and haze as the light fades. The blue-hour fill and cloud colours include artistic adjustments. Run `python scripts/scattering.py` to regenerate the two files without an internet connection.

## Bleu paon

[Compare the two versions on Rue Gambetta](https://cdlm-driver.vercel.app/releases/v0.6.0/colour.html#gambetta/gold). Look at the paint above the rear lights, then draw the divider across the road. Choose **Peacock enamel** or **Asphalt** to locate the samples. You can step through the same spot from late morning to rain at night.

### Following the sky

The [colour script](../src/colour-script.js) mixes five palettes using solar altitude and cloud cover. The same values feed the direct beam, the two halves of the hemisphere, the light reflected from the street walls, the sky reflected in the enamel and the camera. All five palettes are artistic choices in linear RGB.

| Light | Direction |
|:---|:---|
| Morning | A honey key on the tuffeau against blue slate and cool shade. The overhead sky gets bluer away from the horizon. |
| Low sun | A warm strip across the road and the shoulders of the car, against cooler violet shade. |
| Blue hour | The light reflected from the sky stays readable as the last sun fades. The shop windows and streetlights become the warmest things in the scene. |
| Night | A weaker, cooler return on the paint. Headlamps and warm practical lights lead the way. |
| Rain | A broader sky fill with less saturation and a weaker direct beam. The dry road sheen gives way to the existing wet film. |

The [RIVE shader](../src/vernis.js) adds a soft band of sky light to the existing local reflection. Its direction follows the reflected view ray and the solar bearing, including when the shadow atlas switches to the Moon. The finish mask confines the effect to the original enamel and the ivory, gold and ink of the body livery. A drop that tilts the paint normal tilts the highlight too. The chrome, tyres, seats, rims and instruments keep their own materials.

[Dry asphalt](../src/wet-street.js) catches more sky at a grazing angle. The existing openness volume attenuates this response under cover. At full wetness the extra dry reflection falls to zero. The [camera](../src/optics.js) cools dark tones, warms highlights, and gradually reduces saturation with distance across the valley. This runs in the existing HDR pass, before the ACES transform. Performance mode keeps the lighting changes and bypasses this camera pass while driving. Photo mode uses the HDR pass.

### Repeating the colour comparison

Serve production builds of v0.5.0 and v0.6.0 on separate local ports. Run the scripts below from the newer checkout. The gallery locks the clock and camera, disables moving traffic and freezes the wind for each still. The timing runs in the release use live traffic and audio.

```powershell
foreach ($version in '050','060') {
  $env:QA_URL = if ($version -eq '050') { 'http://127.0.0.1:4288/' } else { 'http://127.0.0.1:4188/' }
  foreach ($api in 'gpu','webgl') {
    $env:QA_PARAM = if ($api -eq 'webgl') { 'webgl' } else { '' }
    $env:QA_OUT = "qa/tmp/acLight$version$api"
    node qa/colour-script.mjs
  }
}
Remove-Item Env:QA_PARAM, Env:QA_URL, Env:QA_OUT -ErrorAction SilentlyContinue
node qa/colour-readings.mjs qa/tmp/acLight050gpu qa/tmp/acLight060gpu qa/tmp/acLight050webgl qa/tmp/acLight060webgl docs/releases/v0.6.0
node qa/colour-viewer.mjs qa/tmp/acLight050gpu qa/tmp/acLight060gpu
```

[The readings](releases/v0.6.0/readings.json) come from the lossless 1920 × 1080 frames. Each point covers 24 × 16 pixels centred on the recorded coordinates. Decode sRGB per pixel, compute linear luminance using the D65 weights 0.2126, 0.7152 and 0.0722 and convert to CIE L* before averaging. A change of ten points describes a difference in displayed lightness in that small area. It cannot establish absolute luminance on a particular monitor. The swatches average the encoded RGB values. The maximum difference between the two renderers in a sampled region may reflect rain, specular highlights or small rasterisation differences.

## Valley haze

[Look west from the suspension bridge](https://cdlm-driver.vercel.app/releases/v0.5.0/light.html#west/sundown) at 20:30, then select the view above the rooftops. The lit bank, distant slopes and nearby parapet each have a different amount of air in front of them. The sky and cloud cache still supply the background.

[The air model](../src/valley.js) reads four bearings from the existing sky table at each of its 81 solar elevations. It interpolates these samples with the drive clock. Two forward lobes approximate light scattered towards the viewer. A broader term adds colour when facing away from the sun.

[Local light access](../src/sky-access.js) uses the sky probes along the first 48 m of the solar bearing. This keeps sheltered streets cooler. To estimate where the ridge hides the sun, the game samples the terrain along three lines every 16 m, starting 40 m from the camera and ending at 1,192 m. The ridge softens the forward glow as the sun drops. Both estimates describe the air around the camera. They cannot resolve every branch or a single shaft of light between two roofs.

The damp layer follows the [same sloping plane](../src/river-plane.js) as the Loire. At height `h` above the river, its relative density is `1 / (1 + h / H)²`, with `H = 21 m`. For a straight path of length `s` between nonnegative heights `a` and `b`, the integrated column is exactly `s / ((1 + a/H)(1 + b/H))`. The calculation works for horizontal rays too. An ambient term and distance falloff extend the effect to the far terrain. The depth, colour response and 18–138 m foreground fade are artistic choices. The first 18 m remain clear.

The cabin mirror supplies its own eye. Reflections on the Loire and side channels integrate from the waterline to the reflected object. The visible surface already accounts for the path from the water to the driver. This avoids counting that section twice.

### Repeat the visual checks

With the production build on port 4188, run these checks once with an empty `QA_PARAM` for WebGPU, then again with `$env:QA_PARAM = 'webgl'`. Use separate output folders. The [path check](../qa/valley-paths.mjs) compares the actual GPU response against an 8,192-point numerical integral at three times and weather states.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_OUT = 'qa/tmp/paths'
node qa/valley-paths.mjs
$env:QA_OUT = 'qa/tmp/sky'
node qa/sky.mjs at335 at520-west at1466
```

To rebuild the gallery, run [the capture](../qa/valley.mjs) against v0.4.3 and v0.5.0 with WebGPU at 1920 × 1080. The comparison tool checks the camera transforms and clock before encoding the images.

```powershell
$env:QA_PARAM = ''
$env:QA_URL = 'http://127.0.0.1:4288/'
$env:QA_OUT = 'qa/tmp/before'
node qa/valley.mjs
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_OUT = 'qa/tmp/after'
node qa/valley.mjs
$env:QA_OUT = 'qa/tmp/gallery'
node qa/valley-report.mjs qa/tmp/before qa/tmp/after
```

## Moving cloud shadows

Run `python scripts/aerologie.py` after the ephemeris generator. It builds cloud density, two light fields within the clouds, a rain deck and a shadow atlas. For each of 97 positions of the Sun or Moon it integrates the cloud column along the light direction. Indexing the rays at the mean cloud height lets the shadows travel sideways between samples. Time and wind match the two hemispheres currently being blended by the sky renderer.

A vertex sample attenuates the direct beam and its contribution to bounce lighting. The same field is used in the RIVE reflection capture. The values are softened over roughly a voxel. A building or tree can be in sun while another street is in shade. This is a weather simulation, with estimated cloud altitude, shape, opacity, wind and initial location. Clouds in the sky include fine turbulent erosion that is omitted from the broad shadows.

## Day and dusk

The sky field uses a 2 m grid and seven height levels above local terrain. The generator rasterizes the actual sloping roofs and accounts for the porous crowns in the tree inventory. At each probe, 24 horizon scans estimate sky visibility, the first horizontal moment of incoming sky and the portion obstructed by vegetation. The engine interpolates these values at the shaded surface, attenuates ambient light and estimates two diffuse bounces using the current sun and sky. The warm and green albedos are approximations. The skyline model cannot see through overhangs or resolve gaps in a leaf.

## Evening and night

The street field is ray traced offline with Embree. Light centres are extracted from the Blender bulb and window geometry. Dressed shop lamps, individual rooms, luminous output, colour temperatures and the architectural lighting of the bridge, château, church, mairie, cinema and station are artistic estimates. They should not be read as a survey of the municipal lighting network or its operating hours.

The bake uses opaque landmark, building and ground triangles for visibility and computes secondary sources on lit surface patches. One-metre probes store square-root encoded intensity and a directional moment. A lookup grid points into a sparse texture of 12 m cubes with one extra sample on every face. Empty cells share a dark page. A branch skips the lookup in daylight. At runtime this costs two texture lookups in lit cells, independent of the number of sources. Chromatic variation follows the dominant light direction. This approximation smooths narrow beams and does not resolve every sharp edge.

Moving objects can receive this light. They do not cast new shadows into a precomputed field. The directional sun map, screen-space occlusion and the car's projected passing beam are calculated while the game runs. The moving headlight uses the vehicle's sprung transform, even when an auxiliary camera hides the car. There is no hardware ray-tracing requirement in the browser.

## Passing cars

[Open the bridge in rain](https://cdlm-driver.vercel.app/?place=bridge&night&rain&hood). With traffic enabled, the RIVE starts facing the town. Leave it stationary. A van approaches from behind and an oncoming car passes in the opposite lane. The `night` option starts the ordinary night preset. The continuous `evening` drive takes precedence when both are present. Neither option changes stored preferences.

The [lamp positions](../src/vehicles.js) are the centres of the paired lens vertices on each of the four traffic bodies. The low fog lights and central stop lights are excluded. [PassingLights](../src/passing-lights.js) uses their height, separation and longitudinal placement to shape two overlapping pools with a higher cut-off at the right kerb. The RIVE keeps its own sprung spotlight. The visible lamp colours guide the spill colour. The ranges, luminous output, roll-off and rise to the right are artistic estimates.

Each frame, the [visibility test](../src/beam-visibility.js) clips the map’s collision edges to the fan in front of the lamps and stores the nearest projected depths. The 160 × 7 two-channel texture occupies 2,240 bytes before upload alignment. A traffic row covers 36 m forward and 5.2 m behind. The final row checks the RIVE’s first 52 m and works with other traffic disabled. Buildings, parapets, solid garden boundaries, parked cars and moving vehicles can interrupt the light. The solver tests height along the beam and models vehicles with an inset rectangle. A pair of lamps shares one horizontal fan, so fine shadows, low kerbs and gaps between railings are approximate. People, branches, open fences and depth changes at a hill crest have no separate shadow here.

The closest two, four or six cars contribute on Performance, High and Ultra respectively. Additional cars retain their emissive lenses. Contributions fade approaching 72 m or the distance of the first car outside the budget. The surface shader reads this field for diffuse light, elongated highlights on wet paving and highlights in the RIVE’s clear coat. The rain and tyre spray sample it per particle. No extra scene render or shadow camera is needed.

### Check the crossing

Use a running production preview on port 4188, or set `QA_URL` to the local game. Set `QA_PARAM` to `webgl` to repeat on WebGL2. Use a separate `QA_OUT` directory for each capture you want to keep.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
node --test qa/passing-lights.test.js qa/vehicle/rig.test.js
node qa/passing-views.mjs
node qa/night-drive.mjs
```

The paired frames use one frozen scene with the new lighting disabled and enabled. The braking pair varies only the brake input. Two controls check for unintended changes. One uses daylight with the brakes released and the other an empty crossing with the headlights off. The test checks geometry, draw counts, repeated frames and the direction of changes in the image. The second test uses the ordinary play link, enters photo mode, resumes and accelerates. For the release film, run `node qa/night-film.mjs` with FFmpeg on the path. Set `QA_CONTACT=1` for selected frames and the stereo track. The 60 Hz recording advances two simulation steps per frame, independent of the [real-time drive tests](frame-times.md).

### Measure the night drive

Run each route in a fresh browser. For the WebGL2 repeat change `QA_PARAM` to `webgl` and give the output directories different names. The driver records every callback before saving an image at the end. Use the same build and a separate process for the film.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_PARAM = ''
$env:QA_WEATHER = 'nightrain'
$env:QA_TRAFFIC = '1'
$env:QA_TOUR = '0'
$env:QA_VIEW = 'hood'
$env:QA_FROM = '335'
$env:QA_TO = '578'
$env:QA_OUT = 'qa/tmp/night-bridge'
node qa/drivetime.mjs

$env:QA_VIEW = ''
$env:QA_FROM = '1270'
$env:QA_TO = '1565'
$env:QA_OUT = 'qa/tmp/night-centre'
node qa/drivetime.mjs

$env:QA_TOUR = '1'
$env:QA_OUT = 'qa/tmp/night-tour'
node qa/drivetime.mjs
node qa/review-drive.mjs qa/tmp/night-tour
```

Generate the route chart with `node qa/tour-chart.mjs qa/tmp/night-tour qa/tmp/night-tour-webgl` after both runs. It checks the full frame sequence, drive settings, peak and count against each report. To reproduce the v0.4.0 figure directly, extract the [measurements and captures](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.0/Langeais-v0.4.0-captures-and-timings.zip) to `qa/tmp/crossing` and use the two CSV files with the accompanying `checks.json` in place.

```powershell
$env:QA_OUT = 'qa/tmp/night-chart'
node qa/tour-chart.mjs qa/tmp/crossing/timings/WebGPU-beamTourGPU.csv qa/tmp/crossing/timings/WebGL2-beamTourwebgl.csv
```

## Vehicle reflections

At High and Ultra the RIVE builds a local HDR cubemap of the glass, awnings, stonework, paving and greenery around the car. A small second scene uses the large faces of the same survey geometry and the same tree positions. It combines vertex colour, mean material colour, a sky visibility lookup, direct sun and the street light volume. The captures use a radial distance channel to reproject reflections separately at each point on the bonnet, body and glazing. The full prefiltered environment still supplies broad diffuse light. Performance mode and the compatibility path use the prefiltered environment alone.

In a narrow street the painted panels can see buildings behind the camera. The two most recent local captures blend during continuous travel. A large jump in distance or lighting resets the history immediately. The near field extends about 104 m. Fine lettering, passing vehicles, people and individual blades of grass are omitted. Cloud reflections and approximate ground colour fill the horizon. This is a reduced reflection scene, so lighting and occlusion can differ from the main view.

## Wet roads and the Loire

Water collects and evaporates independently of the visible shower. The car, local traffic and tyre effects share the same retained water level. Street finishes mark their response in the HDR colour attachment. A depth search in screen space reflects visible objects, while the car's lamp positions and the street light probes retain highlights from out-of-frame light sources. Off-screen geometry cannot be recovered by the screen-space pass. The Loire and the Roumer use a separate reflected camera with a clip plane at the water surface.

To check the lighting and reflection changes, run the game locally on port 5188 and use these Chromium comparisons. Set `QA_PARAM=webgl` for the WebGL2 runs.

```powershell
node qa/solar.mjs
node qa/sky.mjs
node qa/clouds.mjs
node qa/wet-street.mjs
node qa/rain.mjs
node qa/plumes.mjs
node qa/coachwork.mjs
node qa/coach-motion.mjs
```
