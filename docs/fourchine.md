# Zone commerciale de la Fourchine / ZI Sud (Rue Carnot)

In the game, **M** opens the map. Search for Carrefour Market, station essence, galerie, Mr Bricolage or Point.P. The two lanes under the fuel canopy are open to cars. The pumps and card terminals are visual details. Storefronts have depth behind the glass and stay closed.

The [survey export](../blender_src/quartier_fourchine.json) lists 53 light sources. The offline lighting grid and the real-time renderer share the same centres. These comprise 12 parking lights, 8 fuel canopy panels, 11 storefront lights, 11 gallery lights, 4 terrace lights, 3 pickup bay lights and 4 loading dock lights. Letters and small displays can glow without illuminating the road as street lamps. Light temperatures, brightness and range are artistic estimates.

Authored landmark assembly (`landmark_fourchine`) for the commercial retail park northeast of Langeais by the lake, along Rue Carnot (`8–32 Rue Carnot`) and backed by Rue Lavoisier.

## Surveyed Site & Provenance

All horizontal coordinates use the project RGF93 / Lambert-93 origin **504100 E, 6694800 N** (`Three.js x = E − 504100`, `y = H_NGF`, `z = 6694800 − N`).

- **Pivot (`quartier_fourchine.json`):** `[1482.0, 41.0, -826.0]`, `range: 420` m.
- **Primary site axis:** `+30.9°` ENE along Rue Carnot.
- **Ground alignment:** Sampled directly from `data/wide/grade.npy` (bilinear interpolation on the wide survey grid) so plinths, pump islands, curbs, boardwalks, light masts and sheltered thresholds sit flush on the playable surface (~`40.8–41.3 m` NGF).
- **Local survey & visual-reference inputs:**
  - **IGN BD TOPO** (`data/gis/batiment.json`, `data/gis/environs/est-batiment.json`, Licence Ouverte 2.0): exact footprints for **15** commercial structures.
  - **IGN LiDAR HD** (`data/gis/lidar/0505-6696.laz`, Licence Ouverte 2.0): roof elevations, curved Carrefour rotunda profile (`47.55–49.30 m` NGF), arched station canopy (`45.25–46.28 m` NGF), car-wash gantry, totem peak (`46.94 m`), gallery canopy (`45.77 m`), Mr. Bricolage (`46.60 m` main / `44.05–44.15 m` annexes), 30–32 Rue Carnot (`45.43–45.65 m`), and Point.P (`47.95 m` hall / `46.15–46.20 m` yard sheds).
  - **IGN BD ORTHO** (`data/gis/ortho8.jpg`, 0.20 m/px): rotunda overhang, skylight rows, fuel lanes, wash pad, gas-bottle bay, trolley shelters, islands and yard racks.
  - **BAN** (`data/gis/ban-langeais.json`): Rue Carnot house numbering — `8` (Point.P), `12–24` (galerie), `26` (Carrefour Market), `28` (Mr. Bricolage), `30–32` (Adecco / Graines de Loire / Hair Box).
  - **OpenStreetMap** (`data/gis/environs/margin-osm.json`, ODbL 1.0): tenant lineup N→S (*Le Garden*, *Krys*, *Amplifon*, *MG Styl'Dog*, *Nath'n Hair*) and parking-aisle network (`ways 240–245, 500–501, 554`).
  - **Panoramax street-level visual reference** (`panoramax.openstreetmap.fr`, producer `atchisson`, Oct. 2, 2026, CC BY-SA 4.0 — pictures `6a1e0765-43f1-4ea8-812a-2376771903a2`, `c1cdc308-a3bd-4bf6-8b13-758e6a682817`, `9369eb69-cb9e-4b44-8724-204aaf4a135e`, `c289e0cc-4145-41d6-8b11-b4cf84acbc13`, `4b8d695c-dceb-4254-a0b0-0d78325f149d`, `133a7e81-a06e-486d-a866-6409f4952948`): used strictly as visual architectural reference (cladding colors, curved glazed `market` rotunda, all-red fuel totem + transformer box, arched grey/red station canopy + rooftop `24/24`, open rollover brush car-wash, gas-bottle rack bank, light-grey Mr. Bricolage with proud red rooftop letters, Le Garden terrace pergola, Adecco / Graines de Loire boardwalk / Hair Box, and Point.P corner fascia). **Zero photographic pixels are embedded in any game asset.**

## Replaced BD TOPO Footprints (15)

| Building ID | Role | Area | LiDAR Roof (NGF) |
| ---: | --- | ---: | ---: |
| `329363` | Carrefour Market main hall + curved glazed rotunda (`26 Rue Carnot`) | 4,556 m² | 45.67 m (arch 49.30 m) |
| `20062944` | Carrefour Market rear delivery / reserve hall (`Rue Lavoisier`) | 490 m² | 47.77 m |
| `329365` | East technical service link | 57 m² | 45.52 m |
| `329359` | Station-service Carrefour Market curved fuel canopy (`24h/24`) | 80 m² | 46.28 m (soffit 45.25 m) |
| `329361` | Galerie commerciale retail strip (`12–24 Rue Carnot`) | 790 m² | 45.27 m |
| `329362` | Galerie commerciale continuous covered promenade | 129 m² | 45.77 m (soffit 44.55 m) |
| `329364` | Mr. Bricolage main store (`28 Rue Carnot`) | 1,030 m² | 46.60 m (letters 47.7 m) |
| `329366` | Mr. Bricolage east materials / bâti depot | 211 m² | 44.05 m |
| `329367` | Mr. Bricolage NE covered garden / materials shelter | 74 m² | 44.15 m (soffit 43.65 m) |
| `329282` | 30–32 Rue Carnot commercial pavilion (*Adecco*, *Graines de Loire*, *Hair Box*) | 380 m² | 45.43 m |
| `329285` | 30 bis Rue Carnot south commercial wing | 233 m² | 45.65 m |
| `329286` | 30 bis Rue Carnot east annex awning | 13 m² | 45.40 m |
| `329294` | 8 Rue Carnot *Point.P* main hall | 1,419 m² | 47.95 m |
| `21602287` | *Point.P* covered timber / materials rack shed north | 76 m² | 46.15 m |
| `21602285` | *Point.P* covered timber / materials rack shed south | 76 m² | 46.20 m |

