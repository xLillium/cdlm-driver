# RIVE 37 driver workshop

Run `./build.ps1` from PowerShell with Blender 5.3.1 on PATH, Baku dev-60 installed locally and the project's Node dependencies available. The process owns the session `cdlm-baku-driver` in the matching private temp directory. The optional `-SkipStudio` flag omits the four GPU renders. Use `-Blender` and `-Baku` to override the executable locations.

The recipes replace only the two driver assets. The older shared people builder still produces the original driver if invoked for the walker. Run this recipe last if regenerating the entire vehicle library.

## Editing the models

* `atelier.py` contains the millimetre cutting patterns. X points rearward, Y right and Z up. Closed cross sections define the shell, gasket, padding, boots and hardware. Raised panels have separate returns. Each piece remains editable in its own Blender collection.
* `patterns.py` stages both neutral meshes and their brush guides. `sculpt.js` replays the crease, ridge and clay brushes in Baku from those neutral files. The generated JSON records the affected vertices and peak displacement for every sculpted section.
* `finish.py` reuses the project rig, weights, exporter and eight-band chart. It binds the walker, solves the seated preview with the RIVE steering column, and bakes 128 Fibonacci directions per sphere with a 92 mm distance cutoff. Each normal receives about 64 hemisphere samples. Blender's local coordinates map to glTF as (Y, Z, X).
* The cockpit batch copies RGB but drops custom attributes. Full cavity values are in `_DYE.z`. The two leather and two Nomex identifiers retain their exact RGB so the existing shader selects their proper finish. Trim and the hard surfaces carry cavity modulation in vertex color. All walker colors include AO.
* `studio.js` reopens the editable blends for Baku Cycles GPU contact sheets and close-ups. Scratch blends, diagnostics and images live in `qa/tmp/baku-chars/driver/`.

## Verification

Run `node --test blender_src/baku/characters/driver/verify.mjs` from the repository root. This consumes shipped GLBs without loading resident skins. It checks topology after welding split normals, bone rest positions, inverse binds, normalized weights and charts, physical joint coverage, steering sweeps, Chipie console reaches and gait limits. The physical checks cast rays inside each articulated part at the actual joint centres, then compare their transformed positions.

`seams.py` checks object contact in the assembled Blender poses. Its JSON lists pieces that neither intersect another surface nor sit within 0.1 mm of one. This is a proximity diagnostic. It does not evaluate moving cloth collisions.

The integration suites are `node --test qa/vehicle/walker.test.js` and `node --test tests/clio-cockpit.test.js`.
