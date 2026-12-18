# Rue Charles VIII and Place Saint-Jean

[Saint-Jean](../blender_src/saint_jean.py) follows eight IGN BD TOPO polygons on the approach to the church. The quarter origin is (−3.65, 42.73, −119.43) in game metres. The near range is 218 m. BD TOPO was checked against the public map, the BAN address points, the shop registry in `data/wide/shops.json` and the local IGN LiDAR HD roof fits in `data/wide/roofs.json`.

| Address or elevation | BD TOPO | Frontage, m | Grade at left and right ends, m NGF |
| --- | ---: | ---: | ---: |
| 3 rue Charles VIII | 327651 | 5.701 | 42.389 → 42.495 |
| [5, Boulangerie de l’Église](https://annuaire-entreprises.data.gouv.fr/etablissement/82905380000019) | 327653 | 6.896 + 2.154 recessed | 42.495 → 42.630 and 42.634 → 42.680 |
| 7, three shuttered bays | 327654 | 12.317 | 42.680 → 42.924 |
| [11, L’ami James](https://www.lamijames-caviste.fr/contact) | 327655 | 7.708 | 42.924 → 43.056 |
| 6, former shop | 327637 | 6.133 | 42.811 → 42.681 |
| 8, corner | 327636 | 9.884 | 42.992 → 42.811 |
| Place Saint-Jean, corner return | 327636 | 7.988 | 43.013 → 42.992 |
| Place Saint-Jean, middle bay | 327638 | 3.081 | 42.955 → 43.013 |
| [9 place Saint-Jean, Café Restaurant de l’église](https://langeais.fr/loger-restaurer/restaurant-de-leglise/) | 327639 | 4.061 | 42.855 → 42.955 |

Widths run left to right from the street. The lower edges interpolate between bilinear samples of `data/wide/grade.npy`. The table feet use the raised pavement surface. The café fascia follows three successive edges at one level. The bakery entrance pier is shallow at the pinch point on [way 338055455](https://www.openstreetmap.org/way/338055455). The eight collision rings retain all the courtyard returns. The existing church is separate.

## Photographs and interpretation

Panoramax, **atchisson**, 27 June 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), [sequence bcbd9ac1](https://api.panoramax.xyz/api/collections/bcbd9ac1-a955-4f14-8f5e-e19ac8ffd281).

* [Castle approach](https://panoramax.openstreetmap.fr/#pic=4f46afda-cfef-4b8e-9238-da4cf2777dce), [bakery](https://panoramax.openstreetmap.fr/#pic=8a5b2a36-8ea7-4769-8fe6-13f70cd46985) and [recessed service door](https://panoramax.openstreetmap.fr/#pic=0681eb00-cd10-4565-93ca-b6ac1837092b) show the green door, peach joinery, wheat ornament, flower-painted display glass and narrow vertical sign.
* [Numbers 6 and 7](https://panoramax.openstreetmap.fr/#pic=0590d138-c8c9-456a-af7a-3663be9fc77c), [red shutters at 8](https://panoramax.openstreetmap.fr/#pic=a1e775d2-fb42-4f5d-bfa8-90186ad148c3) and [wine shop](https://panoramax.openstreetmap.fr/#pic=9c6d39aa-a7c9-47bf-8d1d-1fe1e8742fcd) establish the louvres, stone surrounds, recessed blue-grey entrance and lettering.
* [Square in high resolution](https://panoramax.openstreetmap.fr/#pic=4b4de8a6-b416-4548-aef3-e9923d071033) shows the dark fascia, mint shutters, three dormers, central balcony and cane chairs. The three compact settings stand on the café side of [way 1173984516](https://www.openstreetmap.org/way/1173984516). The church-side parasols are outside this quarter.

Roof planes, hidden returns, letterforms, folded blinds, flowers, stock and lit interiors are interpretations. The shop doors remain closed to players. No photograph or additional reflection probe is embedded.

## Local bake

Stage [the builder](../blender_src/baku/build_saint_jean.js), [frontages](../blender_src/baku/saint_jean.js), `langeais_kit.js` and `mesh_kit.js` in an isolated Baku root. Run the builder, inspect the workbench sheet and copy its checked `saint_jean.json` to `blender_src/baku/`. The standalone Blender script adds the roof shells, glazing, interior lights, geometry lettering, pavement furniture and collisions, then exports both detail levels. A regular landmark rebuild only needs the checked-in JSON.