## Authoring & Runtime Notes

- **Original geometry & signage:** Built procedurally via [fourchine.py](../blender_src/fourchine.py) using the standard `Quartier` kit (`pavillon.py` / `landmark_lib.py`, including shared `Quartier.sign_text`). All signage uses 3D Blender font outlines (`paint` for colored logos/letters, `lampes` for warm-white backlit text/soffits) with zero custom textures and zero `| Type` collision.
- **Close-up & interior craft:**
  - **Fuel dispensers & station forecourt:** Multi-fuel units with unobstructed `B7`/`E10`/`E5`/`E85` headers, backlit `00.00 EUR / 00.00 L` LCD meters, integrated CB terminals (blue screen, 3×3 keypad + red/yellow/green keys), side-wing color-coded nozzles, sweeping curved hoses, louvered transformer cabin, and `AIR` kiosk with gauge & coiled hose.
  - **Shaded furnished interiors (`shop_box`):** Recessed dark-floor/plenum interiors with segmented indirect bounce pools behind `Vitrine` across Carrefour Market (checkouts, conveyor belts, muted staggered grocery shelves, `ENTREE`/`SORTIE` portals), Carrefour Drive (sectional dispatch doors, bay markers, check-in posts), all 5 Galerie tenants (oak dining tables, chalkboard menu, dark-navy/oak optical displays, framed dark mirrors & styling stations, stocked shelves), Mr. Bricolage (staggered DIY warehouse racking & curbed entrance apron), 30–32 Rue Carnot (curbed sidewalk + boardwalk + framed salon mirrors), and Point.P (pro trade counter, material sample boards, and terrain-conforming tarmac forecourt & materials yard).
  - **Fuel totem:** All-red Carrefour monolith on Rue Carnot displaying grade headers (`GAZOLE`, `SP95-E10`, `SP98`, `E85`) with abstracted amber LED dashes (no dated or fabricated prices).
  - **Parking context:** Curbed landscaped divider islands with twin-head LED masts, trolley shelters stocked with nested chrome/red shopping-cart chains, Rue Carnot frontage hedges, and storefront bollards — all clear of `world.json.gz` driving ways and leaving bay markings/occupancy to shared map systems.
- **Walk/drive-under `ceilings` (8 covers, 4-pt positive XZ signed area):**
  - `Auvent station-service` (`45.25 m` NGF, ~4.30 m clearance; both 2.65 m fuel lanes drivable)
  - `Auvent Carrefour Market` (`47.00 m` NGF curved overhang)
  - `Auvent Carrefour Drive` (`44.19 m` NGF drive-up pickup canopy)
  - `Auvent galerie commerciale` (`44.55 m` NGF along all 5 shops)
  - `Portique lavage auto` (`43.82 m` NGF open rollover brush wash)
  - `Auvent entrée Mr. Bricolage` (`44.30 m` NGF)
  - `Auvent jardinerie Mr. Bricolage` (`43.65 m` NGF)
  - `Auvent comptoir Point.P` (`44.50 m` NGF)

## Build & Verification

```powershell
& C:/Users/OG/tools/blender/blender.exe -b --factory-startup --threads 4 --python-exit-code 1 --python blender_src/fourchine.py
node --test tests/fourchine-site.test.js
```

## Suggested Driving & Capture Coordinates (`[x, z]`, Three.js)

| View / Test | `x` | `z` | Focus |
| --- | ---: | ---: | --- |
| Point.P Rue Carnot approach | `1359.00` | `-827.00` | *Point.P* red/white corner fascia, showroom & yard rack sheds |
| Rue Carnot west approach | `1423.31` | `-869.54` | *Le Garden* terrace, all-red fuel totem, arched canopy & Carrefour |
| Parking west entry | `1426.12` | `-848.49` | Galerie promenade + Carrefour curved glazed rotunda |
| Carrefour Market center aisle | `1465.47` | `-841.74` | Full-height curved glazing, red `market`, landscaped mast islands |
| Station west drive-under lane | `1483.95` | `-884.86` | Close-up pumps (hoses, nozzles, LCD digits, CB) & `45.25 m` cover |
| Station east drive-under lane | `1487.30` | `-886.86` | Opposite fuel lane + open rollover car wash |
| 30–32 Rue Carnot (station exit) | `1506.10` | `-898.70` | *Adecco*, *Graines de Loire* boardwalk & *Hair Box* |
| Galerie promenade north | `1422.50` | `-832.34` | *Le Garden* & *Krys* furnished interiors (`44.55 m` shelter) |
| Galerie promenade south | `1438.93` | `-804.88` | *Amplifon*, *MG Styl'Dog* & *Nath'n Hair* |
| Mr. Bricolage approach | `1511.53` | `-853.00` | Silver hall, proud red rooftop `Mr.Bricolage` & stocked DIY racks |
| Carrefour Drive bays | `1498.98` | `-829.75` | NE Drive awning, sectional doors & check-in terminals |
| Rue Lavoisier rear docks | `1508.49` | `-742.79` | Rear reserve (`20062944`) & loading shutters |
