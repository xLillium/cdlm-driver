# WebGPU pipeline preparation

The production loader starts a bounded queue of render pipeline requests on the game's device while the town is assembled. It retains the pipeline handles through the first driving, reflection, mirror and mist passes. Chromium can reuse compiler results when Three requests the same descriptors. A browser without that cache can do extra work.

`src/webgpu-warmup.gz` holds the driving and reflection pipeline descriptors of High and Native, including WGSL and layouts. `src/webgpu-warmup-ultra.gz` holds only what Ultra adds: its own shader lines and descriptors, and the order of its queue across both files. High and Native never download it. Ultra downloads both. They store no GPU binaries, textures, live uniform values or cached Three node states. The generator checks that it can reconstruct the exact shader text, including the temporary names. The game never draws with the speculative handles. Three still builds every live graph, creates bindings from the current objects, and compiles the actual pipeline for each pass. This matters because the street camera uses multiple render targets and clustered lighting, while reflected views use a different fragment program.

The queue runs on Three r187 for the standard four-sample High, Native and Ultra configurations with reversed depth. It skips compatibility mode, reported fallback adapters, explicit transport experiments, data saver and machines reporting fewer than 12 logical processors. Up to 12 requests run concurrently. Network and decoding failures leave the normal compile path available, as does a download that finishes after the live pass is set up. An absent Ultra file, or one split from a different capture of the shared archive, leaves Ultra on the normal compile path. A device validation error stops additional requests. The loading pass releases all held references after draining any outstanding pipeline creations.

## Staleness guard

Each archive records a fingerprint of the sources it was captured from. `node scripts/verify-fast.mjs` fails when either file is missing or unreadable, when a fingerprint no longer matches the tree, or when the Ultra file belongs to another capture. The fingerprint covers:

- every `.js`, `.mjs` and `.json` module in `src` that imports `three/tsl` or `three/webgpu`, mentions WGSL or constructs a material;
- everything those modules import from `src`, directly or indirectly, except the loader `src/webgpu-warmup.js`;
- `vite.config.js`;
- the installed Three revision.

Line endings, the project's location and file times do not affect it. The import closure is deliberately broad, so some edits that leave the WGSL unchanged also ask for a new capture. Models and textures under `public` are not covered; regenerate after changing their materials or vertex attributes.

## Updating the archives

Do this once shader work is finished.

1. `npm run build`
2. `npx vite preview --host 127.0.0.1 --port 4173`
3. In another shell, `QA_URL=http://127.0.0.1:4173/ node qa/webgpu-warmup.mjs`, or in PowerShell `$env:QA_URL='http://127.0.0.1:4173/'; node qa/webgpu-warmup.mjs`. The capture loads Native and then Ultra, ignores the previous archives, records the live WebGPU calls, checks both camera layouts and writes both files. An optional positional filename writes comparison archives elsewhere, the Ultra one with an `-ultra` suffix.
4. `node qa/webgpu-warmup.mjs --check` compares the live descriptors with the saved archives without updating them. It expands the dictionaries and compares all layouts, shader sources and duplicate counts. Concurrent asset loads can change the capture order and the compressed byte count.
5. `node scripts/verify-fast.mjs` and `node --test tests/webgpu-warmup.test.js tests/startup.test.js`, then rebuild to ship the new files. Vite places them in the assets directory with a content hash.

The fingerprint describes the working tree at capture time, so the preview must have been built from that tree. An old archive cannot replace a live shader. It can cost time by warming descriptors the game no longer requests.

## Measuring the effect

Use the production startup harness at 1920 × 1080 with `QA_PARAM=quality=native`. For a control on the same build, have the test page return `{}` for `**/webgpu-warmup*.gz`. Use a fresh browser process for each first visit. Measure from navigation to the interactive title as well as the interval from sunlight preparation to camera focus. CPU contention can lengthen assembly even when the final compilation stage gets shorter.

On 22 December 2026, one browser process per row visited twice, starting with an empty profile. Times run from navigation to the title, in seconds. The old build is `de4c9c0`, whose archive and town bake were both out of date. These are single samples.

| Quality | Visit | Old build | New archives and town bake |
| --- | --- | ---: | ---: |
| Native | First | 37.8 | 28.2 |
| Native | Second | 36.1 | 29.0 |
| Ultra | First | 37.0 | 30.5 |
| Ultra | Second | 30.4 | 27.3 |

The figures below were measured on an older build and an older archive, at Native quality only.

One local pair in Chromium 160.0.8195.19 on Windows with an RTX 2080 Ti and Ryzen 7 3800X gave the following timings in milliseconds. Each process visited twice. Both used the same production preview files. The control server returned the empty object at the archive URL.

| Visit | Prefetch | World | Materials | Ready | Enter to submit | First callback CPU | Worst interval |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First | Off | 14,269 | 19,492 | 35,534 | 32.3 | 23.0 | 37.5 |
| First | On | 17,634 | 9,426 | 28,664 | 37.4 | 26.7 | 30.0 |
| Revisit | Off | 13,945 | 17,430 | 32,713 | 22.4 | 20.2 | 30.1 |
| Revisit | On | 18,635 | 10,142 | 30,192 | 32.2 | 22.4 | 30.0 |

Overlapping compilation saved 6.87 seconds to the title on the first visit and 2.52 seconds on revisit. Enter to first submission was slower in both samples. With either setting 91 of 119 first-visit driving intervals and 89 of 119 revisit intervals exceeded 8.33 ms. The short driving samples do not establish a change in sustained frame rate. This trial fell short of both 100× faster preparation and 120 fps.

A separate instrumented launch matched all 240 archived descriptors against the live requests. All 240 speculative compilations completed under the loader. The counts of 374 renderer graph builds and 323 render pipeline requests stayed unchanged over the first 100 animation frames after Enter. This check covers startup and the initial driving view.
