# WebGPU launch and 120 Hz driving

The [CPU follow-up](webgpu-cpu.md) covers the traffic changes and the later driving trials.

High · Auto 120 targets an 8.33 ms frame interval on a high-refresh display. It keeps the canvas and interface at the selected output size. High · Native fixes the scene at native resolution. Photo mode uses the full output of the selected preset.

## Production results

Measured on Windows in headless Chromium 160.0.8195.19 with an RTX 2080 Ti and Ryzen 7 3800X at 1920 × 1080. The comparison starts from a frozen production build of the working directory at the beginning of this pass, including the earlier loading optimizations. Both builds used the same QA scripts, vehicle, active sound and normal traffic. Tests ran one at a time, reversing the build order between rounds.

### Launch

Each cell reads **before → after**. Times are medians of 4 browser processes per build and condition. The last column pools 119 intervals per launch. The second visit reused the first visit’s temporary browser profile. The 100 Mbps cap had zero added latency.

| Condition | Navigation to interactive title | Enter to first submission (ms) | First intervals over 8.33 ms |
| --- | ---: | ---: | ---: |
| Local, cold | 37.1 s → 27.1 s | 32.8 → 37.8 | 72.7% → 23.3% |
| 100 Mbps, cold | 55.3 s → 38.4 s | 28.4 → 30.3 | 65.8% → 23.1% |
| 100 Mbps, repeat visit | 32.9 s → 27.8 s | 25.9 → 46.1 | 74.4% → 25.6% |

The cold local launch spent less time preparing the scene. The median time to the “Preparing sunlight and materials” message went from 16.5 to 14.8 seconds. From that message to “Focusing the camera” it went from 18.9 to 10.4 seconds. Workers and the GPU both run during these stages. The medians describe separate intervals and need not add up to the median total.

Some short pauses became longer. On local cold starts, the median of the longest gaps between loading animation callbacks grew from 713 to 821 ms. First contentful paint also came later (1308 → 1416 ms). On the cached revisit, Enter took longer to reach the first game callback (3.2 → 13.1 ms) and the callback took longer to run (22.7 → 33.0 ms). More of the subsequent frames met the 8.33 ms budget.

The local first load transferred 244.15 MB before and 198.53 MB after. The cached 100 Mbps revisit transferred 49.2 kB in the new build. The browser still constructs the world and live shaders each visit. Enter to first submission includes the wait for the next accepted animation callback and the first game update and draw. It does not measure when the pixels appear on the panel.

### Driving

The frame rate is the median of 4 complete runs per build with adaptive resolution and 3 per build at fixed native resolution. Percentiles and interval shares pool all frames. The 95th percentile is the interval that 95% of frames met or beat. Both versions use the same 8.33 ms threshold for this comparison.

| Drive | Median fps | Change | 95th percentile (ms) | Within 8.33 ms | Over 16.67 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Adaptive tour | 86.96 → 105.33 | +21.1% | 15.1 → 15.1 | 49.69% → 75.93% | 2.16% → 2.25% |
| Adaptive chase | 93.73 → 112.04 | +19.5% | 15.1 → 15.0 | 59.41% → 79.10% | 1.94% → 1.26% |
| Adaptive rainy cockpit | 73.54 → 89.03 | +21.1% | 22.5 → 15.1 | 34.54% → 55.49% | 9.76% → 3.79% |
| Native tour | 79.24 → 79.43 | +0.2% | 15.1 → 15.1 | 36.74% → 38.11% | 4.81% → 4.78% |
| Native chase | 79.25 → 89.68 | +13.2% | 22.5 → 15.1 | 39.98% → 53.04% | 8.08% → 3.47% |
| Native rainy cockpit | 85.19 → 89.72 | +5.3% | 22.5 → 15.2 | 48.00% → 53.83% | 9.61% → 4.97% |

How often did the game reach 120 fps for a whole second? On the adaptive tours, the number of seconds with at least 120 submitted frames rose from **29 to 135 out of 740** (3.9% to 18.2%). In the new adaptive chase it reached that mark in 12 of 44 seconds. In the rainy cockpit it reached it in 0 of 48. At fixed native resolution, the tour went from 10 to 2 seconds out of 555. A one-second count can include individual late frames, so it remains a less demanding test than meeting the budget on every frame.

Individual averages in test order show the variation across launches.

