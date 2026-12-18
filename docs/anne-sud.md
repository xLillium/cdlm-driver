# Lower rue Anne-de-Bretagne, Langeais

The [generator](../blender_src/anne_sud.py) places [eight Baku fronts](../blender_src/baku/anne_sud.js) on IGN BD TOPO polygons. Game XZ is east and south of Lambert-93 (504100, 6694800) in metres. The roof sections use IGN LiDAR HD class 6 returns and the plane fits in `data/wide/roofs.json`. Heights below are NGF, left to right from the pavement. The finished grade includes the sidewalk lift over `data/wide/grade.npy`.

| Street label | BD TOPO | Width (m) | Ground (m) | Finished (m) | Ridge or roof break (m) |
|---|---:|---:|---:|---:|---:|
| 10, gable at 14 | 327478 | 11.317 | 42.239 → 42.092 | 42.355 → 42.204 | 56.48–57.12 |
| 12 | 327479 | 5.080 | 42.282 → 42.239 | 42.391 → 42.355 | 48.19 |
| 20, AXA | 327484 | 6.220 | 42.344 → 42.299 | 42.457 → 42.408 | 53.16–54.45 |
| 22 | 327481 | 6.155 | 42.406 → 42.344 | 42.518 → 42.457 | 53.46–54.46 |
| 26 | 327482 | 9.051 | 42.493 → 42.406 | 42.609 → 42.518 | 51.47–52.30 |
| 11 | 327623 | 9.070 | 42.044 → 42.170 | 42.152 → 42.279 | 52.75 |
| 15 | 327624 | 7.521 | 42.170 → 42.239 | 42.279 → 42.346 | 53.73–53.74 |
| 19 | 327627 | 5.201 | 42.239 → 42.256 | 42.346 → 42.361 | 52.57–52.80 |

The imported address nearest the back of 327478 is 109. The block label 10 and the address plates are approximate. The [November 2024 photograph by PmD](https://turonensis.fr/images/Langeais_2/02c_14_rue_Anne_de_Bretagne_2024_11_13a.JPG) identifies the tall gable as 14 and shows the stone crosses, paired arches, projecting spouts and flower boxes. The two street corners of 327478 and [327483](../blender_src/anne_flanks.py) are 2.508 m apart. A separate stone return closes that offset from (4, 59.195) to (3.8, 56.695), then follows the 8 bis wall to (−1.14, 51.033). The courtyard building 327780 has no common boundary here. All eight original rings remain intact.

## Street photographs

Panoramax views by motocultrice, 29 December 2016, CC BY-SA 4.0, sequence `d3ea8308-7539-4422-90e3-a4ffd5658345`. No photographs are embedded.

* [North approach](https://panoramax.openstreetmap.fr/#pic=862bae7b-5af5-4469-996e-b5bb254b4994), [8 bis](https://panoramax.openstreetmap.fr/#pic=9067ef5d-755c-405a-9a21-7434380fd34e) and [the grey doorway](https://panoramax.openstreetmap.fr/#pic=eb0c07eb-3fac-4f7e-bb71-eae95aad68de) show the gable, low annex and glimpses of folded ivory shutters across the road.
* [Coloured panes and barred gate](https://panoramax.openstreetmap.fr/#pic=f17db7e6-28f1-44e2-b794-f3a6b3588f85), [agency window](https://panoramax.openstreetmap.fr/#pic=4b4f5d57-698c-4f5a-8128-46260f3bce4a) and [Le Charles VIII](https://panoramax.openstreetmap.fr/#pic=76d70b2c-29f5-43d5-9c75-77d02a21f6ae) inform the leaded display, recessed entrance, diamond rails, former shop sign, rolled awning and red curtains. [AXA](https://agence.axa.fr/distributeur/0000958804) and [OSM node 10233276881](https://www.openstreetmap.org/node/10233276881) confirm number 20. The sole corresponding entry in `data/wide/shops.json` is `AXA` on side 5 of `batiment.327484`.
* The east row is mostly oblique or concealed. Its bay spacing, door colours and dormer details are estimates, as are the rear roof junctions, the doorway at 26, the agency fascia, posters and interior.

## Rebuild and inspection

Run [build_anne_sud.js](../blender_src/baku/build_anne_sud.js) with the two shared kits and façade module in isolated Baku staging. After validating all eight GLBs, copy the local JSON to `blender_src/baku/anne_sud.json`. Run `blender --background --factory-startup --threads 2 --python-exit-code 1 --python blender_src/anne_sud.py`. The two AXA panes and four lamp faces point toward the street. The shallow store at 22 projects less than 0.70 m. This block uses no added rain volumes or reflection probes.

The tested approach starts on [way 39195357](https://www.openstreetmap.org/way/39195357) at 65.37 m, direction +1. Walk behind the car via (−2.34, 75.31) and (−5.41, 73.13) to the pavement outside AXA at (−8.40, 74.81).
