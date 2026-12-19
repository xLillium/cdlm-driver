# Langeais trailer production

For the second film, **Detour**, see the [new cut and rebuild instructions](odyssey/README.md). The instructions below reproduce the first edit.

The [brief](BRIEF.md) and [edit notes](BEATS.md) describe the story and cues. The [delivery folder](../../artifacts/trailer/) holds the films and [credits](../../artifacts/trailer/CREDITS.md).

## Rebuild on Windows

Run these commands from the project root. The game uses its installed Vite, esbuild and Playwright packages. This production used Node 22, Chromium with WebGPU acceleration, FFmpeg and ffprobe 8.1, Python 3.13 with NumPy and SciPy, the Windows fonts Georgia and Bahnschrift, and the canvas package installed below. The scratch folder uses about 15 GB on the same volume as the project.

The original capture froze the game renderer used in v0.9.36. Building again uses the current checkout. The capture renders locally through Playwright's request interception. The local page can report that its realtime audio worklet is unavailable. The audio pass runs separately from the captured telemetry.

```powershell
npm install --prefix artifacts/tmp/rive-film @napi-rs/canvas@1.2.1
node node_modules/vite/bin/vite.js build --outDir artifacts/tmp/rive-film/build --logLevel warn
node scripts/trailer/render.mjs
node scripts/trailer/conform.mjs
node scripts/trailer/titles.mjs
python scripts/trailer/instruments.py
python scripts/trailer/score.py
node scripts/trailer/foley.mjs
python scripts/trailer/mix.py
node scripts/trailer/finish.mjs master
node scripts/trailer/finish.mjs hd
node scripts/trailer/finish.mjs social
node scripts/trailer/press.mjs
```

The instrument script fetches the individual samples from a pinned GitHub tree and verifies their Git object hashes. Later runs use the local cache. The encoder uses NVENC on the master and x264 for both HD copies. Set `$env:SOFTWARE='1'` before the master pass to use x264 on a machine without NVENC.

## Revise a shot

Edit [timeline.mjs](timeline.mjs) and run `node scripts/trailer/render.mjs ink topcard` with the names of the changed shots. Run the conform, title, sound and encode passes again. The sum of the durations must remain 3,600 frames. The score and location cues use fixed sample times.

The conform step validates each shot, rejects collisions and links the frames into sequence order under the scratch folder. It compares the take definition in the recorded telemetry with the timeline. It does not copy the full picture data a second time.

`node scripts/trailer/titles.mjs --proof` renders representative frames with type. `node scripts/trailer/finish.mjs test` renders the first eight seconds. The master uses a Rec. 709 transform and the HD conversions use Lanczos scaling. All three films carry the same stereo AAC program and place the MP4 index at the beginning of the file.

## Verify the deliveries

```powershell
python scripts/trailer/verify.py artifacts/trailer/Langeais-1440p60.mp4
python scripts/trailer/verify.py artifacts/trailer/Langeais-1080p60.mp4
python scripts/trailer/verify.py artifacts/trailer/Langeais-X-1080p30.mp4
```

The checks decode every frame, measure consecutive luminance differences by shot and verify stream length, cadence, color tags, audio format and MP4 index placement. Run the verifier without arguments to inspect the full source sequence before encoding. The contact sheet is extracted from the encoded master.
