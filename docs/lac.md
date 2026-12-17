# Allée du Lac

Open **M** and search for **Piscine municipale**. From the entrance, follow Allée du Lac east to the timber shelter. Leave the car with **F** to walk between the posts or take the path along the water. A dotted gold line on the map gives the final approach to each of the four new stops.

| Search or URL | What to look for |
| --- | --- |
| `?place=piscine` | Blue letters, ramp, steps, ticket windows, cycle stands and the lakeside retaining wall |
| `?place=preau` | Open timber frames, knee braces, purlins, metal shoes and the offset roof ridge |
| `?place=tennis` | Two fenced courts with a gate on the south-west apron, benches and curved net tapes |
| `?place=camping` | Reception building, noticeboard, open gate, flower boxes and small annex |
| `?place=lake` | Allée du Lac, the original stop on the through road |

The pool is an exterior model. Its doors and perimeter fence stay closed. Use Photo Mode for a view over the railings. The préau and the tennis gate are open. The picnic furniture and flowering plants depict one summer arrangement.

## Survey

Locations use the [project’s Lambert-93 frame](geography.md) and metres NGF. The inputs are [IGN BD TOPO](https://geoservices.ign.fr/bdtopo), [BD ORTHO](https://geoservices.ign.fr/bdortho), [LiDAR HD](https://geoservices.ign.fr/lidarhd) and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The models, textures and lettering are original geometry and materials. The street photographs are references only.

**Pool.** Building 328398 anchors the local frame at `(892.9, −526.405)`, rotated +30.85°. Roof returns place the main parapet around 44.66 m and the west service wing around 44.46 m. The [municipal sports directory](https://langeais.fr/culture-et-loisirs/faire-du-sport/equipements-sportifs/) gives two 25 m basins. Their widths of approximately 12.5 m, offsets, roller positions and the recess in the deck follow the overhead image. The model uses a common water level of 41.725 m. [The renovation record](https://langeais.fr/ma-vie-locale/travaux/piscine-municpale/) and [September 2023 photographs](https://langeais.fr/wp-content/uploads/2023/09/Langeaisien-N%C2%B0-136-septembre-2023-I.pdf#page=5) informed the entry, colours, mats, blocks and guard chairs. The lobby, signs at small sizes, basin depths, floor markings and loose equipment are interpretations.

**Lake.** Ground measurements drop from roughly 41.5 m on the deck to 39.1 m beside the wall. The land survey interpolates across water, in places higher than the lake plane. [The bed reconstruction](../scripts/etang.py) follows BD TOPO water polygon 538746 and the existing 38.732 m waterline. It adds breaklines in soil in two terrain sectors and protects the adjoining path. The submerged relief is a rendering estimate. The reeds and small upturned hull follow the opening visible from the opposite bank in the municipal photographs.

**Préau.** Building 329329 anchors the frame at `(992.95, −514)`, rotated −60.9°. The LiDAR roof planes meet 0.56 m off the footprint centre at about 47.05 m NGF. Their measured slopes are close to 1 in 3. Eaves cover about 27.75 × 18.82 m. The roof outline and pitches constrain the model. The six timber frames, joint plates, gutters and fasteners interpret the construction under the roof. Individual supports have collision shapes. A separate ceiling provides camera clearance and rain shelter.

**Camping and sport.** Buildings 329311 and 329312 share the préau frame. The [municipal campsite](https://langeais.fr/culture-et-loisirs/camping-et-aires/) and its [entrance photograph](https://langeais.fr/wp-content/uploads/2023/01/camping-accueil-2.jpg) inform the front wall, blue gate panel and the approach. Tree cover limits the survey of the annex and rear elevations. The two court enclosures follow OSM ways 222773659 and 222773779. Regulation playing lines and net heights are fitted to those enclosures. The map reuses the actual court and coping polygons.

## Updating the site

The editable sources are [lac.py](../blender_src/lac.py) and [parc_lac.py](../blender_src/parc_lac.py). The quarter-metre ground samples are kept beside them so a normal Blender export does not require the full geospatial stack. After changing the shoreline, rebuild the terrain first, then resample the Blender ground grid. For model-only changes start with the third command.

```powershell
python scripts/surfaces.py
python scripts/plateau_site.py lac
python scripts/build_quartier.py --district lac --publish
node --test tests/langeais-world.test.js
npm run check:map
```

Here `--publish` installs the generated map in the local game. The combined check for all three new areas is `python scripts/build_quartier.py lac parc_lac halles fourchine --publish`. Full survey regeneration still uses `--survey` with the cached inputs.

Both basins use one opaque surface material. On WebGPU, [piscine.js](../src/piscine.js) samples the existing wave, rain and lighting inputs and refracts the floor markings in pool coordinates. It adds no separate reflection camera. The WebGL2 fallback uses the exported blue surfaces.

## People at the lake

On WebGPU with traffic enabled, the sunny daytime scene has a game of singles on the court by the gate. The same two players can play at Clos Christophe when you visit the other court. Ball contacts and bounces make separate sounds. A rally stops when the rain sets in and can resume when the court dries out. A held photograph freezes the stroke.

Look around the campsite entrance, the pool ramp and the path by the water. When it starts raining, two of the walkers turn towards the timber shelter and wait there. These short visits are staged on the mapped paths. They do not model opening hours or real people.
