# What the RIVE sees

[Drive](https://cdlm-driver.vercel.app/?place=gambetta) · [Matched views](https://cdlm-driver.vercel.app/releases/v0.9.0/compare.html) · [Release measurements](releases/v0.9.0/checks.json)

The local six-face camera sees a simplified Langeais, including a depth in metres divided by 256. Its job is to update the moving highlights on the RIVE within a fraction of a millisecond. The actual street is too expensive to render six more times every update. The test harness can afford that cost at a fixed point, so it supplies a reference for each comparison.

## Reproduce a comparison

Start with `npm ci`, `npm run build` and `npm run preview -- --port 4188`. Use a Chromium installation from the locked Playwright version with WebGPU timestamps available. In a separate PowerShell terminal run the following. Repeat with a different output directory and query for every variant. Drop the entire `reflect` parameter for normal play.

```powershell
$env:QA_URL='http://127.0.0.1:4188/'
$env:QA_OUT='qa/tmp/Rref'
$env:QA_PARAM='reflect=ref'
$env:QA_FROZEN='1'
$env:QA_ROLL='1'
$env:QA_FRAMES='72'
$env:QA_REFLECTIONS='1'
node qa/gpu.mjs at1466 at335dusk at1490duskhood at1466Quarter at335duskTyres at1464nightrain at1532nightraincockpit at1466cockpit

$env:QA_OUT='qa/tmp/Rship'
$env:QA_PARAM=''
node qa/gpu.mjs at1466 at335dusk at1490duskhood at1466Quarter at335duskTyres at1464nightrain at1532nightraincockpit at1466cockpit
python qa/light-motion.py --rive Rref Rship

$env:QA_OUT='qa/tmp/Rd0'
$env:QA_PARAM='reflect=ref&fullReference'
node qa/reflectors.mjs at1466 at335dusk motte at1532nightraincockpit at1466cockpit at1490duskhood at1464nightrain
$env:QA_OUT='qa/tmp/RdShip'
$env:QA_PARAM='fullReference'
node qa/reflectors.mjs at1466 at335dusk motte at1532nightraincockpit at1466cockpit at1490duskhood at1464nightrain
python qa/light-reflections.py Rd0 Rd0 RdShip
```

The Python checks need NumPy and OpenCV. Run them from the repository root. Add `&offsetReference&maskReference` to the final capture and use a fresh directory to rebuild the three displaced views. For a cockpit comparison use `QA_CABIN=1` with `at1466cockpit at335duskcockpit at520raincockpit at1532nightraincockpit mottecockpit at1490duskcockpit` and omit `--rive`. `QA_SUBFRAMES=1` draws every 120 Hz step. Leave the lighting switches unset to use [the shipped light transport and ACES](transport.md).

## Isolated switches

`?reflect=ref` selects the previous car path. An explicit list replaces the defaults. The default on WebGPU is `?reflect=shade,detail,flux,glass,cache,mid,soft`. WebGL2 ignores these switches.

| Switch | What changes |
|---|---|
| `shade` | Read both completed sunlight depth maps with their matching transforms. Refresh again after a teleport or large lighting cut. |
| `flux` | Use the main lamp model and convert incoming direct light to diffuse radiance once. |
| `detail` | Retain small triangles in a separate near bin, including paving and kerbs. |
| `glass` | Use Fresnel reflectance and path-length absorption through two interfaces. The assumed index is 1.52. Straight through the pane the original transmission stays 59.5%. |
| `mid` | Read range along the corrected ray and take the midpoint of the two directions. |
| `soft` | Reject the fixed sky return behind surrounding buildings with four samples at the reprojected direction. |
| `cache` | Reuse unchanged site data for the rear, river and valley cameras. Transform and environment updates stay live. |
| `static`, `bare`, `wide` | Separately test removing the local environment, removing the paint fill, or doubling face width from 128 to 256 on High. |
| `refine`, `stable`, `sky` | Test full second correction, depth-gated midpoint or a single uncorrected visibility lookup. |
| `rear`, `split`, `dash` | Test rear-specific occlusion, postponing one close capture on mirror frames or tracing a reflection against the dashboard. These stay optional. |

## Read the evidence

* **Light.** Mean absolute error in log₂(1 + 10 × RGB) after limiting linear HDR channels to 0–32. Each texel is weighted by its solid angle. Six unique locations get equal weight. The second view of metre 1466 is a mirror check only. Wide maps are area-filtered to 128². The independent street view uses the full materials with the RIVE hidden at the exact same eye. It is an internal consistency test. The street itself is an approximation of real Langeais.
* **Placement.** The same error at three additional positions per location, around the bonnet, deck and side glass. Offline bilinear reconstruction clamps to each cube face at a seam. The sky test instead measures the difference in visible sky fraction within the paint highlight band against a blurred mask from displaced geometry. This separates placement from the paint shader.
* **Motion.** Each run has 42 sunlit and 42 rainy frames at 30 Hz. Four 120 Hz physics steps per frame, identical car and camera telemetry. The chase test rejects stale readbacks by comparing the upper 440 rows. It tracks the same rear glass and deck region on all runs. The percentage of tracked luma changes over 12 levels includes genuine reflections, motion, compression and noise.
* **Timing.** Medians of per-view median GPU timestamps. Forced captures exercise all passes even at rest. The live intervals in the release use a separate uncapped drive with audio, traffic, normal scheduling, no readback and no recording. The 16.67 ms goal applies to each of those intervals.
* **Archive.** `gpu/` contains timestamp samples and recorded camera poses. `hdr/` includes the old and new probes and displaced references as little-endian RGBA half floats in WebGPU cube face order, 128² per face. For the displaced set use the shipped cube and the corresponding full street from Rd0. The comparison sheet uses one common display curve for HDR data. The game captures use ACES.
