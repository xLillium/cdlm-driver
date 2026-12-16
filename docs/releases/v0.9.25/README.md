# v0.9.25 · Living Touraine Spatial Audio, Multi-Zone Convolution Reverb & RIVE 37 GT Soundscape

[Drive Rue Thiers](https://cdlm-driver.vercel.app/?drive&place=thiers) · [Drive Château](https://cdlm-driver.vercel.app/?drive&place=chateau) · [Listen A/B across 3 acoustic scenes](https://cdlm-driver.vercel.app/releases/v0.9.25/compare.html)

[![The teal RIVE 37 GT between the limestone shopfronts of Rue Thiers in Langeais.](https://cdlm-driver.vercel.app/releases/v0.9.25/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.25/compare.html)

Headphones recommended — set a comfortable volume with the louder **After** mix, then switch to **Before** as the V8 lifts off on Rue Thiers. Loop the railway arch to hear the echo fall away at the exit, then follow the birds in Place Pierre de Brosse, the thumps on the bridge and the rain inside the cockpit.

### What changes along the drive

| What sounded flat | Technique | Audible & performance impact |
|---|---|---|
| The exhaust sounded much the same between limestone walls and under the railway. | **Multi-zone convolution reverb** blends street, valley and tunnel responses. Underpass detection follows the car beneath the SNCF tracks. | Rue Thiers mixes **0.914 street / 0.086 valley**. The arch reaches **0.980–1.000 tunnel**, filling out the low notes before the tail clears at the exit. |
| Idle, full throttle and lift-off ran together. | Shape the **cross-plane V8** firing pulses and layer exhaust pops into the overrun. | The uneven beat at idle builds into a sustained roar. The pops stand out in the gap between lift-off and braking. |
| The deck felt smooth, and rain followed the camera into the cabin. | Give **bridge expansion joints** a distinct impact and filter exterior rain through the **cockpit seal**. | The joints mark out the crossing by ear. Inside, the rain softens and the wipers come forward. |
| The square felt empty, with little sense of what lay behind the buildings. | Layer **Touraine ambience** around the car and use **three rays** to check how much of a sound source is hidden. | Birdsong recedes behind stonework. The Château blends **0.477 street / 0.523 valley**, opening to **1.000 valley** on the [Pont suspendu](https://cdlm-driver.vercel.app/?drive&place=bridge). |
| Background sounds competed with the engine as it climbed through the revs. | **Dynamic mixing** lowers the ambience as the car gets louder. | Measured ducking reached **6.56 dB**. The loudest recorded peak stayed **5.1 dB** below full scale. |

### How the recordings compare

The matched 48 kHz stereo WAVs preserve each release’s output level. The new mix is louder in all three scenes, so listen for the length of the echo and the space between sounds as well as volume.

| Scene | Before RMS (left) | After RMS (left) | After peak |
|---|---:|---:|---:|
| Rue Thiers | −28.0 dBFS | −20.3 dBFS | −7.5 dBFS left / −7.7 dBFS right |
| SNCF underpass | −25.4 dBFS | −17.8 dBFS | −6.9 dBFS left / −5.1 dBFS right |
| Château, bridge and cockpit rain | −27.4 dBFS | −19.6 dBFS | −8.0 dBFS left / −7.5 dBFS right |

Measured WebGPU impact was **0.00 ms**. All **203 unit tests** passed. Rendering in blocks of 128 and 307 samples produced identical output, with **0 ms** of silent dropouts and absolute DC offset at or below **0.00027**.

### What still gives the synthesis away

At full throttle the V8 has a faint metallic sheen in the upper mids, and the overrun pops land a little too regularly. On headphones, the birds’ pitch glides can sound artificial and the wipers still resemble filtered noise. The low mids are close to overpowering the rest of the mix at the centre of the underpass.

[Compare v0.9.24...v0.9.25 on GitHub](https://github.com/xLillium/cdlm-driver/compare/v0.9.24...v0.9.25) · 11 files changed · 688 additions · 165 deletions
