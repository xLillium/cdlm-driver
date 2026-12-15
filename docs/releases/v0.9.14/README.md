# From the eaves to the kerb

[Drive Rue de Saint-Laurent](https://cdlm-driver.vercel.app/?place=hills&drive&quality=native) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.14/compare.html)

[![The RIVE on Rue de Saint-Laurent beside the interlocking limestone blocks at the corner of the ochre house.](https://cdlm-driver.vercel.app/releases/v0.9.14/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.14/compare.html)

Follow the pale corner stones up the ochre house on Rue de Saint-Laurent, then look along the faubourg rooftops on [Allée du Champ de la Motte](https://cdlm-driver.vercel.app/?place=motte&drive&quality=native) and beneath the shutters on [Route de Nantes](https://cdlm-driver.vercel.app/?place=loire&drive&quality=native). Cross [Place du 14 Juillet](https://cdlm-driver.vercel.app/?place=mairie&drive&quality=native) and the [station parvis](https://cdlm-driver.vercel.app/?place=gare&drive&quality=native) to see the paving open into broad grids, then pull into [Place Léon Boyer](https://cdlm-driver.vercel.app/?place=cinema&drive&quality=native) and look for wheel tracks in the gravel.

### What changed along the street

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Corners were flat and pipes sometimes poked through the roof. | Fit bevelled *tuffeau* quoins in alternating lengths to surveyed corners, correct the gable faces and run half-round zinc gutters into swan-neck downpipes. A procedural trim texture and fine sand relief give the lime *crépi* a grain. | On Rue de Saint-Laurent the stones interlock down to the plinth. The pipe above the right eave is gone and the cream wall piers have stepped caps. **7.87 ms** (~127 fps). |
| The terracotta gable and boundary walls ended in thin edges. | Shape the ridge and hip caps (*faîtage*), dark gable boards (*rives*) and overhanging limestone pier caps with finials. | On Allée du Champ de la Motte the gutter turns down the corner, the stray recessed pipe is gone and the next house shows alternating corner stones. **8.51 ms** (~118 fps). |
| The three-storey frontage lost its floor lines around the corner. | Wrap limestone stringcourses (*bandeaux*) beneath the sills and around the stair wing. Add parapet coping and a zinc corner downpipe. | On Route de Nantes the bands continue under the shutters. Look past the capped yellow-stone piers for sharper ridges and quoins on the distant houses. **8.02 ms** (~125 fps). |
| Narrow pavements and broad squares shared the same surface pattern. | Align limestone *dallage* joints with the kerb on narrow paths and lay slab grids across the station and town hall squares. Add five tactile crossing strips and two maintenance aprons. | The joints follow the pavement bends and spread out across the parvis. The square and car park views ran at **9.0–9.8 ms** (~102–111 fps). |
| Parking bays looked freshly painted and the gravel showed no traffic. | Compact longitudinal wheel tracks into *grave calcaire*, scuff the *zone bleue* lines and place 207 oil and tyre marks in surveyed bays. Instance 10,141 pebbles and leaves along kerbs and verges with wet-weather and night shading. | At Place Léon Boyer the wheel paths pick out the direction cars take through the gravel. The whole paving and parking pass added **at most 0.26 ms**. |

### How it ran

Native **1920 × 1080** · WebGPU · RTX 2080 Ti. The residential pass added **0.03–0.42 ms** across the three matched streets. The paving measurements cover a separate set of plaza and parvis views on the preceding merge. The fps figures are estimates from frame times. All **188 of 188** tests pass.

### Where the illusion thins

* On Allée du Champ de la Motte the masonry row on the left changes most. The slate-roofed houses on the right change less, and the nearest gate and piers belong to a separate landmark model.
* On Rue de Saint-Laurent the top stone at the near left corner stops about one block short of the eaves.
* The gravel directly under the rear bumper at Place Léon Boyer still looks soft. So do the raised studs on the curved *bandes podotactiles* on the right of the station parvis.

[Source changes · v0.9.13...v0.9.14](https://github.com/xLillium/cdlm-driver/compare/v0.9.13...v0.9.14) · 5 source files changed, 1,755 insertions(+), 53 deletions(-)
