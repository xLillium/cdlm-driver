# Frame timing on the Langeais route

See [WebGPU launch and 120 Hz results](webgpu-driving.md) for the current production measurements. The [earlier launch comparison](launch-pacing.md) used the original 60 Hz budget.

The WebGPU driving target is 120 frames per second at 1920 × 1080. That leaves 8.33 ms per frame. Use a display capable of at least 120 Hz. The tests count every animation-frame interval over budget, including camera cuts, rain and traffic. They also report the longest interval, counts above 16.67, 33.33 and 50 ms, and the time spent submitting the frame. Browser callbacks are a proxy for presentation. They cannot establish that the monitor presented a new image on every refresh.

## Reproduce the drive

Build and serve the production bundle. Use a second PowerShell window for the drive.

```powershell
npm.cmd run build
npm.cmd run preview -- --port 4188
```

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_TOUR = '1'
$env:QA_PARAM = 'evening'
$env:QA_OUT = 'qa/tmp/evening-webgpu'
node qa/drivetime.mjs
$env:QA_PARAM = 'webgl&evening'
$env:QA_OUT = 'qa/tmp/evening-webgl'
node qa/drivetime.mjs
node qa/review-drive.mjs qa/tmp/evening-webgpu qa/tmp/evening-webgl
```

The test presses **J**. The RIVE uses the same fixed-step vehicle, traffic and wet tyre response as a manual drive. It must arrive and hand control back with no collisions. The driver logs graphics errors and preserves every timing row in `drive.json`. Check the reported backend and output resolution. Use `QA_STRICT=1` for a failing exit status on **any** interval over budget. Do not mix profiling options into this run.

For a short local comparison, clear `QA_TOUR`, set `QA_FROM=1130`, `QA_TO=1260`, `QA_VIEW=cockpit` and `QA_WEATHER=nightrain`. This passes the station and Rue Falloux with the rear-view camera and wet street effects active. Use an empty parameter string for WebGPU, or `webgl` for WebGL2.

### Check the adaptive scene size

High starts at the full canvas resolution. Auto 120 adjusts the number of scene pixels. The speedometer, minimap, tone mapping and final canvas keep their own resolutions. These commands run a short repeatable drive past the station in the rain.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_TOUR = '0'
$env:QA_W = '1920'
$env:QA_H = '1080'
$env:QA_FROM = '1066'
$env:QA_TO = '1249'
$env:QA_VIEW = 'cockpit'
$env:QA_WEATHER = 'nightrain'
$env:QA_PARAM = 'webgl&quality=high'
$env:QA_OUT = 'qa/tmp/falloux-auto'
node qa/drivetime.mjs
$env:QA_PARAM = 'webgl&quality=native'
$env:QA_OUT = 'qa/tmp/falloux-native'
node qa/drivetime.mjs
```

For WebGPU remove `webgl&` and give each capture a fresh directory. Set `QA_W` and `QA_H` to 3840 × 2160 or 5120 × 2880 for higher load. Check the actual backend and output in `drive.json`. Both variants use High materials, draw distances and effects. The graphics preference is in `start.graphics`. The `sceneScale` column records the linear scale submitted at the **end** of each interval. Multiply each canvas dimension by that scale and round down to recover the scene size. A change can affect later intervals while earlier frames are still in flight.

On a high-refresh WebGPU display, High adapts after repeated misses in a 350 ms window. The controller tolerates timer rounding while the timing report counts every interval above 1000/120 ms. At 1080p the available scene heights are 1080, 945, 810 and 720 px. High can also use 62.5% on screens with a short axis of at least 1440 px. No automatic step takes the short axis below 720 px. Slower displays retain their original pacing thresholds. Recovery waits for smooth frames, with extra time after a failed attempt. The original multisample buffers stay allocated, so changing scene size saves shading work while keeping the same memory footprint.

For a separate image test set `QA_PARAM` to `quality=high` or `webgl&quality=high`, set a fresh `QA_OUT` and run `node qa/resolution.mjs`. It holds the camera still and deliberately exercises the controller's transitions. Check the native, loaded and restored images, the pause menu and `report.json`. This functional test doesn't measure the speed of a drive.

### Historical Auto 60 comparison

