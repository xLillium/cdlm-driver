# Surveying Langeais

[Back to the drive](../README.md) · [Landmark measurements](landmarks.md) · [Map file checksums](../artifacts/map-release.json)

## What one metre means

The scene is tied to RGF93 / Lambert-93 (EPSG 2154). Its origin is **504100 m east, 6694800 m north**. For a point at easting E, northing N and altitude H in metres NGF-IGN69, Three.js uses `(E − 504100, H, 6694800 − N)`. Blender uses east, north, up. The map spans 6.3 × 4.4 km including the southern bridge approach, the historic town and the hills north of the railway. Outlying areas of the commune, including Les Essards and La Rouchouze, are beyond this crop.

The [road report](../artifacts/streets.json) counts public centre lines once per mapped way, including roads beyond the town boundary. Its 195 names and references include variants. It checks connectivity to representative points. It cannot certify every driveway or turn. The GPS stops on the public network. Of [2,167 address points](../artifacts/address-navigation.json), 92 have an approach more than 30 metres from their marker.

## What was measured and what was estimated

- Road paths, restrictions and street names come from mapped ways. Where widths are missing, the generator estimates them using road class and surrounding geometry. Junction fillets, pavement edges, kerb heights and transitions from terrain to bridge decks involve modelling decisions.
- The [laser survey index](../artifacts/point-survey.json) counts 679,198,697 returns across the processed tiles. The [roof fit](../artifacts/roof-survey.json) covers 4,063 of 4,522 footprints. It lists 459 fallbacks including sites with separate landmark models. Of the held-out roof returns, 88.8% were within 24 cm of the fitted surface. That score describes roofs only.
- Street photographs and aerials guided individual placements, most closely around Rue Gambetta and the château. Many windows, private gardens, shutters, walls, vegetation species and shop details are procedural interpretations. The source surveys span different dates. Traffic, pedestrians, trains and weather are simulated.
- The bridge has a drivable deck and a separate towpath below it. The [deck](../artifacts/deck.json), [towpath](../artifacts/towpath.json) and [château walk](../artifacts/castle-walk.json) checks cover these overlapping surfaces.

### Allée de la Douve

