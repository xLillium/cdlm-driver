# Lighting Langeais

Every lighting archive is built from the same local metres, road surfaces and landmark transforms as the game. The two bakes have different jobs. The sky field models the open hemisphere above each point. The street field stores light arriving from stationary lamps, including one diffuse reflection. The RIVE, residents, foliage and static façades sample the same fields as they move or change pose.

## Rebuild

Install the tools in `scripts/requirements.txt` in the project virtual environment. From the project root on Windows, the following commands rebake the lights against the currently published map.

```powershell
.venv/Scripts/python scripts/skyfield.py
.venv/Scripts/python scripts/lamplight.py
node qa/skylight.mjs
node qa/lamplight.mjs
```

A normal `scripts/release_map.py` run already performs both bakes after validating the Blender exports. Keep the two compressed files in `public/map` together with `artifacts/map-release.json`. Changes to the survey, terrain or exported landmarks require both steps. Changes to the placement or output of a floodlight only require the second step. `npm run check:map` checks the source hashes, payloads, directional response and brick boundaries.

## Day and dusk

The sky field uses a 2 m grid and seven height levels above local terrain. The generator rasterizes the actual sloping roofs and accounts for the porous crowns in the tree inventory. At each probe, 24 horizon scans estimate sky visibility, the first horizontal moment of incoming sky and the portion obstructed by vegetation. The engine interpolates these values at the shaded surface, attenuates ambient light and estimates two diffuse bounces using the current sun and sky. The warm and green albedos are approximations. The skyline model cannot see through overhangs or resolve gaps in a leaf.

## Evening and night

The street field is ray traced offline with Embree. Light centres are extracted from the Blender bulb and window geometry. Dressed shop lamps, individual rooms, luminous output, colour temperatures and the architectural lighting of the bridge, château, church, mairie, cinema and station are artistic estimates. They should not be read as a survey of the municipal lighting network or its operating hours.

The bake uses opaque landmark, building and ground triangles for visibility and computes secondary sources on lit surface patches. One-metre probes store square-root encoded intensity and a directional moment. A lookup grid points into a sparse texture of 12 m cubes with one extra sample on every face. Empty cells share a dark page. A branch skips the lookup in daylight. At runtime this costs two texture lookups in lit cells, independent of the number of sources. Chromatic variation follows the dominant light direction. This approximation smooths narrow beams and does not resolve every sharp edge.

Moving objects can receive this light. They do not cast new shadows into a precomputed field. The directional sun map, screen-space occlusion and the car's projected passing beam are calculated while the game runs. The moving headlight uses the vehicle's sprung transform, even when an auxiliary camera hides the car. There is no hardware ray-tracing requirement in the browser.
