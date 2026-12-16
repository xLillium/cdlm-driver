# v0.9.27 · Craft & Polish Pass: Translucent Cockpit Rain, Dispersed Spray & Billowing Smoke, Warm-Gold Office de Tourisme, Full Apex Gauges & Refined V8/Wiper Audio

[Drive Rue Thiers](https://cdlm-driver.vercel.app/?drive&place=thiers&night&rain&cockpit) · [Drive Pont suspendu](https://cdlm-driver.vercel.app/?drive&place=bridge&rain) · [Drive Office de Tourisme](https://cdlm-driver.vercel.app/?drive&place=tourisme&night) · [Drag across 7 matched views & listen A/B](https://cdlm-driver.vercel.app/releases/v0.9.27/compare.html)

[![The teal RIVE 37 GT between Hôtel Errard and the warm-gold windows of the Office de Tourisme in Langeais.](https://cdlm-driver.vercel.app/releases/v0.9.27/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.27/compare.html)

Drag the divider across the rain on the glass, the edges of the spray and smoke on the bridge, the [foam and roofline along La Roumer](https://cdlm-driver.vercel.app/?drive&place=river), the round windows of the Office de Tourisme and the far-right *ESSENCE* dial [at full lock](https://cdlm-driver.vercel.app/?drive&place=kiosque&cockpit). Press **Play** and switch between **Before** and **After** as the V8 reaches full throttle and crackles on lift-off, then choose Place Pierre de Brosse to hear the birds above the idle and the rubber catch as the wipers reverse.

### What changed along the drive

| What looked or sounded rough | Technique | Visible/audible & FPS impact |
|---|---|---|
| Drops looked dark against the sky and the white shelves at *Concept Optique*. Side-window trails leaned back even at a standstill. | Replace heavy shadow and total internal reflection absorption with translucent droplets that refract light like tiny lenses. Let gravity pull trails straight down at **0 km/h** (0°), retaining **65–71°** of slipstream shear at **70–95 km/h**. Sharpen the water ridge ahead of the blade at night. | Rain cockpit GPU medians were **9.339 ms** by day and **10.241 ms** at night. Daylight HDR peaked at **1.089**. All **9** mask checks passed and both A-pillars stayed spotless. Dry and exterior views added **0.000 ms**. |
| Outer spray formed parallel lines at **61 km/h**. Dry handbrake smoke looked flat at **54 km/h**. | Vary spray angles at several scales and break streaks into beads. Thicken the smoke core and use directional self-shadowing to separate sunlit crests from shaded undersides. | Bridge GPU medians were **6.741 ms** wet and **6.186 ms** dry. **11/11** plume checks passed with no spill onto the horizon or into the cockpit. |
| The upper gable on Allée de la Douve looked bare, foam repeated along *La Roumer* and the *Office de Tourisme* glowed burnt orange. | Confine patina to the enclosed wall where flashing and eaves meet it. Break foam into wisps that follow the current. Tune the night bays and oculi to **2,796–2,958 K** to match the heritage streetlamps. | **8.634 ms** median GPU time by the river, with the *Mairie* and main Loire within **1/255** of the previous image. The warm-gold night view took **9.680 ms** at the median. |
| The far-right fuel gauge slipped off-screen in a tight left turn. | Reduce peak left look-ahead from **11.67° to 9.05°**, limit sideways eye movement and smoothly widen the field of view at the apex. | At **36 km/h** and full lock, **100%** of the *ESSENCE* dial stays visible with at least **35 px** to the right and **22 px** below. Low-speed blur was unchanged. |
| The V8 rang at full throttle, exhaust pops and bird calls followed a pattern, and the blades barely sounded in contact with the glass. | Soften the V8’s upper mids, vary the timing of lift-off crackle clusters and give birdsong a breathier glide. Add wet rubber friction and a contact sound at each stroke reversal. | Peak full-throttle metallic sheen fell **2.61 dB** with bass within **0.03 dB**. Rue Thiers RMS measured **−19.1/−19.0 dBFS**, with peaks of **−6.0/−5.9 dBFS**. At **48 kHz** there were **0 ms** of dropouts and bit-identical output across **128**, **307** and **800**-sample blocks. |

### How it ran

**203/203** unit tests passed. On an RTX 2080 Ti at native **1920 × 1080** in WebGPU, **0/576** GPU samples exceeded the **16.67 ms** budget for 60 FPS. **5/5** Photo Mode repeats matched exactly (`delta=0`, `unstable=0`). An independent blind review preferred the updated build across all **9/9** matched pairs (**7** views and **2** audio recordings), scoring the pass **7/10** with no severe defects or regressions.

### What still needs tuning

* In freeze-frames, the outermost spray flecks near the lower corners can look a little too sharp.
* Close listening on studio monitors still reveals a subtle pattern in the birdsong.
* Keeping the whole fuel dial visible means the cockpit field of view opens slightly at the apex of a tight left turn.

[Source changes · v0.9.26...v0.9.27](https://github.com/xLillium/cdlm-driver/compare/v0.9.26...v0.9.27) · 13 files changed · 312 insertions · 83 deletions