| Drive | Before (fps) | After (fps) |
| --- | ---: | ---: |
| Adaptive tour | 89.24, 86.39, 87.36, 86.55 | 106.56, 107.35, 103.54, 104.10 |
| Adaptive chase | 93.44, 94.01, 95.17, 91.66 | 114.62, 110.67, 97.99, 113.40 |
| Adaptive rainy cockpit | 69.22, 89.33, 67.21, 77.85 | 94.72, 100.43, 81.06, 83.34 |
| Native tour | 79.38, 79.24, 78.32 | 80.16, 79.43, 79.38 |
| Native chase | 79.25, 81.47, 77.13 | 89.68, 95.01, 81.19 |
| Native rainy cockpit | 85.63, 76.54, 85.19 | 91.97, 82.68, 89.72 |

Each rainy night tour ran for 185 seconds. The earlier build had 4 gaps over 50 ms in 64,697 adaptive intervals. The new build had 21 in 78,025. Median time in the game callback fell from 7.3 to 6.8 ms. Average triangles submitted per frame went from 3.91 million to 3.08 million. Average draw calls went from 558 to 559.

The slowest adaptive tour interval went from 75.1 to 115.5 ms. In the fourth new tour, 16 gaps over 50 ms clustered between 401 and 416 m in a little over a second. All are included in the comparison. The first three new tours had no such cluster. On the complete tour the 95th percentile remained at 15.1 ms, and the share of intervals over 16.67 ms increased slightly.

The faster adaptive mode spends more time below native resolution. The share of tour frames drawn at native resolution fell from 46.65% to 2.24%. At 1080p output the renderer used 1280 × 720 internally for 85.9% of the new tour frames. The 300–399 m section averaged 130.5–131.9 fps across runs, compared with 82.1–89.6 fps at 1,300–1,399 m. Sustained 120 fps requires more work. These measurements do not support a 100× end-to-end speedup.

During the rainy cockpit test the new game callback alone exceeded 8.33 ms on 74.97% of frames. The median callback lasted 9.9 ms. On the full adaptive tour, 21.73% of callbacks exceeded 8.33 ms. The callback includes time spent waiting inside browser and graphics calls. Cutting pixel count alone cannot guarantee an 8.33 ms interval here.

## Reproducing the measurements

Build with `npm run build` and start `npm run preview -- --port 4188`. Use the same checkout of the QA tools against each preview. Run the tests one at a time in a second PowerShell window.

```powershell
$env:QA_URL='http://127.0.0.1:4188/'
$env:QA_PARAM='quality=high'
$env:QA_OUT='qa/tmp/launch-local'
$env:QA_VISITS='1'
node qa/startup.mjs

$env:QA_OUT='qa/tmp/launch-disk'
$env:QA_VISITS='2'
$env:QA_MBIT='100'
$env:QA_DISK='1'
node qa/startup.mjs
Remove-Item Env:QA_MBIT, Env:QA_DISK, Env:QA_VISITS

$env:QA_OUT='qa/tmp/chase'
$env:QA_FROM='1066'
$env:QA_TO='1249'
$env:QA_DURATION='20'
$env:QA_WEATHER='night'
$env:QA_EVENTS='3/weather,9/weather'
node qa/drivetime.mjs

$env:QA_OUT='qa/tmp/cockpit'
Remove-Item Env:QA_EVENTS
$env:QA_DURATION='62'
$env:QA_VIEW='cockpit'
$env:QA_WEATHER='nightrain'
node qa/drivetime.mjs

$env:QA_OUT='qa/tmp/tour'
Remove-Item Env:QA_FROM, Env:QA_TO, Env:QA_VIEW, Env:QA_DURATION
$env:QA_TOUR='1'
node qa/drivetime.mjs
Remove-Item Env:QA_TOUR, Env:QA_WEATHER
```

- Launch time runs from navigation to the interactive title. The startup test also sends Enter and records the first submission and the next 119 intervals. The bandwidth cap applies to downloads, with zero added latency.
- `QA_DISK=1` starts a fresh, disposable Chromium profile. Only the two visits in that run share its cache. A private browser context can evict large transfers before the second visit.
- The chase and cockpit drives use a route follower and the normal physics simulation. The duration settings are timeouts. Measurement ends at 1,249 m. The tour includes camera cuts, traffic, weather, the cockpit and the final stop. Leave profiling, tracing, screenshots and timestamp queries off during timing.
- Use a distinct output directory for each run. To isolate changes at a fixed scene resolution, repeat the three drives with `QA_PARAM=quality=native`. Use the default `quality=high` for the adaptive runs.
- Pass one or more matching `QA_OUT` directories to `node qa/drive-report.mjs` for repeated drives or `node qa/startup-report.mjs` for repeated launches. Set `QA_REPORT` to a JSON file for machine-readable results. Keep cold, throttled and disk-cache conditions separate.
- Divide frame count by elapsed time. Count gaps over 8.33, 16.67, 33.33 and 50 ms separately. A long pause or a skipped animation callback remains in the next interval. The browser timestamps measure the cadence of submitted frames. A physical presentation test needs a display and independent capture.
- The driving report also counts full seconds with at least 120 frames under `cadence.atLeast120`. Count a frame at the end of its interval. Consecutive windows include the last boundary and exclude the first. Discard the partial second at the end of each run for this count only.

