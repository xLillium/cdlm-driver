# WebGPU light transport

[Compare the same street](https://cdlm-driver.vercel.app/releases/v0.8.0/compare.html) · [Measurements](releases/v0.8.0/checks.json) · [0.8.0 notes](releases/v0.8.0/README.md)

## Follow one pixel

On the bridge, the sun has to find a gap between railings before lighting the asphalt. In a street, light reaching a shaded wall also depends on the ground and the opposite frontage. On a wet street a reflected shopfront is visible even if the pavement beneath it is in shadow. Keeping these paths separate makes all three scenes work with a single exposure curve.

1. [Two sun cameras](../src/sun-splits.js) track the same point. At High the near map covers 46 m at 2.25 cm per texel and the valley map covers 314 m at 15.33 cm per texel. Receiver distance blends them from 17 to 22 m. Far shadows fade between 113 and 139 m. Each map snaps in its own light plane. The second camera adds no extra sunlight.
2. [Skyfield](../src/skylight.js) samples the existing 3D horizon survey at the receiver and 3.2 m into its facing hemisphere. A low sun can strike the opposite wall while leaving the receiver in shade. Ground bounce depends on surface orientation and the local stone and vegetation estimates. These are approximate albedos. There is no new street geometry.
3. [Three’s material lighting](../src/transport.js) writes the ordinary HDR image and a second RGBA8 target in one opaque draw. RGB stores the square root of the indirect diffuse contribution divided by two. This trades precision in the highlights for shadow detail and clips each channel above 4 scene-linear units. Custom transparent particles leave the extra target alone. The field includes local diffuse lamp proxies injected through the GI hook.
4. [Optics](../src/optics.js) decodes that contribution, multiplies it by the light lost to ambient occlusion and subtracts the loss before [wet-street reflections](../src/wet-street.js). Direct sunlight, gloss and the reflected image avoid a second layer of darkening. The separate sky visibility model still attenuates grazing reflections. The street trace now tests 40 positions, then refines a hit four times. It still cannot reflect an object outside the camera image through this path.
5. The composite uses ACES Filmic. WebGL2 keeps the original single-target path, its own shadows and the shorter reflection trace.

## Repeat a comparison

Start with `npm ci`, install the Playwright Chromium browser, then run `npm run build` and `npm run preview -- --port 4188`. Use a second PowerShell window at the repository root. These tests require WebGPU timestamp queries. A fallback or browser warning fails a frozen capture.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_FROZEN = '1'
$env:QA_ROLL = '1'
$env:QA_FRAMES = '96'
$views = 'at335dusk','at1466','at1490duskhood','motte','at1464rain','at1464nightrain'
foreach ($name in 'ref','indirect','indirect,field','span','default') {
  $env:QA_OUT = "qa/tmp/$name"
  $env:QA_PARAM = if ($name -eq 'default') { '' } else { "transport=$name" }
  node qa/gpu.mjs @views
  if ($LASTEXITCODE) { throw "Capture failed for $name" }
}
python qa/light-motion.py ref indirect indirect,field span default
```

[GPU capture](../qa/gpu.mjs) records a camera matrix, lens, light and weather state with each PNG. It replays the same simulation tick for each 12-frame timestamp batch after a 30-frame warm-up. It sums named render and compute durations. This excludes browser scheduling and display time. Use [the live driving test](frame-times.md) separately, with the timestamp and capture options cleared. A frame interval longer than 1000/60 ms counts even if the median is under budget.

For each variant, the RIVE covers the same two short Gambetta sequences at 120 Hz physics and 30 captured frames per simulated second. The first 42 frames are dry and the next 42 are wet at night. [The motion check](../qa/light-motion.py) rejects mismatches in speed, distance, lens or camera pose. It tracks features on the reference only, rejects round-trip tracking errors and applies those same coordinates to every run. The percentage of tracked samples jumping over 12 luma levels includes real specular changes and JPEG noise. It cannot isolate shimmer by itself.

To inspect the rail shadows, capture `ref`, `fine` and `span` and run `python qa/light-rail.py ref fine span`. [The local contrast check](../qa/light-rail.py) follows an oblique strip of road near the left kerb in the 1080p bridge frame, beyond the broad diagonal brace. It averages 120 pixels along the shadows and measures RMS variation in a 12–28 pixel band after windowing. It measures the visible railing pattern in this crop only. Grain and other edges can also contribute.

Use `$env:QA_SUBFRAMES = '1'` for shadow scheduling tests. This renders all four substeps at 120 Hz and saves every fourth frame at the usual 30 Hz cadence. Compare only against another subframe run. `qa/drivetime.mjs` also records whether the rear mirror, river or second sun map was scheduled during each callback. The cost of that work is most likely to affect the *next* interval.

## Isolate a path

The WebGPU default for 0.8.0 is `indirect,field,span,march,reuse`. The distant camera and its depth update together when 16.67 ms of game time elapses, the focus moves over 80 cm, the sun direction changes appreciably or the clock goes backward. The near camera still updates on every driving frame.

An explicit `?transport=` list **replaces** the defaults for that load. Combine flags with commas. No setting is saved. The WebGL2 fallback ignores the list.

| URL value | Experiment |
|:--|:--|
| `ref` | Previous lighting with whole-image AO, 128 m sun map and 14-step wet trace |
| `indirect` | Isolate indirect diffuse using a second render target |
| `surface` | Feed material normals at the selected depth texel to GTAO. Also stores roughness |
| `field` | Sample the opposite horizon and ground |
| `fine` / `span` | One 4096 map / two overlapping maps |
| `span,reuse` | Reuse the far transform and depth between updates at high refresh rates |
| `span,stagger` | As above, allowing one extra high-refresh interval when the mirror or river draws |
| `contact` | [Eight samples along the light direction](../src/sun-contact.js) using a separate direct-light buffer |
| `gi` | [Half-resolution screen-space bounce](../src/screen-bounce.js), motion vectors, history rejection and clamping. Includes `surface,indirect` and excludes `contact` and `off` |
| `march` / `hiz` | 40 samples / [compute depth hierarchy](../src/wet-depth.js) with 4× and 16× reductions |
| `dense` | 192 samples and six refinement steps. Requires `?qa&transport=dense` |
| `agx` | AgX in place of ACES with the same exposure |
| `off` / `show` | Disable final AO application / inspect the active auxiliary signal |

To reproduce the wet test, capture `ref`, `march`, `hiz` and `dense` into separate folders using the loop above. With Python, NumPy and OpenCV installed, run `python qa/light-reflection.py dense ref march hiz`. The metric counts pixels whose largest absolute channel difference reaches six 8-bit levels in fixed road and pavement regions. The expensive reference is a denser screen-space trace. It shares the same missing off-screen information and cannot validate the physical accuracy of a reflection.
