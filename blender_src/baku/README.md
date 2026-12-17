# Les Halles and the pool forecourt

These are optional [Baku](https://github.com/anomalyco/baku) authoring scripts.
The game, standard Blender bake and Vite build use the checked-in assets.
The scripts run in Baku's Blender session. Only the build wrapper runs in Node.

## Rebuild locally

Tested with the Windows x64 build of Baku 0.7.4. Put the real `ba` executable
on PATH or point `BAKU_BIN` at it. Run from the repository root.

```sh
node scripts/build-baku.mjs market
node scripts/build-baku.mjs bike
```

Omit the last argument to do both. The wrapper prints a fresh directory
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

## Adopt reviewed outputs

1. For the market, copy `marche.blend` to `blender_out/marche.blend` and
   `etal.glb` to `public/assets/market.glb`. Keep the object names and
   metre-scale origins stable. Vite applies meshopt and versioned URLs.
2. For the bicycle, copy `bike_local.json` here. With the local wide survey
   available, run `python scripts/build_quartier.py lac`. After changing any
   landmark GLB, refresh the local lighting volumes with
   `python scripts/skyfield.py` followed by `python scripts/lamplight.py`.
3. Run `npm test`, `npm run verify:fast`, `npm run check:map`, `npm run build`
   and `node qa/delivery.mjs dist/assets`. Inspect the WebGPU market and the
   pool entrance on foot, including the fingers around the bag and book,
   the cup as a guest takes a sip, and both sides of the bicycle.

The Sunday merchandise, enamel scale, binding and bicycle fittings are
illustrative. They do not change the survey, navigation or collision map.