## How loading works

The road manifest, terrain, vehicles and renderer start together. The manifest starts the landmark and material requests. Vite embeds the small survey, road contact and raster workers in the production bundle. The renderer can assemble architecture while separate workers build reflection geometry and weld static shadow vertices. A worker failure falls back to local computation or the source archive.

The production build keeps the original resources available. It also emits the following transfer formats. All paths are relative to the build root.

| Resource | Representation |
| --- | --- |
| `map/world.trees.gz` | Original navigation JSON and six columns for tree data. Exact centimetres use integers. Other measurements use binary64. |
| `map/*.bin.tiles.gz` | Seven geometry surveys. Repeated coordinates refer to one of the preceding 255 vertices on the same axis. Position deltas, planar UV corrections and meshoptimizer indices reconstruct the original vertex and triangle streams. |
| `map/*.bin.grid.gz` | Three fields. Neighbour prediction for terrain height and light volumes retains exact samples. |
| `assets/*.glb.gz` | Landmark positions and indices use meshoptimizer. Repeating normals, colours and UVs compress directly in the gzip stream. Shared maps keep their own content hashes. |
| `map/fittings.bin.gz` | House fixtures, shrubs, plaza scatter, planting transforms, façade finishes and sign coordinates. |
| Hashed WebGPU warmup archive | Optional render pipeline hints for the device. Three still builds the live shaders and bindings. |

The fitting archive covers only deterministic scene data. It never saves camera state, player progress, collision results or device resources. A missing, late or outdated bake leaves the original computation and IndexedDB cache available. The renderer also checks the order and dimensions of the façade batches before using their finish data. Geometry and texture uploads, device initialization and live shader construction still run on a repeat visit.

The renderer uploads complete 3D fields as contiguous volumes. On the reference GPU, reading back the street light grid, the lamps and the sky reproduced all 63,627,424 bytes. The lamp texture needed one queue write instead of 154. In two instrumented launches each way, this upload took 11–13 ms for the volume and 275–284 ms for the individual slices. The elapsed time includes any wait for earlier GPU commands. The whole game has many other costs.

### Refreshing generated data

1. After changing a map or a generator listed in [the fitting revision](../pipeline/fittings.mjs), build and serve a local production preview. Set `QA_URL` as above and run `node qa/bake-fittings.mjs`. The QA launch bypasses the existing bake. Rebuild to ship the updated file and its URL digest.
2. After changing shaders or attachment layouts, follow [the WebGPU warmup procedure](webgpu-warmup.md). Rebuild after writing the archive.
3. Run `node qa/delivery.mjs dist/assets` to verify all GLB accessors, survey and field bytes, navigation data and tree rows against the source assets. For a live comparison, run `node qa/startup.mjs` with `QA_FITTINGS=1` and two visits. The second visit reads the bake without the browser's fitting records. Use `QA_FITTINGS=cache` for the database path. Clear that variable and set `QA_CONTACT=1` to check the collision index. Repeat with `QA_NO_WORKER=1` to exercise local recovery.

## Frame pacing and rendering

The display clock and the fixed physics step are independent. Sampling begins during the download. Five short animation intervals in 250 ms identify a high-refresh display. These intervals include callbacks the presentation queue later skips. The loader then runs the actual chase view. With eight or more samples, a quarter of intervals over 8.7 ms can lower the initial scale to 87.5%. Three eighths can lower it to 75%. For shorter samples of four to seven frames, the threshold is 70%. Gaps of 80 ms and above do not count toward this decision.

During play the controller checks 350 ms windows, waits for queued work to clear after a scale change and backs off after a failed attempt to raise the resolution. At 1920 × 1080 it can step down to 1280 × 720 before temporal reconstruction. At 2560 × 1440 the minimum is 1600 × 900. On a 60 Hz display the controller uses the longer frame budget and can keep native resolution.

The high-refresh queue normally allows three submissions. A fourth slot is available during play only while the oldest pending submission is younger than 17 ms. A camera cut or a converging photograph limits the queue to two. Completion callbacks retire submissions without blocking input.

