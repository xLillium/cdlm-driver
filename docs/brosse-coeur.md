# Place Pierre de Brosse, Langeais

The [Blender generator](../blender_src/brosse_coeur.py) uses the IGN BD TOPO outlines, IGN LiDAR HD building returns and the plane fits in `data/wide/roofs.json`. Horizontal coordinates are east and south of Lambert-93 (504100, 6694800). Widths are metres along the front. Heights are NGF. The finished contact surface sets the thresholds. The masonry extends below both this surface and `data/wide/grade.npy`.

| Address / elevation | BD TOPO | Width | Grade left → right | Finished left → right | Roof crest |
|---|---:|---:|---:|---:|---:|
| 8 · Le Pont Levis, including veranda | 327718 | 10.386 | 42.605 → 42.487 | 42.703 → 42.468 | 51.64 |
| 6 · Garden behind the optician | 327504 | 7.533 | 40.817 → 41.418 | 40.607 → 41.431 | 54.35 |
| 3 bis · Les Agapes | 327782 | 4.002 | 42.410 → 42.156 | 42.386 → 42.193 | 50.83 |
| 3 bis · Service court | 327784 | 3.276 + 5.576 | 41.567 → 41.139 | 41.746 → 41.518 | 48.73 |
| 5 · Double gable | 327788 | 8.875 | 42.041 → 41.901 | 42.005 → 41.869 | 53.80 |

The shared wall of 327782 and 327784 runs from (67, −9.305) to (70, −13.905). The optician and number 6 share (41.9, −62.705) to (42.4, −58.405). The existing optician rounds these coordinates to centimetres. The roof retains the survey coordinates. The new collision ring shifts only the second point east by 0.6 mm to clear the rounded wall.

## References and limits

Panoramax, atchisson, 27 June 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [Le Pont Levis](https://panoramax.openstreetmap.fr/#pic=328aa74e-a0b5-4616-8898-2d0d3ad4d6ba), [rue Charles VIII](https://panoramax.openstreetmap.fr/#pic=aba7a2da-9fc1-4947-add8-bab188a1f9dc), [garden veranda](https://panoramax.openstreetmap.fr/#pic=12b88249-9107-417e-b7e7-c8b320429ebc) and [number 6](https://panoramax.openstreetmap.fr/#pic=863935fa-10ce-4fd6-be1f-cb1c1aa51352) show the dark awning, blind upper bay, glazed return, red casements and exposed timbers. The [square](https://panoramax.openstreetmap.fr/#pic=e2bcd10d-6828-41d4-818d-ab78c6247847) and [approach](https://panoramax.openstreetmap.fr/#pic=ad4d67cc-2b75-48e0-92aa-5338416940b6) show only part of the southern row.

The [municipal bulletin, June 2022, p. 15](https://langeais.fr/wp-content/uploads/2022/09/Langeaisien-N%C2%B0-131-JUIN-2022.pdf#page=15) shows the Les Agapes parasol, grey shopfront and iron guard. The [restaurant photograph](https://cdn.website.dish.co/media/9a/45/2813027/LES-AGAPES-IMG-2387.jpg) informs the deli case, lamp and wine shelves. The [business address](https://www.pappers.fr/entreprise/au-chato-130698657) is number 3. The survey associates the parcel with 3 bis. The OSM point (53.381, −16.627) and `shops.json` identify 327782, side 0. The sign lettering, interior layout, concealed court, dormer and joinery of number 5 are interpretations. No photographs are embedded.

## Rebuild and checks

Run [build_brosse_coeur.js](../blender_src/baku/build_brosse_coeur.js) in an isolated Baku workspace with [brosse_coeur.js](../blender_src/baku/brosse_coeur.js) and both shared kits. Copy the validated assembly JSON to `blender_src/baku/brosse_coeur.json`. Run `blender --background --factory-startup --threads 2 --python-exit-code 1 --python blender_src/brosse_coeur.py`. The two shop interiors use existing materials and no new probes.

The standalone route test used OSM way 542274871 at 15.5 m, direction +1, then (49.17, −15.55) and (52.14, −15.95) on foot. Both Clio and Rive completed the return. The Workbench inspection copy includes the optician and a sampled pavement. It hides transparent display panes to show the interiors.
