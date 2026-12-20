# WebGPU pipeline preparation

The production loader starts a bounded queue of render pipeline requests on the game's device while the town is assembled. It retains the pipeline handles through the first driving, reflection, mirror and mist passes. Chromium can reuse compiler results when Three requests the same descriptors. A browser without that cache can do extra work.

The 495,221-byte archive contains 132 driving and 108 reflection pipeline descriptors, including WGSL and layouts. It stores no GPU binaries, textures, live uniform values or cached Three node states. The generator checks that it can reconstruct the exact shader text, including the temporary names. The game never draws with the speculative handles. Three still builds every live graph, creates bindings from the current objects, and compiles the actual pipeline for each pass. This matters because the street camera uses multiple render targets and clustered lighting, while reflected views use a different fragment program.

The queue runs on Three r187 for the standard four-sample High and Native configurations with reversed depth. It skips compatibility mode, reported fallback adapters, explicit transport experiments, data saver and machines reporting fewer than 12 logical processors. Up to 12 requests run concurrently. Network and decoding failures leave the normal compile path available, as does a download that finishes after the live pass is set up. A device validation error stops additional requests. The loading pass releases all held references after draining any outstanding pipeline creations.

## Updating the archive

1. Make a production build of the new shaders and serve its preview locally.
2. Set `QA_URL` to that preview and run `node qa/webgpu-warmup.mjs`. An optional positional filename writes a comparison archive elsewhere. The capture ignores the previous archive, records the live WebGPU calls and checks both camera layouts.
3. Use `node qa/webgpu-warmup.mjs --check` to compare the live descriptors with the saved archive without updating it. The check expands both dictionaries and compares all layouts, shader sources and duplicate counts. Concurrent asset loads can change the capture order and the compressed byte count.
4. Run `node --test tests/webgpu-warmup.test.js tests/startup.test.js`. Rebuild to ship the new archive. Vite places it in the assets directory with a content hash.

Regenerate after material, lighting, vertex layout, depth or attachment changes. An old archive cannot replace a live shader. It can cost time by warming descriptors the game no longer requests.

## Measuring the effect

Use the production startup harness at 1920 × 1080 with `QA_PARAM=quality=native`. For a control on the same build, have the test page return `{}` for `**/webgpu-warmup*.gz`. Use a fresh browser process for each first visit. Measure from navigation to the interactive title as well as the interval from sunlight preparation to camera focus. CPU contention can lengthen assembly even when the final compilation stage gets shorter.

One local pair in Chromium 160.0.8195.19 on Windows with an RTX 2080 Ti and Ryzen 7 3800X gave the following timings in milliseconds. Each process visited twice. Both used the same production preview files. The control server returned the empty object at the archive URL.

| Visit | Prefetch | World | Materials | Ready | Enter to submit | First callback CPU | Worst interval |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First | Off | 14,269 | 19,492 | 35,534 | 32.3 | 23.0 | 37.5 |
| First | On | 17,634 | 9,426 | 28,664 | 37.4 | 26.7 | 30.0 |
| Revisit | Off | 13,945 | 17,430 | 32,713 | 22.4 | 20.2 | 30.1 |
| Revisit | On | 18,635 | 10,142 | 30,192 | 32.2 | 22.4 | 30.0 |

Overlapping compilation saved 6.87 seconds to the title on the first visit and 2.52 seconds on revisit. Enter to first submission was slower in both samples. With either setting 91 of 119 first-visit driving intervals and 89 of 119 revisit intervals exceeded 8.33 ms. The short driving samples do not establish a change in sustained frame rate. This trial fell short of both 100× faster preparation and 120 fps.

A separate instrumented launch matched all 240 archived descriptors against the live requests. All 240 speculative compilations completed under the loader. The counts of 374 renderer graph builds and 323 render pipeline requests stayed unchanged over the first 100 animation frames after Enter. This check covers startup and the initial driving view.
