# Langeais landmarks and walking surfaces

Start at the south end of the Pont suspendu and look toward the four stone portals. On the north bank, the red cycleway doubles back toward the rail underpass. On Place Pierre de Brosse, the stone stair turns twice before the drawbridge. From the vaulted gateway, the walking surfaces continue through the courtyard and formal garden to the donjon lookout.

The [Blender projects](../blender_out) contain individually named, editable assemblies. The [generators](../blender_src) define the dimensions and convert them to a near model and a lighter silhouette for each site. All geometry, lettering, masonry, planting, glass, roof and net textures in these models are original. Survey data and photography guided measurements and appearance. No photographic pixels are embedded in these materials.

## Geography and placements

All horizontal coordinates are in metres relative to **504100 E, 6694800 N**, RGF93 / Lambert-93, EPSG 2154. Elevations are NGF-IGN69 metres. Blender uses east, north, up. Three.js uses east, up, negative north. Supply the ENU pivot below as `position.set(e, h, -n)`, using the game's common vertical origin if one is applied. The bridge has a separate yaw, described below. The other exports already contain their surveyed orientation.

Use the same transform for `public/assets/landmark_<site>.glb` and `public/assets/landmark_<site>_lod.glb`. BD TOPO numbers refer to `batiment.<id>`. The building generator omits these visual footprints. The château, courtyard canopy and grandstand have custom collision outlines so their passageways remain open.

| Site | Pivot E, N, H | BD TOPO building IDs | Near triangles | Distant triangles |
| --- | --- | --- | ---: | ---: |
| [bridge](../blender_src/landmark_bridge.py) | −35.38530, −736.53870, 46.2101 | D57 structure | 206,896 | 25,524 |
| [approach](../blender_src/landmark_approach.py) | −201.65865, −417.28144, 46.2436 | Retaining works | 22,164 | 2,732 |
| [chateau](../blender_src/landmark_chateau.py) | 30.4, 17.1, 42.4 | 327502 | 140,112 | 23,312 |
| [jardins](../blender_src/landmark_jardins.py) | 30.4, 17.1, 42.4 | Shared estate | 115,418 | 10,414 |
| [eglise](../blender_src/landmark_eglise.py) | 13, 167, 43.6 | 327770 | 91,962 | 9,848 |
| [gare](../blender_src/landmark_gare.py) | 354.5, −62.3, 43.85 | 327716 | 50,464 | 6,364 |
| [mairie](../blender_src/landmark_mairie.py) | 188.2, 0.5, 40.7 | 327767, 327663, 327672, 327673 | 38,538 | 4,154 |
| [saint_laurent](../blender_src/landmark_saint_laurent.py) | −528, 365, 43.4 | 328329, 328208, 328205, 328206, 328209 | 81,312 | 6,948 |
| [college](../blender_src/landmarks_college.py) | 165, 719, 86.20 | 328964–328971, 329118, 329119, 20062938 | 73,143 | 5,580 |
| [gymnase](../blender_src/landmarks_gymnase.py) | 150, 867, 86.28 | 328463–328467, 328633 | 45,956 | 4,198 |
| [sports](../blender_src/landmarks_sports.py) | 140, 985, 88 | 328981, 328982, 328629 | 20,170 | 1,144 |
| [stade](../blender_src/landmarks_stade.py) | 546, 124, 39 | 11231798, 327525 | 83,290 | 4,448 |

The [mesh report](../qa/landmarks/landmark_quality.json) measures 969,425 triangles over the twelve near assets and 104,666 across all distant versions. Each distant asset takes one opaque draw and shares its near pivot. The complete file set is about 162 MB near and 6.0 MB distant, counted before any HTTP compression. These totals describe the twelve models above. The game selects assets by distance. The [packing report](../qa/landmarks/landmark_packed.json) checks 226 editable components in these twelve files, packed image payloads, UVs and vertex colours by reopening each source file in a clean Blender session.

## Shopping streets

These ten neighbourhoods use the same ENU convention as the sites above. Their street elevations come from [Baku](../blender_src/baku/README.md). Blender fits each elevation to the survey, builds the rear walls and roofs, and exports both detail levels with the matching collision and walking surfaces.

