# Zone commerciale de la Fourchine / ZI Sud (Rue Carnot)

Authored landmark assembly (`landmark_fourchine`) for the commercial retail park northeast of Langeais by the lake, accessed from Rue Carnot (ZI Sud / Zone de la Fourchine) and backed by Rue Lavoisier.

## Surveyed Site & Provenance

All horizontal coordinates use the project RGF93 / Lambert-93 origin **504100 E, 6694800 N** (`Three.js x = E − 504100`, `y = H_NGF`, `z = 6694800 − N`).

- **Pivot (`quartier_fourchine.json`):** `[1482.0, 41.0, -826.0]`, `range: 340` m.
- **Primary site axis:** `+30.9°` ENE along Rue Carnot.
- **Ground alignment:** Sampled directly from `data/wide/grade.npy` (bilinear interpolation on the wide survey grid) so plinths, pump islands, curbs, light masts and sheltered thresholds sit flush on the playable surface (~`40.8–41.1 m` NGF).
- **Local survey inputs:**
  - **IGN BD TOPO** (`data/gis/batiment.json`, `data/gis/environs/est-batiment.json`, Licence Ouverte 2.0): exact building footprints for 9 commercial structures.
  - **IGN LiDAR HD** (`data/gis/lidar/0505-6696.laz`, Licence Ouverte 2.0): roof elevations, curved Carrefour entrance parapet profile (`47.35–49.35 m` NGF), station canopy soffit/fascia (`45.25–46.17 m` NGF), car-wash bay (`44.10 m`), totem peak (`46.94 m`), gallery canopy (`45.77 m`), and Mr. Bricolage heights (`46.60 m` main / `44.05–44.15 m` annexes).
  - **IGN BD ORTHO** (`data/gis/ortho8.jpg`, 0.20 m/px): layout of curved entry brow, rooftop skylight rows, fuel canopy lanes, trolley shelters, parking bay dividers and yard context.
  - **BAN** (`data/gis/ban-langeais.json`): Rue Carnot house numbering — `12–24` (galerie), `26` (Carrefour Market), `28` (Mr. Bricolage).
  - **OpenStreetMap** (`data/gis/environs/margin-osm.json`, ODbL 1.0): current gallery tenant order N→S (*Le Garden*, *Krys*, *Amplifon*, *MG Styl'Dog*, *Nath'n Hair*) and parking-aisle network (`ways 240–244, 500–501, 554`).

## Replaced BD TOPO Footprints (9)

| Building ID | Role | Area | LiDAR Roof (NGF) |
| ---: | --- | ---: | ---: |
| `329363` | Carrefour Market main hall + arched entrance (`26 Rue Carnot`) | 4,556 m² | 45.67 m (arch 49.35 m) |
| `20062944` | Carrefour Market rear delivery / reserve hall (`Rue Lavoisier`) | 490 m² | 47.77 m |
| `329365` | East technical service link | 57 m² | 45.52 m |
| `329359` | Station-service Carrefour Market fuel canopy (`24h/24`) | 80 m² | 46.17 m (soffit 45.25 m) |
| `329361` | Galerie commerciale retail strip (`12–24 Rue Carnot`) | 790 m² | 45.27 m |
| `329362` | Galerie commerciale continuous covered promenade | 129 m² | 45.77 m (soffit 44.55 m) |
| `329364` | Mr. Bricolage main store (`28 Rue Carnot`) | 1,030 m² | 46.60 m (fascia 47.45 m) |
| `329366` | Mr. Bricolage east materials / bâti depot | 211 m² | 44.05 m |
| `329367` | Mr. Bricolage NE covered garden / materials shelter | 74 m² | 44.15 m (soffit 43.65 m) |

## Authoring & Runtime Notes

- **Original geometry & signage:** Built procedurally via [fourchine.py](../blender_src/fourchine.py) using the standard `Quartier` kit (`pavillon.py` / `landmark_lib.py`). All signage uses 3D Blender font outlines (`paint` for colored marks/chevrons, `lampes` for warm-white backlit letters/soffit lights) with zero custom texture files and zero `| Type` collision.
- **Fuel totem:** Displays fuel grade headers (`GAZOLE`, `SP95-E10`, `SP98`, `E85`) with abstracted LED dashes rather than dated or fabricated prices.
- **Walk/drive-under `ceilings` (6 covers, positive XZ signed area):**
  - `Auvent station-service` (`45.25 m` NGF, ~4.30 m clearance; only the narrow central pump island is solid, keeping both 2.65 m fuel lanes drivable)
  - `Auvent Carrefour Market` (`44.35 m` NGF, ~3.45 m walk-under canopy)
  - `Auvent galerie commerciale` (`44.55 m` NGF, ~3.51 m promenade along all 5 shops)
  - `Portique lavage auto` (`43.65 m` NGF, open drive-through wash bay)
  - `Auvent entrée Mr. Bricolage` (`44.30 m` NGF)
  - `Auvent jardinerie Mr. Bricolage` (`43.65 m` NGF)
- **What is interpreted:** Individual cladding joint rhythms, storefront interior layouts behind `Vitrine`, pump housing geometry, wash bay fittings, trolley shelters, light masts and rear loading dock details are architectural interpretations grounded in the survey envelopes.

## Build & Verification

```powershell
& C:/Users/OG/tools/blender/blender.exe -b --factory-startup --threads 4 --python-exit-code 1 --python blender_src/fourchine.py
node --test tests/fourchine-site.test.js
```

## Suggested Driving & Capture Coordinates (`[x, z]`, Three.js)

| View / Test | `x` | `z` | Focus |
| --- | ---: | ---: | --- |
| Rue Carnot west approach | `1423.31` | `-869.54` | Fuel totem, station canopy & Carrefour arch from road |
| Parking west entry | `1426.12` | `-848.49` | Galerie promenade + Carrefour curved facade |
| Carrefour Market center aisle | `1465.47` | `-841.74` | Arched brow, backlit `CARREFOUR MARKET`, glazed vestibule |
| Station west drive-under lane | `1483.95` | `-884.86` | Pull under `45.25 m` canopy beside pumps (test rain cover) |
| Station east drive-under lane | `1487.30` | `-886.86` | Opposite fuel lane clearance |
| Galerie promenade north | `1422.50` | `-832.34` | *Le Garden* & *Krys* walk-under shelter (`44.55 m`) |
| Galerie promenade south | `1438.93` | `-804.88` | *Amplifon*, *MG Styl'Dog* & *Nath'n Hair* |
| Mr. Bricolage approach | `1511.53` | `-853.00` | Red fascia, glazed portal & NE garden shelter |
| Carrefour Drive bays | `1498.98` | `-829.75` | NE Drive awning & bays 1–2 |
| Rue Lavoisier rear docks | `1508.49` | `-742.79` | Rear reserve (`20062944`) & loading shutters |