Use the code and timing harness from the corresponding release to reproduce the archived 60 Hz results. Current drives use a different frame budget.

The published report runs offline. Extract the release archive and open `stills/display.html`. The two sets of timing CSVs are in `timings/`. Each pair in `checks.json` identifies the CSVs, which build ran first and all scene size changes.

To generate a fresh report, repeat the station drive for both production builds at the three viewport sizes on WebGPU and WebGL2. Use the same version of `qa/drivetime.mjs` to measure both. Alternate which build runs first. Give each run its own output directory and keep the two lists of directory names paired by index. For the image controls, run `qa/resolution.mjs at1466 at335 at1180nightraincockpit at412rainhood` on WebGL2 in High at 1920 × 1080, 3840 × 2160 and 5120 × 2880. Use the same base output name with no suffix, `-2160` and `-2880`, respectively.

```powershell
$env:QA_PHOTOS = 'qa/tmp/scale-views'
$env:QA_OUT = 'qa/tmp/display-report'
$env:QA_SUMMARY = 'qa/tmp/display-summary.json'
node qa/scale-report.mjs v0.4.2 v0.4.3 $before -- $after
```

Here `$before` and `$after` are the two arrays of drive directories. Set `QA_NUMBERS=1` for a summary without the images or browser checks. The report rejects overlapping pairs, profiler sessions, missing frames, mismatched routes and incomplete drives.

## Time a launch

