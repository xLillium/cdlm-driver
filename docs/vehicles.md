# Vehicles, people and regional rail

The project uses metres. Dynamic objects face local −Z, with +Y up and +X to the right. All angles use radians and time steps use seconds. See [visual checks and measured results](../qa/vehicle/README.md) for reproduction commands, screenshots and known limits.

## Source assets

The master car belongs to the player. [Rive37.glb](../public/assets/Rive37.glb) was copied from `C:/Users/OG/Documents/Blender/Langeais/Rive37/Rive37.glb`. Its SHA-256 is `3ee0a4f8a1c50bffbb5df895ad2a6ef51a4d91fa9015f7899b96386f52cbeb09`. The project copy and source match. The build scripts use a separate `vehicle_` prefix and never write to the source directory.

The other vehicles, clothing, faces, driver, cabin trim and train are original procedural geometry. All surface patterns, garment weaves, skin details, lamp masks, dirt and displays are generated locally. Editable Blender projects are in [blender_out](../blender_out). The [generators](../blender_src) use only Blender's Python environment. The generators are the source for rebuilding the game files. Saving a manual edit to a Blender scene does not re-run the packing and rigging code.

From the project directory in PowerShell, rebuild the generated assets with headless Blender 5.3.1. Each invocation replaces the corresponding generated GLBs, scene files and mesh reports. Keep any custom Blender edits separately before rebuilding.

```powershell
$blender = 'C:/Users/OG/tools/blender/blender.exe'
foreach ($name in 'build', 'traffic', 'driver', 'cabin', 'people', 'train') {
    & $blender -b --factory-startup --python-exit-code 1 --python "blender_src/vehicle_$name.py" --
    if ($LASTEXITCODE -ne 0) { throw "Blender failed while building $name" }
}
```

| Generator | Contents |
| --- | --- |
| [vehicle_build.py](../blender_src/vehicle_build.py) | Silex R2 rally hatch and Sillage V10 supercar plus low-detail versions of both and a RIVE proxy. [vehicle_coachwork.py](../blender_src/vehicle_coachwork.py) defines the body surfaces. |
| [vehicle_traffic.py](../blender_src/vehicle_traffic.py) | Four civilian bodies, each with a separate editable scene and a combined animated export. Accepts individual keys `traffic`, `van`, `estate` and `city` after `--`. |
| [vehicle_driver.py](../blender_src/vehicle_driver.py) and [vehicle_cabin.py](../blender_src/vehicle_cabin.py) | Seated racing driver, helmet, gloves, and removable trim tailored to the RIVE cockpit. |
| [vehicle_people.py](../blender_src/vehicle_people.py) | Six local residents. Accepts `local_a` through `local_f` (and `--master` to refresh editable `.blend` masters and `qa/vehicle/*.json`) after `--`. [Portraits](../blender_src/vehicle_portrait.py), [apparel](../blender_src/vehicle_apparel.py) and the [cloth and occlusion pass](../blender_src/vehicle_tailor.py) are editable separately. |
| [vehicle_train.py](../blender_src/vehicle_train.py) | Three-coach regional train, doors, power collection, bogies and cabin furnishings. |
| [vehicle_tools.py](../blender_src/vehicle_tools.py) | Shared surface construction, material batching, rig and glTF export. |
| [vehicle_stills.py](../blender_src/vehicle_stills.py) | Optional Blender studio renders. Pass `hatch_front super_rear driver_front` after `--`. |

## Driving model

[vehicles.js](../src/vehicles.js) loads the meshes and creates independent rigs. Exploration fetches the selected player model, the shared driver and four civilian files. Only the RIVE needs a separate cabin. The full loader also supports `make('hatch')`, `make('super')` and the reduced models via a second argument of `true`.

### Renault Clio I Chipie

Open `?car=clio&place=bridge&cockpit` for the red three-door on the bridge. The [hero model](../public/assets/vehicle_clio_chipie.glb) and [reduced model](../public/assets/vehicle_clio_chipie_lod.glb) come from the AM94 Blender project at `ad8035e`. The cloth, finish, driving characteristics and synthesized 1.2-litre engine sound are reconstructions. The front and rear tracks differ, and the body centre sits 114.5 mm ahead of the axle midpoint.

[Clio controls](../src/clio_controls.js) transforms the original GLB vertex ranges for the gear gate, collar, gaiter, handbrake, pedals and rear blade. The right glove follows the moving handle in body space. The left stays on the rim. The drivetrain keeps running at 120 Hz while the hand reaches. A glance down and right reveals the mechanism, with the speed needle and cabin clock still live.

Pass `player: 'clio'` in the exploration options below and use `new Driver(net, 'clio')` to match. The default is `'rive'`.

