# CPU frame time on the WebGPU drive

The active game adds the traffic changes below to `51e6226`. The street index and wiper experiments remain on the local branch `perf/webgpu-cpu-trial`. All builds use High · Auto 120 with the same resolution floor, draw distances, traffic, weather, lighting and 120 Hz physics.

The traffic-only production build passed 386 selected tests. One 185-second rainy tour at 1080p averaged 107.05 fps. CPU callbacks took 6.9 ms at the median and 11.4 ms at the 95th percentile. A 52.4 ms callback near 1,169 m preceded a 55.5 ms frame interval. Other activity on this PC can affect these measurements. One drive cannot establish an overall speedup or a sustained 120 fps.

To try this build, use `/?drive&quality=high` for free driving or `/?tour&quality=high&night&rain` for the wet night route. Press **J** to take control. For quick checks after a traffic edit, run `node --test tests/traffic-path.test.js`.

## Changes on the trial branch

- A traffic car reaching the end of a route used to search, sample, smooth and splice the new road on one tick. Traffic now prepares one likely trip over two earlier ticks. It consumes the same random choices in the same order even when another car arrives first. Only the actual arrival pose determines the splice and the turn signals. The road search reuses its heap and distance tables. Each vehicle checks its previous edge and its neighbours before doing a binary search.
- The WebGPU street survey now keeps the tiles and their individual sections as views into the draw index. This removed 6,016 separate buffers holding 120,893,652 bytes. The shared index buffers still total 151,452,756 bytes. These counts cover only the surveyed CPU arrays.
- A replacement index can have the same version as an older buffer. The WebGPU renderer now checks its identity before skipping the upload. A test that swaps between independent and shared indices exposed this issue.
- During the middle of a wiper stroke, a crossing on the opposite half-cycle cannot have happened recently. Wet glass now checks the active stroke first, keeping the full circular check at reversals.

### Isolated traffic test

Six paired runs after one warm-up, 22,200 simulation steps each, alternating build order. The player stayed at the map start with a reported speed of 8 m/s and wetness set to 1. Seeds 37130 through 37136 produced the same sampled positions, headings, signals, speeds, steering and route lengths every 399 steps. Of 228 measured handoffs, 203 had samples ready at arrival.

| CPU measurement | Starting build | Revised build |
| --- | ---: | ---: |
| Mean traffic time per 185 simulated seconds | 497.0 ms | 381.8 ms |
| 95th percentile per handoff | 2.51 ms | 1.02 ms |
| 99.99th percentile per step, including early preparation | 2.47 ms | 1.22 ms |

Most ticks contain no handoff. These results measure the traffic subsystem in Node.js. The browser also has to update the rest of the world and submit the scene.

## Driving measurements for the combined trial

Windows, RTX 2080 Ti, Ryzen 7 3800X, headless Chromium 160.0.8195.19, 1920 × 1080 output. Each rainy night tour ran for 185 seconds with traffic and audio. The tests used real animation callbacks and retained every interval, including camera changes. They measure game submissions and elapsed browser time. They cannot verify physical display scanout.

The table compares the starting commit with the combined trial on the local branch. It excludes the separate traffic-only run. A rebuild of the starting commit ran between the first and second revised tours. The three baseline averages were 106.13, 102.17 and 101.12 fps. The trial averages were 101.58, 97.69 and 102.35 fps. The table pools intervals by build and normalizes gap counts to one drive.

| Measure | Starting build | Revised build |
| --- | ---: | ---: |
| Average fps | 103.14 | 100.54 |
| Complete seconds with at least 120 submitted frames | 94 / 555 | 90 / 555 |
| Intervals within 8.33 ms | 65.07% | 62.23% |
| Median CPU callback | 7.2 ms | 7.3 ms |
| 95th percentile CPU callback | 11.5 ms | 12.1 ms |
| 99th percentile CPU callback | 14.3 ms | 15.5 ms |
| CPU callbacks over 8.33 ms | 29.55% | 31.21% |
| 95th percentile frame interval | 14 ms | 20.7 ms |
| Gaps over 33.33 ms per tour | 3.0 | 10.0 |
| Gaps over 50 ms per tour | 1.0 | 0.7 |
| Worst interval | 69.4 ms | 83.3 ms |

The CPU and memory savings in isolated tests did not improve the complete drive. Neither build sustained 120 fps. The median of the three run averages was 102.17 fps for the starting build and 101.58 fps for the trial. The trial's worst CPU callback took 84.8 ms near 1,372 m, followed by an 83.3 ms interval.

The second trial had 18 of its 21 long gaps between 1,541 and 1,548 m. The other two trials had three and six long gaps over the whole route. All three are included. The first two trials each had their slowest callback near 1,175 m. Two baseline runs also showed a large delay near 1,170 m. The 1,300–1,399 m section stayed consistently expensive, averaging 85.0 fps before and 79.5 fps in the trial. These samples do not establish which individual change caused the regression.

I dropped experiments that switched to distant models sooner, shifted grass generation to timers, reused shadows more often or added per-frame wall tests for vegetation. None showed a reliable gain in the driving tests.

## Verification

The trial production build and 388 selected tests passed. Traffic left the stationary car in place at 168 recovery points. The WebGPU binding check completed 67,786 full rechecks across 14 views with no unexpected updates.

The reference comparison covered 14 fixed views at 1920 × 1080. Of 29,030,400 pixels, 15 differed by more than three channel levels between builds. Two independent captures of the starting build differed at 33 pixels by that measure.

A stricter check toggled the existing visibility acceleration within one build. The single-exposure check failed at three pixels in 16 views, each by one level beyond the permitted difference. Repeated reads with the same settings also varied at specular highlights. Averaging four independently converged exposures per side gave zero pixels beyond the same threshold. The default still checks a single exposure. No renderer errors or warnings were reported on the final timed drives.

On the trial branch, the visibility harness resets temporal history for each reading, keeps depth and color on the same packed index and checks for duplicate survey buffers. The timing runs use no image capture. To repeat the 16-view comparison with the production server running, use the same URL and quality settings as the drive and run these commands.

```powershell
$env:QA_EXPOSURES='4'
$env:QA_OUT='qa/tmp/cpu-visibility'
node qa/visibility.mjs at0 at335 at866 at1066night at1135nightraincockpit at1180raincockpit at1207cockpitnightrain at1305nightrain at1430nightrain at1466 at1466dusk at1466photo mairie motte mottewalk thiersnightrain
```

### Repeat the drive

Serve the production build on loopback. Run each sample separately, with the same browser and no profiling or tracing. Save a separate JSON report for each build.

```powershell
$env:QA_URL='http://127.0.0.1:4381/'
$env:QA_PARAM='quality=high'
$env:QA_TOUR='1'
$env:QA_WEATHER='nightrain'
foreach ($run in 1,2) {
  $env:QA_OUT="qa/tmp/cpu-drive-$run"
  node qa/drivetime.mjs
}
$env:QA_REPORT='qa/tmp/cpu-drive.json'
node qa/drive-report.mjs qa/tmp/cpu-drive-1 qa/tmp/cpu-drive-2
```

The report keeps the longest interval and the slowest CPU callback for each run. Each logged interval ends just before the callback on that row. Check the preceding callback when investigating a gap.
