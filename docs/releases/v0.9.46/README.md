# v0.9.46 · In the shadow of the château

[Start on Rue Anne de Bretagne](https://cdlm-driver.vercel.app/?place=marguerite) · [Watch the comparisons](https://cdlm-driver.vercel.app/releases/?v=v0.9.46&scene=1&motion=1)

[![Shop windows and the château tower on Rue Anne de Bretagne](https://cdlm-driver.vercel.app/releases/v0.9.46/hero.jpg)](https://cdlm-driver.vercel.app/?place=marguerite)

### A walk through the old town

Park by **Marguerite**, press **F** and follow the shop windows towards the château. Look up at the stonework around the windows of [Maison Renaissance](https://cdlm-driver.vercel.app/?place=renaissance). Come back [after dark](https://cdlm-driver.vercel.app/?place=hermine&night) to see the light on the terrace at La Blanche Hermine.

Try the [bakery on Rue Charles VIII](https://cdlm-driver.vercel.app/?place=boulangerie_eglise), the [café on Place Saint-Jean](https://cdlm-driver.vercel.app/?place=cafe_eglise&night) and [Les Agapes on Place Pierre de Brosse](https://cdlm-driver.vercel.app/?place=agapes). On [Rue Foulques Nerra](https://cdlm-driver.vercel.app/?place=foulques_nerra), look for the arched entrances to the wine cellars at the foot of the slope.

We rebuilt **63 buildings** across ten groups of streets and added **14 stops** to the map. Survey data and street photographs guided the footprints, rooflines and façades. Shop displays and details hidden from view are our interpretation. [Modelling notes and references](https://github.com/xLillium/cdlm-driver/blob/v0.9.46/docs/landmarks.md)

### Who’s behind the wheel?

Watch the right glove leave the wheel during a shift in the [Clio’s cockpit](https://cdlm-driver.vercel.app/?car=clio&place=renaissance&cockpit). In the RIVE, look through the side window at the visor and harness. Get out to see the seams and folds of the racing suit.

We also reworked the faces, hair, hands and clothes of all six residents. Leave traffic on to see them in town, or [pause at a café](https://cdlm-driver.vercel.app/releases/?v=v0.9.46&scene=14&motion=1) and step through a sip of espresso one frame at a time.

### Checks

All 425 tests and the map checks passed. Both cars can reach all 14 new stops. The [15 comparisons](https://cdlm-driver.vercel.app/releases/?v=v0.9.46) use the same camera and lighting for 1,413 frames per version. We recorded them in the game on WebGPU at 1920 × 1080.

On an RTX 2080 Ti at native 1080p, three-minute night drives in the rain averaged **75.0 fps in the RIVE** and **73.6 fps in the Clio**. All eight fixed GPU checks stayed below 16.67 ms at the 95th percentile. We reduced the work on long approaches to four blocks while keeping the original viewing distances in Photo Mode and on Ultra.

Frame pacing still varies. The 95th percentile frame time during driving was 20.9 ms in both cars, the same as the previous RIVE build. Each drive had one frame over 50 ms. Switching on rain also caused a brief hitch in each full run, 62 ms in the RIVE and 56 ms in the Clio. On a separate retest, all transitions in both cars completed within 50 ms.

[Changes since v0.9.45](https://github.com/xLillium/cdlm-driver/compare/v0.9.45...v0.9.46)
