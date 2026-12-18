# Place Saint-Jean and Rue Charles VIII, northern block

[The Blender bake](../blender_src/saint_jean_nord.py) uses seven IGN BD TOPO footprints, BAN addresses and the local IGN LiDAR HD roof fits in `data/wide/roofs.json` and `rooffinish.json`. Origin (16.79, 41.72, −138.92) in game metres, near range 218 m. Each [Baku elevation](../blender_src/baku/saint_jean_nord.js) runs left to right from the street. Heights sample `data/wide/grade.npy` bilinearly.

| Address | BD TOPO | Front, m | Left → right grade, m NGF |
| --- | ---: | ---: | ---: |
| 7 place Saint-Jean | 327693 | 11.455 | 43.128 → 42.789 |
| 5 bis place Saint-Jean | 327694 | 9.127 | 43.188 → 43.128 |
| 5 place Saint-Jean | 327695 | 9.650 + 1.789 | 43.146 → 43.188 |
| 1 place Saint-Jean, long side on impasse Gohuau | 327734 | 14.420 | 43.623 → 44.626 |
| 11 bis rue Charles VIII, [Eve conduite](https://www.openstreetmap.org/node/11134143585) | 327657 | 7.879 | 43.056 → 43.312 |
| 1 rue Charles VIII | 327650 | 14.234 | 42.343 → 42.389 |
| 4 rue Charles VIII | 327640 | 12.200 | 42.682 → 42.441 |

The two 10.9 m BD TOPO houses stand on sloping lots. The main ridges are at 55.35 and 56.27 m NGF. No. 5 steps down to the lower roof on the right. Impasse du Moulin Rouge separates No. 7 from the café by 2.753 m. Rue Charles VIII shares three party lines with [the first block](saint-jean.md), including the short return behind L’ami James.

## Street photographs

Panoramax, **atchisson**, 27 June 2026, [sequence bcbd9ac1](https://api.panoramax.xyz/api/collections/bcbd9ac1-a955-4f14-8f5e-e19ac8ffd281), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

* [Castle-side gable](https://panoramax.openstreetmap.fr/#pic=8450a1cb-8d28-4598-bd9e-b789dc06f2a8), [arched gate and attic lights](https://panoramax.openstreetmap.fr/#pic=4f46afda-cfef-4b8e-9238-da4cf2777dce) and [No. 4 facing the bakery](https://panoramax.openstreetmap.fr/#pic=8a5b2a36-8ea7-4769-8fe6-13f70cd46985) establish the paired shutters, voussoirs, dormers and low white guards.
* [Driving school](https://panoramax.openstreetmap.fr/#pic=3b50e878-fbab-4a84-be07-e774590765d7), [street corner](https://panoramax.openstreetmap.fr/#pic=66f64ef0-ba9b-47b0-a033-8b02c8de7330) and [return](https://panoramax.openstreetmap.fr/#pic=816d7fcf-fc14-4869-8e57-ea7d688e254a) show the grey casework, two chequered flags, recessed door, four lights and secondary sign. The shop registry assigns `Eve conduite` to `batiment.327657`, side 3.
* [The square](https://panoramax.openstreetmap.fr/#pic=4b4de8a6-b416-4548-aef3-e9923d071033) and [approach](https://panoramax.openstreetmap.fr/#pic=9c6d39aa-a7c9-47bf-8d1d-1fe1e8742fcd) show the low rendered row, barred windows, raised entrance and taller slate roof beyond. The distant elevations, especially No. 1, hidden returns, interior and letterforms are interpretations.

## Rebuild

Stage [the builder](../blender_src/baku/build_saint_jean_nord.js), its elevation module, `langeais_kit.js` and `mesh_kit.js` in a private Baku root. The eight closed assemblies include the low bay of No. 5 separately. Copy the checked JSON to `blender_src/baku/`. The standalone Blender script builds both detail levels and adds the roofs, returns, shop glazing, lettering, lights, three walkable treads and collision rings. The doors stay closed. No reflection probe, rain volume or source photograph is embedded.