Start the production preview above. Run this in a fresh PowerShell window. Each command launches a clean Chromium process, opens the title, presses **Enter** and repeats the visit in a second tab of the same context. The first tab closes between visits. Keep additional playtests and captures out of these sessions.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$dirs = @()
foreach ($sample in 1,2,3) {
  foreach ($api in 'webgpu','webgl') {
    $env:QA_PARAM = if ($api -eq 'webgl') { 'webgl' } else { '' }
    $env:QA_OUT = "qa/tmp/startup-$api-$sample"
    node qa/startup.mjs
    if ($LASTEXITCODE) { throw 'Launch failed' }
    $dirs += $env:QA_OUT
  }
}
$env:QA_REPORT = 'qa/tmp/startup-report.json'
node qa/startup-report.mjs @dirs
```

- **Time to title** runs from navigation to the first observation of the interactive title. It includes local transfers, survey assembly, material compilation, HUD preparation and GPU fences. A revisit can reuse browser and driver state. The local Vite server can still resend the asset bodies.
- **Loading gap** is the longest interval between observed animation callbacks while the cover is present. The gold progress line tracks completed work in stages. It does not estimate remaining seconds or bytes.
- **First submission** begins at the Enter event timestamp and ends when the first driving callback returns. It includes input handling and CPU submission. Display latency is additional.
- **Late intervals** count all 119 gaps across the first 120 driving callbacks, including the first transition. The report sums the misses and shows the single worst interval. Timing columns use the median across sessions.

For separate diagnostics, set `QA_VISITS=1`. Set `QA_CONTACT=1` to compare every terrain lookup cell with a fresh main-thread build. Add `QA_NO_WORKER=1` to exercise the restricted-browser fallback. Use `QA_CAPTURE=1` for a loading-screen photograph or `QA_PROFILE=1` for a Chromium CPU trace. The report rejects captures and profiles. Run `node qa/arrival-layout.mjs` to check the cover at 23 sizes and a real failed-download retry. Run `node qa/arrival.mjs` to reshoot the three cover images from the game.

For a separate bandwidth test, `QA_MBIT=100` asks Chromium to cap downloads at 100 Mbit/s with no extra latency. Keep these results separate from unrestricted preview timings.

On a production WebGPU preview, run two visits with `QA_FITTINGS=1` in a separate session. The first visit must write both decoration surveys and the second must reuse them. The check compares plaza positions, planting transforms and house fittings sampled in five districts. `QA_CONTACT=1` also compares the subcell masks. Use `node qa/delivery.mjs dist/assets` after building to decode all the shipped geometry streams and check their bytes against the original surveys and Blender exports.

### Measuring a rain change

Run the station section with `QA_FROM=1066`, `QA_TO=1249`, `QA_WEATHER=night` and `QA_EVENTS=3/weather,9/weather`. Each event uses the normal game action. The `transitions` array in `drive.json` includes only events reached during the drive. The row at the action contains the CPU cost of that callback. The first affected animation interval ends at the following callback. `next` gives that interval and `worst500` includes every interval starting before 500 ms have elapsed since the action. All three costs are in milliseconds. `stats.over50` counts intervals strictly longer than 50 ms across the entire sample.

### Compare the rendered town

With the same Chromium build and GPU, run `node qa/reference-views.mjs` against each preview. Use a separate `QA_OUT` directory per version and renderer. The camera script freezes wind, samples the same 14 views in order and saves the canvas as lossless PNGs. Compare the two directories with `node qa/reference-views.mjs --diff old-directory new-directory`. The output gives the peak RGB difference, the number of changed pixels and the number differing by more than three levels in any channel. Set `QA_MAX_DELTA` to enforce a limit for a change expected to preserve the image.

## Diagnose an outlier

The interval in a row starts at the **preceding** animation-frame timestamp. Inspect that earlier callback, the gap before the next callback and the current delay relative to its timestamp. These values include scheduling effects and should not be added as independent sources of slowdown.

- `QA_WINDOW=78,30` records a 30-second Chromium trace beginning 78 seconds into the drive. The report lists long tasks overlapping a late frame. Overlap alone does not establish a cause. Tracing itself can add time. Results from these runs are diagnostic.
- `QA_PRIOR_TOUR=1` runs the tour once, reloads the same tab, then records a second full drive with a fresh simulation in the same browser process. The first run's summary remains in the output.
- `QA_EAGER_GPU_INFO=1` requests Chromium's early collection of GPU information in the test process. This can isolate browser start-up work. It changes no installed browser settings and cannot be used with the strict timing gate.
- `QA_TELEMETRY=1` samples NVIDIA clocks, memory, temperature and utilization through `nvidia-smi` every half second. The report aligns the device clock to the first animation frame. These values include other GPU clients, so they describe load on the entire device. Run without the sampler for strict results.
- `QA_PROFILE=1` writes a CPU profile. `QA_METRICS=1` attributes execution time and upload volume to individual game systems. Run `node qa/gpu.mjs` separately to collect GPU timestamps. Resolving timing queries can perturb frame pacing.

A forced WebGL2 evening drive recorded a 145.8 ms interval at 95.73 s after a 24.02 s load. The GPU process spent 137.3 ms in `GetDawnInfo` during that gap. Chromium [schedules that work 120 seconds after browser startup](https://chromium.googlesource.com/chromium/src/%2B/6718b706ff100957d755554cec783840a8f1f05b/content/browser/gpu/gpu_data_manager_impl_private.cc). The ordinary tests retain the missed frame. The game itself has no control over this schedule.


On a second launch of the evening route in the same Chromium process, the WebGL2 drive recorded 40 late intervals out of 20,756, with a maximum of 27.8 ms. Its longest interval followed 26.1 ms of work in the game callback near the station. The preceding run in that process had 51 late intervals and a 403 ms maximum. These observations distinguish the two conditions. Neither run met the strict target.

## Compare two builds through the centre

Use each tagged build's production preview with `qa/drivetime.mjs` as above. Make a separate directory for each launch. This 295 m leg starts at Place du 14 Juillet with the RIVE stationary. It ends on Place Pierre de Brosse. A handoff to a landmark through the in-game map can face a different direction.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_FROM = 1270
$env:QA_TO = 1565
$env:QA_DURATION = 51
$env:QA_PACE = '0.85'
$env:QA_WEATHER = 'nightrain'
$env:QA_TRAFFIC = 1
# Set the build label to match the currently served checkout.
$label = 'before'
foreach ($run in 1,2,3) {
  foreach ($api in 'webgpu','webgl') {
    $env:QA_OUT = "qa/tmp/$label-$api-$run"
    $env:QA_PARAM = if ($api -eq 'webgl') { 'webgl' } else { '' }
    node qa/drivetime.mjs
    if ($LASTEXITCODE) { throw 'Drive failed' }
  }
}
```

With the second build served, repeat with `$label = 'after'`. Keep the old recording directories. In the newer checkout use the command below, replacing the tags for other pairs. Run this outside the timed sessions.