| Site | Pivot E, N, H | BD TOPO building IDs | Near triangles | Distant triangles |
| --- | --- | --- | ---: | ---: |
| [Anne-de-Bretagne](anne-de-bretagne.md) | 30, −28, 41.6 | 327775, 327501, 327499 | 36,693 | 498 |
| [Anne 6–8 bis and Place Pierre de Brosse](anne-flanks.md) | 22.29, −38.03, 41.76 | 327493, 327489, 327483, 327776, 327780 | 35,971 | 702 |
| [Rue Charles VIII and Place Saint-Jean](saint-jean.md) | −3.65, 119.43, 42.73 | 327651, 327653, 327654, 327655, 327636, 327637, 327638, 327639 | 56,268 | 799 |
| [Place Léon Boyer and Rue Racan](boyer-ouest.md) | 193, 273, 46 | 328853, 328854, 328855, 25205356 | 22,099 | 1,167 |
| [Place Pierre de Brosse, 3 bis to 8](brosse-coeur.md) | 55.76, 31.63, 42.47 | 327718, 327504, 327782, 327784, 327788 | 32,320 | 702 |
| [Lower rue Anne-de-Bretagne](anne-sud.md) | −6.34, −72.16, 42.27 | 327478, 327479, 327484, 327481, 327482, 327623, 327624, 327627 | 40,101 | 1,135 |
| [Northern Place Saint-Jean and rue Charles VIII](saint-jean-nord.md) | 16.79, 138.92, 41.72 | 327693, 327694, 327695, 327734, 327657, 327650, 327640 | 63,100 | 1,782 |
| [Southern end of rue Anne-de-Bretagne](anne-bout.md) | −26.73, −102.37, 42.56 | 327485, 327486, 327488, 327622, 327620, 327619, 327621, 327814 | 47,289 | 1,190 |
| [Rue Jeanne d’Arc and rue Dunois](precept-dunois.md) | −30.25, 162.27, 45.24 | 327565, 327564, 327656, 327558, 327556, 327557, 327559 | 50,218 | 1,085 |
| [Rue Foulques Nerra](foulques-nerra.md) | −36.76, 22.24, 43.53 | 327649, 327648, 327647, 327644, 21602534, 327732, 327729, 327728 | 63,437 | 1,299 |

Marguerite, Boulangerie de l’Église, L’ami James, Café Restaurant de l’Église, L’Atelier Gourmand and Bar du Marché each have a public drop-off and a walking route. At the Atelier the route climbs the steps at the north end of the terrace. The bar pin leads to the existing hotel frontage on 328993. Its low courtyard wing is 25205356.

Search for **Les Agapes** to walk past the terrace to 3 bis place Pierre de Brosse. At **AXA**, the route crosses behind the parked car to reach 20 rue Anne de Bretagne. **Eve conduite** leads to 11 bis rue Charles VIII, beside L’ami James. Across the square, three walkable treads climb to the door at 7 place Saint-Jean.

**Le Salon by Gwen** leads to the salon at 31 rue Anne de Bretagne. **Le Precept** follows the game’s shop record on rue Jeanne d’Arc. The [site notes](precept-dunois.md) explain the restaurant frontage at 14 rue Dunois. On **Rue Foulques Nerra**, walk around the car to the gabled houses facing the château.

## Plateau neighbourhoods

The paired GLBs and contact records come from the same generator. The [mesh report](../qa/landmarks/landmark_quality.json) also checks the validity of every exported walk plane, obstruction and planting boundary.

| Generator | Near triangles | Distant triangles | Solids | Walk planes |
| --- | ---: | ---: | ---: | ---: |
| [Champ de la Motte](../blender_src/motte.py) | 84,596 | 10,484 | 75 | 23 |
| [Mistrais](../blender_src/avenue.py) | 117,738 | 12,766 | 102 | 0 |
| [School coach](../blender_src/autocar.py) | 15,546 | 1,106 | 1 | 0 |
| [Racan and Fougerais](../blender_src/residence.py) | 202,531 | 35,670 | 53 | 11 |

