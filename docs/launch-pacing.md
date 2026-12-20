# Production launch and frame times

This is the earlier 60 Hz comparison. See [WebGPU launch and 120 Hz results](webgpu-driving.md) for the current asset layout, measurements and reproduction steps.

The baseline is `7f7eb575`. Both versions ran locally from separate Vite production previews in headless Chromium 160.0.8195.19 on Windows with an RTX 2080 Ti. The canvas was 1920 × 1080 with `quality=native`, normal traffic and sound. No capture, CPU profiler or GPU timestamp collection was enabled for the timed drives. The 60 Hz budget is 1000/60 ms. The observed display intervals cluster around multiples of 6.94 ms.

## Results at a glance

The 100× goal remains open. Production WebGPU traffic fell from 357.15 to 244.15 MB. At 100 Mbit/s that saved 9.918 s on the measured cold launch. On localhost, the median cold WebGPU launch was 1.955 s slower and the revisit was 2.808 s faster. The renderer still spends roughly 18–20 s preparing lighting and materials.

WebGPU uploaded 89% fewer survey bytes and 79% fewer uniform bytes per frame in the instrumented station drive. Timed runs varied. The final night-rain tour went from 80.54 to 75.31 fps and from 9.40% to 14.94% over budget. See [final WebGPU checks](#final-webgpu-checks) for the full results. The earlier optimization runs below are retained for comparison.

## Scope

The world now requests the palette, water, lighting, paint, survey archives and landmarks during device initialization and vehicle loading. The delivery pass compresses the meshopt GLBs and six map archives. Decoding the latter in one worker returns the original typed-array allocation to the game. The build retains the original files for standalone tools, older clients and the restricted-worker fallback. These alternatives add 125.6 MB to the deployed directory. A normal visit requests one representation per asset.

All landmark tiers still load before play. The near meshes also supply light positions, façade batching, exclusion volumes for planting, sightlines and reflection geometry. Loading a district after those surveys have run would require equivalent authored metadata or rebuilding the dependent results. The existing camera distances, shadow coverage, Photo Mode and Ultra rules remain in force.

The first visit creates two optional IndexedDB records for decoration. The build URL invalidates both. Every visit reconstructs the road network, walking and collision surfaces, geometry buffers and GPU materials. Shader preparation still runs behind the loader. The production compiler yields at 40 ms intervals there, so the cover can update less often during CPU-bound compilation. On Three r187 the production renderer counts physical interleaved buffers and shares the current instance matrix reference with wind animation. Motion transforms still count toward the separate attribute limit.

The paired local runs below compare the original build with the optimized build before the last two binding corrections. The first correction keeps rotating cloud textures on the full update path for reflective windows. The second invalidates a wet surface when the nearest rain shelter changes. A per-view version of the latter fix was also measured and discarded. The bandwidth-limited visit, contact comparison, matched views and additional launch sample include the window fix. The final driving runs and binding checks include both fixes. These runs are reported separately.

Deployment needs the generated `assets/*.glb.gz`, `map/*.bin.mesh.gz` and worker chunks alongside the usual distribution. On disk, all GLBs together went from 166.3 to 70.4 MB on the compressed path. The six survey archives went from 76.7 to 55.2 MB. The network table measures only the files requested during a visit.

## Launch

Two fresh Chromium processes per build and renderer, each followed by a revisit in the same context. The first pair ran before then after, the second pair in reverse. Median measurements in milliseconds, except MB in decimal units. Resource timing counts actual browser transfers. Local preview can resend bodies on revisit. This is a local launch test and does not model a slow network.

| Renderer and visit | Build | MB | World | Materials | Finish | Ready | Enter to submit | Late / 238 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGPU cold | Before | 357.15 | 16526 | 19036 | 1859 | 37422 | 44.1 | 30 |
| WebGPU cold | After | 244.15 | 17702 | 19907 | 1769 | 39377 | 33.1 | 23 |
| WebGPU revisit | Before | 357.15 | 17252 | 18851 | 1295 | 37397 | 36.2 | 20 |
| WebGPU revisit | After | 244.15 | 15129 | 18032 | 1428 | 34589 | 39.9 | 14 |
| WebGL2 cold | Before | 364.44 | 8310 | 7820 | 1915 | 18045 | 14.3 | 0 |
| WebGL2 cold | After | 252.85 | 7821 | 7127 | 2351 | 17299 | 17.3 | 1 |
| WebGL2 revisit | Before | 364.44 | 7621 | 3339 | 593 | 11554 | 13.5 | 0 |
| WebGL2 revisit | After | 252.85 | 6999 | 3142 | 606 | 10747 | 12.8 | 0 |

World runs from navigation to the first sunlight and materials progress label. Materials includes both camera and reflection preparation up to camera focus. Finish includes title preparation and GPU fences. Ready ends when the interactive title can accept input. Submission ends at the first driving callback return after Enter. The last column counts late intervals in the two 120-frame samples. Independent rounding can shift a sum by 1 ms.

### Individual launch times

| Renderer and visit | Before 1 | After 1 | After 2 | Before 2 |
| --- | ---: | ---: | ---: | ---: |
| WebGPU cold | 36956 | 40276 | 38479 | 37889 |
| WebGPU revisit | 35946 | 33919 | 35259 | 38849 |
| WebGL2 cold | 17107 | 17630 | 16968 | 18982 |
| WebGL2 revisit | 11865 | 10399 | 11095 | 11242 |

### Bandwidth-limited cold visit

One additional fresh WebGPU process per build with Chromium download emulation set to 100 Mbit/s, no extra latency, and the same localhost production servers. These results are separate from the unlimited preview samples.

| Build | MB | World ms | Materials ms | Finish ms | Ready ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before | 357.15 | 41156 | 19590 | 1939 | 62685 |
| After | 244.15 | 32260 | 18783 | 1724 | 52767 |

The paired local WebGPU cold launches took longer. World generation and material preparation still dominate when bandwidth is plentiful. The cache reduces repeat work and the smaller transfer helps most when bandwidth is limited. Two local pairs and one throttled pair do not establish population-level performance.

## Driving

One continuous trial per build and route. The guided night-rain tour runs from 0 to 1,578 m. The two shorter trials use the 1,066–1,249 m section at pace 0.85. The wet cockpit has settled rain. The chase camera starts dry at night and toggles rain at 3 and 9 seconds. No collisions or browser errors were recorded. All percentiles and maxima are in ms. CPU p95 covers the game callback including submission.

| Trial | Build | Frames | FPS | p50 | p95 | p99 | Max | Late | Late % | Over 50 | CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGPU tour | Before | 14907 | 80.54 | 13.9 | 20.8 | 27.7 | 41.7 | 1401 | 9.40 | 0 | 14.9 |
| WebGPU tour | After | 15066 | 81.4 | 13.9 | 20.8 | 27.7 | 69.4 | 1185 | 7.87 | 2 | 13 |
| WebGPU wet cockpit | Before | 857 | 66.38 | 13.9 | 20.9 | 27.9 | 34.7 | 235 | 27.42 | 0 | 21.6 |
| WebGPU wet cockpit | After | 1101 | 85.19 | 13.8 | 20.8 | 20.9 | 21 | 89 | 8.08 | 0 | 13.9 |
| WebGPU weather changes | Before | 893 | 75.56 | 13.9 | 20.9 | 27.8 | 27.9 | 164 | 18.37 | 0 | 19.4 |
| WebGPU weather changes | After | 1104 | 93.35 | 7 | 20.8 | 20.9 | 21 | 75 | 6.79 | 0 | 12 |
| WebGL2 wet cockpit | Before | 1701 | 131.62 | 7 | 13.9 | 14 | 14 | 0 | 0.00 | 0 | 6.7 |
| WebGL2 wet cockpit | After | 1460 | 113.03 | 7 | 13.9 | 14 | 27.7 | 7 | 0.48 | 0 | 9.7 |
| WebGL2 weather changes | Before | 1678 | 142.05 | 6.9 | 7 | 13.8 | 20.8 | 1 | 0.06 | 0 | 6.6 |
| WebGL2 weather changes | After | 1138 | 96.28 | 7 | 14 | 20.9 | 27.7 | 37 | 3.25 | 0 | 11.7 |

### WebGL2 repeat

Both routes ran again with the updated build first. These samples are listed separately to show the run-to-run variation.

| Trial | Build | Frames | FPS | p50 | p95 | p99 | Max | Late | Late % | Over 50 | CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGL2 wet cockpit | Before | 1479 | 114.51 | 7 | 13.9 | 14 | 20.9 | 5 | 0.34 | 0 | 10.7 |
| WebGL2 wet cockpit | After | 1532 | 118.54 | 7 | 13.9 | 14.1 | 20.9 | 15 | 0.98 | 0 | 10.1 |
| WebGL2 weather changes | Before | 1610 | 136.3 | 6.9 | 13.8 | 13.9 | 20.9 | 4 | 0.25 | 0 | 7.2 |
| WebGL2 weather changes | After | 1442 | 122.15 | 7 | 13.9 | 14 | 27.8 | 7 | 0.49 | 0 | 10.1 |

## Rain transitions

Intervals end at the next animation callback. For each action the columns give callback CPU time, the following interval and the worst interval starting in the next 500 ms. For the original build the first changed rain value identifies the callback. The updated harness records the event row directly. Only the two events reached before the route endpoint are included.

| Renderer | Build | On CPU | On next | On max | Off CPU | Off next | Off max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGPU | Before | 14.8 | 13.9 | 21 | 9.3 | 13.8 | 27.9 |
| WebGPU | After | 14.3 | 13.8 | 20.9 | 8.2 | 13.8 | 20.9 |
| WebGL2 | Before | 5.5 | 7 | 7.1 | 4.2 | 7 | 7.1 |
| WebGL2 | After | 9.6 | 7 | 20.7 | 7.1 | 6.9 | 20.9 |
| WebGL2 repeat | Before | 9 | 6.9 | 20.9 | 4.8 | 7 | 20.9 |
| WebGL2 repeat | After | 9.5 | 7 | 14.1 | 7.4 | 7 | 13.9 |

## Diagnostics

Separate runs with `QA_METRICS=1` and `QA_TRACE=1` on the same chase route. Uploaded bytes are per frame. The graph probe counts synchronous node builds above 0.5 ms.

| Renderer | Build | Mean survey | p95 survey | Max survey | Mean uniforms | p95 attribute ms | Graphs | Pipelines |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGPU | Before | 507585 | 2064648 | 4361100 | 708522 | 1.3 | 0 | 0 |
| WebGPU | After | 57572 | 586968 | 1346388 | 147163 | 0.6 | 0 | 0 |
| WebGL2 | Before | 2 | 0 | 2112 | 63380 | 0.1 | 3 | 0 |
| WebGL2 | After | 2 | 0 | 2112 | 63222 | 0.1 | 3 | 0 |

Separate WebGPU timestamp runs request 60 frames per view. The sample counts reflect resolved queries. Per-pass p95 values are not additive.

| Camera | Samples before | Samples after | Total before | Total after | Street before | Street after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `at1066night` | 59 | 56 | 8.107 | 8.091 | 4.310 | 4.277 |
| `at1115nightrain` | 59 | 50 | 8.130 | 8.377 | 4.061 | 4.360 |
| `at1180nightraincockpit` | 52 | 48 | 9.487 | 10.053 | 5.402 | 5.728 |
| `at1466nightrain` | 37 | 35 | 14.256 | 14.208 | 10.066 | 10.206 |

The street index cache can reuse the head and tail of an earlier selection around a changed middle. Up to 24 intervening runs draw from the resident prefix in the original order. This trades more indexed draws for fewer large uploads. The depth and colour passes consume the same selection. Static foliage and bank plantings can reuse bindings until the versioned streams change. Wetness used by paths, gravel and slopes now updates per view.

In the first optimized tour, two late intervals (62.4 and 69.4 ms) followed 52.7 and 70.1 ms callbacks around 1,154 and 1,186 m. Both callbacks included a paint capture. Shader and texture counts stayed flat. No new pipelines were created in the separate instrumented tour. A Chromium trace of seconds 95–113 caught a 41.24 ms major garbage collection, reducing the JS heap from 293.8 to 266.9 MB. Frame 9007 began after a 42.5 ms gap between callbacks near 1,143 m. Within the 1,130–1,220 m section the maximum measured paint update was 1.2 ms. The two long callbacks did not recur in the trace, so their exact cause is unresolved.

## Intermediate WebGPU checks

Window reflections were checked independently in one new Chromium process. The title became interactive in 37547 ms on the first visit and 34985 ms on revisit. The table uses the same routes as the first comparison.

| Trial | Frames | FPS | p50 | p95 | p99 | Max | Late | Late % | Over 50 | CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| tour | 13608 | 73.52 | 13.9 | 20.9 | 27.8 | 97.2 | 2347 | 17.25 | 4 | 17.8 |
| wet cockpit | 779 | 60.28 | 13.9 | 27.7 | 27.9 | 41.7 | 303 | 38.90 | 0 | 23.8 |
| weather changes | 676 | 56.27 | 14 | 27.8 | 34.8 | 249.9 | 312 | 46.15 | 2 | 26.1 |

Rain on and off took 28 and 24.3 ms of CPU time in the action callbacks. The next frame intervals were 27.7 and 20.8 ms. The worst intervals within 500 ms were 27.8 and 34.8 ms.

Both intervals above 50 ms on the weather route preceded the first weather action. At 0.229 s a 69.4 ms interval included 58.9 ms between game callbacks. At 2.604 s a 249.9 ms interval included a 234.7 ms gap. The trace-free timings cannot attribute these gaps to the driver, garbage collection or system scheduling.

The 185.09 s per-view shelter trial was slower than the baseline and the first optimized run. Four frames crossed 50 ms. Their positions and timing are below. The gap is measured from the end of one game callback to the beginning of the next. All four passed without a change in program, geometry or texture counts. The earlier GC trace is a clue, but these particular pauses were untraced.

| Location, m | Interval, ms | Preceding CPU, ms | Between callbacks, ms |
| --- | ---: | ---: | ---: |
| 134.94 | 62.6 | 6.7 | 55.8 |
| 972.36 | 55.5 | 10.9 | 51.2 |
| 1089 | 97.2 | 10 | 90.8 |
| 1141.82 | 69.4 | 65.9 | 0.6 |

The historical 56–62 ms rain-toggle hitch did not recur on the baseline or any of the candidate builds in the station test. Neither these runs nor the changes establish that occasional hitches are gone. WebGL2 results were variable, with slower switching in both trials. The 16.67 ms WebGPU p95 target remains unmet.

### Wet cockpit control pair

Given the variation in frame times, a fresh baseline ran immediately before another per-view shelter sample. The route and settings match the wet cockpit above. No other QA sessions ran concurrently.

| Build | Frames | FPS | p50 | p95 | p99 | Max | Late | Late % | Over 50 | CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Before | 1007 | 77.92 | 13.9 | 20.8 | 20.9 | 27.9 | 99 | 9.83 | 0 | 16.1 |
| Per-view shelter | 670 | 51.84 | 20.8 | 27.8 | 34.8 | 41.7 | 417 | 62.24 | 0 | 24.9 |

## Final WebGPU checks

The final implementation keeps the five shelter uniforms local and increments a version when the camera’s nearest portal changes. This allows unchanged wet street draws to keep their object bindings. The table repeats the original baseline for clarity. These were separate runs on a shared workstation. The last production build took 6 min 15 s compared with 30.2 s earlier, and the unit suite took 94.7 s compared with 20.9 s. The runs measure observed frame times, with no attempt to adjust for changing host load.

| Trial | Build | Frames | FPS | p50 | p95 | p99 | Max | Late | Late % | Over 50 | CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| tour | Before | 14907 | 80.54 | 13.9 | 20.8 | 27.7 | 41.7 | 1401 | 9.40 | 0 | 14.9 |
| tour | Final | 13940 | 75.31 | 13.9 | 20.9 | 27.9 | 90.4 | 2082 | 14.94 | 4 | 16.2 |
| wet cockpit | Before | 857 | 66.38 | 13.9 | 20.9 | 27.9 | 34.7 | 235 | 27.42 | 0 | 21.6 |
| wet cockpit | Final | 942 | 72.77 | 13.9 | 20.9 | 27.8 | 118 | 189 | 20.06 | 1 | 20.5 |
| weather changes | Before | 893 | 75.56 | 13.9 | 20.9 | 27.8 | 27.9 | 164 | 18.37 | 0 | 19.4 |
| weather changes | Final | 730 | 61.84 | 13.9 | 21 | 27.9 | 34.8 | 312 | 42.74 | 0 | 22.5 |

The final rain-on and rain-off callbacks took 32.2 and 11.6 ms. The next frame intervals were 34.8 and 6.9 ms. The worst intervals within 500 ms were 34.8 and 27.8 ms.

The wet cockpit’s 118 ms interval at 1,067.15 m included a 109.4 ms gap after a 10.4 ms callback. The rain-toggle run had no intervals above 50 ms, but its rain-on callback took 32.2 ms and the next interval reached 34.8 ms. The change did not eliminate transition hitches.

The final tour had the following intervals above 50 ms.

| Location, m | Interval, ms | Preceding CPU, ms | Between callbacks, ms |
| --- | ---: | ---: | ---: |
| 143.25 | 62.5 | 9.2 | 53.7 |
| 999.35 | 90.4 | 13.7 | 70 |
| 1153.14 | 55.6 | 16.6 | 0.7 |
| 1154.5 | 62.6 | 47.5 | 6.7 |

## Visual and runtime checks

Three’s full-update comparison covered 54,110 reuses on 197 objects, with 0 unexpected changes. The worker and restricted-worker runs matched all 1,732,500 collision cells, 10,619,529 triangle entries and subcell masks. Fresh and cached WebGPU visits returned identical placement signatures across the five sample districts.

The 14 matched WebGPU views cover the wet cockpit, Photo Mode, walking and district changes. Across 29,030,400 pixels, 2,577 (0.009%) differed by more than three levels in any channel. The mean maximum absolute channel difference was 0.0105 on the 0–255 scale. The peak difference was 56. Rendered output differs slightly. Source mesh and survey data were independently checked byte for byte.

The binding replay compares each proposed reuse with a full Three update. It exercises time, weather and quality changes, including shadow draws, and caught stale local uniforms for wet ground, reflective windows and the nearest shelter. The standard deployment check with WebGPU hidden passed WebGL2 startup, driving, Photo Mode and a night district change. It recorded one expected fallback notice and no errors.

## Reproduction

Follow [Frame times](frame-times.md) for the Playwright launch flags and sampling protocol. Set `QA_URL` to the production preview and use a separate `QA_OUT` for every run. Use `QA_PARAM=quality=native` for WebGPU and `QA_PARAM=webgl&quality=native` for the fallback. Clear other QA variables between cases.

- Run `node qa/startup.mjs` for each pair of visits. Pass the directories to `node qa/startup-report.mjs`. Use `QA_MBIT=100` and `QA_VISITS=1` for the separate bandwidth experiment.
- Run `node qa/drivetime.mjs` with `QA_TOUR=1` and `QA_WEATHER=nightrain` for the guided trip. Use `QA_WINDOW=95,18`, `QA_METRICS=1` and `QA_TRACE=1` only for the separate diagnostic.
- For the cockpit use `QA_FROM=1066`, `QA_TO=1249`, `QA_VIEW=cockpit`, `QA_WEATHER=nightrain` and `QA_DURATION=62`.
- For weather changes use the same endpoints, clear `QA_VIEW`, set `QA_WEATHER=night`, `QA_EVENTS=3/weather,9/weather` and `QA_DURATION=20`.
- For the timestamp table run `node qa/gpu.mjs at1066night at1115nightrain at1180nightraincockpit at1466nightrain`.
- Run `node qa/site-bindings.mjs` to compare full and shared draws. Use `QA_FITTINGS=1 QA_CONTACT=1` with the startup script to compare two visits. For the worker fallback, clear `QA_FITTINGS` and set `QA_NO_WORKER=1`, `QA_CONTACT=1` and `QA_PARAM=webgl&quality=ultra`.