```powershell
$before = (Get-ChildItem qa/tmp/before-*-? -Directory).FullName
$after = (Get-ChildItem qa/tmp/after-*-? -Directory).FullName
$env:QA_OUT = 'qa/tmp/comparison'
node qa/drive-comparison.mjs v0.3.0 v0.3.1 @before '--' @after
```

The report accepts an odd, equal number of sessions per renderer and version. It checks route, display, browser, audio, collisions, measurement flags and continuity of the frame numbers. The SVG and JPEG plot the median of each session's 95th-percentile game callback duration by distance. The last bin ends at the destination. The game callback covers CPU work between entry and return, including command submission. Presentation intervals include time between callbacks as well. A browser stall, a scheduling delay or waiting on the GPU can push the interval over budget even with a short callback. The bottom rows count every miss and take the worst interval across all sessions.

### Check the street geometry

Run these separately, with the production preview available. `QA_PARAM=webgl` selects WebGL2 for the browser checks. Set a new `QA_OUT` before each command or remove that variable for the default output directories.

- `node qa/survey-distance.mjs` compares the packed visibility ranges against scalar distance tests using the actual map tiles. It visits the introductory drive at 80 cm spacing and samples each public way, at all three quality settings.
- `node qa/street-selection.mjs` compares the driver's retained draw ranges and sort origins to a fresh frustum scan of the same view. It turns, crosses tile boundaries, zooms and temporarily disables occlusion. The sun, river and mirrors keep independent visibility lists.
- `node qa/site-bindings.mjs` reruns the full renderer update on proposed reuses. The test checks for missed changes to local uniform bytes and resource uploads while the sun moves, rain starts and stops and quality changes. Unchanged arrays that would have been uploaded again are counted separately.

## Night drive on Rue Falloux

The [cockpit link](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit) starts about 4.5 m into the comparison section. The automated test drives from a standstill at 1,066 m on the tour line through 1,249 m. Use clean production previews for both tags. Run each renderer in its own process with traffic and sound on.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_WEATHER = 'nightrain'
$env:QA_VIEW = 'cockpit'
$env:QA_FROM = '1066'
$env:QA_TO = '1249'
$env:QA_DURATION = '62'
$env:QA_PARAM = 'webgl' # use '' for WebGPU
$env:QA_OUT = 'qa/tmp/falloux-webgl'
node qa/drivetime.mjs

$env:QA_HEAP = '1'
$env:QA_OUT = 'qa/tmp/falloux-allocations-webgl'
node qa/drivetime.mjs
Remove-Item Env:QA_HEAP
```

Repeat three times with distinct output paths. For the v0.4.1 WebGL2 timing check, add four pairs of runs without sampling. Their order was old/new, new/old, new/old and old/new. Retain the first three runs in the totals.

The second command runs the Chrome allocation sampler at a mean spacing of 32 KiB. It includes objects collected during the drive. The total is an estimate of cumulative JavaScript allocations, including the recorder. Divide by the callback count and compare medians of whole sessions. This metric cannot tell you the peak heap size or video memory consumption. The sampler adds overhead. Use only the first command for timing results. When testing an earlier build, use the same test scripts from the newer checkout and change `QA_URL`.

For a deterministic check, run `node qa/street-replay.mjs` on each build with separate output paths. Copy this script to the earlier checkout if necessary. Pass the older `replay.json` path to the newer run. A mismatch fails the test. This covers the player's motion and all traffic, pedestrian poses, spray positions and state, and the RIVE's beam distances. The replay simulates the tour at 120 Hz independently of browser frame rates. Run `node qa/ground-height.mjs` to check the direct ground queries against full road samples.

### Inspect a recorded tour offline

The [v0.4.1 release](https://github.com/xLillium/cdlm-driver/releases/tag/v0.4.1) includes the four night tours. Extract the archive and open `stills/drive.html` beside `falloux.jpg`. No local server is needed. [Open a specific late frame](https://cdlm-driver.vercel.app/releases/v0.4.1/drive.html#webgl/v0.4.1/12902) or click any underlined frame number to get its own link. The interactive chart includes every interval, including those between consecutive frames in the same five metres. Click a version to inspect its worst frame or step with the arrow keys.

To rebuild the chart, run this from the repository with the extracted archive in `qa/tmp/v0.4.1`. The two current tours come first, followed by the two previous tours. The generator accepts either these CSVs or matching directories containing original `drive.json` recordings.

```powershell
$env:QA_OUT = 'qa/tmp/v0.4.1/stills'
$src = 'qa/tmp/v0.4.1/timings'
node qa/drive-lens.mjs v0.4.1 v0.4.0 `
  "$src/WebGPU-railNightBGPU.csv" "$src/WebGL2-railNightBwebgl.csv" `
  "$src/WebGPU-beamTourGPU.csv" "$src/WebGL2-beamTourwebgl.csv"