The five residential blocks have eleven individually placed entrances, glazing, steps, canopy brackets, roller shutters, balcony rails and rooftop services. The low bars and taller blocks use different floor layouts. Along the avenue the college forecourt, service yard, gym and school coach share the surveyed roadway. The [December 2025 municipal bulletin, page 5](https://langeais.fr/wp-content/uploads/2025/12/Langeaisien-N%C2%B0-145-decembre-2025.pdf#page=5) documents the college name.

Use IGN LiDAR HD for heights and roof planes, BD TOPO and cadastral outlines for footprints, BD ORTHO for front gardens and parking rows, BAN for street numbers and OSM for road connectivity. Public Google Maps Street View panoramas from May 2025 were visual checks on frontage details. Window depths, obscured elevations, fittings, planting and vehicle occupancy are interpretations. The panorama imagery is absent from the models and the game.

## What was measured

### Pont suspendu and the D952

The south datum is the road centre at the beginning of the first span. Local Blender +Y, or glTF −Z, points toward the north abutment at **−201.65865 E, −417.28144 N, 46.2436 H**. Apply **+0.4801590808794554 rad** around the Three.js Y axis. Stone portal centres lie at chainages 44.893, 134.958, 224.978 and 315.068 m. Total chainage is 359.961 m. The road surface comes from the same game road network as the approaches. The structural model includes the curb at ±3 m, walking strips, guardrails at ±4 m, gallery openings, hangers, cables, anchorages, steel deck members, access arches and bank masonry.

The road elevation in NGF is `46.2101 + 2.6722 * t - 2.6387 * t * t`, with `t = chainage / 359.961`. On the span, the largest residual of the fitted curve against five-metre LiDAR road medians was 0.0401 m. The fit avoids a spurious step in the vector road height. The [contractor's elevation](https://www.baudinchateauneuf.com/wp-content/uploads/2017/03/Pont-suspendu-de-Langeais-37.pdf) establishes the five spans and 70 hangers per side. [Parc naturel régional Loire-Anjou-Touraine](https://www.parc-loire-anjou-touraine.fr/autour-de-langeais-la-loire-velo-de-villages-en-chateaux) and [bridge photographs](https://megaconstrucciones.net/?construccion=puente-langeais) informed the stone and steel details.

The eastern parapet follows the river from −179.838, −393.194 to −58.655, −345.414. The north staircase descends from −209.254, −359.031 to −215.141, −355.686. Its lower landing is at 40.942 m. The upper landing is fitted to the playable road at 44.613 m, 0.661 m below the 45.274 m survey estimate. The count of 24 treads, hidden foundations, rail sections and coping profiles are estimates. The first three switchback elevations and the roundabout divider also follow the conditioned road. [Measured and adjusted heights](../blender_src/landmarks_approach_site.py) are kept separately. The lower towpaths remain independent of deck contacts.

### Château and gardens

LiDAR fits place the three main roof finials at 76.25, 77.40 and 82.21 m NGF. The gateway is centred at 27.175 E, 34.173 N, with the drawbridge threshold at 47.049 m. The paired decks and chains are fixed in the lowered position. The exterior includes the return wing, the courtyard façades, multiple stair runs, garden terraces, a fragmentary keep and the timber lookout. The formal garden centres on −25.2, −20.4 and the keep on −57.252, −41.722. Detail coverage ends in the park around the lookout. Window tracery, incomplete walls, timber joints, planting, borders and inaccessible elevations are interpreted. The route covers the exterior and gateway. The furnished château rooms and distant private grounds are outside this model.

References include the [Institut de France](https://www.institutdefrance.fr/lepatrimoine/chateau-de-langeais/), [Jardins de France](https://www.jardins-de-france.com/jardins/chateau-et-parc-de-langeais/), [garden and ruin photographs](https://www.omonchateau.com/chateaudelangeais/), [bridge and entry](https://thehansontwosome.com/blog/2022/LoireValley/ChateauLangeais/IMG_4755.jpeg), [the courtyard by Gillard et Vincent for CRT Centre-Val de Loire](https://www.valledellaloira-francia.it/app/uploads/iris-images/658782/a-la-une-langeais-0179-credit-gillard-et-vincent-crtcentrevaldeloire-1920x1080-f50_50.webp) and [an aerial view](https://content-viajes.nationalgeographic.com.es/medio/2024/04/03/langeais_72d495a4_240403162745_1280x959.jpg).

### Town, station and hillside

- **Église Saint-Jean-Baptiste.** The highest LiDAR return over the spire is 97.60 m NGF. The reconstructed stone tip is 97.92 m. The small metal finial is estimated at 100.875 m. The [heritage record](https://pop.culture.gouv.fr/notice/merimee/PA00097796), [church photography](https://www.belleseglises.com/eglises/langeais---eglise-saint-jean-baptiste) and [Langeais Patrimoine](https://www.langeais-patrimoine.fr/monuments.php) guided the western portal, tower stages, rose tracery and aisle roof junctions.
- **Gare de Langeais.** The building maximum is 55.21 m NGF. Platform canopy, arches and wings follow [station photographs](https://territoires.placedelagare.fr/realisations/indre-et-loire-37/gare-langeais-181.html). The [memorial wagon](https://www.waymarking.com/waymarks/WMN8WX_The_wagon_Langeais_centre_France) is an original static model beside the forecourt. Its lower frame, wheel details and plaque treatment are estimates.
- **Place du 14 Juillet.** The mairie steps centre on 196.589, 6.881 with a 43.366 m landing. The [municipal photograph](https://langeais.fr/wp-content/uploads/2022/06/Mairie_Langeais.jpeg) and street panoramas guide the front, stair, adjoining services building and neighbouring house. The emblem, flags, unseen windows and roof intersections are approximations.
- **Église Saint-Laurent.** The gate is at −545.787, 351.440. The small roadside tower at −573.460, 320.379 is a separate conical fit from 127 returns. Its apex is 53.628 m NGF. The road pole at −571.658, 319.738 is separate from the tower. Wall condition, ivy and unseen elevations follow [municipal photography](https://langeais.fr/wp-content/uploads/2023/01/SAint-LAurent-.jpg), the [heritage record](https://pop.culture.gouv.fr/notice/merimee/PA00097797) and street views.
- **Champ de la Motte.** The [December 2025 municipal bulletin, page 5](https://langeais.fr/wp-content/uploads/2025/12/Langeaisien-N%C2%B0-145-decembre-2025.pdf#page=5) supplies the school's name, Collège Marie-Amélie LE FUR. The [practical guide, page 20](https://langeais.fr/wp-content/uploads/2025/08/00-LgsPrat20252026web.pdf#page=20), [September 2022 bulletin, page 5](https://langeais.fr/wp-content/uploads/2022/09/Langeaisien-N%C2%B0-132-septembre-2022web.pdf#page=5), [courtyard project](https://participation.touraine.fr/processes/bpcitoyen-jeunesse-2026/f/168/budgets/9/projects/261) and [COSEC photograph](https://langeais.fr/wp-content/uploads/2023/01/cosec.jpg) informed door and window rhythms, the covered courtyard and gymnasium. The terrain survey fixes the grounds, three-lane oval, straight extension, central field, outdoor hard courts and the enclosed small court. Street photography has limited coverage here. Rear fenestration, finishes, sign dimensions, trees, furnishings and lane paint are partly estimated.

### Sports grounds

The [municipal sports inventory](https://langeais.fr/culture-et-loisirs/faire-du-sport/equipements-sportifs/) distinguishes the Mistrais facilities from the lower football and rugby grounds. The two outdoor [tennis courts](https://langeais.fr/associations/tennis-club-de-langeais/) beside [La Joyeuse](https://langeais.fr/associations/boule-de-fort-la-joyeuse/) lie at 89.185 m. Their ground fit used 14,793 classified points with a 0.0053 m median absolute residual. The hall roof vent peaks at 95.15 m. The doors, small sign, gate widths, glazing and colour treatment are interpretations of the available evidence.

The lower site includes two football pitches, the western hard surface, the covered stand, team shelters, field lights, the riverside building and Rivery Santerre's rugby pitch. The [club photograph](https://fc-pays-langeaisien.footeo.com/sport-facilities/stade-pichard-goujon-2) and the scan establish the six uprights and five complete fabric bays. The canopy peak is 45.05 m NGF. The two surveyed rugby crossbars measure about 42.24 and 42.31 m NGF. The far ends of thin posts, some luminaires, hinges, net sag, practice goal hardware and the colour of the lower building are estimates. The turf follows the worn appearance in the orthophoto. The near models use a locally generated alpha-tested weave for the wire fences and nets. The distant versions retain posts and rail silhouettes.

## Data and photographic credits

- © IGN, [Géoplateforme](https://data.geopf.fr/), [BD TOPO](https://geoservices.ign.fr/bdtopo), [BD ORTHO](https://geoservices.ign.fr/bdortho), [RGE ALTI](https://geoservices.ign.fr/rgealti) and [LiDAR HD](https://geoservices.ign.fr/lidarhd), [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/). The map build caches Lambert-93 vectors, orthophotography sampled at 0.20 m and elevation rasters. The [survey script](../blender_src/landmark_survey.py) reads local COPC tiles 0503-6695, 0503-6696, 0504-6695 and 0504-6696 and can download absent tiles. The 2023 survey and later street views describe different acquisition dates.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. OSM identifies the streets, approach routes, underpass, driveways, campus and public paths. Their geometry and surface generation remain in the geographic build.
- Street-level reference photography by **atchisson** on [Panoramax](https://panoramax.openstreetmap.fr/), June–October 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Representative captures include [the roundabout](https://panoramax.openstreetmap.fr/#pic=e7047398-7315-4704-a448-f07276e1e959), [the levée](https://panoramax.openstreetmap.fr/#pic=01344d72-b7e5-482d-ab94-c46989c6bf22), [the Loire](https://panoramax.openstreetmap.fr/#pic=a032c2c1-9ba0-4213-9148-0c84aa05d797), [the château square](https://panoramax.openstreetmap.fr/#pic=ad4d67cc-2b75-48e0-92aa-5338416940b6), [the towers](https://panoramax.openstreetmap.fr/#pic=3b744ebb-c787-4cc0-93f2-888a211f514f), [the mairie](https://panoramax.openstreetmap.fr/#pic=b40f3097-fd3f-4641-a7bf-f2a5abfd35f1), [Place du 14 Juillet](https://panoramax.openstreetmap.fr/#pic=ca5c6f3a-cd9e-4472-9856-3348982f0dc1), [Saint-Laurent](https://panoramax.openstreetmap.fr/#pic=bbf59d26-9628-46ec-815b-0f502a58b9a3) and [the roadside approach](https://panoramax.openstreetmap.fr/#pic=1874dd6b-1133-40ec-a7b7-1d98d0260c70).

The [measurement file](../qa/landmarks/landmark_survey.json) includes raw 5 m bridge medians, robust roof fits, street reference heights, sports cross sections and source tile URLs. [landmark_surfaces.npz](../qa/landmarks/landmark_surfaces.npz) holds north-up, 25 cm maximum-elevation grids in unsigned centimetres. Zero means no return. A classified maximum may represent a rooftop fitting or tree. The fitted dimensions, percentile heights and photographic checks guide the actual geometry.

## Building the assets

Run from the repository root in PowerShell. These generators replace the matching generated scenes, meshes, texture tiles and reports. Save manual Blender edits separately before rebuilding. Retain the checked-in [moat terrain crop](../qa/landmarks/landmark_moat_grade.npy) for a repeat build. If the crop is missing, the château generator samples the one-metre central `data/work/terrain.npy` once.

The project Python environment provides NumPy, Pillow and SciPy for procedural tiles. The optional survey also uses laspy and lazrs. Ground validation uses Shapely and OpenCV. Blender executes the mesh generators with its own Python environment. No live Blender session is touched.

```powershell
$python = '.venv/Scripts/python.exe'
$blender = 'C:/Users/OG/tools/blender/blender.exe'
function Invoke-LangeaisPython([string]$name) {
    & $python -u "blender_src/$name.py"
    if ($LASTEXITCODE -ne 0) { throw "Python failed in $name" }
}
function Invoke-LangeaisBlender([string]$name) {
    & $blender -b --factory-startup --python-exit-code 1 --python "blender_src/$name.py" --
    if ($LASTEXITCODE -ne 0) { throw "Blender failed in $name" }
}

# Optional measurement refresh from IGN COPC files
Invoke-LangeaisPython 'landmark_survey'

# Original materials, exclusions, terrain stamps and pedestrian contacts
foreach ($name in 'landmark_materials','landmark_site','landmarks_approach_site',
                   'landmarks_school_site','landmarks_sports_site') {
    Invoke-LangeaisPython $name
}

# One process per build prevents material or scene state leaking between sites
foreach ($name in 'landmark_bridge','landmark_approach','landmark_chateau',
                   'landmark_jardins','landmark_eglise','landmark_gare',
                   'landmark_mairie','landmark_saint_laurent',
                   'landmarks_school','landmarks_sports') {
    Invoke-LangeaisBlender $name
}
Invoke-LangeaisPython 'landmarks_verify'
Invoke-LangeaisBlender 'landmarks_packed'

# Optional independent rebake and clean rebuild in temporary directories
Invoke-LangeaisPython 'landmarks_material_check'
& $python -u blender_src/landmarks_rebuild_check.py --blender $blender
```

The [shared mesh code](../blender_src/landmark_lib.py) writes metric UVs, per-vertex patina, PBR surface maps and unlinked native scenes. It then joins the working geometry into a single mesh with one glTF primitive per material. The [tile generator](../blender_src/landmark_materials.py) builds seamless albedo, normal and packed roughness maps from deterministic noise functions and analytic relief. [Flowers and leaf sprays](../blender_src/landmarks_plantings.py) are drawn procedurally. Each native file embeds its textures and stores its construction metadata under the scene property `construction`.

The [independent material check](../blender_src/landmarks_material_check.py) reproduced all 57 published image files byte for byte. The [SHA-256 manifest](../qa/landmarks/landmark_material_hashes.json) records the NumPy, Pillow and SciPy versions used for this check. Different encoders can change the compressed file bytes.

The [clean rebuild](../blender_src/landmarks_rebuild_check.py) copies the generators, tiles and small moat crop into a temporary project and opens a new headless Blender process for each build. [All 24 GLB hashes matched](../qa/landmarks/landmark_rebuild.json) with Blender 5.3.1. The native scenes are checked for editable geometry and packed images separately.

## Checking movement and surface alignment

[Central masks](../blender_src/landmarks_grounds.json), [bank masks](../blender_src/landmarks_approach_grounds.json), [school masks](../blender_src/landmarks_school_grounds.json) and [sports masks](../blender_src/landmarks_sports_grounds.json) share one schema. Each ring contains open, counterclockwise EN vertex pairs. A plane is `A * east + B * north + C` in NGF. The map importer flips the north coordinate and the second coefficient together.

| Key | Purpose |
| --- | --- |
| `clear` | Keeps automatic vegetation and furniture off surveyed surfaces. |
| `solids` | Occupied polygons with explicit lower and upper elevations. |
| `floors` | Walkable contact planes. Steps use smooth ramps beneath the visible risers. |
| `stamps` | Conditions the DEM before mesh generation with an exterior feather width in metres. |

Rerun the normal map build when masks change. With the centre `grade.npy` and `terrain.npy` present, the following checks regenerate the route samples and perform mesh ray tests. They exercise height and collision geometry independently of the game's locomotion loop.

```powershell
Invoke-LangeaisPython 'landmark_walk'
Invoke-LangeaisBlender 'landmark_bvh'
Invoke-LangeaisPython 'landmarks_approach_check'
Invoke-LangeaisBlender 'landmarks_bridge_check'
Invoke-LangeaisPython 'landmarks_sports_check'
Invoke-LangeaisBlender 'landmarks_sports_bvh'

# Additional terrain, building perimeter and tree checks after a wide map build
& $python -u blender_src/landmarks_sports_check.py --wide
Invoke-LangeaisPython 'landmarks_mairie_check'
Invoke-LangeaisBlender 'landmarks_mairie_check'
```

- Both [mairie stair routes](../qa/landmarks/landmark_mairie_walk.json) are clear at 0.94 m to either side of the centre. The 216 samples cover the approach, treads and landing. The largest difference from the smooth walking ramp is 0.175 m. A third route verifies that the 0.39 m central divider and the actual iron handrails block a pedestrian.
- The [198.47 m château route](../qa/landmarks/landmark_walk.json) contains 4,051 points from the public stair to the donjon. [Tests against the two exported GLBs](../qa/landmarks/landmark_bvh.json) found no missing floor or body contact on the 4,050 samples after the start. The minimum ceiling was 2.90 m. The largest difference between a stepped mesh and the smooth contact plane was 0.197 m.
- The [bank and switchback checks](../qa/landmarks/landmark_approach_walk.json) sample 3,992 points on both towpaths, the north stair and the switchback. No sampled body overlaps a landmark contact.
- The [bridge clearances](../qa/landmarks/landmark_bridge_clearance.json) include 40,777 vertical probes between lateral offsets ±2.646 m, 7,414 sidewalk samples and 708 samples below the deck on each level of detail. The modelled stone collars narrow the outer edge to ±3.7726 m at each portal. Sidewalk traces at ±3.404 m retain at least 0.3681 m of lateral clearance for the walking body. The near mesh follows the nominal 0.141 m sidewalk height to within 1 mm at those samples. These are measurements of game geometry.
- The [campus and sports checks](../qa/landmarks/landmark_sports_walk.json) sample nineteen routes, covering 1,433.12 m at 5 cm intervals. These include the Mistrais oval, sprint extension, COSEC entry, bicycle stands and both stairways of the Pichard-Goujon stand. A 24 cm grid checks 649,601 points over the authored floor polygons. The [mesh check](../qa/landmarks/landmark_sports_bvh.json) confirms 21,895 floor samples and checks body clearance on all 28,671 route samples. It found no obstruction and a maximum stair discrepancy of 0.1183 m. The [wide terrain check](../qa/landmarks/landmark_sports_wide.json) also tests the neighbouring building and tree positions.
- The PNGs in [qa/landmarks](../qa/landmarks) are Blender lighting and silhouette reviews of the exported meshes. They use simplified studio ground and sky. Traffic, street details, foliage, adjoining buildings and the final game's renderer are evaluated separately.

For a CPU review, replace `bridge` with the site key from the table. Use `--views=1,2` for selected views. Omitting `--draft` raises the still resolution and sampling.

```powershell
& $blender -b --factory-startup --python-exit-code 1 -t 4 --python blender_src/landmark_review.py -- bridge --cpu --draft
```

## Building groups in the playable map

Open the map with **M** and search for **Cinéma**, **École Henry Pellet**, **Kiosque**, **Gare** or **Arrêt de bus**. The first stops face the hall and the school. The last two reach Place Joseph Martin. The octagonal structure on the adjoining square is the bandstand.

| Area | Editable Blender builders | Street details |
| --- | --- | --- |
| Place Léon Boyer | [Anglade](../blender_src/anglade.py), [square](../blender_src/place_boyer.py), [shop row](../blender_src/halles_boyer.py) | Cinema entrances, parking aisles, paving, bakery and adjoining frontages |
| Place du 14 Juillet | [Pellet](../blender_src/pellet.py), [bandstand](../blender_src/kiosque.py), [gardens](../blender_src/place_juillet.py), [south side](../blender_src/fringale.py) | School wings, passage, balustrades, entrance railings, memorial, terrace and parking |
| Rue Thiers | [Office de Tourisme and Hôtel Errard](../blender_src/office.py), [both shop rows](../blender_src/thiers.py) | Five intersecting gables, stepped cornices, wrought iron, pharmacy, optician, barber and the Rue Rabelais corner |
| Place Joseph Martin | [station](../blender_src/landmark_gare.py), [forecourt](../blender_src/parvis.py) | Paired clock, ramp, bus bay, stopping point, bike shelters and station loop |

BD TOPO provides the building boundaries. IGN LiDAR HD roof returns and ground samples determine the sections, street levels and setbacks. Street-level observations inform the openings and signs. Individual ornaments, colours, window stock, hidden garden elevations and interior depth are estimates. Shop names and uses reflect the reference dates and can change. Google Maps street views were used for visual comparison. The meshes, typography, texture maps and window contents are generated locally.

### Place de l’Europe, Allée du Lac and Rue Carnot

Open the map with **M** and select a place. For a pedestrian approach, leave the car with **F** and follow the dotted line from the public drop-off. Each site note records the survey sources and which details were estimated.

| Area | Map searches | Blender district |
| --- | --- | --- |
| [Place de l’Europe](halles.md) | Les Halles, Bibliothèque municipale | `halles` |
| [Allée du Lac](lac.md) | Piscine municipale, Préau du lac, Tennis du lac, Camping municipal | `lac` |
| [La Fourchine](fourchine.md) | Carrefour Market, Station-service Carrefour, Mr.Bricolage, Galerie de la Fourchine, Point.P Matériaux | `fourchine` |

### Iterating on a neighbourhood

Use the project Python environment with the cached wide survey. The survey step rebuilds the roof sections. The next command rebuilds the selected sites with headless Blender and checks the map, parked vehicles and pedestrian and driving routes. Add `--publish` to install the result into the normal local game under `public/map`. This does not deploy the site.

```powershell
python scripts/bourg_scan.py
python scripts/build_quartier.py --district anne
python scripts/build_quartier.py --district saint_jean
python scripts/build_quartier.py --district cinema
python scripts/build_quartier.py --district mairie
python scripts/build_quartier.py --district gare
python scripts/build_quartier.py --district thiers --publish
npm run check:map
```

For a single edit, pass one or more source stems such as `pellet parvis`. Add `--survey` to regenerate the ground and its dependent layers after a road change. Use `--refresh` to force a fresh set of adjacent buildings, fences, planting and props. Run the Vite server before requesting a saved camera with `--views`. Camera coordinates are in [centre.json](../qa/centre.json) and [plateau.json](../qa/plateau.json).
