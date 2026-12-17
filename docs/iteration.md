# A smaller test loop

These tools answer two questions before opening a long log. Did a shipped drive miss its budget? Were two WebGPU captures actually comparable?

## Publishing comparisons

After preparing a standard release page and its numbered stills, run `node scripts/release-gallery.mjs v0.9.38` with the new tag. FFmpeg creates small thumbnails. The page keeps its original URL and the searchable [gallery](https://cdlm-driver.vercel.app/releases/) picks up the new version. Run the command without a tag to refresh the index from the [release guide](releases/README.md) without rewriting a page.

Motion is optional. Before indexing, add a [motion.json](../public/releases/v0.9.38/motion.json) entry per view, using `null` for stills. Each MP4 holds two side-by-side 960 × 540 crops from matched native 1080p captures, before on the left. Match the replay tick, camera and crop at every frame. Preserve the capture rate, omit sound, and check the first and last frame in the player. Keep full-resolution WebPs for still inspection. Footage playback speed is independent of performance measurements.

## Inspecting wet reflections

Run `npm run dev` in the game checkout, then [open the wet road at the château](http://127.0.0.1:5188/?qa&quality=native&place=chateau&rain&wetView=source) on WebGPU High. Drag the top slider to move the boundary between the finished picture on the left and the diagnostic on the right. Try the same bend while moving, the [cinema car park](http://127.0.0.1:5188/?qa&quality=native&place=cinema&rain&wetView=surface) and [the bridge at night](http://127.0.0.1:5188/?qa&quality=native&place=bridge&rain&night&wetView=rejection). The diagnostic covers wet street materials. The river, glass, paint and other pixels outside this pass appear in dim grey.

| `wetView` | What the colours tell you |
|---|---|
| `source` | Green shows the screen-space contribution. Blue shows the fallback from ambient light, sky and distant colour. Teal mixes both. Even a perfect hit keeps 5% fallback. |
| `confidence` | Black through white shows the product of depth agreement, screen-edge fade and hit eligibility, before the 95% limit. |
| `surface` | Violet to yellow shows the final reflection blend weight from 0 to 0.89, including water coverage, grazing angle and weather. |
| `roughness` | Cyan to coral shows the sky reflection roughness from 0.145 in pooled water to 0.38 over thin film. |
| `rejection` | Blue means no candidate. Green means all three factors are at least 0.99. Otherwise the weakest factor sets the colour. Red marks depth, amber marks the screen edge and purple marks the sampled surface. Partial losses can still leave visible reflections. |

Use `&wetSplit=0&bare` for full-frame evidence without the diagnostic controls. A split of 100 restores the normal picture for comparison. For a dry control, omit `rain`. Inspect the area below the sign and the windows at the bend separately. A stable hit with flickering brightness calls for a surface or lighting check. A colour change at a silhouette calls for checking rejection and the fallback first.

The diagnostic reads a second half-float attachment at the camera resolve. It shares the live depth grid and jitter, and colours the image after grading. It samples a single observation while the finished image includes temporal history. The extra attachment costs about 16 MiB at 1080p. Use normal driving without `wetView` for performance measurements. The inspector requires `qa`, an accepted view name and WebGPU. The transport buffer viewer takes precedence. Photo Mode and the Performance preset bypass this display.

## Start with the short report

```sh
node qa/brief.mjs
node qa/brief.mjs v0.8.0 v0.9.0
node qa/brief.mjs qa/tmp/myDrive/drive.json
```

With no argument this selects the newest release with driving measurements. Use `--all` for the history or `--json` for machine-readable results. A question mark means the run did not record scene scale. The displayed budget rounds to 16.67 ms. The gate uses the recorded 1000/60 ms. A miss remains a miss, including the first frame. Use [the version index](releases) to open the individual route, experiment or slow frame.

## Compare one rendering change

Install the game dependencies from the lockfile. Use Python with NumPy and OpenCV, plus Chromium from the locked Playwright version. Serve one local build in the usual way. The harness defaults to port 5188. For the production build set `QA_URL` to its local preview address with a trailing slash. Avoid running two GPU jobs at once.

```sh
python qa/pair.py oldGlass newGlass --rive --capture reflect=ref default
python qa/pair.py oldGlass newGlass --rive
```

The first command runs both settings of the same build. The second rechecks the saved data without starting Chromium. Pick new run names for fresh captures. The two values after `--capture` are query strings without a leading question mark, or `default`. The output is under `qa/tmp/<name>/`. The candidate contains a `vs-<reference>.json` with every pass, changed pixel counts and the motion measurements. Inspect the same PNG or drive frame on both sides before judging the result.

* **World.** Omit `--rive` to use six views with normal capture cadence. Use this for [lighting](transport.md) and changes that can alter the background.
* **RIVE only.** `--rive` checks eight views with forced local captures and tracks the rear glass and deck during motion. Changes to the top 440 rows of the chase image above a mean 0.25 luma levels invalidate the comparison.
* **Cockpit.** `--cabin` uses six mirror and windscreen views. Add `--subframes` to draw every 120 Hz physics step. Use the same options on replay.

The tool checks 1920×1080 at native scale and 4× MSAA, sample counts, camera, clock, motion, contacts and the recorded capture protocol. Older files without the protocol are labelled. Keep the 84 recorded frames and the 72 GPU samples per new view separate from live frame pacing. The short output shows medians of view medians and the three largest pass changes. Pass medians need not sum to the total. Motion jumps include legitimate reflections and lighting changes.

Use `node qa/drivetime.mjs` separately to test actual play. A GPU pass time cannot certify the live 60 fps target. Keep the full record for the release. Open individual records when distances, scene scale, quality or slow frames matter.

## Test the report itself

```sh
npm test
python qa/context-audit.py
```

The second command uses `tiktoken` and the `o200k_base` vocabulary. It reads the published v0.2.0–v0.9.0 evidence in this repository. It independently groups the shipping runs and decodes the text printed by the CLI. [The recorded results](releases/v0.9.1/audit.json) distinguish the raw reports, selected columns and short output. Only the listed timing and reliability facts are tested. Keep the raw data for anything else.
