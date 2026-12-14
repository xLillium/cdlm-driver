**Try it first** &nbsp; [Drive from sunset into rain](https://cdlm-driver.vercel.app/?tour&evening) · [Free roam](https://cdlm-driver.vercel.app/?drive) · [What changed in the code](https://github.com/xLillium/cdlm-driver/compare/4072eab...v0.2.0)

![The RIVE 37 GT on the Loire embankment at sunset](https://cdlm-driver.vercel.app/releases/v0.2.0/loire.jpg)

The RIVE leaves the south bank in warm light. By the time you pass the station, the first lamps are coming on. Follow the road through the square and look for the château reflected in the wet street. **Steer or press a pedal to take over** anywhere along the way.

### Three things to try

| Where | What to look for |
| --- | --- |
| [Place du 14 Juillet](https://cdlm-driver.vercel.app/?place=mairie) | Step out with **F**. Walk from the bandstand to the school ramps, check the passage to the Clos de la Fourche and listen for the nearby traffic. |
| [Rue Thiers](https://cdlm-driver.vercel.app/?place=thiers) | Find the shops and the gables of the tourist office. Turn down a narrow street and listen for the change in the engine echo. |
| [Pont suspendu](https://cdlm-driver.vercel.app/?place=bridge) | Press **E** to watch the light change. Press **O**, tap the car to focus, lower the f-number and save with **Enter**. |

| Morning | Rainy night |
|:---:|:---:|
| ![Château approach in daylight](https://cdlm-driver.vercel.app/releases/v0.2.0/matin.jpg) | ![Château approach under the streetlights](https://cdlm-driver.vercel.app/releases/v0.2.0/nuit.jpg) |

*The same tour camera in the game. Images were captured separately from the frame measurements.*

### What changed since the first preview

- **Town** · 14 local scenes replace 71 generic building footprints. Explore [the cinema and its parking](https://cdlm-driver.vercel.app/?place=cinema), [the station](https://cdlm-driver.vercel.app/?place=gare), [the collège](https://cdlm-driver.vercel.app/?place=college) and [Champ de la Motte](https://cdlm-driver.vercel.app/?place=motte). Two restored channels run beside Allée de la Douve.
- **Light and rain** · The sun, moon and stars track a summer evening over Langeais. Moving clouds shade the town. Light from windows and lamps reaches the road. Passing buildings reflect in the car, tyres throw spray and streets stay wet after rain stops.
- **Sound** · The engine, wind, tyres and rain are generated in real time. Listen for trains, the crossing bell, the river and passing vehicles. Change the mix under **Pause → Sound**.
- **Cameras** · **J** starts a 22-shot drive through live traffic. **O** now opens photo mode. Switch between the tour shot and orbit with **F**. The saved PNG excludes the controls.
- **Delivery** · The 56 landmark files and shared maps went from 464.2 MB to 124.4 MB in the web build. The delivery check compared 1,877 mesh accessors byte for byte.

### Did it hold 60 fps?

**The continuous 60 fps target remains open.** Each interval above 16.67 ms counts as a miss, including the first seconds of driving. The table covers the same 130 m pass along Rue Falloux with the cockpit, mirrors, traffic and night rain active. Local production build, RTX 2080 Ti, Chromium 160, 1920 × 1080, High.

| Renderer | Mean fps | 99th percentile | Over budget | Worst |
| --- | ---: | ---: | ---: | ---: |
| WebGPU | 131.91 | 14.0 ms | 1 of 2,018 | 20.9 ms |
| WebGL2 | 117.99 | 14.0 ms | 5 of 1,801 | 20.9 ms |

Both drives finished with zero collisions, errors or warnings. The figures describe individual runs. Other GPU workloads and browser stalls produced longer frames in separate tests. The full town still includes estimated façades, planting and lighting. Allow roughly 330 MB for a cold load.

**Verification** · 111 automated tests, the map suite, 10 return walks and 79 matched rendering comparisons per backend passed. [Recorded measurements](https://github.com/xLillium/cdlm-driver/blob/v0.2.0/docs/releases/v0.2.0/checks.json) · [Reproduce the drive](https://github.com/xLillium/cdlm-driver/blob/v0.2.0/docs/frame-times.md) · [Map sources and limits](https://github.com/xLillium/cdlm-driver/blob/v0.2.0/docs/geography.md)

The previous preview is preserved at [4072eab](https://github.com/xLillium/cdlm-driver/commit/4072eab85a511ae0f327f2a66a218f75e34ec610). Live links follow production. The source archive below stays tied to this version.
