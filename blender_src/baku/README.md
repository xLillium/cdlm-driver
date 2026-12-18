# Modelling Langeais with Baku

These are optional [Baku](https://github.com/anomalyco/baku) authoring scripts.
The game, standard Blender bake and Vite build use the checked-in assets.
The scripts run in Baku's Blender session. Only the build wrapper runs in Node.

## Rebuild locally

Tested with the Windows x64 build of Baku 0.7.4. Put the real `ba` executable
on PATH or point `BAKU_BIN` at it. Run from the repository root.

```sh
node scripts/build-baku.mjs market
node scripts/build-baku.mjs bike
node scripts/build-baku.mjs escale
node scripts/build-baku.mjs fourchine
node scripts/build-baku.mjs anne
node scripts/build-baku.mjs anne_flanks
node scripts/build-baku.mjs saint_jean
node scripts/build-baku.mjs boyer_ouest
node scripts/build-baku.mjs brosse_coeur
node scripts/build-baku.mjs anne_sud
node scripts/build-baku.mjs saint_jean_nord
node scripts/build-baku.mjs anne_bout
node scripts/build-baku.mjs precept_dunois
node scripts/build-baku.mjs foulques_nerra
```

Omit the last argument to build all fourteen. The wrapper prints a fresh directory
under `qa/tmp`, opens an isolated session with a short local socket path and
shuts it down afterwards. It leaves tracked assets untouched.

* **Market.** `drape.js` bakes the pinned linen for 43 frames. `build_scale.js`
  makes the editable multi-material scale and checks dial and fruit contacts.
  `build.js` packs the 21 local shapes into one opaque vertex-colour catalogue.
  Inspect `marche.blend` and `balance_marche.blend`. The cloth's red channel
  is a dye mask. The game positions the meshes at the existing stands or
  relative to a palm, ignoring their inspection layout. The dial glass is
  omitted from the opaque model.
* **Bicycle.** The bike task needs the local `v0.9.44` Git tag. It uses
  that version of `landmark_piscine.blend` to fit the accessories against
  the original rack and wheels. The rear hub is 75.2 mm higher than the
  front hub. Inspect `bike_local.blend`. The fitting scene still contains
  the original saddle block. The final pool bake replaces that block.

* **Riverside and camping.** `build_escale.js` validates nine closed meshes.
  `escale.blend` lays them out in metres for inspection. The game places
  them by their local origins, sets both hulls on the sloping river plane
  and fits the campsite to the ground. `src/escale-layout.js` supplies
  seat and deck locations to both the artist's script and the game. The
  Blender preview uses vertex colours. In WebGPU the reserved UVs on wood
  faces also sample the town's oak tile.
* **La Fourchine.** `build_fourchine_props.js` builds three fittings. Check
  the pump, guard hoop and wire trolley in `fourchine_props.blend` before
  adopting the JSON. The regular Python bake groups the parts into its
  existing materials and keeps the distant landmark inexpensive.

* **Rue Anne-de-Bretagne.** `build_anne.js` makes four local inspection
  assemblies for the listed house, crêperie and its terrace. Inspect
  `maison.png`, `hermine.png`, `lint.json` and `build_anne.js.json` in the
  fresh staging directory. These were checked with Baku dev-60 (71cf2aa).
  The full buildings, glass, lettering and ground are assembled in Blender.
* **Shopping streets.** [Anne and Brosse](../../docs/anne-flanks.md),
  [Saint-Jean](../../docs/saint-jean.md), [Boyer](../../docs/boyer-ouest.md),
  [Place Pierre de Brosse](../../docs/brosse-coeur.md),
  [lower rue Anne-de-Bretagne](../../docs/anne-sud.md),
  [northern Place Saint-Jean](../../docs/saint-jean-nord.md),
  [southern rue Anne-de-Bretagne](../../docs/anne-bout.md),
  [Jeanne d’Arc and Dunois](../../docs/precept-dunois.md) and
  [rue Foulques Nerra](../../docs/foulques-nerra.md)
  share `langeais_kit.js`. Each builder checks every elevation for degenerate
  triangles and non-manifold edges. Inspect the staged blend and the metrics
  in `build_<site>.js.json`. The placement offsets in the inspection scene
  leave the exported local coordinates unchanged.

## Rebuild the characters

The character recipes run separately from the fourteen scenery tasks. Run
them from the repository root in PowerShell with Blender 5.3.1, Baku dev-60
and the project's Node dependencies installed. Both accept `-Blender` and
`-Baku` executable paths. These commands **replace** the corresponding
editable files in `blender_out/`, GLBs in `public/assets/` and manifests in
`qa/vehicle/`. Run them after any rebuild of the original people library.

```powershell
./blender_src/baku/characters/driver/build.ps1 -SkipStudio
./blender_src/baku/characters/residents/rebuild.ps1 -NoStudio
```

* The [driver workshop](characters/driver/README.md) sculpts the seated
  driver and the 19-bone walker. It checks the RIVE and Clio steering
  sweeps, console reaches, rig and gait in `driver/verify.mjs`.
* The [resident workshop](characters/residents/rebuild.ps1) prepares six
  figures, replays the sculpt strokes and bakes the portrait and StreetLOD
  meshes on each shared skeleton. It reopens the blends and checks the
  wardrobe channels, eye geometry and seated fingertips in `residents/audit.mjs`.

Omit the switches for studio renders. Scratch files and contact sheets
stay under `qa/tmp/baku-chars/`.

## Adopt reviewed outputs

1. For the market, copy `marche.blend` to `blender_out/marche.blend` and
   `etal.glb` to `public/assets/market.glb`. Keep the object names and
   metre-scale origins stable. Vite applies meshopt and versioned URLs.
2. For the bicycle, copy `bike_local.json` here. With the local wide survey
   available, run `python scripts/build_quartier.py lac`. After changing any
   landmark GLB, refresh the local lighting volumes with
   `python scripts/skyfield.py` followed by `python scripts/lamplight.py`.
3. For the river and campsite, copy `escale.blend` into `blender_out/` and
   `escale.glb` into `public/assets/`. Check the **Guinguette Langeais-Loire**
   and **Cale du port de Langeais** pins on WebGPU. Walk from the driver's
   door down to the tables or slipway. Check both pitches behind the
   Camping municipal reception, between the service aisles.
4. For the forecourt, copy `fourchine_props.json` here. Rebuild with
   `python scripts/build_quartier.py fourchine` and refresh both lighting
   volumes as above. Inspect the nearest pumps at night and the trolleys
   through the side of each shelter.
5. For Anne-de-Bretagne, copy the reviewed `anne.json` here. Follow the
   [survey and bake notes](../../docs/anne-de-bretagne.md) to dress the
   castle bank and regenerate the window reflections.
6. For the three neighbouring blocks, copy the reviewed `anne_flanks.json`,
   `saint_jean.json` and `boyer_ouest.json` here. Run
   `python scripts/build_quartier.py anne_flanks saint_jean boyer_ouest --refresh --publish`.
   This rebuilds enclosures around the terrace steps and refreshes sky and
   lamp lighting during publication. These sites use no new reflection probes.
7. For the next twenty buildings, copy the reviewed `brosse_coeur.json`,
   `anne_sud.json` and `saint_jean_nord.json` here. Run
   `python scripts/build_quartier.py brosse_coeur anne_sud saint_jean_nord --refresh --publish`.
   Publication bakes both lighting volumes once. Keep the existing 72 reflection
   probes. Check Les Agapes, AXA and Eve conduite by day and at night, then
   walk to each entrance from both cars.
8. For the next 23 buildings, copy the reviewed `anne_bout.json`,
   `precept_dunois.json` and `foulques_nerra.json` here. With the project
   virtual environment active, run
   `python scripts/build_quartier.py anne_bout precept_dunois foulques_nerra --refresh --publish`.
   Inspect both sides of rue Anne-de-Bretagne, the Dunois corner and the
   cellars below the château. Check the three walks from Le Salon by Gwen,
   Le Precept and Rue Foulques Nerra back to both cars. These blocks use
   the existing reflection atlas.
9. Run `npm test`, `npm run verify:fast`, `npm run check:map`, `npm run build`
   and `node qa/delivery.mjs dist/assets`. Inspect the WebGPU market and the
   pool entrance on foot, including the fingers around the bag and book,
   the cup as a guest takes a sip, and both sides of the bicycle.

The Sunday merchandise, enamel scale, binding and bicycle fittings are
illustrative. They do not change the survey, navigation or collision map.

## References and limits

The [town magazine, September 2025](https://langeais.fr/wp-content/uploads/2025/09/Langeaisien-N%C2%B0-144-septembre-2025.pdf)
shows Loire boats on the cover and the guinguette on page 9. The
[tourism office photograph](https://www.tourainevaldeloire.com/offres/guinguette-langeais-loire-langeais-fr-6585191/)
informed the timber framing and seating. The [heritage inventory](https://pop.culture.gouv.fr/notice/merimee/IA37005094)
and [canoe route sheet](https://www.azay-chinon-valdeloire.com/wp-content/uploads/2023/01/fiche-riviere-langeais-la-chapelle-sur-loire-le-chanvre.pdf)
describe the landing. The [municipal guide, page 23](https://langeais.fr/wp-content/uploads/2025/08/00-LgsPrat20252026web.pdf#page=23)
describes the shaded campsite and tent accommodation.

The survey and orthophotos locate the public paths and principal sites.
The moored boats, signs, café furniture, caravan, camping equipment and
shop fittings are interpretations. The placement of these movable items is
illustrative. No reference photographs are shipped as textures.
