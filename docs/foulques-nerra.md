# Rue Foulques Nerra, Langeais

The [Blender generator](../blender_src/foulques_nerra.py) places [twelve Baku elevations](../blender_src/baku/foulques_nerra.js) on eight IGN BD TOPO outlines. Positions are local east, NGF elevation and south in metres. The origin is (−36.76, 43.53, −22.24), with a 230 m near range. BAN supplies the address associations. The table follows the frontages from left to right as seen from outside.

| Address | BD TOPO | Front, m | Grade at ends, m NGF | Roof ridge or deck, m NGF |
|---|---:|---:|---:|---:|
| 2 bis, house and lower wing | 327649 | 18.216 | 41.775 → 41.792 | 52.53 / 50.28 |
| 4, gable and garden return | 327648 | 8.273 + 8.846 | 42.626 → 42.367 → 42.218 | 53.23 |
| 6 | 327647 | 9.263 | 42.917 → 42.626 | 53.01 |
| 10, including angled bay | 327644 | 6.845 + 2.759 | 43.361 → 43.323 → 43.240 | 52.69 |
| 11 bis, terrace above the cellars | 21602534 | 12.714 | 43.548 → 45.142 | 53.71 |
| 11 bis, annex | 327732 | 4.624 + 5.376 | 43.726 → 43.779 → 43.816 | 49.61 |
| 1, east gable | 327729 | 5.033 | 43.844 → 43.857 | 51.39 |
| 1, west gable | 327728 | 5.000 | 43.857 → 43.815 | 51.59 |

Heights use the IGN LiDAR HD returns, `data/wide/roofs.json` and `rooffinish.json`. The annex lean-to is an estimate. The flat return at 53.71 m and raised lip at 54.74 m informed the terrace over the caves. At 2 bis the shared edge with [1 rue Charles VIII](saint-jean-nord.md) runs from (−11.4, −85.705) to (−13.6, −90.005). The ridge meets the existing gable 64% along that edge. [Le Pont Levis](brosse-coeur.md) stands across the approach.

## Photograph provenance

* Panoramax, atchisson, 27 June 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The [bend](https://panoramax.openstreetmap.fr/#pic=863935fa-10ce-4fd6-be1f-cb1c1aa51352) shows the white shutters, smaller barred bays, lantern and stone return. The [bridge](https://panoramax.openstreetmap.fr/#pic=c24b811d-df13-4545-88b1-cfb703f37156) and [reverse view](https://panoramax.openstreetmap.fr/#pic=55402209-b334-4437-b76a-588799253948) give context for the rear roofs.
* Romainbehar, Wikimedia Commons, 2021, CC0. [Cellar doors](https://commons.wikimedia.org/wiki/File:Langeais_-_Rue_Foulques_Nerra_-_Ch%C3%A2teau_-_Portes.jpeg), [street plaque](https://commons.wikimedia.org/wiki/File:Langeais_-_Rue_Foulques_Nerra_-_Plaque.jpeg) and [rampart approach](https://commons.wikimedia.org/wiki/File:Langeais_-_Rue_Foulques_Nerra_-_Vue_sur_le_ch%C3%A2teau.jpeg) inform the slatted grilles, blocked arches, parapet and lettering.
* The [Maisons du Château exterior](https://q-xx.bstatic.com/xdata/images/hotel/max1024x768/593951015.jpg?k=47270ebefeced13a27f25c79ac0415210c694c835947ee16611695fd75a833bc) shows a pale gable, recessed shutters and blue-grey iron gate. Its allocation across the two narrow parcels is interpretive. The exact cellar positions, concealed faces, joinery at 2 bis, 6 and 10 and planting are reconstructions. No photo is embedded.

## Local checks

Run [the isolated builder](../blender_src/baku/build_foulques_nerra.js) beside its elevation module and the two shared kits. Copy the checked assembly JSON into `blender_src/baku/`, then run Blender with `--background --factory-startup --threads 2 --python-exit-code 1 --python blender_src/foulques_nerra.py`.

The seven pedestrian thresholds rise 0.014–0.177 m above the finished pavement and at most 0.203 m above bilinear `grade.npy`. All entrances stay closed. No reflection probe, rain volume or shop suppression is needed. The standalone Clio and Rive test uses OSM way 348403001 at 46.6 m, direction +1, then (−6.73, −33.16) and (−5.00, −36.52) on foot. Looking northeast from (−17.48, −19.36) frames the gable and castle tower.
