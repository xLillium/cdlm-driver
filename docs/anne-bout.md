# Rue Anne-de-Bretagne, southern end

[Eight Baku fronts](../blender_src/baku/anne_bout.js) sit on the original IGN BD TOPO rings in [anne_bout.py](../blender_src/anne_bout.py). Game XZ is east and south of Lambert-93 (504100, 6694800). Widths are in metres. Heights are NGF, left to right as seen from the road. Ground uses `data/wide/grade.npy`. Pavement samples come from the finished land triangles. Roofs follow IGN LiDAR HD class 6 returns and the plane fits in `data/wide/roofs.json`.

| Plate | BD TOPO | Width | Ground | Pavement | Main roof or ridge |
|---|---:|---:|---:|---:|---:|
| 28 | 327485 | 7.991 | 42.556 → 42.493 | 42.671 → 42.609 | 53.22–53.62 |
| 32 | 327486 | 11.950 | 42.581 → 42.543 | 42.698 → 42.657 | 56.67–56.71 |
| 36 | 327488 | 11.102 | 42.431 → 42.594 | 42.547 → 42.704 | 53.49–53.59 |
| 23 | 327622 | 5.304 | 42.374 → 42.432 | 42.485 → 42.544 | 54.13 |
| 25 | 327620 | 9.335 | 42.432 → 42.515 | 42.544 → 42.623 | 53.67–53.68 |
| 27 | 327619 | 7.286 | 42.515 → 42.555 | 42.623 → 42.662 | 54.84–54.88 |
| 29 | 327621 | 14.428 | 42.555 → 42.502 | 42.662 → 42.611 | 55.62, lantern 57.16 |
| 31 | 327814 | 6.096 | 42.381 → 42.289 | 42.489 → 42.397 | 52.75–52.94 |

The west row meets [327482](../blender_src/anne_sud.py) along (−22.5, 89.095) to (−26.3, 85.195). Its roof break at 51.47 m is 53.6% along this reversed edge. The dossier assigns 26 to 327485. Its plate uses the BAN point for 28 by the frontage, leaving 26 on 327482. Across the road 327627 and 327622 are 11.090 m apart at their nearest points. The side street remains open.

## Photographs and interpretation

* Panoramax, motocultrice, 29 December 2016, CC BY-SA 4.0. [North approach](https://panoramax.openstreetmap.fr/#pic=4b4f5d57-698c-4f5a-8128-46260f3bce4a) and [view past Le Charles VIII](https://panoramax.openstreetmap.fr/#pic=76d70b2c-29f5-43d5-9c75-77d02a21f6ae) show the folded shutters, window boxes, arched heads, deep stone bands and projecting COIFFURE sign. The [turn](https://panoramax.openstreetmap.fr/#pic=979e2214-d953-4bc5-bd7f-d8b7f7b91f34) and [cross street](https://panoramax.openstreetmap.fr/#pic=43cf38bd-b2f8-4b61-ba90-f01c74feeed2) inform the return at 23.
* Panoramax, atchisson, 5 July 2026, CC BY-SA 4.0. The [rear view](https://panoramax.openstreetmap.fr/#pic=789fba5a-8d0e-44c4-8497-bea39a973992) shows the hipped roof, glazed belvedere, chimneys and shuttered elevations at 29. No photographs are embedded.
* The [town directory](https://langeais.fr/ma-vie-locale/artisans-et-commercants/) and [L’Oréal Professionnel](https://salon-fr.lorealprofessionnel.com/201553-le-salon-by-gwen) confirm Le Salon by Gwen at 31. The shop record is side 3 of `batiment.327814`. The current fascia, scissors motif and furnishings are interpretations, as are obscured bays, door colours and rear roof junctions.

## Rebuild and checks

Run [build_anne_bout.js](../blender_src/baku/build_anne_bout.js) with the façade module and both kits in isolated Baku staging. After validating all eight GLBs, copy the local JSON to [anne_bout.json](../blender_src/baku/anne_bout.json) and run `blender --background --factory-startup --threads 2 --python-exit-code 1 --python blender_src/anne_bout.py`. Pierre adds the letters, three outward window panes and four outward lamp faces. No probes or rain volumes are added.

The eight collision rings have zero intersection area with each other and the previous block. Ten thresholds rise 0.063–0.099 m above the finished pavement. The nearest wall is 0.798 m outside the carriageway. The Clio and RIVE both reached [way 39195357](https://www.openstreetmap.org/way/39195357) at 122.29 m, direction +1, with the replacement walls loaded in memory. The walk goes directly from the driver’s door to (−43.34, 118.95) and back. The largest measured step was 0.1082 m.
