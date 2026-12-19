# Rebuild Detour

See the [brief](BRIEF.md), [edit notes](BEATS.md), [cut list](timeline.mjs) and [deliveries](../../../artifacts/trailer-final/CREDITS.md). The 29-shot edit goes in its own output directory. The scripts share the camera, simulation, sample library, type, mix and finishing code with the original trailer.

The capture used the version 0.9.37 game with WebGPU on Windows. The browser's live worklet is unused. The offline synth renders sound from the recorded telemetry. The device renders every frame on a fixed clock, including the variable speed shots. To reproduce a historical build, use the matching game sources. A fresh build uses the current checkout.

Run in PowerShell from the project root using the tools in the [production setup](../README.md). The native master and the optional HEVC file use NVIDIA hardware encoding. With no NVIDIA card, set `$env:SOFTWARE='1'` for the master and omit the HEVC job. The optical pass and proof scripts also need Pillow.

```powershell
$env:CUT='odyssey'
$env:TRAILER_OUT='artifacts/trailer-final'
$env:TRAILER_PRESET='medium'
npm install --prefix artifacts/tmp/rive-film @napi-rs/canvas@1.2.1
node node_modules/vite/bin/vite.js build --outDir artifacts/tmp/odyssey/build --logLevel warn
node scripts/trailer/render.mjs --odyssey
node scripts/trailer/conform.mjs
node scripts/trailer/titles.mjs
python scripts/trailer/instruments.py
python scripts/trailer/score.py
python scripts/trailer/odyssey/music.py
node scripts/trailer/foley.mjs
python scripts/trailer/mix.py
python scripts/trailer/odyssey/optics.py
node scripts/trailer/finish.mjs master
node scripts/trailer/odyssey/deliver.mjs hd social hevc
node scripts/trailer/press.mjs
Get-ChildItem -LiteralPath $env:TRAILER_OUT -Filter '*.mp4' | ForEach-Object {
  python scripts/trailer/verify.py $_.FullName
  if ($LASTEXITCODE) {throw "Decode failed for $($_.Name)"}
}
Remove-Item -LiteralPath Env:CUT,Env:TRAILER_OUT,Env:TRAILER_PRESET
```

With a cached first score, copy the first cut's `score.wav` into `artifacts/tmp/odyssey/source-score.wav` in place of running the instrument and score scripts. The new orchestration is printed by [music.py](music.py). All location cues live in [sound.py](sound.py).

Use `node scripts/trailer/render.mjs --odyssey applause anglade` to recapture only selected takes. The conform step checks every recorded pose count, the take definitions and the game's collision counts before linking the frames. Reprint sound when camera or simulation timing changes. Use `python scripts/trailer/odyssey/optics.py --test` for side-by-side lens proofs. Retarget the tracked lamps in that script when changing the opening, the café, or the drift.

The two H.264 sharing copies use separate x264 analysis passes. The HEVC copy preserves the native resolution. The size check is against 100,000,000 bytes for each upload copy. The stereo track on all three is copied from the master.
