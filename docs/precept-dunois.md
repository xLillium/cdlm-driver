# Rue Jeanne d’Arc, rue Dunois and rue Descartes

The [Blender assembly](../blender_src/precept_dunois.py) uses seven IGN BD TOPO footprints, BAN addresses and IGN LiDAR HD roof fits from `data/wide/roofs.json` and `rooffinish.json`. Origin (−30.25, 45.24, −162.27) in game metres, near range 218 m. Each [Baku elevation](../blender_src/baku/precept_dunois.js) reads from left to right as seen from the street. End heights use bilinear samples of `data/wide/grade.npy`.

| Address or elevation | BD TOPO | Front, m | Left → right grade, m NGF |
| --- | ---: | ---: | ---: |
| 4 rue Jeanne d’Arc | 327565 | 9.297 | 43.810 → 43.932 |
| 8 rue Jeanne d’Arc | 327564 | 2.530 | 43.783 → 43.810 |
| 3 rue Jeanne d’Arc | 327656 | 11.734 | 43.766 → 43.518 |
| 12 rue Dunois, terrace | 327558 | 9.272 | 45.116 → 44.933 |
| Dunois, east return at No. 14 | 327558 | 6.053 | 44.933 → 45.643 |
| 8 rue Dunois | 327556 | 5.295 | 45.624 → 45.251 |
| 6 rue Dunois | 327557 | 8.571 | 44.692 → 45.933 |
| 48 rue Descartes | 327559 | 6.462 | 50.294 → 50.499 |

## Le Precept

The game registry in `data/wide/shops.json` assigns Le Precept to 327565, side 0. [The restaurant](https://www.precept-restaurant.fr/) gives **14 rue Dunois**. Its local OSM point (−23.96, −165.776) falls inside 327558. The model keeps one destination at 327565 and also places restaurant details on the Dunois return. The menu, lettering and dining room at 4 rue Jeanne d’Arc are an adaptation. The street photographs show two red glazed doors there and do not establish a restaurant sign.

The [restaurant mark](https://www.precept-restaurant.fr/wp-content/uploads/2025/06/LOGO-PRECEPT.webp) informed the lettering and sprig. The [December 2025 municipal bulletin, p. 9](https://langeais.fr/wp-content/uploads/2025/12/Langeaisien-N%C2%B0-145-decembre-2025.pdf#page=9) and [Info Tours](https://info-tours.fr/miam/2025/12/29/miam-assiettes-punchys-et-notes-corses-dans-un-restaurant-feutre-a-langeais/) informed the timber tables, pendants, artwork and upholstery. Room layout, colours and hidden returns are interpretations.

## Street photographs

Panoramax, **atchisson**, 27 June 2026, [sequence bcbd9ac1](https://api.panoramax.xyz/api/collections/bcbd9ac1-a955-4f14-8f5e-e19ac8ffd281), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Photographs served as references only.

* [Jeanne d’Arc](https://panoramax.openstreetmap.fr/#pic=90073ebd-3596-406b-9717-32e4939ca943) and [the low link](https://panoramax.openstreetmap.fr/#pic=2e520601-7e62-4620-ba8d-3ae35764b17e) show pale louvred shutters, the cornice dentils, paired red doors and rainwater pipes.
* [Terrace](https://panoramax.openstreetmap.fr/#pic=816d7fcf-fc14-4869-8e57-ea7d688e254a), [return](https://panoramax.openstreetmap.fr/#pic=4832effe-3885-4fd3-ac08-5e88d3dff61d) and [junction](https://panoramax.openstreetmap.fr/#pic=66f64ef0-ba9b-47b0-a033-8b02c8de7330) show stepped slate roofs, putlog holes in the tuffeau, a wall lantern, the edge of a fascia and white shutters uphill.
* [Courtyard approach](https://panoramax.openstreetmap.fr/#pic=372d87de-ae76-4544-a6f4-e7aae51120b9) and [square](https://panoramax.openstreetmap.fr/#pic=4b4de8a6-b416-4548-aef3-e9923d071033) give limited views beyond the outer walls. Openings at 3 rue Jeanne d’Arc and 48 rue Descartes are inferred.

## Rebuild and access

Run [the isolated Baku entry](../blender_src/baku/build_precept_dunois.js) with its local module and the shared kit, verify the eight elevations with `exportPack`, then copy the resulting JSON beside the entry. Run Blender in background mode with `--factory-startup --threads 2 --python-exit-code 1 --python blender_src/precept_dunois.py`.

The carriage gate uses a sloped stone tread to meet the game contact surface. The sill at 6 rue Dunois follows the cross slope. The block adds one floor, no rain volumes and no reflection probes. The tested Jeanne d’Arc stop uses way 1151011753, distance 22.47 m and direction −1, with the pedestrian pin at (−34.68, −152.17).