The two unnamed streams in the gardens follow OpenStreetMap ways [184420952](https://www.openstreetmap.org/way/184420952) and [314444998](https://www.openstreetmap.org/way/314444998). IGN BD TOPO confirms the permanent watercourse beside the road. Bank positions, vegetation types, hedge offsets, stone shoulders, cross sections and the 41.04 m summer water level are estimates from the local IGN terrain, LiDAR HD and aerial coverage. The water mask in the coarse physics raster triggers a second test on the actual bank triangle. The same outlines feed water rendering and cartography.

Use the full survey pipeline below to rebuild the banks. `scripts/douve.py` also supports adding this reach to an existing wide survey ahead of the surface, enclosure, canopy, meadow and decoration stages. `node qa/douve.mjs` walks both channel centrelines and scans tyre tracks across the stone crossings and along the road.

## Sources and attribution

| Source | Use |
| --- | --- |
| © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Roads, access, names, junctions and routing. The OSM-derived database is provided under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/) in [world.json.gz](../public/map/world.json.gz), also [available from the game](https://cdlm-driver.vercel.app/map/world.json.gz). |
| © IGN, [Géoplateforme](https://data.geopf.fr/) and [Référentiel à grande échelle](https://www.data.gouv.fr/datasets/referentiel-a-grande-echelle-rge) | BD TOPO buildings, water and transport, RGE ALTI terrain, BD ORTHO aerial comparison and Parcellaire Express boundaries. [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/). |
| © IGN, [LiDAR HD](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd) | Classified point clouds for roof planes, heights, ground profiles and planting. Licence Ouverte 2.0. |
| [Base Adresse Nationale](https://adresse.data.gouv.fr/outils/telechargements) and [API Découpage administratif](https://geo.api.gouv.fr/decoupage-administratif/communes) | Indre-et-Loire addresses and commune contour for INSEE 37123. |
| [SNCF Réseau](https://ressources.data.sncf.com/explore/dataset/liste-des-passages-a-niveau/) | Railway crossing records. |
| [Panoramax](https://panoramax.fr/) contributors | Street-level comparisons. The [reference index](photo-credits.json) gives the photographer, date, photo identifier, source link and licence for each selected view. The images stay out of the texture files. |
| [Ville de Langeais](https://langeais.fr/carte/pont-suspendu/), [Baudin Chateauneuf](https://www.baudinchateauneuf.com/wp-content/uploads/2017/03/Pont-suspendu-de-Langeais-37.pdf) and [municipal planning report](https://data.geopf.fr/annexes/gpu/documents/DU_37123/ff3f35611c2bb26f4359d5fedd3a6825/37123_rapport_20220523.pdf#page=98) | Bridge proportions, engineering references and the Mistrais neighbourhood. See the [landmark notes](landmarks.md) for individual references. |

## Working with the map

The [published map](../public/map) is ready to run. The project keeps the upstream caches, large intermediate rasters and reference photographs outside Git. A new fetch can contain survey revisions. Keep the original cache for comparisons.

For map authoring, use Python 3.13 and the [pinned dependencies](../scripts/requirements.txt). Run from the repository root. Each name below refers to a Python file in [scripts](../scripts) unless indicated. These are pipeline stages, and some read the preceding stage's cache or its existing exported Blender assets.

1. **Acquire.** Use `fetch.py` for the centre, `survey_data.py` for survey tiles and `environs.py` for the extensions. Inspect `addresses.py` and `municipality.py` for the BAN download and coverage audit. Keep the inputs under `data/gis`.
2. **Fit.** Use `cloud_cache.py`, `network.py`, `track_survey.py` and `land.py` to prepare spatial indexes, the road graph, rail alignment and terrain. Fit and mesh the town through `roofscan.py`, `building_details.py`, `surfaces.py`, `valley.py`, `historic.py` and `town.py`.
3. **Dress the streets.** The site inputs in `blender_src` and the scripts `inscriptions.py` and `terrasse_site.py` support the Blender generators `gambetta.py`, `terrasses.py` and `palissage.py`. Use Blender 5.3.1 in background mode. The transport and planting passes include `markings.py`, `railway.py`, `autoroute.py`, `curtilage.py`, `boundaries.py`, `enclosures.py` and `decor.py`.
4. **Validate and publish.** The wide working set lives in `data/wide/release`. In PowerShell, test this directory before publishing to `public/map`. The final check reads the shipped files.

```powershell
$env:LANGEAIS_EXTENT = "wide"
npm run check:map
if ($LASTEXITCODE -ne 0) { throw "Map validation failed" }
python scripts/release_map.py
if ($LASTEXITCODE -ne 0) { throw "Publication failed" }
Remove-Item Env:LANGEAIS_EXTENT
npm run check:map
```

[release_map.py](../scripts/release_map.py) reads all compressed layers, checks the origin and minimum contents, and writes the SHA-256 manifest. The browser loads these prebuilt files without live map service calls. The default development URL and production build both read `public/map`. The development-only `?wide` switch previews the staging directory while geometry is being checked. After each validated release, reload the normal URL to pick up the new map.

A Blender neighbourhood export produces high and low GLBs, two geometry reports and a `quartier_*.json` file with the exact replacement buildings, transforms, collision shapes and walking surfaces. Run `town.py` when replacement IDs change. Regenerate `enclosures.py` and `meadows.py scatter` after garden changes and always run `decor.py` last. Publication checks those registrations before it replaces any layer. Run `npm run check:quarters` to check the local browser map independently.

## Local street adjustments

The [plateau](../scripts/lotissements.py), [Léon Boyer](../scripts/boyer.py), [14 Juillet](../scripts/juillet.py) and [Joseph Martin](../scripts/martin.py) modules share their alignment with the road build. They refine footprints, widths, junctions and pedestrian surfaces using the survey. Centre strips and parked cars follow the final pavement. A paved yard is not automatically a road. The plateau keeps the courtyard of OSM way 368919205 and the mapped IGN access 4814701 distinct from the disputed continuation 13490276, which is excluded from routing.

Generate the terrain sampling grid with `python scripts/plateau_site.py` for the heights and `python scripts/plateau_site.py bourg` for the centre. The Blender models sample these grids in the same Lambert-93 frame as the driving surface. The [neighbourhood build](../scripts/build_quartier.py) tracks replacement footprints separately from exclusion polygons and street props so a window trim edit need not rebuild the whole map. The local [map checks](../qa/quarters.mjs) compare every exported building ID and collision volume to the file served at the ordinary game URL.

## Rue Gambetta

[Walk the paired views](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#lucarnes) · [Look down across the hips](https://cdlm-driver.vercel.app/releases/v0.6.1/walk.html#toits) · [See the survey results](releases/v0.6.1/checks.json)

The 31 lines on the gallery plan are the wall segments in [gambetta_site.json](../blender_src/gambetta_site.json). Each line has a BD TOPO building and edge, a local origin, a bearing, a length, a sampled ground profile and a roof cut. In Blender, positive X follows the wall and positive Y goes into the building. In the gallery the red point is the camera and its small wedge shows the viewing direction. The scale bar is ten metres.

The two narrow buildings above the green shop and the insurance office had false gables. At these ends the automatic fit had continued the side slopes out to the street. [gambetta_roofs.py](../scripts/gambetta_roofs.py) clips the planes against two short hips. [historic.py](../scripts/historic.py) and [town.py](../scripts/town.py) read the same repair. The 49.15 and 49.19 m NGF eaves are estimates from the near-edge LiDAR returns. The test compares 438 street-side returns and checks the fit farther back. The same survey informed the correction. A second survey could still change the profiles.

### Editing the fronts

Open [landmark_gambetta.blend](../blender_out/landmark_gambetta.blend) and select a trade in the Outliner. Collections 04–07 separate the stone profiles, shutters, ironwork and canopy from the masonry and signs. The models use projected profiles for broad shadows and eight 2.40 m repeating stone strips for fine relief. The trim texture has a colour map, a tangent-space normal map and packed surface channels. Each face samples one strip, with a 14-texel inset at both edges including 12 texels of padding. At distance the material collapses to a vertex colour.

Upper window positions, the depth of mouldings, the amber canopy, iron scrolls, signage, colours and chimney details are visual estimates. The street references come from atchisson’s 27 June 2026 sequence on Panoramax, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [Photo IDs, dates and links](photo-credits.json) include the `rue` entries. The game uses original geometry and procedurally generated textures. No panorama pixels are in the model or the gallery.

### Behind the glass

[Move the camera across five windows](https://cdlm-driver.vercel.app/releases/v0.6.2/rooms.html#chambre). The openings are exterior estimates. The eight interiors are invented sets for the game. They make no claims about real rooms, their use or their occupants.

[The room generator](../blender_src/logis.py) defines stages 3.76 m wide, 3.12 m deep and 3.14 m high. Each collection in the [editable file](../blender_out/logis.blend) contains a separate set. The baker and Blender read the same Python geometry. Edit the generator to reproduce a change in both outputs. A manual edit to the saved scene alone will not change the bake.

* [Projection bake](../scripts/interior_bake.py) traces the furnished geometry under window light and practical lamps. Five walls and three transparent layers share a padded texture. The rear wall is 3.12 m back. The planes at 1.90, 0.904 and 0.081 m carry furniture, lamps and curtains. Objects on the same plane share one apparent depth. At a steep viewing angle a diagonal edge can look flat.
* [Street probes](../scripts/window_probes.py) look out from each opening. Each small map records the static street response, sky visibility, lamp coverage and inverse distance for parallax. It cannot reflect moving traffic. Rebuild the probes after changing the window order, the façades opposite or other nearby geometry.
* [The WebGPU material](../src/interiors.js) traces a single view through the whole window. The actual wooden bars, shutters, blinds and iron rails stay in front. The 25 previously illuminated panes follow the same street light schedule. Shops, cash machines, opaque shutters and distant roofs use their existing materials.

Rebuild the Gambetta frontage first with the commands below. From the project root, run these additional steps for the rooms. The probes read the exported high-detail GLB and window metadata. Regenerate the light volumes as described below after changing the frontage.

```powershell
& C:/Users/OG/tools/blender/blender.exe -b --factory-startup --python-exit-code 1 -P blender_src/logis.py
.venv/Scripts/python scripts/interior_bake.py
.venv/Scripts/python scripts/window_probes.py
node --test qa/interiors.test.js
```

To measure the two apparent depths with a local WebGPU production preview, run the commands below. The [stereo check](../qa/window-depth.mjs) locates the bulb and the sun in the painting in two pairs of rendered frames. It converts image positions into metre offsets in the window plane before triangulating. A wrong normal or reversed view has a different sign. This tests the projection. The interior dimensions are artistic choices.

```powershell
$env:QA_URL='http://127.0.0.1:4188/'
$env:QA_OUT='qa/tmp/etages'
node qa/etages.mjs
node qa/window-depth.mjs qa/tmp/etages
```

To regenerate the paired motion viewer, point `QA_URL` at each build with a separate `QA_OUT`. Run `node qa/volets-motion.mjs` once per build. Change to a fresh output directory for each run of `node qa/etages.mjs`. Unset `QA_OUT`. Use `node qa/volets-sequence.mjs <first-motion> <second-motion>` and `node qa/volets-plates.mjs <first-stills> <second-stills>` with FFmpeg on the path. Check the viewer with `node qa/volets-review.mjs`.

### Patina on the tuffeau

Look at the [cellar entrance and the carriage gate](https://cdlm-driver.vercel.app/releases/v0.6.3/patine.html#cave). The stone below the left shutter has lost part of its surface. Each side of the drainpipe darkens separately. Across the street, the pale once-rendered stone on the bank gives way to narrow strokes in the pink facing above its sign.

The [Blender detail pass](../blender_src/seuils.py) builds the arch one stone at a time, fits the barred openings below the shutters, and adds threshold stones, pipe brackets, ironwork and a smaller door in the red gate. The source for the silhouettes, finishes and relative positions is the [same ground-level sequence](photo-credits.json) by atchisson on Panoramax, 27 June 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Stone dimensions, metalwork, paint loss, repairs, dirt, colours and unobserved surfaces are estimates. The road and the surveyed wall planes stay fixed. The cellar interior and the drop below pavement level are outside this model.

The [stone generator](../blender_src/patine.py) takes the façade outlines and ground slope from Blender. It uses the actual positions of 78 modelled window sills, 29 mouldings and 21 downpipes for the water tracks. Each elevation has its own continuous area on a 4096 × 2048 sheet, so a streak can cross the edge of a cut panel. The relief image uses half that resolution in each direction. The third map supplies surface grain and roughness. The three images are generated from scratch. There are also four reserved areas for projecting elements. The [layout](../blender_src/patine_layout.json) records the atlas rectangles, scale and a signature of the geometry input. Rerun the measurements and generator after changing openings.

For the comparison, set `QA_URL` to each production preview and use a different `QA_OUT` each time. Run `node qa/patine.mjs` on each build. Clear those variables and run `node qa/patine-plates.mjs <first-folder> <second-folder>` with FFmpeg on the path to produce the pairs, followed by `node qa/patine-review.mjs` to test touch, keyboard, history and the detail panels. The [alignment test](../qa/patine-alignment.py) compares the exported model with the local tag `v0.6.2`. It checks the original vertices and window data independently of Blender. Its error bound describes registration between models. Real survey uncertainty is larger.

### Rebuilding the frontage

With the project environment active, the [wide survey](#local-street-adjustments) staged and Blender 5.3.1 on the path, the following commands recreate this pass. The targeted roof step preserves all existing wall and ground measurements. The two Blender commands use separate processes to verify that the saved file can be reopened on its own.

```powershell
$env:LANGEAIS_EXTENT = "wide"
python scripts/historic.py --hips
python qa/roof-alignment.py
python scripts/town.py
python blender_src/modenature.py
blender -b --factory-startup --python-exit-code 1 -P blender_src/gambetta.py -- --courses
python blender_src/patine.py
blender -b --factory-startup --python-exit-code 1 -P blender_src/gambetta.py
blender -b --factory-startup --python-exit-code 1 -P blender_src/landmarks_packed.py -- gambetta
node --test qa/stonework.test.js qa/joinery.test.js qa/patine.test.js qa/interiors.test.js
python qa/patine-alignment.py
```

Run the publication checks above to repack the shared map and both light volumes. For a detail-only change with an unchanged roof and unchanged map layers, rebuild the Blender model and run `python scripts/skyfield.py` followed by `python scripts/lamplight.py` and `python scripts/window_probes.py`. Check the published map and rebuild the client before using the captures.

For each production version, set `QA_URL` to the corresponding preview URL, `QA_OUT` to a separate directory and run `node qa/gambetta.mjs`. For a compatibility smoke check, set `QA_FALLBACK=1` for `node qa/deployment.mjs`. It simulates an unavailable WebGPU API on the ordinary URL. The stonework gallery generator compares the two WebGPU folders. It requires identical camera locations, rotations, lenses and clocks. With all three environment overrides removed, run `node qa/gambetta-walk.mjs <before-folder> <after-folder>`. To test the packaged gallery without regenerating it, use `node qa/gambetta-walk.mjs --verify`.

## Gambetta street surface

Run `python scripts/granite.py` for the stone and gutter maps. `scripts/surfaces.py` preserves the base mesh as `data/wide/release/subgrade.bin.gz` before applying `scripts/caniveau.py`. For a local adjustment, rerun `python scripts/caniveau.py` against that base and follow the map publication and lighting steps above. Rebuild the window probes with `python scripts/window_probes.py`.

`python qa/caniveau-alignment.py public/map/land.bin.gz` compares the packed ground with v0.6.3. It tests continuity against the previous mesh. The 27 June 2026 Panoramax sequence informed the finishes, gutter and cellar. Tread heights, offsets, wear and cover positions are estimates. No driving paths changed.
