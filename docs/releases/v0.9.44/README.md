# v0.9.44 · Lakeside and commercial life

[Visit Tennis du lac](https://cdlm-driver.vercel.app/?place=tennis) · [Watch the comparisons](https://cdlm-driver.vercel.app/releases/?v=v0.9.44&scene=1&motion=1)

[![A return near the baseline at Tennis du lac](https://cdlm-driver.vercel.app/releases/v0.9.44/hero.jpg)](https://cdlm-driver.vercel.app/?place=tennis)

### A rally by the water

Stop by the gate on a dry day. Two players serve and return a ball over the net. Listen for a sharper sound off the strings and a lower thud on the court. The players take turns serving and reset after a winner. Freeze a forehand in Photo Mode to see the ball, hand and racket stay together.

The nearer court runs while you are nearby, either at the lake or at Clos Christophe. Press **G** for rain and walk to the [timber shelter](https://cdlm-driver.vercel.app/?place=preau). The game stops on wet courts and two walkers wait under the roof. More visitors follow the pool ramp and the path by the campsite.

### The shopping district and the château

[Carrefour Market](https://cdlm-driver.vercel.app/?car=clio&place=carrefour) has shoppers carrying groceries back to parked cars. Look along the arcade and the frontage of Mr.Bricolage for other visitors. At dusk these daytime errands end.

Opposite the [château](https://cdlm-driver.vercel.app/?place=chateau), Langeais Optique replaces a generic house. The [site notes](https://github.com/xLillium/cdlm-driver/blob/v0.9.44/docs/brosse.md) cover the survey, roof shape, awnings, glazing and window lights. The layout follows the real footprint. The people and displays are illustrative.

The new activities require WebGPU and traffic enabled. The two districts share the existing pool of 14 walking characters.

### Checks

The five comparisons follow identical camera paths across 652 frames in each build. All 374 automated tests passed, including rally physics on both courts, frozen poses and clearance along the shopping routes. The full map checks passed. In a WebGPU drive with the Clio, both walkers stopped under cover in rain and the shoppers left at night.

In nine fixed views on the RTX 2080 Ti, GPU time at the 95th percentile ranged from 7.0 ms at Carrefour to 12.0 ms outside the pool at native 1920 × 1080. The checks included the préau in the rain and the château and Carrefour in wet night lighting.

On the same machine, a three-minute RIVE drive in night rain averaged 80.2 fps. The median was 13.9 ms, the 95th percentile was 20.8 ms and the 99th was 27.8 ms. No frame exceeded 50 ms. The 95th percentile exceeded the 16.67 ms target on this 144 Hz display. Of the 14,441 frames, 1,216 took longer than 16.67 ms. The last minute accounted for 756 of them. The route and GPU temperature changed during the drive, and the GPU reported thermal throttling. The first jump to the château took 34.8 ms.

[Changes since v0.9.43](https://github.com/xLillium/cdlm-driver/compare/v0.9.43...v0.9.44)
