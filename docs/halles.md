# Les Halles and Place de l’Europe

Approach the square by Place de l’Europe, leave the car at the west end of the service road and walk past the tree into either arch. From the cast-iron fountain on the service wall, look through the hall toward the public library. Its main entrance faces the car park on the other side of the building.

This is the permanent weekday setting. The Sunday stalls and temporary construction fencing are absent. The library exterior represents the building before the renovation shown in the [town’s temporary relocation notice](https://langeais.fr/travaux-bibliotheque/). Its doors and the market service rooms stay closed.

## Survey

Coordinates follow the project’s [Lambert-93 frame](geography.md). The common asset pivot is `[132.5, 40.5, 26.1]` in game metres. The three [IGN BD TOPO](https://geoservices.ign.fr/bdtopo) footprints remain in the survey. The neighbourhood replaces the generated shells of `327760` (hall), `327761` (service wing) and `327675` (library and low wing).

- **Hall roof.** A robust fit to 5,192 building returns in the local [IGN LiDAR HD](https://geoservices.ign.fr/lidarhd) cache places the roof centre at `x 132.798, z 25.104`, with the long axis 49.74° south of east. The model uses a 27.876 × 15.852 m outline. For inward distance `d` from the closest edge, the fitted elevation in metres NGF is `46.847 + 0.4716 d`, with a 0.594 m rise beyond 5.08 m. The ridge reaches 51.179 m before the rolled cap. Absolute residuals on the same roof samples had a median of 2.2 cm and a 95th percentile of 11.2 cm. This describes the fitted roof planes only. The eave outline, vent transition and projecting drip edges required interpretation.
- **Other roofs.** The transverse service gable reaches about 46.31 m NGF. The library’s 48.86 m ridge, central pediment and curved canopy returns put the main entrance on the north-east side. The hall faces the quieter rear elevation.
- **Ground.** [IGN BD ORTHO](https://geoservices.ign.fr/bdortho) and the existing street terrain informed the hard-surface boundaries, pale bands, parking island and tree positions. The walk planes follow the local grades above the terrain. Separate collision rings preserve the open market floor. The hall, service wing and library canopy use overhead covers for the camera and rain.
- **Street details.** [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) locate the [library](https://www.openstreetmap.org/node/10219680893), [market](https://www.openstreetmap.org/node/14028656231), [drinking water](https://www.openstreetmap.org/node/13024752802), [eight cycle places](https://www.openstreetmap.org/node/3613483690) and [accessible parking space](https://www.openstreetmap.org/node/11423391903).

## Interpretation

[Romainbehar’s 2021 exterior photograph](https://commons.wikimedia.org/wiki/File:Langeais_-_Halles.jpeg) informed the four-by-two bays, segmented stone arches, brick panels and projecting lanterns. The [municipal market photographs](https://www.langeais.fr/ma-vie-locale/le-marche-dominical/) show the timber lining, steel roof structure and a figurative frieze. The model’s frieze is a new drawing of faces, musicians and river motifs. Its composition differs from the original painting.

The pier widths, metalwork, mural dimensions, paving joints, drainage details, secondary windows and colours are estimated. The parked bicycle, library notice sheets and glimpses of books are illustrative. No source photograph is used as a texture.

## Sunday morning

The [town guide, page 11](https://langeais.fr/wp-content/uploads/2025/08/00-LgsPrat20252026web.pdf#page=11) places the Sunday market around the hall and on Place de l’Europe from 08:00 to 13:00. Choose **Marché du dimanche** on the WebGPU map to visit the morning setting on any day. The game has no weekly calendar. Choosing **Les Halles** or moving to evening or night clears the temporary structures.

The [stalls](../src/market.js) and [foot traffic](../src/errands.js) use the local axes of the surveyed piers. The number of sellers, goods, movements and stall assignments are an interpretation. Four folding counters sit under the roof, with four awnings outside. Collision tests check the temporary posts and counters and keep the main aisle open. The people and sounds follow the traffic setting. The standing market keeps its physical footprint even when people are hidden.

## Rebuild and inspect

The [builder](../blender_src/halles.py) uses the project’s shared materials and `bourg_sol` height grid. From the repository root with the landmark textures prepared, run

```sh
blender --background --factory-startup --threads 4 --python-exit-code 1 --python blender_src/halles.py
node --test tests/halles.test.js
```

The [site export](../blender_src/quartier_halles.json) carries the physical footprints, elevation planes, overhead covers and planting exclusions. Regenerate the affected map layers through the normal neighbourhood build if the site export changes. The [focused checks](../tests/halles.test.js) cast rays through both GLBs, compare roof samples, exercise the game’s camera and collision queries and check the pedestrian approaches.