```js
import { loadVehicles } from './vehicles.js'

const make = await loadVehicles({ explore: true })
const car = make()
scene.add(car.root)
car.setMirrorTexture(rearTarget.texture)

// Each frame, place the root at ground level midway between the axles.
car.root.position.set(driver.x, driver.y, driver.z)
car.root.rotation.set(driver.roadPitch, driver.yaw, driver.roadRoll, 'YXZ')
car.update({ ...driver, cockpit, parked, lights, rain, time }, dt)
car.ground(network)
```

The native model faces −X. A −π/2 yaw and a 15.5 mm longitudinal offset centre the original 2.613 m wheelbase. The game separates the existing handwheel and wiper triangles in memory. It lowers the rear parcel shelf 26 mm under the added liner to clear the deck. Original paint, light stripes, gold wheels, upholstery and markings remain intact.

The driving build groups each finish on the original moving parts. A [second pair of surfaces](../src/vehicle_cabin.js) indexes the live arm, helmet, upholstery, wheel and mirror mounts. The cabin draw range ends before the helmet in cockpit view and before all clothing when parked. The mirrors and dials keep independent textures. [Camera-relative transforms](../src/vehicle_precision.js) use double precision for the RIVE before the final matrix reaches the GPU. This keeps small dial markings steady even kilometres from the Lambert origin.

To verify these paths, run `node qa/cabin.mjs` and `node qa/instruments.mjs` against the local game on port 5188. The first compares 22 paired poses, including both steering locks. The second isolates the instrument faces, moves the camera and vehicle together to eight positions and compares every RGB channel. Use the environment variable `QA_PARAM=webgl` for WebGL2.

| Input | Meaning |
| --- | --- |
| `speed`, `v`, `omega` | Forward m/s, leftward m/s and left yaw rate in rad/s. Local hub travel accounts for different inside and outside paths. |
| `steer`, `wheelSpeeds` | Positive steering turns left on the local Y axes of `Steer_FL` and `Steer_FR`. An optional four-element rad/s array overrides travel-derived roll on the local Z axes of `Wheel_*`. |
| `compression`, `pitch`, `roll` | Upward wheel travel from rest in metres, nose-up rotation about +X and body rotation about +Z. All wheel arrays use FL, FR, RL, RR. |
| `rpm`, `gear`, `throttle`, `brake`, `hand` | Tachometer and gear values, and normalized pedal or handbrake inputs. |
| `lights`, `rain`, `time` | Lamp switch, rain intensity from 0 to 1, elapsed seconds. The RIVE has fitted moving wipers and procedural windshield beads. |
| `cockpit`, `parked` | The first hides the helmet in the first-person view. The second removes the seated driver, head and both gloves when the player leaves. |

`car.cockpit` and `car.hood` are pose-adjusted anchors relative to the root. `setMirrorTexture` expects a wide rear view from the host renderer. All three mirrors sample different regions of that image. The combined headlight beam uses one spotlight. [Steering and arms](../src/vehicle_driver.js), [gauges](../src/vehicle_instruments.js) and [wet glass](../src/vehicle_glass.js) are separate modules.

[Visual tyre contact](../src/vehicle_contact.js) runs **after** the final root and spring poses. Provide `network.height(x,z,referenceY)` or `network.sample(x,z,referenceY).y`. The reference elevation disambiguates overlapping bridge and land surfaces. The solver estimates the rolling tangent and low tread edge, tests sharp steps separately, then adjusts only local hub height within travel limits. `car.ground(network, true)` returns one diagnostic per wheel with `point`, `hub`, `radius`, `surfaceY`, `before`, `correction`, `residual`, `travel` and `limited`. Positive residual means a gap, negative means penetration. Results are in metres. The correction never changes gameplay suspension state. Extreme terrain can legitimately exhaust travel.

## Water on the RIVE

