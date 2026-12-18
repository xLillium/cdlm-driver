# Rue Anne-de-Bretagne and Place Pierre de Brosse

The five parcels extend [the Anne block](anne-de-bretagne.md). The [generator](../blender_src/anne_flanks.py) uses the complete IGN BD TOPO rings, BAN addresses, IGN LiDAR HD building returns and the plane fits in `data/wide/roofs.json`. Coordinates are local to Lambert-93 (504100, 6694800), east and south in metres. Heights are NGF.

| Street number | BD TOPO | Width | Terrain at left → right | Finished grade at left → right | Main ridge |
|---|---:|---:|---:|---:|---:|
| Anne 6 | 327493 | 7.684 | 41.846 → 41.744 | 41.964 → 41.861 | 51.61–51.64 |
| Anne 8 | 327489 | 10.625 | 41.963 → 41.846 | 42.082 → 41.964 | 51.61–51.80 |
| Anne 8 bis | 327483 | 10.042 | 42.111 → 41.963 | 42.226 → 42.082 | 51.58–51.71 |
| Brosse 15 bis | 327776 | 11.183 | 41.354 → 41.457 | 41.464 → 41.566 | 53.81–53.88 |
| Brosse 15, courtyard | 327780 | 11.120 | 40.752 → 41.260 | 40.871 → 41.156 | 47.59–47.61 |

The terrain samples use `data/wide/grade.npy` on the frontage itself. The finished level comes from the game contact mesh. The courtyard dips between the endpoints. The masonry skirt follows this dip. The common boundaries with number 4 run through (20.5, 33.795), (15.9, 29.995) and (15.1, 31.195). The join with number 1 runs from (34.9, 26.795) to (40.5, 31.395). The return walls start at the neighbouring roof profile wherever the two buildings meet.

## Photographs and interpretation

Panoramax views by motocultrice, 29 December 2016, CC BY-SA 4.0, sequence `d3ea8308-7539-4422-90e3-a4ffd5658345`. No photographs are embedded.

* [Castle approach](https://panoramax.openstreetmap.fr/#pic=b71515c1-fc61-487e-b27f-e00e0c9c74e0) and [corner](https://panoramax.openstreetmap.fr/#pic=22d73262-e48a-437b-bdc2-4257d23b8546) show the three segmental heads, closed cream shutters, low iron guards, curved dormer crowns and the plain side elevation of 15 bis. The sheltered courtyard of 15 was out of view. Its openings, green joinery and plaster finish are estimates.
* [Number 6](https://panoramax.openstreetmap.fr/#pic=61fdc2b8-c55c-4a9a-a7ef-dcc28f5b4f70) and [the adjoining frontage](https://panoramax.openstreetmap.fr/#pic=1d65d77b-f64c-4f14-b11e-0dd2eaa51bab) record the unequal display bays and shutters during the NOX tenancy. The [municipal bulletin, page 11](https://langeais.fr/wp-content/uploads/2023/03/Langeaisien-N%C2%B0-134version-du-0903-copie.pdf#page=11) shows Marguerite’s vintage clothing rails and lights. The burgundy paint, daisies and lettering are interpreted. [OSM node 10246315705](https://www.openstreetmap.org/node/10246315705) is the corresponding shop.
* [Number 8](https://panoramax.openstreetmap.fr/#pic=862bae7b-5af5-4469-996e-b5bb254b4994), [striped awnings](https://panoramax.openstreetmap.fr/#pic=c5f36641-79c6-47ab-a46b-065cb91d2317) and [lower panels](https://panoramax.openstreetmap.fr/#pic=9067ef5d-755c-405a-9a21-7434380fd34e) inform the two doorways, grocer’s sign, pale casements, flower boxes and ventilated stall risers. The grocer’s sign reflects the photograph date. Interior stock and hidden elevations are illustrative.

## Bake

Run [build_anne_flanks.js](../blender_src/baku/build_anne_flanks.js) with Baku in an isolated staging directory alongside [anne_flanks.js](../blender_src/baku/anne_flanks.js), `langeais_kit.js` and `mesh_kit.js`. Inspect the six local exports, including the side elevation of 15 bis, then copy the validated JSON to `blender_src/baku/anne_flanks.json`. The standalone Blender pass is `blender --background --factory-startup --threads 2 --python-exit-code 1 --python blender_src/anne_flanks.py`. The near mesh uses Glass and Vitrine with recessed displays and no probe allocation. The silhouette uses one opaque draw.
