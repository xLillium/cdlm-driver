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

## Moving cloud shadows

Run `python scripts/aerologie.py` after the ephemeris generator. It builds cloud density, two light fields within the clouds, a rain deck and a shadow atlas. For each of 97 positions of the Sun or Moon it integrates the cloud column along the light direction. Indexing the rays at the mean cloud height lets the shadows travel sideways between samples. Time and wind match the two hemispheres currently being blended by the sky renderer.

A vertex sample attenuates the direct beam and its contribution to bounce lighting. The same field is used in the RIVE reflection capture. The values are softened over roughly a voxel. A building or tree can be in sun while another street is in shade. This is a weather simulation, with estimated cloud altitude, shape, opacity, wind and initial location. Clouds in the sky include fine turbulent erosion that is omitted from the broad shadows.

## Day and dusk

The sky field uses a 2 m grid and seven height levels above local terrain. The generator rasterizes the actual sloping roofs and accounts for the porous crowns in the tree inventory. At each probe, 24 horizon scans estimate sky visibility, the first horizontal moment of incoming sky and the portion obstructed by vegetation. The engine interpolates these values at the shaded surface, attenuates ambient light and estimates two diffuse bounces using the current sun and sky. The warm and green albedos are approximations. The skyline model cannot see through overhangs or resolve gaps in a leaf.

## Evening and night

The street field is ray traced offline with Embree. Light centres are extracted from the Blender bulb and window geometry. Dressed shop lamps, individual rooms, luminous output, colour temperatures and the architectural lighting of the bridge, château, church, mairie, cinema and station are artistic estimates. They should not be read as a survey of the municipal lighting network or its operating hours.

The bake uses opaque landmark, building and ground triangles for visibility and computes secondary sources on lit surface patches. One-metre probes store square-root encoded intensity and a directional moment. A lookup grid points into a sparse texture of 12 m cubes with one extra sample on every face. Empty cells share a dark page. A branch skips the lookup in daylight. At runtime this costs two texture lookups in lit cells, independent of the number of sources. Chromatic variation follows the dominant light direction. This approximation smooths narrow beams and does not resolve every sharp edge.

Moving objects can receive this light. They do not cast new shadows into a precomputed field. The directional sun map, screen-space occlusion and the car's projected passing beam are calculated while the game runs. The moving headlight uses the vehicle's sprung transform, even when an auxiliary camera hides the car. There is no hardware ray-tracing requirement in the browser.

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