node qa/check-lens.mjs
```

### Measure one change at three scales

The [v0.4.2 scene reader](https://cdlm-driver.vercel.app/releases/v0.4.2/costs.html) separates a single uniform upload batch, material preparation and actual driving. Switch locations to see different mixes of surface materials, rain, mirrors and the river reflection. Switching locations leaves the road test unchanged. The road test always covers the same 183 m through Rue Falloux.

To compare builds, serve each production build on its own port. Use the same test scripts from v0.4.2 for both. In a separate PowerShell window, run the diagnostics sequentially. Set `QA_CHECK_SHARED` only for the new build.

```powershell
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_PARAM = 'webgl'
$env:QA_OUT = 'qa/tmp/preparation-webgl'
node qa/scene-prep.mjs
$env:QA_OUT = 'qa/tmp/lights-webgl'
$env:QA_CHECK_SHARED = '1'
node qa/light-transfers.mjs
Remove-Item Env:QA_CHECK_SHARED
$env:QA_OUT = 'qa/tmp/verify-sites-webgl'
node qa/site-bindings.mjs
$env:QA_OUT = 'qa/tmp/verify-lighting-webgl'
node qa/passing-views.mjs
```

- **Preparation time** covers Three’s `updateForRender` node traversal. Each view starts with 32 warm-up frames. Divide elapsed time accumulated across 180 frames by 180. Chromium’s 0.1 ms timer resolution and probe overhead limit precision. Count the calls separately over 12 more frames. The report separates draws that reuse their local material state from all other draws.
- **Upload time** covers CPU submission of the traffic light table. Capture each write in a real frame, including secondary views and the separate rain and spray buffers. Replay that batch on its original buffers enough times to issue about 1,600 writes per sample. Wait for the queue outside the timed section and divide by the number of batches. Discard nine warm-up samples and take the median of 25. This measurement excludes the GPU’s execution time.
- **Driving time** comes from fresh Chromium sessions without either diagnostic. Use the cockpit drive above with `QA_FROM=1066`, `QA_TO=1249`, `QA_DURATION=62`, `QA_PACE=0.85`, rain at night, sound and traffic. Alternate which version goes first between pairs. Report the median of the session averages and percentiles, and retain every missed interval.

For the automatic fallback, remove `QA_PARAM` and check which renderer actually started. For a forced WebGL2 session, set it to `webgl`. To regenerate the offline reader and test its controls, run `node qa/frame-costs.mjs` from the v0.4.2 checkout. Its inputs are the checked results, five driving captures per renderer and the route chart. The downloaded archive also works offline. Open `stills/costs.html` beside its images.

### Match individual physics steps

To separate differing display cadence from the game’s work, serve both production builds locally and run the paired diagnostic below. Use the same version of the pilot for both. The default 183 m route has moving traffic and rain.

```powershell
$env:QA_BEFORE = 'http://127.0.0.1:4288/'
$env:QA_URL = 'http://127.0.0.1:4188/'
$env:QA_PARAM = 'webgl'
$env:QA_OUT = 'qa/tmp/paired-webgl'
node qa/paired-drive.mjs
```

The two builds remain resident in one Chromium process. One advances 60 simulation ticks, then the other advances the same 60 ticks. The order reverses in the next block. Each invocation gets one physics step, followed by rendering and audio. The report compares route distance and speed on every tick and counts differences in draw calls or triangles. It also checks for collisions and launch errors. The last block stops when the drive reaches 1,249 m.

This test uses synthetic frame times. Resident memory, pauses between blocks and timing overhead differ from normal play. Use this test for paired CPU comparisons only. Use `drivetime.mjs` for actual callback intervals and frame rates.
