# Parked in the rain

[Drive Place Léon Boyer](https://cdlm-driver.vercel.app/?place=cinema) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.10/compare.html)

[![The RIVE’s red tail lights reflect on the wet tarmac between two rows of parked cars on Place Léon Boyer.](https://cdlm-driver.vercel.app/releases/v0.9.10/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.10/compare.html)

On [Place Léon Boyer](https://cdlm-driver.vercel.app/?place=cinema), read the plate on the grey car to your left, then [come back in the rain](https://cdlm-driver.vercel.app/?place=cinema&rain) and look for the lantern light in the windscreen of the white van behind it. On [Place du 14 Juillet](https://cdlm-driver.vercel.app/?place=mairie), follow the glint along the roofs from the sculpture to the far end of the square.

### What the parked cars catch

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| The sky changed above the square while the paint stayed flat. | A dual-layer finish in `MeshPhysicalNodeMaterial` puts clearcoat over fine metallic flakes. Parked cars and passing traffic share live reflections of the Touraine sky, from afternoon cloud to storm, dusk and lantern light. | The reflection wraps from the bonnet over the wings. Place Léon Boyer in the afternoon measured **6.87 ms** median (7.35 ms p95, ≈133 fps). |
| Glass, tyres and bright trim caught the same dull highlight. | Each part has its own physically based material. Glossy tinted glass uses Fresnel reflections over a shallow cabin. Machined alloy rims scatter light anisotropically. Matte vulcanised rubber, satin bumper polymers and faceted crystal headlamps and ruby tail lights each have their own finish. | The sky brightens the glass at a grazing angle. The spokes catch a narrow glint while the tyres stay dark. Place du 14 Juillet measured **6.71 ms** median (7.35 ms p95, ≈129 fps). |
| Every number plate looked like the same barcode. | French SIV plates pair registrations such as `GR-251-MJ`, `DY-851-BC` and `AV-492-TK` with a blue Euroband on the left and Indre-et-Loire’s `37` on the right. | You can pick out the same dark estate by its plate in sunshine and rain. |
| The road darkened in the rain while the cars stayed dry and seemed to float. | Wetness follows the rain, with fine beads on roofs, bonnets and windscreens. Contact shadows sit under all four wheels, and specular occlusion cuts reflected light low on the bodywork. | The van picks up a warm patch of lantern light above the wet tarmac. The rainstorm on Place Léon Boyer measured **8.06 ms** median (8.47 ms p95, ≈113 fps). |

These changes are **WebGPU only**. The WebGL2 fallback is unchanged. At native **1920 × 1080** on an RTX 2080 Ti, the bridge measured **4.62 ms** median. Across all four views, **0 of 960 measured frames exceeded 16.67 ms**. The timings and approximate frame rates cover whole views.

### Where the illusion thins

* The nearest parked windscreens reflect the sky cleanly, but the glass is darker and more opaque than the RIVE’s. Only faint outlines of seats and pillars show through.
* In afternoon sun, a little sky light reaches the lower flank of the dark estate (`DY-851-BC`) where the neighbouring cars and tarmac should block it. In the storm, its rear spokes catch a little too much of the overcast sky against the plain wheel well.
* Up close, the simplified vehicle meshes still show facets along their outlines. Each car draws the same plate on every visit from a pool of just 16 French registrations, so you’ll see repeats.

[Source changes · v0.9.9...v0.9.10](https://github.com/xLillium/cdlm-driver/compare/v0.9.9...v0.9.10) · 5 source files changed, 519 insertions(+), 25 deletions(-)
