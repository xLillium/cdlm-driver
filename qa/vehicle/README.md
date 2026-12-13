# Vehicle and character checks

See [build instructions, runtime APIs and train references](../../docs/vehicles.md). This folder contains the checks, original generated mesh reports, and repeatable browser views. Everything runs from the project directory. The screenshots use a neutral inspection scene outside the game.

## Reproduce the checks

```powershell
node --test qa/vehicle/rig.test.js qa/vehicle/walker.test.js qa/vehicle/train.test.js
node qa/vehicle/render.mjs --webgpu --explore --contact rive_front rive_rear rive_cockpit rive_hood rive_wheels rive_hands rive_wet rive_wipe rive_cabin rive_parked park_rear park_street walk_rear walk_run2 walk_locals walk_localsfar walk_cafe2 walk_seat0 walk_face0 walk_face1 walk_face3 train_front train_station train_air train_dark train_tail
node qa/vehicle/render.mjs --fallback --explore --contact rive_cockpit rive_front park_rear walk_locals walk_cafe2 train_front train_station train_tail
```

[The renderer](render.mjs) uses Playwright Chromium with requests fulfilled from local files. It requires the project's Three.js and Playwright packages and the Chromium browser binary. It starts no server. `--webgpu` uses Three's automatic backend choice. The actual choice is recorded in the output filename and JSON. `--fallback` explicitly exercises WebGL2 through WebGPURenderer. `--explore` checks that exactly seven vehicle asset files load before the people and train are requested. Omit `--explore` for the optional [hatch](webgpu_hatch_front.png) and [supercar](webgpu_super_rear.png) views. Each invocation with named shots replaces that backend's views report. Run the full commands above last to restore both complete reports.

`--contact` expects the project's compressed world, terrain and visible surface files in `public/map`. It places the actual driver at 0.39 m intervals on the current intro route. It varies lateral and longitudinal load and steering, steps the springs at 120 Hz, poses the car and measures the residual after visual hub correction. This is a geometric sweep. It does not drive the route with steering input and cannot establish playability or collision coverage by itself.

## Results

All **33 Node tests** passed, covering [the RIVE and other cars](rig.test.js), [walking and seating](walker.test.js), and [train articulation](train.test.js). The renderer recorded **26 WebGPU views** and **8 forced WebGL2 views**, both with empty error lists. See [WebGPU view counts](webgpu_views.json) and [WebGL2 view counts](fallback_views.json). Counts include the inspection stage and applicable shadow draws. The wheel and hand inspection sheets include multiple viewports. These numbers do not estimate frame rate in Langeais.

| Check | Result |
| --- | --- |
| Source integrity | Original and project GLB SHA-256 match. All 233,144 original RIVE triangles survive runtime separation. |
| Mapped surface sweep | 1,579.53 m, 4,051 poses, 16,204 wheel contacts, 3,692 bridge contacts, zero travel stops. No curb events occurred on this centreline. A separate unit test covers a 106 mm curb and a large drop. |
| Analytic tyre clearance | The largest absolute residual was 0.0131 mm. No sampled contact exceeded 1 mm. Mean time for four hubs with reporting enabled was 0.044 ms on WebGPU and 0.065 ms on fallback in this run. These are CPU measurements with limited timer resolution. See [WebGPU](webgpu_contact.json) and [WebGL2](fallback_contact.json). |
| Actual rubber geometry | Across 48 pitched, banked and steered test poses, the largest nearest-vertex gap was 0.3229 mm, with no measured penetration. The faceted mesh and continuous rolling circle are distinct checks. |
| Rolling and reach | In the forward and reverse 120 Hz test the largest projected wheel-travel error per tick was 0.0371 mm. Peak angular changes per tick during the steering sweep were 2.864° at the glove, 2.026° at the upper arm and 1.890° at the forearm. |
| Instanced parking | A deterministic 60-car street used 12 active batches and 437,550 triangles close, or 9 batches and 75,480 triangles distant, including contact pads. Mixed distances can use both sets at once. |
| Walking and seating | Gait tested from idle through 6.6 m/s, including a separate reverse and uneven-ground test. Six residents sat on three different seat heights. The nearest hand vertex stayed 0.10–1.86 mm above the 0.74 m tabletop through the sampled poses. |
| Resident detail | Two levels per person sharing one active draw and skeleton. Six people with shadows measured 639,739 triangles close and 74,511 at 26 m, an 88.4% reduction. Long-lens FOV, hysteresis and orthographic shadow selection are covered by tests. |

### Generated geometry

The `vehicle_*.json` files report the mesh export before runtime accessories, shadows and instancing. Each resident's `triangles` count is for the close mesh and `lodTriangles` is the alternative distance mesh. The compact single-material surface includes normalized weights and vertex colours. [Example profile](vehicle_local_a.json).

| Asset | Triangles | Material batches |
| --- | ---: | ---: |
| [Seated driver](vehicle_driver.json) | 19,684 | 12 |
| [Supplementary RIVE cabin](vehicle_rive_cabin.json) | 10,708 | 4 |
| [On-foot driver](vehicle_walker.json) | 33,654 | 3 |
| Six adult profiles, per person | 50,016–55,860 close, 5,196–7,150 distant | 1 active |
| [Quai](vehicle_traffic_lod.json), [Atelier](vehicle_van_lod.json), [Vallée](vehicle_estate_lod.json), [Mésange](vehicle_city_lod.json) | 6,524–7,610 | 4 each |
| [Silex R2](vehicle_hatch.json) and [Sillage V10](vehicle_super.json) | 97,494 and 91,372 | 56 and 54 |
| Low-detail sports cars | 5,684–6,240 | 8 each |
| [Z 21500](vehicle_train.json) | 49,054 | 10 plus one runtime destination display |

### What to inspect

- [RIVE front](webgpu_rive_front.png), [rear](webgpu_rive_rear.png), [cockpit](webgpu_rive_cockpit.png) and [hood](webgpu_rive_hood.png) show the original car and its camera anchors. [Handwheel sheet](webgpu_rive_hands.png) and [rolling sheet](webgpu_rive_wheels.png) show the rig in motion.
- Compare [rain beads](webgpu_rive_wet.png) with [a wiper sweep](webgpu_rive_wipe.png), and [the occupied cabin](webgpu_rive_cabin.png) with [the empty car](webgpu_rive_parked.png). Mirrors use one cropped rear-facing feed. The combined headlight cone is an approximation.
- [Street view](webgpu_park_rear.png), [driver on foot](webgpu_walk_rear.png), [residents](webgpu_walk_locals.png), [their distance models](webgpu_walk_localsfar.png), [café](webgpu_walk_cafe2.png) and [bench](webgpu_walk_seat0.png) cover the pedestrian and parking assets. Original procedural faces remain stylized in [extreme close-up](webgpu_walk_face1.png).
- [Approach](webgpu_train_front.png), [station](webgpu_train_station.png), [roof equipment](webgpu_train_air.png), [after dark](webgpu_train_dark.png) and [rear lights](webgpu_train_tail.png) cover the regional train. It represents the class, with estimated trim, timings and furnishings.
