**High now adapts the size of the 3D scene when a drive starts missing frames.** Pause with **Esc** to see the current size. Select **Graphics → High · Native** if you prefer to keep every pixel. The speedometer, minimap and final output stay at their usual resolution in both modes.

[**Drive in the rain**](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit&quality=high) &nbsp; · &nbsp; [Lock High at full size](https://cdlm-driver.vercel.app/?place=falloux&night&rain&cockpit&quality=native) &nbsp; · &nbsp; [Compare all 36 drives](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgpu/1080/1)

### Did it hold 60 fps at 1080p?

Of the **9,549 intervals** on the six new 1080p drives, **ten missed the target**. One was on WebGPU and nine were on WebGL2. None came back to back. Every frame used the full 1920 × 1080 scene. **The strict 60 fps target remains unmet.**

The previous build missed 48 of 9,365 intervals on its six 1080p drives. Neither build hit a long slowdown like the one during the [last release](https://github.com/xLillium/cdlm-driver/releases/tag/v0.4.2). Auto 60 never had to engage at 1080p, so those differences can’t be credited to scaling.

Immediately before those ten misses, game updates took 5.5 to 14.0 ms. Time spent waiting for the next browser callback also matters. The timing files identify each miss down to the metre.

### What changes when the GPU has more pixels to draw?

[![WebGL2 at 5K in the rain with the late interval count, scene sizes and a timeline of the first pair of drives](https://cdlm-driver.vercel.app/releases/v0.4.3/display.jpg)](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/2880/1)

At 4K, WebGPU stayed at full size in every run. On WebGL2 the share of late intervals fell from 12.85% to 5.24%. Auto 60 used a smaller scene on 97.9% of those frames.

At 5K, WebGPU went from **60.5 to 80.6 fps**. The longest sequence of late intervals shortened from eleven to two. WebGL2 went from **51.8 to 69.7 fps** and cut its longest streak from 58 to 16. WebGL2 drew 2,528 of those 2,690 frames at 3200 × 1800 inside the 5120 × 2880 output. Its worst single interval also grew by 6.8 ms.

Select a row to inspect the timings. Each count includes all three drives at that setting. The arrows compare v0.4.2 with v0.4.3. The native column shows how often Auto 60 used full size.

| Renderer and output | v0.4.2 late / total | v0.4.3 late / total | Late share | Native | Worst interval |
|:---|---:|---:|---:|---:|---:|
| [WebGPU · 1080p](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgpu/1080/1) | 2 / 5,212 | 1 / 5,154 | 0.04% → 0.02% | 100.0% | 20.8 → 20.8 ms |
| [WebGL2 · 1080p](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/1080/1) | 46 / 4,153 | 9 / 4,395 | 1.11% → 0.20% | 100.0% | 34.7 → 20.9 ms |
| [WebGPU · 4K](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgpu/2160/1) | 5 / 3,658 | 4 / 3,672 | 0.14% → 0.11% | 100.0% | 20.9 → 20.9 ms |
| [WebGL2 · 4K](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/2160/1) | 356 / 2,771 | 174 / 3,321 | 12.85% → 5.24% | 2.1% | 34.6 → 27.8 ms |
| [WebGPU · 5K](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgpu/2880/1) | 916 / 2,335 | 94 / 3,107 | 39.23% → 3.02% | 5.8% | 27.8 → 21.0 ms |
| [WebGL2 · 5K](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/2880/1) | 1,447 / 1,997 | 522 / 2,690 | 72.46% → 19.41% | 2.1% | 28.0 → 34.8 ms |

### Inspect the tradeoff

[**Drag across the RIVE lettering**](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/1080/1/rive) &nbsp; · &nbsp; [Slate on the château](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/2160/1/chateau) &nbsp; · &nbsp; [Reflections on Rue Falloux](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/2880/1/rain) &nbsp; · &nbsp; [Bridge towers](https://cdlm-driver.vercel.app/releases/v0.4.3/display.html#webgl2/1080/1/loire)

Each divider compares the same stopped camera at full size and the lowest available scene size. Thin chrome and roof tiles soften as the scene gets smaller. A local contrast filter helps the lettering stay legible and limits dark outlines around bright lights. Photo mode returns to the full output of your preset.

At 1080p, High can step down to 1680 × 945 and then 1440 × 810. At 4K it can go as low as 2400 × 1350. The controller waits for repeated slow frames, ignores isolated hitches and brings detail back gradually. It leaves buildings, traffic, weather, the mirrors and the 120 Hz car simulation in place.

An early prototype created fresh graphics buffers whenever the scene changed size. It hit a **69.3 ms** hitch at 5K. The shipped version draws into part of the original buffers and keeps reflections, shadows and wheel spray aligned with that rectangle.

<details>
<summary>Verification and downloads</summary>

- The tests drove 183 m from Rue Pierre de Ronsard to Rue Falloux in the RIVE. Every drive used the cockpit camera, traffic, working mirrors, night rain and sound. All 36 finished without collisions, console warnings or errors.
- Each pair used two local production builds on the same RTX 2080 Ti and Ryzen 7 3800X in Chromium 160. We alternated which build ran first. Frame rate is the total number of intervals divided by their elapsed time. All intervals over 1000/60 ms counted, including the first one and every resolution change.
- Browser callbacks include delays outside the game loop. Actual display presentation and input latency need separate measurements. The 4K and 5K results are stress tests using larger browser viewports.
- The map checks and all **151 tracked tests** passed. Sixteen controlled comparisons verified that recovering full size restored each image to within one level per color channel. No resolution step reallocated the scene target. The tests also exercised photo mode, the pause menu, all graphics choices and a 720p resize.
- **The strict cross-version image check failed on WebGL2.** Across 18 native views, 1,626 of 37,324,800 pixels changed by more than one level out of 255. Of those, 254 changed by more than three levels, mainly along railings and foliage. The maximum difference was 16. Repeating the new build and comparing High · Native with full-size Auto 60 both stayed within one level. WebGPU stayed within one level across versions.

[Download the offline comparison and all 36 CSV files](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.3/Langeais-v0.4.3-captures-and-timings.zip) · [Check the numbers](https://github.com/xLillium/cdlm-driver/releases/download/v0.4.3/checks.json) · [Reproduce the drive](https://github.com/xLillium/cdlm-driver/blob/v0.4.3/docs/frame-times.md#check-the-adaptive-scene-size)

Extract the archive and open `stills/display.html`. Use the arrow keys to move through a drive or slide the image divider. The `timings` folder includes the scene scale submitted for every measured interval.

</details>
