# Rue Anne-de-Bretagne beneath the château

Open the map and search for **Maison Renaissance** or **La Blanche Hermine**. These two stops face one another on the first stretch of [one-way street 39195357](https://www.openstreetmap.org/way/39195357). The street leads drivers away from the château. Looking back puts the hanging sign, the carved spouts and the tower in one view. The terrace is walkable. All building doors and cellar gates stay closed.

## Survey

The [building generator](../blender_src/anne.py) uses the complete rings from IGN BD TOPO. In the previous map all three were ordinary town meshes. The restaurant had a generic shopfront. The château itself remains the existing separate landmark. The new quarter starts at game coordinates (30, 41.6, 28) with a 218 m near range.

Positions below are **midpoints of the street-facing footprint edges**. Latitude and longitude are converted from Lambert-93. Local X runs along that edge from left to right as seen from the street. The angle is measured counterclockwise from east in Blender. Roof ranges refer to the measured ridge region, with chimney returns excluded. The digits identify the source geometry and do not imply millimetre survey accuracy.

| Address | BD TOPO | E, N in EPSG 2154 | Latitude, longitude | Width | Angle in radians | Grade NGF | Roof NGF |
| --- | ---: | --- | --- | ---: | ---: | --- | --- |
| 1 | 327775 | 504131.850, 6694769.155 | 47.32429371, 0.40629473 | 10.187 m | −2.117950 | 41.45–41.65 m | 52.90–53.68 m |
| 2 | 327501 | 504125.150, 6694773.405 | 47.32432997, 0.40620423 | 5.547 m | 0.977794 | 41.52–41.64 m | 50.68–50.79 m |
| 4 | 327499 | 504122.050, 6694768.655 | 47.32428632, 0.40616527 | 5.798 m | 1.006713 | 41.64–41.74 m | 51.53–51.62 m |

* Checked `data/gis/batiment.json` against `public/map/world.json.gz`, the BAN addresses in `data/gis/ban-langeais.json` and the roof edges in IGN BD ORTHO `data/gis/ortho4.jpg`. The two shop bays occupy different parcels with a common corner.
* Used IGN LiDAR HD tile 0504-6695 via `data/wide/cloud`, building returns (class 6), cross-sections through the bank, `data/wide/roofs.json` and `data/wide/grade.npy`. Grade is the underlying ground before raised pavement. The finished game surface determines sill and floor clearance. The ground falls along the shop and rises along the opposite wall.
* The retaining wall runs from (5.018, 8.885) to (23.370, 4.360) in the frame of number 2. Its top is near 47.4 m NGF. The yard is near 41.6 m NGF. The coarse terrain originally bridged the break in slope. [Caniveau](../scripts/caniveau.py) inserts a break behind the wall into one grass batch and lowers the matching coarse height samples for masonry weathering and sky visibility.
* [OpenStreetMap restaurant node 4173027104](https://www.openstreetmap.org/node/4173027104) in `data/gis/osm.json` places the business inside number 2 at 47.3243416, 0.4061682. The generic shop generator preserves the atlas order and skips reassignment of this sign.

## Photographic evidence and limits

* The [French Ministry of Culture notice PA00097798](https://pop.culture.gouv.fr/notice/merimee/PA00097798) identifies the sixteenth-century house at number 1. [Fab5669’s view of the façade](https://commons.wikimedia.org/wiki/File:Langeais_-_1_rue_Anne-de-Bretagne_%2802%29.jpg) shows the unequal stone crosses, fluted pilasters, paired projecting spouts, arched attic light and enamel plate.
* The [town listing](https://www.langeais.fr/loger-restaurer/la-blanche-hermine/) and [local tourism listing](https://www.cirkwi.com/fr/point-interet/4867329-la-blanche-hermine) identify the crêperie. The [operator’s gallery](https://www.creperie-restaurant-la-blanche-hermine.com/la-blanche-hermine-descriptif) supplies the [terrace](https://static.wixstatic.com/media/97aaf1_2725c83d9d7b49919f1f24f34e9a8c22~mv2.jpg), [shopfront](https://static.wixstatic.com/media/97aaf1_13b0bd215ca4414f90b846d554cf6a50~mv2_d_5312_2988_s_4_2.jpg) and [exterior](https://static.wixstatic.com/media/97aaf1_3d3056d74f464eeb93fa8d435308b624.jpg) references. The grey joinery, illuminated fascia, shutter pattern, dark chairs and flower boxes follow these photos.
* Checked the street alignment and castle setting against Panoramax photographs [cc09d164](https://panoramax.openstreetmap.fr/#pic=cc09d164-1601-4579-ae48-2f13a76d8baf), [1d65d77b](https://panoramax.openstreetmap.fr/#pic=1d65d77b-f64c-4f14-b11e-0dd2eaa51bab) and [61fdc2b8](https://panoramax.openstreetmap.fr/#pic=61fdc2b8-c55c-4a9a-a7ef-dcc28f5b4f70) by motocultrice, 29 December 2016, CC BY-SA 4.0, sequence `d3ea8308-7539-4422-90e3-a4ffd5658345`. The operator’s photographs take precedence for the seasonal restaurant fit-out.
* The ornament profiles, lettering, window divisions, back elevations, gate details, interior furnishings and light levels are visual estimates. The terrace uses two representative table settings clear of the sidewalk. No reference photograph is part of an asset.

## Local rebuild

1. Follow the [Baku setup](../blender_src/baku/README.md) and run `node scripts/build-baku.mjs anne`. Inspect the two four-angle sheets and the raw static lint report. The material groups include embedded mouldings, frame joints, overlapping flower petals, the seated pole and the chair fittings. Check contacts separately from each GLB’s topology. Copy the reviewed `anne.json` into `blender_src/baku/`.
2. From the wide build environment, run `python scripts/caniveau.py` once for the bank change if reusing the existing subgrade. A fresh wide survey includes this pass automatically.
3. Run `python scripts/build_quartier.py anne --publish` to update the two GLBs, packed Blender scene, collision registry and local map including skyfield and lamplight. This command writes to the local public directory.
4. Run `python scripts/window_probes.py` against that map. The last five cells of the existing reflection atlas cover eight new panes. Each lower window on the house has a separate view. Each pair of upper windows shares a view at its midpoint. The grids, shaders and material names stay compatible with Gambetta.
5. Run `node --test tests/anne.test.js` for footprint, road, walk, cover and grade checks. Inspect the gates from the north, both façades on foot and the restaurant lamps at dusk.