The renderer keeps four-sample MSAA, temporal reconstruction, wet reflections and dynamic lights. Stationary survey objects reuse shared bindings until a relevant resource or material changes. Visible instance ranges keep the original ordering and instance IDs. Under pressure a short, small move can reuse one near shadow frame. Cuts, larger movements and light changes trigger a refresh. Stationary rain trails retain their blade-crossing coordinates while the wiper phase and speed continue to advance.

Run `node qa/site-bindings.mjs` to check reused bindings against forced updates. Run `node qa/resolution.mjs` for scaling, recovery, pause, presets, photo and resize checks. The latter waits for a complete temporal exposure before comparing restored native frames. Independent native renders can differ at isolated daylight edges. The test allows a peak of six 8-bit codes, at most five channels per million over one code, and less than 0.001 code of mean absolute error. These limits apply to **restored** native output. Driving at a lower internal resolution can soften detail.

### What each frame reuses

These modules lower the cost of a frame without changing the picture. Each one checks the Three revision or the methods it relies on and leaves the standard path in place when they differ.

| Module | What it does |
| --- | --- |
| `src/draw-replay.js`, `src/scene-roster.js`, `src/matrix-roster.js` | Replay unchanged draws and walk the scene and its matrices as flat lists. |
| `src/uniform-pages.js`, `src/light-keys.js` | Pack small uniform blocks into shared buffers and remember the light list hash of passes without lights. |
| `src/shader-demand.js`, `src/late-sky.js` | Skip shading work whose result is multiplied by zero and draw the sky only where no surface covers it. |

Everything on screen is drawn at one moment between the last two physics steps: the car, traffic, train, barriers, residents, walker and tour camera. A pose read directly from the simulation would move unevenly on a 144 or 240 Hz display. `tests/smooth-motion.test.js` checks this.

For a picture comparison with a build from before this change, set `langeais.acc=1/120` in the new build first. Otherwise moving objects appear one physics step behind.

Sending the whole frame in one queue submission was tried and removed. It lowered CPU time, but in Ultra at 850 m, where the GPU sets the pace, it did not raise the frame rate and caused about 27 gaps over 16 ms in most three-second samples, against 2 to 8 without it.

On 22 December 2026, twelve fixed views at 1920 × 1080 (eight in Native, four in Ultra) were compared with `de4c9c0`. At most 0.01% of the pixels in a view differed by more than one 8-bit level.

## Production checks

- The delivery check compared 3,013 glTF accessors in each of two delivery formats with the source models, for 6,026 checks across 90 files. It also checked 246,901 tree records, the navigation manifest and all ten survey and field archives. The seven geometry downloads fell from 61.19 MB to 35.35 MB. The three fields fell from 31.49 MB to 19.67 MB. The new fittings file adds 6.25 MB.
- The precomputed and IndexedDB paths matched the live assembly for 19 house groups, 162 plaza meshes, the plant placements and four façade batches. Both the worker and local collision paths matched 1,732,500 cells and 10,619,529 entries.
- Forced binding refreshes in 14 views found no unexpected changes in 67,786 checks. The production smoke test drove the sunset tour, entered photo mode and returned to driving with working audio, no collisions and no console warnings or errors.
- In 16 fixed native views before and after the changes, 12,321 of 33,177,600 pixels changed. Only 21 pixels differed by more than three 8-bit levels in any channel. The largest difference was 15 levels.
- At the lowest automatic scale on a 1080p output, the mean absolute difference from native was 3.05 levels in the shopping street, 2.43 on the bridge and 0.64 in the rainy cockpit. After returning to native, the largest difference was one level in daylight and zero in the cockpit. The scale changes allocated no new scene attachments. These comparisons cover still frames. They do not measure shimmer in motion.

### Remaining long frames

An extra adaptive run of the new build checked whether the burst at 401–416 m repeated. This follow-up is separate from the four paired runs. The tour averaged 101.45 fps. At 400–499 m it averaged 127.09 fps with a longest interval of 22.5 ms. The cause of the earlier burst remains unknown. The follow-up's only interval over 50 ms lasted 52.6 ms at 1,149 m. Each of the four paired runs of the new build also had at least one such interval between 1,140 and 1,161 m.

A separate diagnostic tour traced seconds 89 through 118 with `QA_WINDOW=89,29`. Chromium recorded a 46.8 ms major garbage collection inside a 56.1 ms game callback at 1,230 m. The next frame interval was 52.5 ms. The reported JavaScript heap went from 289.6 MB to 264.2 MB. This accounts for one hitch on the renderer's main thread. The event can move between runs and other long frames can have different causes.

To investigate, use the tour command above with `QA_WINDOW` set and inspect `timeline.json` alongside `drive.json`. The `drive:` markers include the frame number. The GPU and CPU traces add overhead. Clear the variable before collecting timing results.
