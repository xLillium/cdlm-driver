# Listening to Langeais

On a secure origin or localhost, start the drive with a key or click. **V** mutes the game. **Pause → Sound** adjusts the master, engine, road and town independently. Arrow keys or the D-pad select a row and adjust a level in five-point steps. Drag a slider for finer adjustments. The browser remembers the mix on this device. The title screen, pause menu, map and photo mode are quiet.

## Sources

Everything below is synthesized at the audio device's own rate. No sampled vehicles, sound libraries or network audio services are involved. The RIVE files define the vehicle and its pivots. Its acoustic specification is an artistic estimate, as are the material responses, dimensions inside the exhaust, vibration frequencies and sound levels.

| Source | Control | Sound and placement | Bus |
| --- | --- | --- | --- |
| RIVE | Simulated RPM, throttle, gear and shift event | Cross-plane V8 firing order with two unequal collectors, chamber reflections, intake, valve noise and transmission. Change to hood or cockpit to hear a different balance. | Engine |
| Tyres | Speed, slip, roughness, speed over setts, fraction of wheels on the deck | Independent left and right patches, stones, tyre squeal, deck resonance and wind | Road |
| Water film | Wetness at the tyres | Tyre hiss continues after the shower stops as the road dries | Road |
| Impacts | Suspension and collision events | Thump and short, irregular panel resonances with level from the hit | Road |
| Wipers | Actual blade position, direction and cockpit view | Rubber sweep and a quiet tap at each reversal | Road |
| Walking | Heel contact in the walker animation | Alternate feet on hard surfaces, grass, gravel or wet pavement. The parked RIVE falls silent. | Road |
| Weather | Rain, roof coverage, night, nearby canopy and camera mode | A wash of street rain, discrete drops on glass and the roof, and a softer breeze after dark | Town |
| Loire, Roumer and the streams along Allée de la Douve | Listener position relative to the river surface and exposed channel lines | Broad current over the main channel and quicker ripples on the small stream | Town |
| Train and crossing | Current carriage position, speed, direction, door and barrier state | Traction, paired axle contacts, brake noise, door air and crossing bell | Town |
| Local traffic | Speed, load, model, direction and distance | Two moving engines and their tyres keep their positions as they pass | Town |

## Signal path

The simulation supplies short control messages about 35–40 times per second. Impacts and shifts are sent on the physics event itself. One `AudioWorklet` generates audio continuously between updates. Controls are smoothed at sample rate. Six reusable contact voices limit overlapping impacts and enforce cooldowns. The four mixer levels use a squared taper. The master has a rounded peak ceiling and a short fade before the device suspends.

Five mono sources are placed relative to the camera. High and Ultra use HRTF panning. A page loaded on Performance uses equal-power stereo. Doppler pitch comes from the source velocity and the car or walker, so swivelling the camera does not bend the note. Distances, wall heights and gaps in fences affect audibility. The street reverb uses twelve horizontal rays and an overhead clearance test to vary the send to a short synthesized stereo impulse response. The response is an acoustic estimate.

## Verification

- `node --test qa/sound.test.js` covers firing rates, shifts, parking, terrain, weather, event limits, persisted settings and block-boundary continuity.
- `node --test qa/acoustics.test.js` covers wall heights, stable vehicle selection, moving pitch, placement and impulse energy. Run `node qa/spatial.mjs` to test actual panners and map placement in Chromium, or add `QA_CAPTURE=1` to hear a train arrive.
- With Vite running, `node qa/sound.mjs` activates the real audio device in Chromium, listens to the output, tests the controls, and verifies the same processor survives repeated pauses.
- Set `QA_CAPTURE=1` for a stereo PCM tap after the master output during a real drive. Captures go under `qa/tmp` and stay out of distribution. To check a listening run, use `ffmpeg -hide_banner -nostats -i drive.wav -af ebur128=peak=true:framelog=quiet -f null -`.
- Use `QA_PARAM=silent` for a comparison run with the audio graph entirely absent. Capture and CPU profiling are separate runs from frame-time checks.
