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