[Open the south-bank crossing in rain](https://cdlm-driver.vercel.app/?drive&rain&hood). **G** stops the shower. The bonnet remains wet as it clears. **O** freezes the simulation for a photograph. Both URL options work with a named place such as [Rue Gambetta](https://cdlm-driver.vercel.app/?place=gambetta&rain&hood) and leave saved preferences alone.

The original GLB has no UVs on the paint. [Vernis](../src/vernis.js) samples the curved panels in the supplied model’s metre frame. The teal enamel and the masked ivory, pinstriping and door number use identical coordinates. The gold wheel accents share a source finish with the pinstripes, so the [batcher](../src/vehicle_finish.js) also checks the parent group. Glass, seals and cabin materials follow their own paths.

The [generator](../scripts/vernis.py) checks the source GLB digest and casts 64 hemisphere rays at each of the 16,538 enamel vertices. The windscreen and side glass shelter the cabin. The computed weights are stored in the original vertex order. A front-face test keeps the interior of a double-sided sheet dry. For example, the roof and the headliner share a surface.

The generator also builds two periodic fields. The 312 mm tile contains stationary caps. A separate 406 mm tile carries larger drops with thinning tails. Both store the horizontal slope components, area and deposit order. The shader filters these together, bends the base and clear coat reflections separately and spreads bright highlights at subpixel scale. The Performance preset retains the beads and skips the running layer.

Over a long camera pullback the fine slopes average into a sheen. There is no camera distance threshold for the paint effect.

A single deposit level belongs to the car. Rain renews part of the pattern until the centre of the roof is under a surveyed deck. Travel sends the running layer rearwards over the bonnet. Drainage continues after the shower and accelerates with speed. Drop sizes, timing and wet roughness are visual estimates. The surface model does not resolve fluid volume, air turbulence, individual overhangs or spray striking another vehicle.

### Reproduce the wet and dry checks

The game uses the checked-in texture. To regenerate it, run the first line from the project root using the same Python environment as the map build. With the local preview on port 4188, the remaining commands exercise both renderer paths.

```powershell
.venv/Scripts/python scripts/vernis.py
$env:QA_URL='http://127.0.0.1:4188/'
foreach ($backend in 'native','webgl') {
  $env:QA_PARAM = if ($backend -eq 'webgl') { 'webgl' } else { '' }
  $env:QA_OUT="qa/tmp/vernis-$backend"
  node qa/vernis.mjs
  $env:QA_OUT="qa/tmp/vernis-control-$backend"
  node qa/vernis-drive.mjs
}
```

[Matched views](../qa/vernis.mjs) compare raw canvas samples before JPEG encoding. Across 14 views, the camera, falling rain, sky, road film and local reflection captures remain fixed as the paint response changes. The orbit test reaches beyond 38 m. The cockpit test checks the ceiling and instrument cluster independently of the visible bonnet. [Control checks](../qa/vernis-drive.mjs) use the public URL and actual key events, including **G**, **O**, throttle and **C**. No timings are derived from image capture.

To record the four-camera demonstration, use the same local build with FFmpeg on the command path. The [capture script](../qa/vernis-film.mjs) advances in exact 1/60 s increments, toggles the same rain control twice and synthesizes stereo engine and rain tracks from that run. It writes intermediate JPEGs and a WAV alongside the MP4. Allow 1 GB of scratch space.

```powershell
$env:QA_PARAM=''
$env:QA_OUT='qa/tmp/vernis-film'
node qa/vernis-film.mjs
```

## Civilian traffic and parking

`make('traffic')` creates the Quai five-door, `make('van')` the Atelier van, `make('estate')` the Vallée wagon and `make('city')` the Mésange compact hatch. Their four skinned batches support independent paint, brake lights, steering and rolling. Each has a separate contact patch. Use `car.setPaint(0x67807d)` for an individual finish.

```js
const parking = make.parked(rows, { distance: 195, detail: 62 })
scene.add(parking.root)
const visible = parking.update(camera.position)
```

Each row supplies `id, x, y, z, yaw`, with optional `pitch, roll, seed, paint, rack`. The rack value can be `false`, `true`, `'bars'`, `'ladder'` or `'box'`. Omitting it chooses a deterministic accessory or bare roof. [Parking](../src/vehicle_parking.js) batches paint, trim, accessories and contact pads. `update(focus, distance, detail)` accepts optional radius overrides and returns active count, detailed count, draw calls and triangles. The host supplies surveyed positions, road orientation and collision footprints.

## People on foot

```js
import { loadWalker } from './vehicle_walker.js'

const player = await loadWalker()
const passerby = player.createLocal(121)
const diner = player.createLocal(122)
scene.add(player.root, passerby.root, diner.root)
passerby.update({ speed: 1.4, turn: 0, look: 0, groundL, groundR }, dt)
diner.update({ pose: 'seated', seatHeight: .46, tableHeight: .74, look: .18 }, dt)
```

The [walker](../src/vehicle_walker.js) places its origin on the ground. Move and yaw the root externally. `speed` is signed m/s, `turn` is rad/s and `look` is a head yaw offset. `feet` returns two local foot targets for querying terrain. Feed back ground elevation relative to the root through `groundL` and `groundR`. The analytic leg solver keeps the feet on their targets while a distance-driven gait sets the stance and swing. Idle breathing, shoulder and wrist motion, neck counterrotation and blinks run from `dt`. Set `blink` in the range 0–1 to direct the eyelids in a shot.

For seats, place the root on the ground under the sitting point, facing −Z. Both heights are measured above that ground. Omit `tableHeight` for hands on thighs. With a table, the recommended near edge sits 0.30–0.35 m forward of the root. The elbows and wrists follow tabletop height. This option sets a pose immediately. Furniture placement, conversations and sit-down transitions are separate host decisions.

Each adult has 21 joints, one active skinned draw, two mesh resolutions and an independent skeleton. Both levels share that skeleton. Perspective FOV and camera zoom select detail, retaining close meshes for long lenses. A small hysteresis band avoids repeated changes at the boundary. Sun shadow passes preserve the latest main-camera choice. The on-foot driver has 19 joints and three finishes. Clothing and faces use hand-authored procedural profiles, ray-tested ambient occlusion, vertex colours and a shared pair of deterministic texture atlases. There are six base adults with seeded changes in scale, colour and animation. They remain stylized at portrait distance.

## Regional rail

```js
import { loadTrain } from './vehicle_train.js'

const train = await loadTrain()
scene.add(train.root)
train.update({
  track, s, direction: 1, speed, platformSide: 1,
  doors: stopped, destination: 'Tours', night: .3, wireHeight: 5.55,
}, dt)
```

[The train rig](../src/vehicle_train.js) accepts a track whose `at(s)` returns `{ x, y, z }` in metres at railhead height. The host advances the set centre `s`. Optional `track.length` permits linear continuation beyond an endpoint. Cab A faces increasing distance. `direction` selects the live cab, and `platformSide` is −1 left or +1 right facing increasing distance, even in reverse. Each end extends approximately 39.6 m from the centre on straight track. Coach orientation follows bogie centres. The six bogies follow their axle pairs. Twelve wheelsets roll with travel, bellows span moving car ends, and the active pantograph follows wire height. `train.create()` builds another independent rig.

The six doors open on the requested side only below 0.18 m/s. Opening takes 1.33 s and closing 1.20 s. The host should wait for the door cycle before departure. `night` runs from 0 to 1. The directional running and tail lamps switch ends, interior lighting changes and the six destination panels share a generated 14-character display. `dispose()` releases per-instance resources for trains, characters, cars and parked groups.

### Reference and estimates

The model represents a refurbished **Z 21500** in a regional silver and blue finish. The [Rémi line timetable](https://www.remi-centrevaldeloire.fr/wp-content/uploads/FH12-Tours-Saumur-du-0109-au-1312-1.pdf) documents the Tours–Langeais–Saumur corridor for September to December 2025. The [class service history](https://fr.wikipedia.org/wiki/Z_21500#Services) includes Tours–Saumur–Angers. These sources support a representative class choice. They do not establish the exact unit, date or schedule of a specific Langeais train.

The [SNCF Réseau technical table on page 67](https://www.bruit.fr/images/ressources/Donnees_emission_ferroviaire_pour_CBS_CNOSSOS_25_02_202288.pdf#page=67) supports a 79.20 m three-coach train with 0.920 m wheels and four axles per coach. [Trains d'Europe](https://www.trains-europe.fr/sncf/automoteurs/z21500.htm) gives 26.45 m power cars and a 25.60 m trailer. The model distributes the remaining length as two estimated 0.35 m gaps. The [class dimensions](https://fr.wikipedia.org/wiki/Z_21500#Caract%C3%A9ristiques) informed the nominal 2.905 m body width, 4.218 m height, 19 m bogie spacing, 2.60 m axle pitch and 1.435 m gauge. Exterior hardware and the raised pantograph extend beyond the body envelope.

Visual references were [Info Tours on regional refurbishment](https://info-tours.fr/indre-et-loire/2022/03/23/photos-du-jour-voici-le-1er-train-remi-renove-qui-circule-en-touraine/), [Matgrt at Tours](https://commons.wikimedia.org/wiki/File:Z_21500-Tours%282025%29.jpg), [the earlier blue finish at Meung-sur-Loire](https://commons.wikimedia.org/wiki/File:Z21517-18_en_gare_de_Meung_sur_Loire_%28_Loiret_%29.jpg), [Florian Pépellin at Châtellerault](https://commons.wikimedia.org/wiki/File:TER_Tours-Poitiers_en_gare_de_Ch%C3%A2tellerault_%28juin_2023%29.JPG) and [Akryos at Lothiers](https://commons.wikimedia.org/wiki/File:Le_Z21518_en_gare_de_Lothiers.jpg). No photo pixels or third-party models are incorporated. The cab contours, trim, seating, graphic details, default wire height and door timings are visual or animation estimates.
