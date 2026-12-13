# Free-roam preview 0.1.0

Tested on 13 December 2026 with Node 22.14 and Chromium. The playable files are in [public](../public). The [map manifest](map-release.json) records the exact 12 layers used by the game.

| Check | Result |
| --- | --- |
| `npm run build` and `npm test` | Vite production build succeeded. All 33 tests passed. |
| [Road network and drives](streets.json) | 157,850 centre-line samples on 102,429.73 m of public ways. All nine simulated drives arrived without a collision or reset. Kerb contacts are counted separately. |
| [Route pilot](../qa/tours.mjs) | All six traffic seeds finished the approach to the château with no impacts, including wet and dry runs. |
| [Raised deck](deck.json), [towpath](towpath.json) and [rail](railway.json) | Separate road and walking surfaces checked. Minimum sampled clearance at the towpath was approximately 5.49 m. |
| [Château](castle-walk.json) and [addresses](address-navigation.json) | Simulated walk to the keep. All 2,167 address markers have a routable public approach. |
| [Chromium controls](../qa/play.mjs) | Passed at 1920 × 1080 on WebGPU and WebGL2. Tested the title, acceleration, cockpit, wet weather, map search for “champ”, travel to Allée du Champ de la Motte, walking, recovery, controls and photo mode. No page or console errors in these runs. |
| [Capture manifest](evidence.json) | Six desktop states and one mobile viewport produced nonblank frames after the game became ready. The mobile check was browser emulation. |

Three of the simulated drives cover the south approach to the château (1,552 m), the château to Champ de la Motte (1,351 m) and the return to the château (1,642 m). The one-way network gives different routes uphill and downhill.

The tests cover selected drives, not a manual inspection of every street. The browser runs measured short intervals with other checks running. The rainy cockpit snapshots reported 38 fps on WebGPU and 47 fps on WebGL2. These are individual samples. Sustained 1080p60 remains unverified.

## Repeat the browser check

Install the npm dependencies and Playwright's Chromium. In one terminal run `npm run dev -- --port 5188 --strictPort`. From another PowerShell terminal run the following.

```powershell
$env:QA_W = '1920'
$env:QA_H = '1080'
$env:QA_OUT = 'qa/tmp/webgpu'
node qa/play.mjs
$env:QA_PARAM = 'webgl'
$env:QA_OUT = 'qa/tmp/webgl'
node qa/play.mjs
Remove-Item Env:QA_PARAM
```

Check the reported backend on the first run because an unsupported adapter will select the fallback. The generated images stay in the ignored QA directory. The [archived captures](free-roam-01) were made using the state hooks after the asynchronous game load completed.
