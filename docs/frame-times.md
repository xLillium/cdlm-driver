# Frame timing on the Langeais route

The target is 60 frames per second at 1920 × 1080 on an RTX 2080 Ti. The budget is 1000/60 ms for **each** frame. A good average can hide a hitch. The tests count every animation-frame interval over budget, including camera cuts, rain and traffic. They also report the longest interval, the number over 33.33 ms and the time spent submitting the frame. Browser callbacks are a proxy for presentation. They cannot establish that the monitor presented a new image on every refresh.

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

## Diagnose an outlier

The interval in a row starts at the **preceding** animation-frame timestamp. Inspect that earlier callback, the gap before the next callback and the current delay relative to its timestamp. These values include scheduling effects and should not be added as independent sources of slowdown.

- `QA_WINDOW=78,30` records a 30-second Chromium trace beginning 78 seconds into the drive. The report lists long tasks overlapping a late frame. Overlap alone does not establish a cause. Tracing itself can add time. Results from these runs are diagnostic.
- `QA_PRIOR_TOUR=1` runs the tour once, reloads the same tab, then records a second full drive with a fresh simulation in the same browser process. The first run's summary remains in the output.
- `QA_EAGER_GPU_INFO=1` requests Chromium's early collection of GPU information in the test process. This can isolate browser start-up work. It changes no installed browser settings and cannot be used with the strict timing gate.
- `QA_TELEMETRY=1` samples NVIDIA clocks, memory, temperature and utilization through `nvidia-smi` every half second. The report aligns the device clock to the first animation frame. These values include other GPU clients, so they describe load on the entire device. Run without the sampler for strict results.
- `QA_PROFILE=1` writes a CPU profile. `QA_METRICS=1` attributes execution time and upload volume to individual game systems. Run `node qa/gpu.mjs` separately to collect GPU timestamps. Resolving timing queries can perturb frame pacing.

A forced WebGL2 evening drive recorded a 145.8 ms interval at 95.73 s after a 24.02 s load. The GPU process spent 137.3 ms in `GetDawnInfo` during that gap. Chromium [schedules that work 120 seconds after browser startup](https://chromium.googlesource.com/chromium/src/%2B/6718b706ff100957d755554cec783840a8f1f05b/content/browser/gpu/gpu_data_manager_impl_private.cc). The ordinary tests retain the missed frame. The game itself has no control over this schedule.


On a second launch of the evening route in the same Chromium process, the WebGL2 drive recorded 40 late intervals out of 20,756, with a maximum of 27.8 ms. Its longest interval followed 26.1 ms of work in the game callback near the station. The preceding run in that process had 51 late intervals and a 403 ms maximum. These observations distinguish the two conditions. Neither run met the strict target.
