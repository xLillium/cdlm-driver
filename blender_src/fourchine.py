"""Zone de la Fourchine / ZI Sud (Rue Carnot) — Carrefour Market, Station-service,
Galerie commerciale (12–24 Rue Carnot), Mr. Bricolage (28 Rue Carnot),
30–32 Rue Carnot (Adecco / Graines de Loire / Hair Box) & 8 Rue Carnot (Point.P).

Authored in metres in Blender Z-up from local IGN BD TOPO footprints, IGN LiDAR HD
(0505-6696.laz), 20 cm BD ORTHO (ortho8.jpg), BAN house numbers, OpenStreetMap tenant
tags, and Oct 2026 CC BY-SA 4.0 Panoramax street-level visual references (atchisson).
Samples data/wide/grade.npy directly so every plinth, island, curb and threshold sits
flush on the playable driving surface without touching shared terrain generators.

Run headless with Blender 5.3.1:
    blender -b --factory-startup --threads 4 --python-exit-code 1 --python blender_src/fourchine.py
"""
from pathlib import Path
import json
import math
import sys
from math import cos, sin, pi, sqrt, hypot

sys.path.insert(0, str(Path(__file__).parent))

import bpy
import numpy as np
from pavillon import (
    Quartier, MATS, ROOT, BUILD, DEST, QA,
    rectangle, rounded, tint, mod, mix, lin, span,
    BLANC, PERLE, GRIS, ZINC, OMBRE, FONTE, PVC,
)

# ---------------------------------------------------------------------------
# Surveyed site datum & alignment (RGF93 / Lambert-93 origin 504100 E, 6694800 N)
# ---------------------------------------------------------------------------
ORIGIN = [1482.0, 41.0, -826.0]  # Three.js [X_east, Y_ngf, Z_south = -N_rel]
RANGE = 420
SITE_DEG = 30.9                  # ENE Rue Carnot / retail park axis
SITE_RAD = math.radians(SITE_DEG)

# 15 verified IGN BD TOPO building IDs replaced by this assembly (all in world.json.gz)
BUILDINGS = [
    329363,    # Carrefour Market main hall + curved glazed rotunda (26 Rue Carnot)
    20062944,  # Carrefour Market rear delivery / reserve hall (Rue Lavoisier)
    329365,    # East service link corridor
    329359,    # Station-service Carrefour Market curved fuel canopy (Rue Carnot)
    329361,    # Galerie commerciale retail strip (12-24 Rue Carnot)
    329362,    # Galerie commerciale continuous covered promenade canopy
    329364,    # Mr. Bricolage main store (28 Rue Carnot)
    329366,    # Mr. Bricolage east materials / bati depot
    329367,    # Mr. Bricolage NE covered garden / materials shelter
    329282,    # 30-32 Rue Carnot commercial pavilion (Adecco / Graines de Loire / Hair Box)
    329285,    # 30-32 Rue Carnot south commercial wing
    329286,    # 30-32 Rue Carnot east annex awning
    329294,    # 8 Rue Carnot Point.P main hall
    21602287,  # Point.P covered timber / materials rack shed north
    21602285,  # Point.P covered timber / materials rack shed south
]

# Surveyed BD TOPO rings in local site (u = ENE, v = NNW toward Rue Carnot) frame
RING_CARREFOUR_SHELL = [
    (-46.63, -10.05), (-37.20, -10.05), (-37.20, -13.60), (2.20, -13.60),
    (2.20, -10.05), (9.60, -10.05), (9.60, -11.90), (23.40, -11.90),
    (23.40, -10.07), (26.96, -10.07), (26.90, -18.54), (27.02, -37.61),
    (26.99, -59.85), (7.22, -59.79), (7.05, -62.60), (6.97, -67.80),
    (2.20, -67.98), (2.42, -62.74), (-62.16, -62.78), (-62.10, -28.21),
    (-46.49, -28.22), (-46.68, -16.46),
]
RING_RESERVE = [(-55.39, -62.76), (-3.55, -62.79), (-4.14, -72.34), (-55.35, -72.22)]
RING_LINK = [(7.05, -62.60), (27.00, -62.77), (26.99, -59.85), (7.22, -59.79)]
RING_GALERIE_FULL = [(-61.65, -16.36), (-48.74, -16.39), (-49.15, 45.04), (-61.99, 44.80)]
RING_GALERIE_BACK = [(-61.65, -16.36), (-51.40, -16.39), (-51.65, 45.04), (-61.99, 44.80)]
RING_AUVENT = [(-48.74, -16.39), (-46.68, -16.46), (-46.63, -9.96), (-47.09, 44.97), (-49.15, 45.04)]
RING_BRICO_FULL = [
    (26.90, -18.54), (27.02, -37.61), (30.61, -37.66), (30.70, -63.59),
    (48.28, -63.62), (48.49, -37.76), (56.64, -37.97), (56.46, -18.40),
]
RING_BRICO_SHELL = [
    (26.90, -18.54), (27.02, -37.61), (30.61, -37.66), (30.70, -63.59),
    (48.28, -63.62), (48.49, -37.76), (56.64, -37.97), (56.46, -18.40),
    (49.40, -18.45), (49.40, -21.40), (34.00, -21.40), (34.00, -18.52),
]
RING_BRICO_DEPOT = [(48.28, -63.62), (56.53, -63.66), (56.64, -37.97), (48.49, -37.76)]
RING_BRICO_SHELTER = [(56.46, -18.40), (60.18, -18.42), (60.45, -38.04), (56.64, -37.97)]

# Priority A — 30-32 Rue Carnot (Adecco / Graines de Loire / Hair Box)
RING_CARNOT32_FULL = [(72.66, 39.03), (70.38, 39.12), (71.06, 57.00), (72.89, 56.95), (94.28, 56.27), (94.04, 38.35)]
RING_CARNOT32_BACK = [(72.95, 38.95), (73.15, 54.40), (94.20, 54.00), (94.04, 38.45)]
RING_CARNOT32_SOUTH = [(96.97, 29.61), (97.00, 31.80), (77.95, 32.49), (77.10, 20.17), (96.77, 19.35), (96.82, 21.77)]
RING_CARNOT32_ANNEX = [(96.97, 29.61), (96.82, 21.77), (98.44, 21.74), (98.44, 29.54)]

# Priority B — 8 Rue Carnot (Point.P hall + 2 covered yard sheds)
RING_POINTP_FULL = [(-115.18, 51.34), (-114.97, -17.43), (-94.75, -16.94), (-95.14, 54.26), (-115.27, 54.31)]
RING_POINTP_SHELL = [
    (-115.18, 51.34), (-114.97, -17.43), (-94.75, -16.94),
    (-95.08, 39.50), (-97.20, 39.50), (-97.25, 51.80),
    (-110.50, 51.80), (-110.50, 54.30), (-115.27, 54.31),
]
RING_PP_SHED_N = [(-67.37, -7.22), (-82.00, -7.32), (-81.94, -2.35), (-67.29, -2.03)]
RING_PP_SHED_S = [(-69.32, -16.90), (-83.70, -16.79), (-84.17, -11.73), (-68.79, -12.32)]

# Palette calibrated against Oct 2026 Panoramax street photos of Zone de la Fourchine
CF_BLUE = 0x144990
CF_RED = 0xc92228
CF_RED_BRIGHT = 0xdc262c
CF_WHITE = 0xeeeff1
CF_MID_GREY = 0x777c82       # Real Carrefour flanking metallic cladding
CF_SILVER = 0xc4c9ce         # Real Mr. Bricolage & Point.P light silver cladding
CF_SLATE = 0x2c3239          # Real Carrefour curved rotunda roof & dark mullions
CF_DARK = 0x1f2328
CF_PLINTH = 0x43484f

BRICO_RED = 0xc82228
BRICO_CHAR = 0x343940
BRICO_STEEL = 0x8e949b

GAL_GREY = 0x62676d
GAL_CREAM = 0xe4e0d8
GAL_CHAR = 0x2a2f35
KRYS_BLUE = 0x153a72
AMPLI_CORAL = 0xd23b3c
PET_TEAL = 0x2c6b69
SALON_DARK = 0x24282d
GARDEN_BRICK = 0x8d5742
WARM_WOOD = 0x9b6d43

GRAINES_TEAL = 0x2aa89c      # Graines de Loire distinctive turquoise fascia
ADECCO_RED = 0xd4252a
HAIRBOX_CREAM = 0xede5d6
POINTP_RED = 0xcc2027

YELLOW_SAFE = 0xe2b11e
FUEL_GREEN = 0x208839
FUEL_BLUE = 0x1b59ad
WASH_BLUE = 0x2972a6
INT_FLOOR = 0x3b3f44         # Shaded realistic retail interiors (never bare white)
INT_BACK = 0x45494f
INT_CEIL = 0x2b2f35


# ---------------------------------------------------------------------------
# Wide playable ground sampler (data/wide/grade.npy — exact scripts/geo.py grid)
# ---------------------------------------------------------------------------
_GRADE_CACHE = None


def _grade_grid():
    global _GRADE_CACHE
    if _GRADE_CACHE is None:
        path = ROOT / 'data' / 'wide' / 'grade.npy'
        if path.is_file():
            _GRADE_CACHE = np.load(path)
        else:
            _GRADE_CACHE = np.full((1, 1), ORIGIN[1], dtype=np.float32)
    return _GRADE_CACHE


def sample_grade_ngf(x_game, z_game):
    """Bilinear sample of data/wide/grade.npy at Three.js (x_east, z_south)."""
    grid = _grade_grid()
    if grid.shape == (1, 1):
        return float(ORIGIN[1])
    fx = float(x_game) + 3500.0 - 0.5
    fz = float(z_game) + 2700.0 - 0.5
    h, w = grid.shape
    fx = max(0.0, min(w - 1.0001, fx))
    fz = max(0.0, min(h - 1.0001, fz))
    x0 = int(math.floor(fx))
    z0 = int(math.floor(fz))
    tx = fx - x0
    tz = fz - z0
    v00 = float(grid[z0, x0])
    v10 = float(grid[z0, x0 + 1])
    v01 = float(grid[z0 + 1, x0])
    v11 = float(grid[z0 + 1, x0 + 1])
    return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz


def signed_area_xz(ring):
    """Signed area in Three.js XZ plane (positive when oriented +X -> +Z)."""
    n = len(ring)
    return 0.5 * sum(
        ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1]
        for i in range(n)
    )


def ccw_xy(ring):
    """Ensure simple 2D polygon has positive signed area in local XY."""
    n = len(ring)
    a = 0.5 * sum(
        ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1]
        for i in range(n)
    )
    return list(ring) if a >= 0 else list(reversed(ring))


class Fourchine(Quartier):
    """Commercial retail-park builder inheriting the standard Quartier kit."""

    def __init__(self, low=False):
        super().__init__('fourchine', ORIGIN, RANGE, low)
        self.ids = list(BUILDINGS)
        self.ceilings = []
        self.luminaires = []

    def luminaire(self, x, y, z, k, peak, reach, radius):
        # Record the centre in the current construction frame. Lettering,
        # card terminals and pump LCDs also glow, but never light the road.
        if self.low:
            return
        east, south, height = self.survey(x, y, z)
        self.luminaires.append(dict(position=rounded([east, height, south]),
                                     k=k, peak=peak, range=reach, radius=radius))

    def terrain(self, x, y):
        gx, gz, _ = self.survey(x, y, 0.0)
        return sample_grade_ngf(gx, gz) - self.origin[1]

    def ceiling(self, ring4, underside_z, name='Auvent'):
        """Record walk/drive-under cover {name, ring(4 XZ pts, +area), ceiling(NGF)}."""
        assert len(ring4) == 4, (name, len(ring4))
        pts = self.ring(ring4)
        if signed_area_xz(pts) < 0:
            pts.reverse()
        assert signed_area_xz(pts) > 1e-4, (name, pts)
        h_ngf = round(float(self.survey(0.0, 0.0, underside_z)[2]), 4)
        self.ceilings.append({'name': name, 'ring': pts, 'ceiling': h_ngf})

    def carrefour_logo(self, x, y, z, size=1.35, lit=True, mono_col=None):
        """Geometric Carrefour diamond chevron emblem facing local -Y.
        If mono_col is set (e.g. CF_RED_BRIGHT on glass rotunda or CF_WHITE on red totem),
        renders the modern monochrome emblem; otherwise renders red/white/blue chevrons.
        """
        if self.low:
            self.slab(x, y, z, size * 1.15, size * 0.85, mono_col or CF_RED, 'paint')
            return
        s = size * 0.5
        if mono_col is None:
            back_m = 'lampes' if lit else 'paint'
            diamond = [
                (x - s * 1.18, y + 0.014, z),
                (x, y + 0.014, z - s * 0.86),
                (x + s * 1.18, y + 0.014, z),
                (x, y + 0.014, z + s * 0.86),
            ]
            self.panel3(diamond, back_m, CF_WHITE)
        m_left = 'lampes' if (mono_col == CF_WHITE and lit) else 'paint'
        m_right = m_left
        c_left = mono_col if mono_col is not None else CF_RED
        c_right = mono_col if mono_col is not None else CF_BLUE
        red_l = [
            (x - s * 1.05, y, z),
            (x - s * 0.34, y, z - s * 0.66),
            (x - s * 0.14, y, z - s * 0.44),
            (x - s * 0.58, y, z),
            (x - s * 0.14, y, z + s * 0.44),
            (x - s * 0.34, y, z + s * 0.66),
        ]
        self.put(red_l, [(0, 1, 2, 3), (0, 3, 4, 5)], m_left, c_left)
        blue_r = [
            (x + s * 1.05, y, z),
            (x + s * 0.18, y, z + s * 0.70),
            (x - s * 0.02, y, z + s * 0.42),
            (x + s * 0.36, y, z + s * 0.18),
            (x + s * 0.36, y, z - s * 0.18),
            (x - s * 0.02, y, z - s * 0.42),
            (x + s * 0.18, y, z - s * 0.70),
        ]
        self.put(blue_r, [(0, 1, 2, 3), (0, 3, 4), (0, 4, 5, 6)], m_right, c_right)

    def shop_box(self, w, depth, z0, z1, back_col=INT_BACK, floor_col=INT_FLOOR, wall_glow=0x6e6456, glow_segs=3):
        """Realistic tonally-shaded recessed shop interior (replaces flat bare slabs).
        Local X = width centered at 0, local Y = 0 (glass) -> depth (rear wall), Z = z0..z1.
        Uses segmented recessed wall-wash pools instead of a single continuous bright ruler bar.
        """
        hw = w * 0.5
        # Dark tiled floor + shaded ceiling plenum
        self.flat(-hw, hw, 0.0, depth, z0 + 0.02, 'matte', floor_col)
        self.flat(-hw, hw, 0.0, depth, z1 - 0.02, 'matte', INT_CEIL)
        # Vertical tonal gradient on rear wall (darker low, subtly warmer/lit high)
        c_bot = mod(back_col, 0.65)
        c_top = mod(back_col, 1.04)
        self.quad((-hw, depth, z0), (hw, depth, z0), (hw, depth, z1), (-hw, depth, z1),
                  'matte', [c_bot, c_bot, c_top, c_top])
        # Subtle segmented warm indirect bounce pools high on rear wall (no unbroken white stripe)
        if not self.low and glow_segs > 0:
            seg_span = (w * 0.84) / glow_segs
            seg_w = seg_span * 0.62
            for k in range(glow_segs):
                gx = -w * 0.42 + (k + 0.5) * seg_span
                self.slab(gx, depth - 0.04, z1 - 0.48, seg_w, 0.42, wall_glow, 'nuit')
        # Side return walls inside display depth
        for s in (-1, 1):
            sx = s * hw
            self.quad((sx, 0.0, z0), (sx, depth, z0), (sx, depth, z1), (sx, 0.0, z1),
                      'matte', [mod(back_col, 0.72), c_bot, c_top, mod(back_col, 0.92)])

    def hose_curve(self, pts, radius=0.019, mat='matte', col=0x17191c):
        """Multi-segment curved rubber fuel hose built from smooth pipe segments."""
        for a, b in zip(pts, pts[1:]):
            if math.dist(a, b) > 0.005:
                self.beam(a, b, radius * 2.0, mat, col, sides=6)

    def paved_pad(self, u0, u1, v0, v1, nu=4, nv=4, mat='sport', col=0x5c6066, lift=0.05, feather=0.0):
        """Terrain-conforming paved apron sampling grade.npy at every grid vertex.
        When feather > 0, adds a gentle sloped outer skirt tapering smoothly from +lift
        down to -0.025 m underneath the surrounding grade (zero hard step across drives).
        """
        if feather > 0.0:
            us = [u0 - feather] + list(span(u0, u1, nu)) + [u1 + feather]
            vs = [v0 - feather] + list(span(v0, v1, nv)) + [v1 + feather]
            nu_t, nv_t = len(us) - 1, len(vs) - 1
            pts = []
            for j, v in enumerate(vs):
                row = []
                for i, u in enumerate(us):
                    on_edge = (i == 0 or i == nu_t or j == 0 or j == nv_t)
                    dz = -0.025 if on_edge else lift
                    row.append((u, v, self.terrain(u, v) + dz))
                pts.append(row)
            for j in range(nv_t):
                for i in range(nu_t):
                    self.quad(pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i], mat, col)
            return
        us = span(u0, u1, nu)
        vs = span(v0, v1, nv)
        pts = [[(u, v, self.terrain(u, v) + lift) for u in us] for v in vs]
        for j in range(nv):
            for i in range(nu):
                self.quad(pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i], mat, col)
        drop = 0.20
        for i in range(nu):
            a, b = pts[0][i], pts[0][i + 1]
            self.quad((a[0], a[1], a[2] - drop), (b[0], b[1], b[2] - drop), b, a, 'beton', 0x7b7872)
            a, b = pts[nv][i + 1], pts[nv][i]
            self.quad((a[0], a[1], a[2] - drop), (b[0], b[1], b[2] - drop), b, a, 'beton', 0x7b7872)
        for j in range(nv):
            a, b = pts[j + 1][0], pts[j][0]
            self.quad((a[0], a[1], a[2] - drop), (b[0], b[1], b[2] - drop), b, a, 'beton', 0x7b7872)
            a, b = pts[j][nu], pts[j + 1][nu]
            self.quad((a[0], a[1], a[2] - drop), (b[0], b[1], b[2] - drop), b, a, 'beton', 0x7b7872)

    def finish(self, notes):
        val = dict(
            asset=self.asset,
            position=self.origin,
            range=self.distance,
            buildings=self.ids,
            clear=self.clear,
            solids=self.solids,
            floors=self.floors,
            ceilings=self.ceilings,
            luminaires=self.luminaires,
            trees=self.trees,
        )
        meta = {
            'position': self.origin,
            'buildings': self.ids,
            'solids': len(self.solids),
            'walkPlanes': len(self.floors),
            'ceilings': len(self.ceilings),
            'modelNotes': notes,
            'source': (
                'IGN BD TOPO, LiDAR HD (0505-6696.laz), BD ORTHO (ortho8.jpg), BAN Rue Carnot, '
                'OpenStreetMap et vues de rue Panoramax (atchisson, oct. 2026, CC BY-SA 4.0). '
                'Géométrie originale, aucune image photographique intégrée.'
            ),
        }
        self.write(meta)
        if not self.low:
            out = ROOT / 'blender_src' / ('quartier_' + self.asset + '.json')
            out.write_text(json.dumps(val, ensure_ascii=False, indent=1) + '\n', encoding='utf8')


# ---------------------------------------------------------------------------
# 1. Carrefour Market (329363), Rear Reserve (20062944) & East Link (329365)
# ---------------------------------------------------------------------------

def build_carrefour(S):
    """Photo-faithful Carrefour Market: full-height dark-glazed curved rotunda,
    red 'market' branding, medium-grey flanking cladding, rich Drive & rear docks.
    """
    S.section('01 · Carrefour Market', 'Halle principale et façades latérales')
    g_main = S.terrain(-15.0, -30.0)
    toe = g_main - 0.55
    roof_z = 45.67 - ORIGIN[1]       # 4.67 m local (LiDAR p50 = 45.67 m NGF)
    parapet_z = roof_z + 0.42        # 5.09 m local

    # Main sales hall shell behind the curved glazed rotunda & Drive bay
    main_ring = ccw_xy(RING_CARREFOUR_SHELL)
    S.prism(main_ring, toe, roof_z, 'tray', CF_MID_GREY, 2)
    # Roof bridge closing behind the curved rotunda & above Drive recess
    S.block(-17.5, -11.8, roof_z - 0.45, 39.8, 3.6, 0.90, 'tray', CF_MID_GREY)
    S.block(16.5, -11.0, roof_z - 0.65, 14.0, 1.9, 1.30, 'tray', CF_MID_GREY)
    S.prism(main_ring, roof_z - 0.04, roof_z + 0.04, 'sport', 0x565a60, 2)

    # Medium-grey architectural coping, pilasters & dark plinth (Panoramax c289e0cc)
    for a, b in zip(main_ring, main_ring[1:] + [main_ring[0]]):
        seg_len = hypot(b[0] - a[0], b[1] - a[1])
        if seg_len < 0.35:
            continue
        mx, my = (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5
        if (-37.4 <= mx <= 2.4 and my > -13.8) or (9.4 <= mx <= 23.6 and my > -12.1):
            continue
        with S.edge(a, b) as L:
            S.block(L * 0.5, 0.08, parapet_z - 0.20, L + 0.06, 0.26, 0.42, 'iron', CF_SLATE)
            S.block(L * 0.5, -0.02, g_main + 0.38, L + 0.04, 0.10, 0.88, 'beton', CF_PLINTH)
            if not S.low and L > 6.0:
                # Subtle Carrefour red architectural trim stripe on front flanking piers
                if my > -12.0:
                    S.slab(L * 0.5, -0.04, parapet_z - 0.48, L, 0.16, CF_RED, 'paint')
                n_pil = max(1, int(L / 6.5))
                for k in range(1, n_pil):
                    px = L * k / n_pil
                    S.block(px, -0.03, (g_main + roof_z) * 0.5, 0.14, 0.10, roof_z - g_main, 'iron', CF_SLATE)

    S.solid(rectangle(-46.65, 26.98, -62.78, -10.10), toe, parapet_z + 3.2, 'Carrefour Market')
    S.solid(rectangle(-62.16, -46.49, -62.78, -28.21), toe, parapet_z, 'Carrefour Réserve Ouest')
    S.zone(rectangle(-63.5, 28.0, -73.5, -3.2))

    # --- Signature Full-Height Glazed Curved Rotunda (Panoramax c289e0cc / 4b8d695c) ---
    S.section('01 · Carrefour Market', 'Rotonde vitrée courbe et enseigne market')
    g_front = S.terrain(-17.5, -6.0)
    arch_u0, arch_u1 = -39.0, 3.53
    arch_mid = 0.5 * (arch_u0 + arch_u1)
    arch_half = 0.5 * (arch_u1 - arch_u0)

    # Real rotunda profile from LiDAR + Panoramax: tall glazed curtain wall curving smoothly
    # under a crisp, thin cantilevered dark-slate arched roof deck (47.5..49.25 m NGF).
    def arch_v(u, inset=0.0):
        t = max(-1.0, min(1.0, (u - arch_mid) / arch_half))
        base = -9.87 + 5.70 * (1.0 - t * t)
        if inset > 0.0:
            return base - inset * (1.0 - 0.82 * t * t)
        return base

    def arch_top_z(u):
        t = max(-1.0, min(1.0, (u - arch_mid) / arch_half))
        return (47.55 + 1.75 * (1.0 - t * t)) - ORIGIN[1]

    canopy_thick = 0.48
    steps = 6 if S.low else 24
    us = span(arch_u0, arch_u1, steps)
    for i, (u0, u1) in enumerate(zip(us, us[1:])):
        # Cantilevered dark-slate roof brow (projects 1.55 m past the curved glass line)
        v0, v1 = arch_v(u0, 0.0), arch_v(u1, 0.0)
        z0, z1 = arch_top_z(u0), arch_top_z(u1)
        zb0, zb1 = z0 - canopy_thick, z1 - canopy_thick
        # Thin sleek dark-slate cantilevered fascia rim
        S.quad((u0, v0, zb0), (u1, v1, zb1), (u1, v1, z1), (u0, v0, z0), 'iron', CF_SLATE)
        # Subtle red pinstripe along underside edge of roof rim
        S.quad((u0, v0 + 0.02, zb0), (u1, v1 + 0.02, zb1),
               (u1, v1 + 0.02, zb1 + 0.09), (u0, v0 + 0.02, zb0 + 0.09), 'paint', CF_RED)
        # Curved standing-seam dark roof deck tying back to v = -10.05
        S.quad((u0, v0, z0), (u1, v1, z1), (u1, -10.05, z1 - 0.55), (u0, -10.05, z0 - 0.55), 'tray', CF_SLATE)
        # Dark interior acoustic spandrel/rear atrium closure above main hall roof so sky never bleeds through upper glass
        S.quad((u0, -10.05, roof_z - 0.55), (u1, -10.05, roof_z - 0.55),
               (u1, -10.05, z1 - 0.52), (u0, -10.05, z0 - 0.52), 'matte', 0x2a2e34)
        # Warm-grey acoustic slatted soffit underneath the overhang
        vg0, vg1 = arch_v(u0, 1.55), arch_v(u1, 1.55)
        S.quad((u0, vg0, zb0), (u1, vg1, zb1), (u1, v1, zb1), (u0, v0, zb0), 'paint', 0x4b5057)

        # Full-height curved glazed curtain wall set 1.55 m inside the overhang!
        # Lower dark-grey spandrel kicker (0.32 m), glazed bay up to roof soffit
        S.quad((u0, vg0, g_front + 0.32), (u1, vg1, g_front + 0.32),
               (u1, vg1, zb1), (u0, vg0, zb0), 'vitrine', 0x26313b)
        S.quad((u0, vg0 + 0.02, g_front - 0.15), (u1, vg1 + 0.02, g_front - 0.15),
               (u1, vg1 + 0.02, g_front + 0.34), (u0, vg0 + 0.02, g_front + 0.34), 'iron', CF_DARK)
        # Crisp dark aluminum vertical mullions & two horizontal transoms (Panoramax c289e0cc)
        if not S.low:
            S.beam((u0, vg0 + 0.04, g_front), (u0, vg0 + 0.04, zb0), 0.09, 'iron', CF_DARK)
            for tz in (g_front + 2.48, g_front + 4.45):
                if tz < min(zb0, zb1) - 0.15:
                    S.beam((u0, vg0 + 0.04, tz), (u1, vg1 + 0.04, tz), 0.08, 'iron', CF_DARK)

    # End piers closing the curved glazing back into v = -10.05
    for end_u in (arch_u0, arch_u1):
        ev = arch_v(end_u, 0.0)
        ez = arch_top_z(end_u)
        S.block(end_u, 0.5 * (ev - 10.05), 0.5 * (g_front + ez), 0.32, max(0.35, ev + 10.05), ez - g_front + 0.2, 'iron', CF_SLATE)

    # Slim dark steel canopy columns along the outer curve overhang + recessed warm soffit LEDs
    for uc in (-34.2, -26.0, -17.7, -9.4, -1.2):
        vc = arch_v(uc, 0.35)
        gc = S.terrain(uc, vc)
        zt = arch_top_z(uc) - canopy_thick + 0.06
        S.lathe(uc, vc, [(gc - 0.18, 0.13), (zt, 0.12)], 'iron', CF_DARK, 10)
        if not S.low:
            S.lathe(uc, vc, [(gc, 0.16), (gc + 0.45, 0.16)], 'paint', CF_RED, 10)
    if not S.low:
        for ul in span(-34.0, -1.5, 10):
            vl = arch_v(ul, 0.78)
            zl = arch_top_z(ul) - canopy_thick - 0.015
            S.flat(ul - 0.55, ul + 0.55, vl - 0.14, vl + 0.14, zl, 'lampes', 0xfff2db)
            S.luminaire(ul, vl, zl, 3500, 29, 11, 0.32)

    # Photo-faithful glowing RED Carrefour diamond + lowercase 'market' mounted on upper glazing!
    sign_u = arch_mid
    sign_v = arch_v(sign_u, 1.38)
    sign_z = g_front + 5.45
    with S.local(sign_u, sign_v, 0.0, pi):
        # Horizontal aluminum carrier rail across the curved glazing
        S.block(0.0, 0.18, sign_z, 19.2, 0.12, 0.14, 'iron', CF_DARK)
        S.block(0.0, 0.18, sign_z - 0.65, 19.2, 0.12, 0.10, 'iron', CF_DARK)
        # Signature red Carrefour chevron + bold lowercase red 'market' (matches Panoramax c289e0cc!)
        S.carrefour_logo(-6.6, -0.04, sign_z, size=2.15, lit=False, mono_col=CF_RED_BRIGHT)
        S.sign_text('market', 1.5, -0.04, sign_z - 0.05, 11.4, 1.65, CF_RED_BRIGHT, 'paint', depth=0.08)

    # Rich, layered, lived-in supermarket interior behind the curved glass rotunda!
    S.section('01 · Carrefour Market', 'Intérieur vestibule, caisses et rayons')
    with S.local(-17.5, -9.90, 0.0, pi):
        S.shop_box(38.0, 3.65, g_front, g_front + 4.20, back_col=0x3c4148, floor_col=0x383c42, wall_glow=0x665e52, glow_segs=6)
        if not S.low:
            # Automatic sliding glass entry/exit portals with raised headers, dark floor mats & stainless rails
            for dx, lbl, hcol in [(-5.4, 'ENTREE', CF_RED), (5.4, 'SORTIE', CF_SLATE)]:
                S.block(dx, -2.55, g_front + 2.66, 4.3, 0.22, 0.36, 'paint', hcol)
                S.sign_text(lbl, dx, -2.67, g_front + 2.66, 1.85, 0.19, CF_WHITE, 'lampes')
                S.flat(dx - 1.9, dx + 1.9, -2.9, -1.6, g_front + 0.035, 'matte', 0x22252a)
                for s in (-1, 1):
                    S.block(dx + s * 2.05, -2.55, g_front + 1.30, 0.10, 0.14, 2.60, 'iron', CF_DARK)
            # Layered checkout lanes: dark counters, conveyor belts, acrylic dividers, POS monitors & lane cubes
            for j in range(-4, 5):
                cx = j * 3.85
                S.block(cx, 1.15, g_front + 0.45, 0.92, 1.90, 0.90, 'piece', 0x4b5159)
                S.block(cx, 1.15, g_front + 0.92, 0.50, 1.80, 0.04, 'matte', 0x1e2126)
                S.block(cx + 0.28, 0.68, g_front + 1.18, 0.34, 0.07, 0.28, 'iron', CF_DARK)
                S.block(cx - 0.36, 1.30, g_front + 1.05, 0.06, 0.95, 0.24, 'iron', 0x767d85)
                # Modest suspended checkout number plaques
                S.block(cx, 1.75, g_front + 2.95, 0.36, 0.36, 0.36, 'paint', CF_RED if j % 2 else CF_BLUE)
            # Natural, varied supermarket shelving bays (muted organic grocery clusters — NO giant primary bars!)
            shelf_pal = (0x8c7a62, 0x6b5a4a, 0x9c8c74, 0x5c6b58, 0x7a4e46, 0x646c75, 0xa89268, 0x4d5661)
            for j in range(-5, 6):
                gx = j * 3.25
                # Dark-grey steel gondola frame + slim off-white shelf decks
                S.block(gx, 3.22, g_front + 1.12, 2.65, 0.46, 2.20, 'iron', 0x3b4047)
                for s in (-1.30, 1.30):
                    S.block(gx + s, 3.00, g_front + 1.12, 0.06, 0.52, 2.22, 'iron', 0x555c64)
                for row_k in range(4):
                    sz = g_front + 0.42 + row_k * 0.46
                    S.block(gx, 2.98, sz - 0.08, 2.54, 0.42, 0.04, 'piece', 0x8f949a)
                    # 4 small varied, staggered product packs per shelf with realistic gaps
                    for pk in range(4):
                        px = gx - 0.90 + pk * 0.60 + (((j * 7 + row_k * 3 + pk) % 3) - 1) * 0.04
                        pw = 0.34 + ((j + pk * 2 + row_k) % 3) * 0.08
                        ph = 0.20 + ((j * 3 + pk + row_k) % 3) * 0.06
                        pcol = shelf_pal[(j * 5 + row_k * 3 + pk * 2) % len(shelf_pal)]
                        S.block(px, 2.94, sz + ph * 0.5 - 0.05, pw, 0.24, ph, 'piece', pcol)
            # Subtle segmented overhead linear lighting strips in dark ceiling plenum
            for seg_x in (-12.0, -4.0, 4.0, 12.0):
                S.flat(seg_x - 3.2, seg_x + 3.2, 0.65, 0.95, g_front + 4.10, 'lampes', 0xffeccf)

    # Outdoor seasonal red/white market kiosk on east shoulder of rotunda (clear of aisle way 240)
    if not S.low:
        ku, kv = 5.8, -8.2
        gk = S.terrain(ku, kv)
        with S.local(ku, kv, 0.0, 0.0):
            S.block(0.0, 0.0, gk + 0.14, 3.48, 2.28, 0.36, 'beton', CF_PLINTH)
            S.block(0.0, 0.0, gk + 1.20, 3.4, 2.2, 2.10, 'panel', 0xe6e3dc)
            S.prism([(-1.92, gk + 2.24), (1.92, gk + 2.24), (0.0, gk + 2.90)], -1.32, 1.32, 'paint', CF_RED, 1)
            # Shuttered counter window, awning valance, wood counter shelf & dark interior shadow
            S.block(0.0, 1.06, gk + 1.38, 2.15, 0.14, 0.96, 'matte', 0x2a2d32)
            S.block(0.0, 1.13, gk + 1.38, 2.05, 0.06, 0.88, 'vitrine', 0x26313b)
            S.block(0.0, 1.24, gk + 1.88, 2.30, 0.30, 0.18, 'paint', CF_RED)
            S.block(0.0, 1.26, gk + 0.92, 2.35, 0.34, 0.08, 'oak', WARM_WOOD)
            S.solid(rectangle(-1.85, 1.85, -1.25, 1.25), gk - 0.15, gk + 3.0, 'Kiosque parvis')

    # Walkable entrance promenade & rain ceiling under the curved brow
    S.floor(rectangle(-36.5, 2.5, -10.05, -4.40), g_front + 0.03, name='Parvis Carrefour Market')
    S.ceiling(rectangle(-36.0, 2.0, -10.05, -5.00), 47.0 - ORIGIN[1], name='Auvent Carrefour Market')

    # --- Rich Carrefour Drive Pickup Bay (NE corner u=[9.6..23.4], v=-10.07..-11.90) ---
    S.section('01 · Carrefour Market', 'Carrefour Drive et bornes de retrait')
    with S.local(16.5, -10.12, 0.0, pi):
        g_drv = S.terrain(0.0, -1.0)
        drv_ceil = g_drv + 3.25
        # Crisp dark-slate/blue overhanging Drive canopy + soffit LED strips
        S.block(0.0, -1.65, drv_ceil + 0.24, 14.6, 3.45, 0.46, 'paint', CF_BLUE, ch=0.02)
        S.slab(0.0, -3.38, drv_ceil + 0.08, 14.6, 0.12, CF_WHITE, 'paint')
        S.sign_text('CARREFOUR DRIVE', 0.0, -3.39, drv_ceil + 0.28, 7.2, 0.28, CF_WHITE, 'lampes')
        if not S.low:
            S.flat(-6.2, 6.2, -2.2, -1.4, drv_ceil - 0.015, 'lampes', 0xfff5e4)
            for dx in (-4.2, 0, 4.2):
                S.luminaire(dx, -1.8, drv_ceil - 0.015, 3850, 24, 9, 0.43)
        # Shaded recessed Drive facade with framed sectional dispatch doors, parcel lockers & crate staging
        S.shop_box(13.6, 1.75, g_drv, drv_ceil, back_col=0x393f46, floor_col=0x35393e, wall_glow=0x665e52, glow_segs=3)
        for sx, num in [(-3.4, '1'), (3.4, '2')]:
            # Dark rubber dock-seal jambs & lintel framing the sectional dispatch door
            S.block(sx, 0.16, g_drv + 1.46, 3.16, 0.22, 3.04, 'iron', CF_DARK)
            S.block(sx, 0.12, g_drv + 1.45, 2.86, 0.14, 2.88, 'iron', 0x565d66)
            if not S.low:
                for sl in range(1, 6):
                    S.slab(sx, 0.04, g_drv + sl * 0.48, 2.74, 0.028, CF_DARK, 'matte')
                # Framed vision panel window in sectional door
                S.block(sx, 0.045, g_drv + 1.72, 2.28, 0.04, 0.48, 'iron', CF_DARK)
                S.slab(sx, 0.02, g_drv + 1.72, 2.16, 0.38, 0x35434f, 'vitrine')
                # Numbered Drive bay header plaque + detailed curbside check-in terminal (bezel, header, scanner slot!)
                S.block(sx, -3.10, drv_ceil - 0.48, 0.72, 0.10, 0.62, 'paint', CF_WHITE)
                S.sign_text(num, sx, -3.16, drv_ceil - 0.48, 0.12 if num == '1' else 0.28, 0.38, CF_BLUE, 'paint')
                tx_p = sx - 1.85
                S.block(tx_p, -2.55, g_drv + 0.04, 0.46, 0.40, 0.12, 'iron', CF_DARK)
                S.block(tx_p, -2.55, g_drv + 0.80, 0.34, 0.28, 1.52, 'paint', CF_BLUE, ch=0.02)
                S.block(tx_p, -2.69, g_drv + 1.24, 0.27, 0.03, 0.44, 'iron', CF_DARK)
                S.slab(tx_p, -2.71, g_drv + 1.38, 0.22, 0.07, CF_RED, 'paint')
                S.slab(tx_p, -2.71, g_drv + 1.24, 0.22, 0.16, 0x9fd0f2, 'lampes')
                S.slab(tx_p, -2.71, g_drv + 1.09, 0.18, 0.06, 0x161a1f, 'matte')
                for bs in (-1.62, 1.62):
                    S.block(sx + bs, -0.25, g_drv + 0.48, 0.14, 0.14, 0.96, 'paint', YELLOW_SAFE)
        # Central framed dispatch office window (hollow perimeter frame so stacked crates & desk are clearly visible!)
        S.slab(0.0, 0.03, g_drv + 1.45, 2.54, 2.46, 0x2c3944, 'vitrine')
        for fz in (g_drv + 0.19, g_drv + 2.71):
            S.block(0.0, 0.02, fz, 2.70, 0.12, 0.09, 'iron', CF_DARK)
        for fx in (-1.31, 1.31):
            S.block(fx, 0.02, g_drv + 1.45, 0.09, 0.12, 2.60, 'iron', CF_DARK)
        if not S.low:
            S.block(0.0, 0.02, g_drv + 2.15, 2.58, 0.08, 0.06, 'iron', CF_DARK)
            S.block(0.0, 0.02, g_drv + 1.45, 0.06, 0.08, 2.48, 'iron', CF_DARK)
            # Rolling stainless order trolley carrying 2x3 stacked blue/grey Drive crates with lids
            S.block(-0.45, 0.98, g_drv + 0.14, 1.25, 0.68, 0.08, 'iron', 0x7c838a)
            for col_c, cx_c in enumerate((-0.78, -0.14)):
                for tier in range(3):
                    cz = g_drv + 0.34 + tier * 0.34
                    S.block(cx_c, 0.98, cz, 0.56, 0.44, 0.28, 'piece', CF_BLUE if (col_c + tier) % 2 == 0 else 0x566270)
                    S.block(cx_c, 0.98, cz + 0.15, 0.59, 0.47, 0.035, 'iron', 0x2b333c)
            # Dispatch table + monitor on right half of office window
            S.block(0.75, 1.05, g_drv + 0.46, 0.92, 0.58, 0.90, 'piece', 0x4b5158)
            S.block(0.75, 0.92, g_drv + 1.12, 0.42, 0.07, 0.30, 'iron', CF_DARK)
            # Carrefour Drive click-&-collect pickup locker bank tucked flush on west recess wall (x=-5.75)
            S.block(-5.78, 0.28, g_drv + 1.02, 1.48, 0.52, 2.02, 'iron', CF_SLATE, ch=0.01)
            S.slab(-5.78, 0.01, g_drv + 1.94, 1.42, 0.16, CF_BLUE, 'paint')
            for lr in range(4):
                for lc in range(3):
                    lx = -6.22 + lc * 0.44
                    lz = g_drv + 0.34 + lr * 0.38
                    is_scr = (lr == 2 and lc == 1)
                    S.slab(lx, 0.01, lz, 0.38, 0.32, 0x8cc8f0 if is_scr else 0x5c636c, 'lampes' if is_scr else 'iron')
            # Stacked empty Drive pickup baskets tucked neatly against east recess corner (x=+5.85)
            for bt in range(4):
                S.block(5.85, 0.32, g_drv + 0.18 + bt * 0.28, 0.62, 0.46, 0.24, 'piece', CF_BLUE)
                S.block(5.85, 0.32, g_drv + 0.31 + bt * 0.28, 0.65, 0.49, 0.03, 'iron', CF_WHITE)
            for s in (-6.6, 0.0, 6.6):
                S.block(s, -3.15, 0.5 * (g_drv + drv_ceil), 0.16, 0.16, drv_ceil - g_drv + 0.15, 'iron', CF_SLATE)
        S.ceiling(rectangle(-7.1, 7.1, -3.35, 0.0), drv_ceil, name='Auvent Carrefour Drive')

    # --- Rooftop skylights & HVAC chillers ---
    if not S.low:
        S.section('01 · Carrefour Market', 'Lanterneaux et équipements toiture')
        for row_v in (-22.0, -37.0, -51.0):
            for col_u in (-36.0, -24.0, -12.0, 0.0, 12.0):
                S.block(col_u, row_v, roof_z + 0.24, 3.4, 1.9, 0.36, 'iron', 0x7b8288)
                S.block(col_u, row_v, roof_z + 0.45, 3.2, 1.7, 0.14, 'glass', 0x99aebf)
        for hx, hy, hw, hd, hh in [
            (-54.0, -45.0, 5.2, 3.4, 1.55),
            (-30.0, -57.0, 6.0, 2.8, 1.45),
            (14.0, -28.0, 4.6, 3.0, 1.50),
            (16.0, -48.0, 5.4, 3.2, 1.65),
        ]:
            S.block(hx, hy, roof_z + hh * 0.5, hw, hd, hh, 'tray', 0xa6adb5)
            S.block(hx, hy, roof_z + hh + 0.08, hw * 0.85, hd * 0.85, 0.12, 'iron', CF_SLATE)

    # --- Rear Delivery / Reserve Hall (20062944, roof 47.77 m NGF) & East Link (329365) ---
    S.section('01 · Carrefour Market', 'Réserve arrière et quais de livraison')
    res_ring = ccw_xy(RING_RESERVE)
    g_res = S.terrain(-28.0, -67.5)
    res_top = 47.77 - ORIGIN[1]
    S.prism(res_ring, g_res - 0.55, res_top, 'tray', 0x9ea5ac, 2)
    S.prism(res_ring, res_top - 0.04, res_top + 0.04, 'sport', 0x565a60, 2)
    S.solid(res_ring, g_res - 0.55, res_top, 'Réserve Carrefour')
    # Terrain-conforming concrete rear truck dock apron (Rue Lavoisier) so docks never sit on bare dirt!
    S.paved_pad(-55.0, -4.0, -78.2, -72.2, nu=8, nv=2, mat='beton', col=0x8f8b82, lift=0.05)
    S.zone(rectangle(-56.0, -3.0, -79.0, -72.0))
    with S.local(-29.5, -72.30, 0.0, 0.0):
        S.block(0.0, 0.12, res_top + 0.18, 51.4, 0.28, 0.36, 'iron', CF_SLATE)
        # Concrete plinth skirt along the rear elevation
        S.block(0.0, -0.02, g_res + 0.28, 51.2, 0.12, 0.72, 'beton', CF_PLINTH)
        for di, dx in enumerate((-16.0, -6.5, 5.0, 14.5), 1):
            # Hollow black rubber dock-seal perimeter cushions (left, right, top) + corrugated metal shutter
            for rs in (-1.92, 1.92):
                S.block(dx + rs, -0.10, g_res + 2.08, 0.24, 0.22, 4.18, 'matte', 0x202328)
            S.block(dx, -0.10, g_res + 4.14, 4.08, 0.22, 0.24, 'matte', 0x202328)
            S.block(dx, -0.02, g_res + 2.05, 3.60, 0.16, 4.05, 'iron', 0x525962)
            if not S.low:
                for sl in range(1, 8):
                    S.slab(dx, -0.11, g_res + sl * 0.52, 3.35, 0.03, 0x2b2e33, 'matte')
                # Galvanized cantilevered dock rain hood + bulkhead lamp + QUAI plaque
                S.block(dx, -0.68, g_res + 4.38, 4.4, 1.25, 0.14, 'iron', 0x626870)
                S.slab(dx, -0.18, g_res + 4.24, 0.45, 0.14, 0xfff0d4, 'lampes')
                S.luminaire(dx, -0.18, g_res + 4.24, 3600, 26, 10, 0.19)
                S.block(dx, -1.31, g_res + 4.38, 1.35, 0.04, 0.26, 'paint', CF_SLATE)
                S.sign_text(f'QUAI {di}', dx, -1.34, g_res + 4.38, 0.92, 0.16, CF_WHITE, 'paint')
                # Rubber dock bumper pads + yellow wheel-guide bollards
                for s in (-1.95, 1.95):
                    S.block(dx + s, -0.22, g_res + 0.85, 0.26, 0.22, 0.45, 'matte', 0x1a1c20)
                    S.block(dx + s * 1.06, -0.45, g_res + 0.55, 0.18, 0.18, 1.15, 'paint', YELLOW_SAFE)
        # Personnel steel service door + wall electrical panel between bays 2 & 3
        if not S.low:
            S.block(-0.8, -0.04, g_res + 1.06, 1.08, 0.10, 2.12, 'iron', 0x3b4148)
            S.block(0.6, -0.06, g_res + 1.35, 0.68, 0.18, 0.88, 'panel', 0xc8c6be)
    link_ring = ccw_xy(RING_LINK)
    link_top = 45.52 - ORIGIN[1]
    S.prism(link_ring, g_res - 0.55, link_top, 'tray', 0x9ea5ac, 2)
    S.solid(link_ring, g_res - 0.55, link_top, 'Liaison technique')


# ---------------------------------------------------------------------------
# 2. Station-service (329359), Close-Up Pumps, Red Totem, Rollover Wash & Gas
# ---------------------------------------------------------------------------

def build_station(S):
    """Photo-faithful Carrefour fuel station (Panoramax c1cdc308, 9369eb69, 4b8d695c):
    slim arched dark-grey canopy with red columns & rooftop 24/24, close-up detailed
    dispensers with curved hoses/nozzles/CB/LED digits, all-red Rue Carnot totem,
    open rollover brush car-wash pad, and galvanized gas-cylinder rack bank.
    """
    S.section('02 · Station-service', 'Auvent courbe carburants 24h/24')
    u0, u1 = 30.53, 37.16
    v0, v1 = 42.89, 56.22
    uc = 0.5 * (u0 + u1)
    vc = 0.5 * (v0 + v1)
    cw, cl = u1 - u0, v1 - v0
    g_st = S.terrain(uc, vc)

    soffit_z = 45.25 - ORIGIN[1]     # 4.25 m local (~4.30 m clear drive-under headroom)
    edge_top = 45.78 - ORIGIN[1]     # Slim curved edge fascia
    crown_top = 46.28 - ORIGIN[1]    # Gently arched roof crown (LiDAR p90 = 46.31 m NGF)

    # Gracefully arched slim dark-grey/silver canopy (matches Panoramax 9369eb69 & 133a7e81!)
    n_seg = 4 if S.low else 12
    profile = []
    for i in range(n_seg + 1):
        t = (i / n_seg) * 2.0 - 1.0  # -1..+1 across width u
        zu = edge_top + (crown_top - edge_top) * (1.0 - t * t)
        profile.append((uc + t * cw * 0.5, zu))
    # Arch roof shell extruded along v0..v1
    for (x0, z0), (x1, z1) in zip(profile, profile[1:]):
        S.quad((x0, v0, z0), (x1, v0, z1), (x1, v1, z1), (x0, v1, z0), 'tray', 0x666c73)
        S.quad((x0, v0, soffit_z), (x0, v1, soffit_z), (x1, v1, soffit_z), (x1, v0, soffit_z), 'paint', 0xdde1e5)
    # Closed arched north & south gable fascia bands + slim dark-grey side rims with red trim
    for vy in (v0, v1):
        pts_g = [(x, vy, soffit_z) for x, _ in profile] + [(x, vy, z) for x, z in reversed(profile)]
        # Build clean quads across the arched fascia
        for (x0, z0), (x1, z1) in zip(profile, profile[1:]):
            if vy == v1:
                S.quad((x0, vy, soffit_z), (x1, vy, soffit_z), (x1, vy, z1), (x0, vy, z0), 'iron', CF_SLATE)
            else:
                S.quad((x1, vy, soffit_z), (x0, vy, soffit_z), (x0, vy, z0), (x1, vy, z1), 'iron', CF_SLATE)
    for sx, ang in [(u0, -pi / 2), (u1, pi / 2)]:
        S.block(sx, vc, 0.5 * (soffit_z + edge_top), 0.12, cl + 0.06, edge_top - soffit_z, 'iron', CF_SLATE)
        with S.local(sx + (-0.07 if sx == u0 else 0.07), vc, 0.0, ang):
            S.slab(0.0, -0.01, soffit_z + 0.08, cl + 0.04, 0.14, CF_RED, 'paint')
            S.carrefour_logo(-4.0, -0.02, 0.5 * (soffit_z + edge_top) + 0.04, size=0.46, lit=True)
            S.sign_text('CARREFOUR MARKET', 0.65, -0.02, 0.5 * (soffit_z + edge_top) + 0.04, 6.8, 0.26, CF_WHITE, 'lampes')
    # Rooftop red '24/24' sign perched above the arched canopy crown (Panoramax c1cdc308!)
    for face_ang in (0.0, pi):
        with S.local(uc, vc, 0.0, face_ang):
            S.block(0.0, -0.05, crown_top + 0.34, 2.4, 0.12, 0.58, 'paint', CF_RED)
            S.sign_text('24/24', 0.0, -0.12, crown_top + 0.34, 1.85, 0.38, CF_WHITE, 'lampes')

    # Recessed LED soffit canopy luminaires (8 crisp panels)
    if not S.low:
        for lu in (uc - 1.65, uc + 1.65):
            for lv in span(v0 + 2.0, v1 - 2.0, 3):
                S.block(lu, lv, soffit_z - 0.02, 1.16, 0.66, 0.03, 'iron', CF_DARK)
                S.flat(lu - 0.52, lu + 0.52, lv - 0.27, lv + 0.27, soffit_z - 0.038, 'lampes', 0xfff8eb)
                S.luminaire(lu, lv, soffit_z - 0.038, 4070, 39, 10, 0.42)

    # --- Central Raised Pump Island with Close-Up Detailed Dispensers ---
    S.section('02 · Station-service', 'Îlot pompes détaillé, pistolets et CB')
    isl_w = 1.24
    isl_v0, isl_v1 = v0 + 1.4, v1 - 1.4
    S.block(uc, vc, g_st + 0.02, isl_w, isl_v1 - isl_v0, 0.32, 'beton', 0xb0aca2, ch=0.05)
    # Steel island curb bumper rim
    if not S.low:
        S.block(uc, vc, g_st + 0.17, isl_w + 0.04, isl_v1 - isl_v0 + 0.04, 0.04, 'iron', 0x62676d)
    # 2 signature RED canopy columns (matches Panoramax 9369eb69 / 133a7e81!)
    for pv in (vc - 3.35, vc + 3.35):
        S.block(uc, pv, 0.5 * (g_st + soffit_z), 0.34, 0.38, soffit_z - g_st + 0.15, 'paint', CF_RED, ch=0.02)
        if not S.low:
            S.block(uc, pv, g_st + 0.35, 0.42, 0.46, 0.42, 'iron', CF_DARK)
            # Small red fire-extinguisher cabinet & paper-towel box on column base
            S.block(uc, pv + (0.34 if pv > vc else -0.34), g_st + 0.88, 0.28, 0.24, 0.58, 'paint', CF_RED, ch=0.01)
            S.block(uc, pv, soffit_z - 0.42, 0.90, 0.10, 0.36, 'paint', CF_SLATE)
            for s_ang, num_lbl in [(0.0, '1  2' if pv < vc else '3  4'), (pi, '1  2' if pv < vc else '3  4')]:
                with S.local(uc, pv, 0.0, s_ang):
                    S.sign_text(num_lbl, 0.0, -0.06, soffit_z - 0.42, 0.62, 0.22, CF_WHITE, 'lampes')

    # 2 Close-Up Detailed Multi-Fuel Dispensers (curved hoses, nozzles, LED digits, CB!)
    for pv in (vc - 1.35, vc + 1.35):
        # Lower hydraulic base cabinet + slim upper electronics head + recessed side hose arch
        S.block(uc, pv, g_st + 0.62, 0.78, 1.12, 0.92, 'iron', CF_SLATE, ch=0.02)
        S.block(uc, pv, g_st + 1.56, 0.76, 1.08, 0.98, 'paint', CF_WHITE, ch=0.02)
        S.block(uc, pv, g_st + 2.12, 0.82, 1.16, 0.22, 'paint', CF_RED, ch=0.02)
        # Overhead stainless hose-mast bridge
        S.block(uc, pv, g_st + 2.28, 0.16, 1.18, 0.10, 'iron', 0x9aa0a6)
        if not S.low:
            for side in (-1, 1):
                # Rotate local frame so local -Y faces outward toward the waiting car!
                # Center x=[-0.30..+0.30] holds unobstructed LCD digits & CB terminal;
                # side wings x=±0.39, ±0.49 hold the 4 nozzles & sweeping curved hoses!
                fang = -pi / 2 if side < 0 else pi / 2
                with S.local(uc + side * 0.39, pv, 0.0, fang):
                    # Unobstructed center electronics display bezel (B7/E10/E5/E85 + EUR / L LCDs)
                    S.block(0.0, -0.01, g_st + 1.66, 0.64, 0.05, 0.56, 'iron', CF_DARK, ch=0.01)
                    for bi, (blbl, bcol) in enumerate([('B7', YELLOW_SAFE), ('E10', FUEL_GREEN), ('E5', FUEL_GREEN), ('E85', FUEL_BLUE)]):
                        bx = -0.225 + bi * 0.15
                        S.block(bx, -0.036, g_st + 1.88, 0.13, 0.015, 0.10, 'paint', bcol)
                        S.sign_text(blbl, bx, -0.048, g_st + 1.88, 0.095, 0.055, CF_DARK if bcol == YELLOW_SAFE else CF_WHITE, 'paint')
                    for rz, rtxt in [(1.68, '00.00'), (1.53, '00.00')]:
                        S.slab(-0.07, -0.038, g_st + rz, 0.40, 0.11, 0xd8ead8, 'lampes')
                        S.sign_text(rtxt, -0.07, -0.044, g_st + rz, 0.28, 0.072, 0x162218, 'paint')
                    S.sign_text('EUR', 0.21, -0.042, g_st + 1.68, 0.13, 0.052, CF_WHITE, 'paint')
                    S.sign_text('L',   0.18, -0.042, g_st + 1.53, 0.05, 0.052, CF_WHITE, 'paint')
                    # Unobstructed center-lower integrated CB payment terminal (screen + 3x3 keypad + red/yel/grn keys)
                    S.block(0.0, -0.035, g_st + 1.18, 0.34, 0.07, 0.36, 'iron', 0x262a30, ch=0.008)
                    S.slab(-0.02, -0.071, g_st + 1.28, 0.24, 0.115, 0x16222c, 'matte')
                    S.slab(-0.02, -0.073, g_st + 1.28, 0.21, 0.09, 0x88c2eb, 'lampes')
                    S.slab(0.12, -0.072, g_st + 1.28, 0.04, 0.08, 0x111417, 'matte')
                    for kr in range(3):
                        for kc in range(3):
                            S.slab(-0.09 + kc * 0.055, -0.072, g_st + 1.09 + kr * 0.036, 0.036, 0.022, 0xa8aeb4, 'iron')
                    for kc, kcol in enumerate((CF_RED, YELLOW_SAFE, FUEL_GREEN)):
                        S.slab(-0.09 + kc * 0.055, -0.072, g_st + 1.045, 0.036, 0.020, kcol, 'paint')
                    # 4 Side-Wing Nozzle Holsters + Ergonomic Angled Nozzles + Unobstructed Sweeping Hoses!
                    wing_nozzles = [
                        (-0.48, -1, YELLOW_SAFE),
                        (-0.38, -1, FUEL_GREEN),
                        ( 0.38,  1, FUEL_GREEN),
                        ( 0.48,  1, FUEL_BLUE),
                    ]
                    for nx, sgn, ncol in wing_nozzles:
                        S.block(nx, -0.015, g_st + 1.20, 0.085, 0.06, 0.25, 'matte', 0x181a1d)
                        S.block(nx, -0.062, g_st + 1.21, 0.054, 0.085, 0.16, 'paint', ncol, ch=0.01)
                        S.beam((nx, -0.052, g_st + 1.28), (nx, -0.01, g_st + 1.35), 0.022, 'iron', 0xb6bcc2, sides=6)
                        S.block(nx, -0.090, g_st + 1.18, 0.020, 0.045, 0.085, 'iron', 0x353940)
                        # Sweeping hose routed cleanly down the outer side frame (zero overlap with LCD/CB!)
                        hx_out = nx + sgn * 0.05
                        hose_pts = [
                            (nx, -0.02, g_st + 2.24),
                            (hx_out, -0.07, g_st + 1.98),
                            (hx_out + sgn * 0.02, -0.10, g_st + 1.45),
                            (hx_out, -0.11, g_st + 0.78),
                            (nx + sgn * 0.02, -0.10, g_st + 0.54),
                            (nx, -0.085, g_st + 0.84),
                            (nx, -0.072, g_st + 1.12),
                        ]
                        S.hose_curve(hose_pts, radius=0.016)

    # Crash-protection yellow steel hoops + waste/glove bins at both island ends
    if not S.low:
        for tip_v in (isl_v0 + 0.25, isl_v1 - 0.25):
            for s in (-0.42, 0.42):
                S.lathe(uc + s, tip_v, [(g_st - 0.1, 0.055), (g_st + 0.88, 0.055)], 'paint', YELLOW_SAFE, 8)
            S.beam((uc - 0.42, tip_v, g_st + 0.86), (uc + 0.42, tip_v, g_st + 0.86), 0.10, 'paint', YELLOW_SAFE, sides=8)
            S.block(uc, tip_v + (0.65 if tip_v > vc else -0.65), g_st + 0.46, 0.38, 0.38, 0.76, 'iron', 0x454a50)

    S.solid(rectangle(uc - 0.68, uc + 0.68, isl_v0 - 0.15, isl_v1 + 0.15), g_st - 0.2, soffit_z, 'Îlot pompes station')
    S.ceiling(rectangle(u0, u1, v0, v1), soffit_z, name='Auvent station-service')
    S.zone(rectangle(u0 - 1.5, u1 + 1.5, v0 - 1.5, v1 + 1.5))

    # --- ALL-RED Rue Carnot Fuel Totem + Adjacent White Transformer Box (Panoramax c1cdc308!) ---
    S.section('02 · Station-service', 'Totem rouge Rue Carnot et poste technique')
    tu, tv = 19.64, 59.10
    gt = S.terrain(tu, tv)
    totem_h = 5.85
    with S.local(tu, tv, 0.0, 0.0):
        # Solid embedded plinth + ALL-RED Carrefour monolith (matches Panoramax c1cdc308!)
        S.block(0.0, 0.0, gt + 0.02, 1.85, 0.66, 0.56, 'beton', 0x949088, ch=0.03)
        S.block(0.0, 0.0, gt + totem_h * 0.5 + 0.20, 1.56, 0.36, totem_h, 'paint', CF_RED, ch=0.03)
        for face_ang in (0.0, pi):
            with S.local(0.0, 0.0, 0.0, face_ang):
                S.carrefour_logo(0.0, -0.20, gt + totem_h - 0.45, size=0.82, lit=True, mono_col=CF_WHITE)
                S.sign_text('24/24', 0.0, -0.20, gt + totem_h - 1.18, 0.88, 0.26, CF_WHITE, 'lampes')
                grades = [
                    ('GAZOLE', YELLOW_SAFE, 3.85),
                    ('SP95-E10', FUEL_GREEN, 3.12),
                    ('SP98', FUEL_GREEN, 2.39),
                    ('E85', FUEL_BLUE, 1.66),
                ]
                for label, gcol, gz in grades:
                    S.block(0.0, -0.19, gt + gz, 1.38, 0.04, 0.54, 'paint', CF_DARK)
                    S.block(-0.63, -0.21, gt + gz, 0.09, 0.02, 0.46, 'paint', gcol)
                    S.sign_text(label, -0.30, -0.215, gt + gz, 0.48, 0.14, CF_WHITE, 'paint')
                    if not S.low:
                        for dx in (0.10, 0.30, 0.44, 0.57):
                            S.slab(dx, -0.216, gt + gz, 0.09, 0.030, 0xffb347, 'lampes')
                        S.slab(0.20, -0.216, gt + gz - 0.055, 0.030, 0.030, 0xffb347, 'lampes')
        # Adjacent small utility / transformer cabin east of totem (Panoramax c1cdc308) with plinth, louvers & hazard plate
        S.block(3.4, -1.2, gt + 0.14, 2.58, 2.28, 0.36, 'beton', CF_PLINTH)
        S.block(3.4, -1.2, gt + 1.26, 2.50, 2.20, 2.24, 'panel', 0xdcdcd6)
        S.block(3.4, -1.2, gt + 2.42, 2.68, 2.38, 0.14, 'iron', 0x5c6269)
        if not S.low:
            S.block(3.4, -2.32, gt + 1.10, 1.20, 0.05, 1.95, 'iron', 0x8c939a)
            # West-facing louvered steel vent grille & yellow electrical danger plaque (visible in station.jpg!)
            S.block(2.14, -1.2, gt + 1.48, 0.06, 0.92, 0.62, 'iron', 0x4b5159)
            for lv in range(5):
                S.block(2.11, -1.2, gt + 1.26 + lv * 0.11, 0.03, 0.84, 0.035, 'matte', 0x262a2f)
            S.block(2.14, -1.2, gt + 0.82, 0.04, 0.26, 0.26, 'paint', YELLOW_SAFE)
        S.solid(rectangle(-0.96, 0.96, -0.38, 0.38), gt - 0.3, gt + totem_h + 0.2, 'Totem carburants')
        S.solid(rectangle(2.1, 4.7, -2.35, -0.05), gt - 0.2, gt + 2.55, 'Poste transformateur')
        S.zone(rectangle(-1.8, 5.2, -3.0, 1.6))

    # --- Open Rollover Brush Car-Wash Pad + Gas-Bottle Rack Bank (Panoramax 4b8d695c & c289e0cc!) ---
    S.section('02 · Station-service', 'Portique lavage rouleaux et parc gaz')
    wu, wv = 13.8, 47.4
    gw = S.terrain(wu, wv)
    with S.local(wu, wv, 0.0, 0.0):
        # Curbed concrete wash pad apron (matches Panoramax 4b8d695c!)
        S.block(0.0, 0.0, gw - 0.04, 6.2, 9.2, 0.22, 'beton', 0xaca89e, ch=0.05)
        # Tall white/silver rollover brush gantry (portique à rouleaux)
        gh = 3.25
        for s in (-1, 1):
            S.block(s * 1.75, 0.0, gw + gh * 0.5, 0.55, 1.55, gh, 'panel', CF_WHITE, ch=0.03)
            S.block(s * 1.75, 0.0, gw + gh * 0.5, 0.58, 0.42, gh - 0.5, 'iron', 0x76828e)
        S.block(0.0, 0.0, gw + gh - 0.28, 4.10, 1.65, 0.58, 'panel', CF_WHITE, ch=0.03)
        S.block(0.0, 0.0, gw + gh - 0.14, 4.14, 1.68, 0.20, 'paint', WASH_BLUE)
        if not S.low:
            # Iconic blue spinning vertical + horizontal car-wash brushes inside gantry!
            for s in (-1.05, 1.05):
                S.lathe(s, 0.0, [(gw + 0.25, 0.42), (gw + 2.15, 0.42)], 'paint', 0x1e60a8, 10)
            S.beam((-1.25, 0.0, gw + 2.42), (1.25, 0.0, gw + 2.42), 0.52, 'paint', 0x1e60a8, sides=10)
            # Guide rails on concrete pad + payment terminal + LAVAGE signage
            for s in (-1.65, 1.65):
                S.block(s, 0.0, gw + 0.10, 0.12, 7.6, 0.12, 'iron', 0x757b82)
            S.sign_text('LAVAGE', 0.0, -0.84, gw + gh - 0.16, 1.8, 0.20, CF_WHITE, 'lampes')
            with S.local(0.0, 0.84, 0.0, pi):
                S.sign_text('LAVAGE', 0.0, 0.0, gw + gh - 0.16, 1.8, 0.20, CF_WHITE, 'lampes')
            # Payment & vacuum/air kiosk beside pad with gauge faceplate & coiled black air hose
            S.block(2.65, 2.4, gw + 0.72, 0.44, 0.38, 1.56, 'paint', CF_BLUE)
            S.block(2.65, 2.4, gw + 0.04, 0.54, 0.48, 0.14, 'beton', 0x7c7a74)
            with S.local(2.65, 2.60, 0.0, pi):
                S.sign_text('AIR', 0.0, 0.0, gw + 1.32, 0.26, 0.13, CF_WHITE, 'paint')
                S.block(0.0, -0.02, gw + 1.00, 0.26, 0.03, 0.34, 'iron', 0x262a30)
                S.slab(0.0, -0.04, gw + 1.06, 0.16, 0.12, 0xd4dde4, 'piece')
                S.hose_curve([
                    (0.24, 0.14, gw + 1.02), (0.32, 0.16, gw + 0.72),
                    (0.29, 0.16, gw + 0.38), (0.24, 0.15, gw + 0.68), (0.22, 0.14, gw + 0.92),
                ], radius=0.014)
        # Small dark-grey technical booth on west edge of pad
        S.block(-2.95, -0.8, gw + 1.15, 1.75, 3.0, 2.45, 'panel', 0x72777d)
        S.solid(rectangle(-3.9, -1.4, -2.5, 1.4), gw - 0.2, gw + gh, 'Portique et local lavage')
        S.solid(rectangle(1.45, 2.15, -0.9, 0.9), gw - 0.2, gw + gh, 'Montant portique lavage')
        S.ceiling(rectangle(-1.5, 1.5, -1.2, 1.2), gw + gh - 0.56, name='Portique lavage auto')
        S.zone(rectangle(-4.4, 3.3, -5.0, 5.0))

    # Galvanized gas-cylinder rack bank & blue protective bollards west of wash (Panoramax c289e0cc!)
    gu, gv = 1.2, 48.0
    gg = S.terrain(gu, gv)
    with S.local(gu, gv, 0.0, 0.0):
        S.block(0.0, 0.0, gg - 0.03, 7.6, 4.2, 0.18, 'beton', 0xa8a49c, ch=0.04)
        for rx in (-2.2, 0.0, 2.2):
            S.block(rx, 0.0, gg + 1.05, 1.65, 1.65, 2.10, 'wire', 0xadb4ba)
            S.block(rx, 0.0, gg + 2.12, 1.72, 1.72, 0.08, 'iron', 0x7b8288)
            if not S.low:
                for k in range(3):
                    for j in range(2):
                        S.lathe(rx - 0.35 + j * 0.70, -0.52 + k * 0.52,
                                [(gg + 0.06, 0.15), (gg + 0.58, 0.15), (gg + 0.65, 0.08)],
                                'paint', CF_BLUE if (k + j) % 2 else CF_RED, 6)
        if not S.low:
            for bx in (-3.6, -1.8, 0.0, 1.8, 3.6):
                for by in (-2.05, 2.05):
                    S.lathe(bx, by, [(gg - 0.08, 0.07), (gg + 0.82, 0.07)], 'paint', CF_BLUE, 8)
                    S.lathe(bx, by, [(gg + 0.64, 0.074), (gg + 0.74, 0.074)], 'paint', CF_WHITE, 8)
        S.solid(rectangle(-3.8, 3.8, -2.1, 2.1), gg - 0.2, gg + 2.2, 'Parc bouteilles de gaz')
        S.zone(rectangle(-4.3, 4.3, -2.6, 2.6))

    # Clear stray auto-generated fence/wall stubs along the Rue Carnot frontage strip (v=54..64)
    S.zone(rectangle(-40.0, 52.0, 54.0, 64.0))


# ---------------------------------------------------------------------------
# 3. Galerie Commerciale (329361 + 329362, 12–24 Rue Carnot)
# ---------------------------------------------------------------------------

def build_galerie(S):
    """Galerie commerciale with rich shaded interiors for all 5 OSM tenants
    plus Le Garden's real warm north terrace & pergola facing Rue Carnot (6a1e0765).
    """
    S.section('03 · Galerie commerciale', 'Corps principal et galerie couverte')
    g_gal = S.terrain(-55.0, 14.0)
    toe = g_gal - 0.55
    roof_z = 45.27 - ORIGIN[1]
    auvent_top = 45.77 - ORIGIN[1]
    auvent_bot = 44.55 - ORIGIN[1]

    gal_back = ccw_xy(RING_GALERIE_BACK)
    S.prism(gal_back, toe, roof_z, 'panel', GAL_CREAM, 2)
    gal_full = ccw_xy(RING_GALERIE_FULL)
    S.prism(gal_full, auvent_bot - 0.08, roof_z, 'panel', GAL_CREAM, 2)
    S.prism(gal_full, roof_z - 0.04, roof_z + 0.04, 'sport', 0x565a60, 2)
    S.block(-50.25, 44.95, 0.5 * (toe + roof_z), 2.75, 0.24, roof_z - toe, 'panel', GAL_CREAM)
    S.block(-50.05, -16.32, 0.5 * (toe + roof_z), 2.75, 0.24, roof_z - toe, 'panel', GAL_CREAM)
    S.solid(gal_full, toe, auvent_top, 'Galerie commerciale')

    auv_ring = ccw_xy(RING_AUVENT)
    S.prism(auv_ring, auvent_bot, auvent_top, 'paint', GAL_CHAR, 2)
    S.prism(auv_ring, auvent_top - 0.06, auvent_top + 0.04, 'iron', CF_SLATE, 2)
    S.flat(-49.10, -46.85, -16.2, 44.9, auvent_bot - 0.01, 'paint', 0xd6d3cb)
    # Raised curbed promenade pavement slab
    S.block(-47.85, 14.3, g_gal - 0.02, 2.45, 61.5, 0.14, 'beton', 0xc6c2b8)
    for cv in span(-15.0, 44.0, 11):
        gc = S.terrain(-46.95, cv)
        S.block(-46.95, cv, 0.5 * (gc + auvent_bot), 0.16, 0.16, auvent_bot - gc + 0.15, 'iron', GAL_CHAR)
        if not S.low and cv < 42.0:
            S.flat(-48.2, -47.6, cv + 2.1, cv + 3.2, auvent_bot - 0.02, 'lampes', 0xfff0d4)
            S.luminaire(-47.9, cv + 2.65, auvent_bot - 0.02, 3150, 16, 8, 0.32)

    S.floor(rectangle(-48.95, -46.65, -16.3, 45.0), g_gal + 0.05, name='Galerie marchande')
    S.ceiling(rectangle(-49.00, -46.70, -16.3, 45.0), auvent_bot, name='Auvent galerie commerciale')
    S.zone(rectangle(-63.0, -45.5, -17.2, 50.5))

    # 5 OSM-verified shopfronts with shaded, furnished 3D interiors!
    S.section('03 · Galerie commerciale', 'Vitrines et intérieurs (12–24 Rue Carnot)')
    shops = [
        (44.4, 32.6, 'LE GARDEN',   WARM_WOOD,   CF_WHITE,    0x5a4738, 'restaurant'),
        (32.2, 20.4, 'KRYS',        KRYS_BLUE,   CF_WHITE,    0x293b54, 'optician'),
        (20.0,  8.2, 'AMPLIFON',    CF_WHITE,    AMPLI_CORAL, 0x524c48, 'clinic'),
        ( 7.8, -3.6, "MG STYL'DOG", PET_TEAL,    0xf7efd8,    0x3f4c4a, 'pet'),
        (-4.0,-15.6, "NATH'N HAIR", SALON_DARK,  0xe8d5b0,    0x373436, 'salon'),
    ]

    def gal_east_u(v):
        return -48.74 + (-0.41) * (v + 16.39) / 61.43

    for vn, vs, title, fcol, tcol, back_col, style in shops:
        vmid = 0.5 * (vn + vs)
        sw = vn - vs
        u_face = gal_east_u(vmid)
        gs = S.terrain(u_face, vmid)
        with S.local(u_face, vmid, 0.0, pi / 2):
            for s in (-1, 1):
                S.block(s * (sw * 0.5 - 0.08), 1.15, 0.5 * (gs + auvent_bot), 0.18, 2.45, auvent_bot - gs, 'panel', GAL_CREAM)
            fmat = 'oak' if style == 'restaurant' else 'paint'
            S.block(0.0, -0.04, auvent_bot - 0.42, sw - 0.22, 0.14, 0.72, fmat, fcol, ch=0.01)
            if style == 'clinic':
                S.slab(0.0, -0.12, auvent_bot - 0.72, sw - 0.28, 0.10, AMPLI_CORAL, 'paint')
            lw = min(sw * 0.62, len(title) * 0.44)
            tmat = 'paint' if style == 'clinic' else 'lampes'
            S.sign_text(title, 0.0, -0.125, auvent_bot - 0.40, lw, 0.36, tcol, tmat)

            win_h = auvent_bot - 0.80 - gs
            win_z = gs + win_h * 0.5
            # Shaded 2.25 m deep furnished interior box (NEVER a blank bright sheet!)
            S.shop_box(sw - 0.36, 2.25, gs, gs + win_h, back_col=back_col, floor_col=0x373a3f, wall_glow=0x8c7b66)
            S.slab(0.0, 0.06, win_z, sw - 0.38, win_h - 0.06, 0x2a3742, 'vitrine')
            S.block(0.0, 0.02, gs + 0.18, sw - 0.20, 0.16, 0.36, 'iron', GAL_CHAR)
            if not S.low:
                for mx in span(-sw * 0.46, sw * 0.46, 5):
                    S.block(mx, 0.03, win_z, 0.065, 0.12, win_h, 'iron', GAL_CHAR)
                # Bespoke layered interior furnishings per trade (zero giant blank white slabs!)
                if style == 'restaurant':
                    # Warm oak dining tables, dark chairs, bar counter, slatted timber wall & pendant bulbs
                    S.block(0.0, 1.92, gs + 0.56, sw * 0.72, 0.55, 1.12, 'oak', WARM_WOOD)
                    for sl_x in span(-sw * 0.40, sw * 0.40, 10):
                        S.block(sl_x, 2.20, gs + 1.45, 0.08, 0.06, 2.1, 'oak', 0x7c5534)
                    for tx in (-3.6, -1.6, 1.8, 3.8):
                        S.block(tx, 0.85, gs + 0.74, 0.90, 0.84, 0.06, 'oak', 0xa87a4c)
                        S.lathe(tx, 0.85, [(gs + 0.04, 0.18), (gs + 0.72, 0.05)], 'iron', CF_DARK, 6)
                        for cs in (-0.52, 0.52):
                            S.block(tx + cs, 0.85, gs + 0.44, 0.34, 0.36, 0.44, 'piece', 0x5c3628)
                        S.lathe(tx, 0.85, [(gs + 2.02, 0.14), (gs + 2.22, 0.06)], 'lampes', 0xffdda2, 8)
                        S.luminaire(tx, 0.85, gs + 2.12, 2770, 6, 5, 0.14)
                    # Sidewalk wooden A-frame menu chalkboard beside entrance door
                    S.block(1.35, -0.42, gs + 0.54, 0.56, 0.34, 0.96, 'oak', 0x6b482c)
                    S.slab(1.35, -0.60, gs + 0.58, 0.46, 0.68, 0x24282d, 'matte')
                elif style == 'optician':
                    # Sleek dark-navy & oak optical display bays (no blank white slabs!) + fitting tables
                    for kx in (-3.5, -1.5, 1.5, 3.5):
                        S.block(kx, 2.04, gs + 1.38, 1.38, 0.16, 1.85, 'piece', 0x283548)
                        S.block(kx, 1.95, gs + 2.28, 1.34, 0.08, 0.05, 'lampes', 0xffe8c2)
                        for ry in range(5):
                            S.slab(kx, 1.94, gs + 0.72 + ry * 0.28, 1.22, 0.035, 0xa88254, 'oak')
                            for fx in (-0.38, 0.0, 0.38):
                                S.block(kx + fx, 1.91, gs + 0.78 + ry * 0.28, 0.18, 0.04, 0.06, 'iron', 0x1c2026)
                        S.block(kx, 0.95, gs + 0.40, 0.92, 0.52, 0.78, 'oak', 0x9b7a54)
                        S.block(kx, 0.95, gs + 0.81, 0.86, 0.46, 0.04, 'piece', 0x3b4552)
                elif style == 'salon':
                    # Framed dark-slate salon mirrors with slim vertical side sconces + styling consoles & chairs
                    for kx in (-3.2, 0.0, 3.2):
                        S.block(kx, 2.02, gs + 1.48, 1.06, 0.06, 1.46, 'iron', 0x202328)
                        S.block(kx, 1.98, gs + 1.48, 0.94, 0.04, 1.34, 'glass', 0x2c343e)
                        for sx in (-0.54, 0.54):
                            S.block(kx + sx, 1.99, gs + 1.48, 0.035, 0.04, 1.20, 'lampes', 0xffe2b5)
                        S.block(kx, 1.82, gs + 0.76, 1.02, 0.32, 0.06, 'oak', WARM_WOOD)
                        S.block(kx, 1.15, gs + 0.46, 0.56, 0.56, 0.88, 'piece', 0x24272c)
                else:
                    # Reception desk, dark stocked display shelving & varied muted merchandise clusters
                    S.block(0.0, 1.55, gs + 0.52, 2.7, 0.62, 1.02, 'oak', 0x8e7256)
                    S.block(0.0, 1.55, gs + 1.05, 2.74, 0.66, 0.05, 'piece', 0x3f454d)
                    for kx in (-3.4, 3.4):
                        S.block(kx, 1.98, gs + 1.15, 2.15, 0.40, 2.05, 'iron', 0x454b52)
                        for ry, rc in enumerate((0x7c5446, 0x4b6a68, 0x9b8258, 0x566475)):
                            for pk in (-0.62, 0.0, 0.62):
                                S.block(kx + pk, 1.76, gs + 0.55 + ry * 0.42, 0.44, 0.18, 0.24, 'piece', rc)
                        S.block(kx, 0.78, gs + 0.38, 1.15, 0.58, 0.72, 'piece', 0x585d64)
                S.flat(-sw * 0.34, sw * 0.34, 0.58, 0.86, gs + win_h - 0.08, 'lampes', 0xffebd0)
                # Glazed entrance door leaf + handle
                S.block(0.0, -0.01, gs + 1.08, 1.08, 0.08, 2.16, 'iron', GAL_CHAR)
                S.slab(0.0, 0.01, gs + 1.08, 0.92, 1.98, 0x2a3742, 'vitrine')
                S.block(0.36, -0.06, gs + 1.05, 0.035, 0.06, 0.42, 'iron', 0xc9cdd1)

    # Le Garden north terrace & wooden pergola facing Rue Carnot (Panoramax 6a1e0765!)
    S.section('03 · Galerie commerciale', 'Terrasse Le Garden côté Rue Carnot')
    gn = S.terrain(-54.5, 47.0)
    with S.local(-54.5, 47.2, 0.0, pi):
        # Warm terracotta/brick north gable accent wall & slatted timber pergola
        S.slab(0.0, 2.18, gn + 1.10, 12.2, 2.2, GARDEN_BRICK, 'brick')
        S.block(0.0, 0.0, gn - 0.02, 11.4, 4.2, 0.18, 'oak', 0x8d6945)
        for px in (-5.2, -1.8, 1.8, 5.2):
            S.block(px, -1.9, gn + 1.45, 0.14, 0.14, 2.9, 'oak', 0x6f4d30)
            S.block(px, 1.9, gn + 1.45, 0.14, 0.14, 2.9, 'oak', 0x6f4d30)
        S.block(0.0, -1.9, gn + 2.86, 10.6, 0.16, 0.18, 'oak', 0x6f4d30)
        if not S.low:
            for py in span(-1.7, 1.7, 8):
                S.block(0.0, py, gn + 2.94, 10.6, 0.08, 0.10, 'oak', 0x7d5838)
            for bx in (-3.6, 0.0, 3.6):
                S.block(bx, -2.05, gn + 0.42, 2.4, 0.45, 0.72, 'oak', WARM_WOOD)
                S.block(bx, -2.05, gn + 0.88, 2.2, 0.34, 0.30, 'hedge', 0x587236)
                S.block(bx, 0.0, gn + 0.74, 0.92, 0.92, 0.06, 'oak', 0x9b7048)
                S.lathe(bx, 0.0, [(gn + 0.08, 0.16), (gn + 0.72, 0.045)], 'iron', CF_DARK, 6)
        S.solid(rectangle(-5.6, 5.6, -2.2, 2.1), gn - 0.2, gn + 2.9, 'Terrasse Le Garden')


# ---------------------------------------------------------------------------
# 4. Mr. Bricolage (329364, 329366, 329367 — 28 Rue Carnot)
# ---------------------------------------------------------------------------

def build_mr_bricolage(S):
    """Photo-faithful Mr. Bricolage (Panoramax 4b8d695c & 133a7e81): light silver-grey
    cladding, proud red rooftop channel letters standing above the parapet, dark entrance
    canopy with red trim, richly stocked DIY interior, and NE garden/bati yard.
    """
    S.section('04 · Mr. Bricolage', 'Magasin principal (28 Rue Carnot)')
    g_br = S.terrain(41.5, -35.0)
    toe = g_br - 0.55
    roof_z = 46.60 - ORIGIN[1]       # 5.60 m local (LiDAR p50 = 46.60 m NGF)
    parapet_z = 46.92 - ORIGIN[1]    # Clean light-grey parapet line

    # Light silver-grey cladding matching real Mr. Bricolage Langeais (Panoramax 4b8d695c!)
    brico_shell = ccw_xy(RING_BRICO_SHELL)
    S.prism(brico_shell, toe, roof_z, 'tray', CF_SILVER, 2)
    S.block(41.7, -19.90, roof_z - 1.05, 15.6, 2.95, 2.10, 'tray', CF_SILVER)
    S.prism(ccw_xy(RING_BRICO_FULL), roof_z - 0.04, roof_z + 0.04, 'sport', 0x565a60, 2)
    S.solid(ccw_xy(RING_BRICO_FULL), toe, parapet_z + 1.5, 'Mr. Bricolage')
    S.zone(rectangle(26.5, 61.8, -64.8, -15.0))

    g_front = S.terrain(41.7, -18.0)
    ent_soffit = 44.30 - ORIGIN[1]
    with S.local(41.7, -18.42, 0.0, pi):
        w_front = 29.6
        # Clean upper parapet coping + dark charcoal plinth band + signature thin red lower trim
        S.block(0.0, -0.06, parapet_z - 0.14, w_front + 0.14, 0.28, 0.34, 'iron', CF_SLATE)
        S.block(0.0, -0.03, g_front + 0.42, w_front + 0.06, 0.12, 0.94, 'beton', CF_PLINTH)
        # Proud RED Mr.Bricolage channel letters perched ABOVE the parapet against the sky!
        # (Exact silhouette visible across the car park in Panoramax 4b8d695c & 133a7e81!)
        sign_z = parapet_z + 0.74
        S.block(0.0, 0.16, parapet_z + 0.18, 17.8, 0.12, 0.14, 'iron', CF_SLATE)
        for bx in (-7.5, -2.5, 2.5, 7.5):
            S.block(bx, 0.22, parapet_z + 0.48, 0.10, 0.10, 0.72, 'iron', CF_SLATE)
        S.sign_text('Mr.Bricolage', 0.0, -0.04, sign_z, 17.2, 1.24, BRICO_RED, 'paint', depth=0.09)

        # Dark charcoal overhanging entrance canopy with bold red front fascia lip & concrete curbed apron
        S.block(0.0, -1.25, ent_soffit + 0.18, 16.0, 2.60, 0.36, 'iron', BRICO_CHAR, ch=0.02)
        S.slab(0.0, -2.56, ent_soffit + 0.18, 16.0, 0.24, BRICO_RED, 'paint')
        S.block(0.0, -1.15, g_front - 0.02, 29.2, 3.0, 0.16, 'beton', 0xb4b0a6, ch=0.04)
        S.flat(-2.2, 2.2, -2.6, -0.4, g_front + 0.065, 'matte', 0x24282e)
        if not S.low:
            for cx in (-7.4, -2.5, 2.5, 7.4):
                S.block(cx, -2.25, 0.5 * (g_front + ent_soffit), 0.16, 0.16, ent_soffit - g_front + 0.15, 'iron', BRICO_CHAR)
            for lx in (-5.0, 0.0, 5.0):
                S.flat(lx - 0.7, lx + 0.7, -1.6, -1.0, ent_soffit - 0.015, 'lampes', 0xfff4e0)

        # Richly shaded 2.9 m deep DIY store interior behind vitrine!
        S.shop_box(15.0, 2.90, g_front, g_front + 3.25, back_col=0x3c4046, floor_col=0x383c41, wall_glow=0x665e52, glow_segs=4)
        S.slab(0.0, 0.08, g_front + 1.62, 15.0, 3.22, 0x28343f, 'vitrine')
        if not S.low:
            for mx in span(-7.5, 7.5, 6):
                S.block(mx, 0.04, g_front + 1.62, 0.08, 0.14, 3.25, 'iron', CF_DARK)
            # Central automatic sliding glass entrance door with ENTREE header
            S.block(0.0, -0.02, g_front + 2.42, 3.2, 0.12, 0.28, 'paint', BRICO_RED)
            S.sign_text('ENTREE', 0.0, -0.09, g_front + 2.42, 1.35, 0.15, CF_WHITE, 'lampes')
            # Varied DIY warehouse racking (staggered boxes, paint tubs, timber packs — never 4 identical clones!)
            diy_pal = (0x8c7050, 0x625a52, 0x9c5538, 0x546270, 0xa89476, 0x4b5848)
            for ri, rx in enumerate((-5.4, -2.2, 2.2, 5.4)):
                for s in (-0.95, 0.95):
                    S.block(rx + s, 2.02, g_front + 1.35, 0.08, 0.62, 2.65, 'iron', 0x24426b)
                for lv_i, lvl in enumerate((0.68, 1.38, 2.08)):
                    S.block(rx, 2.02, g_front + lvl, 1.96, 0.58, 0.06, 'paint', 0xb84c20)
                    for pk in range(3):
                        px = rx - 0.58 + pk * 0.58
                        pw = 0.36 + ((ri + lv_i + pk) % 3) * 0.08
                        ph = 0.26 + ((ri * 2 + pk + lv_i) % 3) * 0.10
                        pcol = diy_pal[(ri * 3 + lv_i * 2 + pk) % len(diy_pal)]
                        S.block(px, 1.98, g_front + lvl + ph * 0.5 + 0.03, pw, 0.44, ph, 'piece', pcol)
            # Foreground low service desk, DIY promo pallet & segmented ceiling LEDs
            S.block(-0.4, 0.95, g_front + 0.46, 2.0, 0.62, 0.92, 'piece', 0x4c5158)
            S.block(3.4, 0.85, g_front + 0.38, 1.15, 0.85, 0.72, 'oak', 0xa68052)
            for lx in (-4.4, 0.0, 4.4):
                S.flat(lx - 1.5, lx + 1.5, 0.5, 1.0, g_front + 3.12, 'lampes', 0xffeccf)
            # Flanking red JARDIN / BATI department boards + stacked garden/timber pallets
            for px, lbl in [(-11.4, 'JARDIN'), (11.4, 'BATI')]:
                S.block(px, -0.06, g_front + 2.55, 4.0, 0.12, 0.58, 'paint', BRICO_RED)
                S.sign_text(lbl, px, -0.13, g_front + 2.55, 2.3, 0.30, CF_WHITE, 'lampes')
                S.block(px, -1.15, g_front + 0.45, 3.8, 1.35, 0.88, 'oak', 0xb68b58)
                S.block(px, -1.15, g_front + 1.05, 3.4, 1.05, 0.38, 'hedge', 0x587236)

    S.floor(rectangle(33.8, 49.6, -18.4, -15.8), g_front + 0.03, name='Entrée Mr. Bricolage')
    S.ceiling(rectangle(33.9, 49.5, -18.42, -15.90), ent_soffit, name='Auvent entrée Mr. Bricolage')

    # NE Covered Garden / Bati Shelter (329367) + East Materials Depot (329366)
    S.section('04 · Mr. Bricolage', 'Abri jardin et cour matériaux')
    g_sh = S.terrain(58.5, -28.0)
    sh_top = 44.15 - ORIGIN[1]
    sh_bot = 43.65 - ORIGIN[1]
    S.prism(ccw_xy(RING_BRICO_SHELTER), sh_bot, sh_top, 'tray', BRICO_STEEL, 2)
    with S.local(60.30, -28.22, 0.0, pi / 2):
        S.block(0.0, -0.04, 0.5 * (sh_bot + sh_top), 19.6, 0.14, sh_top - sh_bot + 0.08, 'paint', BRICO_RED)
        S.sign_text('JARDINERIE - MATERIAUX', 0.0, -0.12, 0.5 * (sh_bot + sh_top), 7.4, 0.24, CF_WHITE, 'lampes')
        for cx in span(-9.4, 9.4, 5):
            S.block(cx, 0.04, 0.5 * (g_sh + sh_bot), 0.14, 0.14, sh_bot - g_sh + 0.15, 'iron', 0x6c737a)
        S.block(0.0, 0.08, g_sh + 1.15, 19.2, 0.05, 2.2, 'wire', 0xa6adb2)
        if not S.low:
            for px in (-6.5, -2.0, 2.5, 6.8):
                S.block(px, 1.8, g_sh + 0.65, 2.4, 1.4, 1.25, 'oak', 0xc29c68)
    S.solid(ccw_xy(RING_BRICO_SHELTER), g_sh - 0.3, sh_top, 'Cour jardin Mr. Bricolage')
    S.ceiling(rectangle(56.5, 60.2, -37.9, -18.5), sh_bot, name='Auvent jardinerie Mr. Bricolage')

    dep_ring = ccw_xy(RING_BRICO_DEPOT)
    g_dep = S.terrain(52.5, -50.5)
    dep_top = 44.05 - ORIGIN[1]
    S.prism(dep_ring, g_dep - 0.45, dep_top, 'tray', BRICO_STEEL, 2)
    S.prism(dep_ring, dep_top - 0.04, dep_top + 0.04, 'sport', 0x5c6064, 2)
    S.solid(dep_ring, g_dep - 0.45, dep_top, 'Dépôt matériaux Mr. Bricolage')


# ---------------------------------------------------------------------------
# 5. Priority A Neighbour — 30-32 Rue Carnot (Adecco / Graines de Loire / Hair Box)
# ---------------------------------------------------------------------------

def build_carnot32(S):
    """30-32 Rue Carnot (329282, 329285, 329286) directly opposite station exit SORTIE
    (Panoramax 133a7e81 & 9369eb69): white modern pavilion with Adecco red corner,
    Graines de Loire bright turquoise shopfront + timber boardwalk, and Hair Box.
    """
    S.section('05 · 30–32 Rue Carnot', 'Adecco, Graines de Loire et Hair Box')
    g32 = S.terrain(82.0, 48.0)
    toe = g32 - 0.55
    roof_z = 45.43 - ORIGIN[1]       # LiDAR p50 = 45.43 m NGF
    parapet_z = 45.92 - ORIGIN[1]    # Crisp white parapet

    # Main pavilion 329282 (recessed along north Rue Carnot & west station-exit fronts for glazing)
    S.prism(ccw_xy(RING_CARNOT32_BACK), toe, roof_z, 'panel', CF_WHITE, 2)
    S.prism(ccw_xy(RING_CARNOT32_FULL), roof_z - 0.75, parapet_z, 'panel', CF_WHITE, 2)
    S.prism(ccw_xy(RING_CARNOT32_FULL), roof_z - 0.04, roof_z + 0.04, 'sport', 0x62666b, 2)
    S.solid(ccw_xy(RING_CARNOT32_FULL), toe, parapet_z, 'Pavillon 30-32 Rue Carnot')

    # South commercial wing 329285 + east awning 329286
    g_s = S.terrain(87.0, 26.0)
    top_s = 45.65 - ORIGIN[1]
    S.prism(ccw_xy(RING_CARNOT32_SOUTH), g_s - 0.55, top_s, 'panel', 0xe6e6e2, 2)
    S.prism(ccw_xy(RING_CARNOT32_SOUTH), top_s - 0.04, top_s + 0.04, 'sport', 0x5f6368, 2)
    S.solid(ccw_xy(RING_CARNOT32_SOUTH), g_s - 0.55, top_s, 'Bâtiment 30 bis Rue Carnot')
    S.prism(ccw_xy(RING_CARNOT32_ANNEX), top_s - 0.85, top_s - 0.25, 'tray', 0x868c92, 2)
    S.solid(ccw_xy(RING_CARNOT32_ANNEX), g_s - 0.3, top_s, 'Annexe 329286')
    # Clear wild verge grass immediately in front of 30-32 shopfronts (keep roadside trees v > 58.2!)
    S.zone(rectangle(66.2, 99.0, 18.5, 57.9))
    S.paved_pad(66.6, 71.4, 38.6, 57.2, nu=2, nv=6, mat='beton', col=0x9f9b93, lift=0.05)

    # North frontage along v = 56.6 (facing Rue Carnot & station exit: Adecco | Graines de Loire | Hair Box)
    # Wait: in Panoramax 133a7e81 looking SE from station exit (u≈56, v≈52):
    # We see the WEST/NW frontage along u = 70.7 (Adecco left/north, Graines de Loire center, Hair Box right/south)!
    # Let's dress BOTH the station-facing WEST elevation (u=70.7, v=39..57) AND the Rue Carnot NORTH corner!
    # West facade facing -u (toward station exit): local(u, v, 0, -pi/2) -> local -Y faces -u!
    # West facade facing -u (toward station exit), aligned dead-flush with surveyed west edge (70.38,39.12)->(71.06,57.00)
    w_ang = -pi / 2 - math.atan2(71.06 - 70.38, 57.00 - 39.12)
    with S.local(70.72, 48.06, 0.0, w_ang):
        # 3 distinct bays along the 17.8 m station-facing frontage (left=+v north -> right=-v south):
        # Local +X runs South (-v), so Adecco (north) is at x = -6.0, Graines center x = 0.0, Hair Box x = +6.0!
        win_top = parapet_z - 1.08
        win_h = win_top - g32
        win_z = g32 + win_h * 0.5
        # Solid white structural dividing piers framing the 3 shopfronts cleanly
        for px in (-8.75, -3.15, 3.15, 8.75):
            S.block(px, 1.15, 0.5 * (g32 + parapet_z), 0.32, 2.50, parapet_z - g32 + 0.2, 'panel', CF_WHITE)
        # Adecco (left/north corner, bold red fascia + corner glazing)
        with S.local(-6.0, 0.0, 0.0):
            S.block(0.0, -0.06, parapet_z - 0.62, 5.4, 0.16, 0.88, 'paint', ADECCO_RED, ch=0.01)
            S.sign_text('Adecco', 0.0, -0.15, parapet_z - 0.62, 3.0, 0.36, CF_WHITE, 'lampes')
            S.shop_box(5.3, 2.25, g32, win_top, back_col=0x4a4e54, floor_col=0x3d4147)
            S.slab(0.0, 0.06, win_z, 5.3, win_h, 0x2c3944, 'vitrine')
        # Graines de Loire (center, distinctive bright turquoise fascia & warm bulk shelves!)
        with S.local(0.0, 0.0, 0.0):
            S.block(0.0, -0.06, parapet_z - 0.62, 6.2, 0.16, 0.94, 'paint', GRAINES_TEAL, ch=0.01)
            S.sign_text('Graines de Loire', 0.0, -0.15, parapet_z - 0.62, 4.6, 0.32, CF_WHITE, 'lampes')
            S.shop_box(6.0, 2.25, g32, win_top, back_col=0x584d3f, floor_col=0x474139)
            S.slab(0.0, 0.06, win_z, 6.0, win_h, 0x2d3c44, 'vitrine')
        # Hair Box (right/south bay, crisp cream fascia & bold dark-burgundy salon signage)
        with S.local(6.0, 0.0, 0.0):
            S.block(0.0, -0.06, parapet_z - 0.62, 5.4, 0.16, 0.88, 'paint', HAIRBOX_CREAM, ch=0.01)
            S.sign_text('Hair Box', 0.0, -0.15, parapet_z - 0.62, 3.4, 0.38, 0x6b181d, 'paint', depth=0.03)
            S.shop_box(5.3, 2.25, g32, win_top, back_col=0x3e3a3c, floor_col=0x383638)
            S.slab(0.0, 0.06, win_z, 5.3, win_h, 0x2b3640, 'vitrine')
        if not S.low:
            for mx in (-8.5, -6.0, -3.3, -1.4, 1.4, 3.3, 6.0, 8.5):
                S.block(mx, 0.02, win_z, 0.07, 0.12, win_h, 'iron', CF_DARK)
            # Bulk wooden shelving inside Graines de Loire + desks in Adecco + framed salon mirrors in Hair Box
            for gx in (-1.6, 0.0, 1.6):
                S.block(gx, 1.45, g32 + 1.05, 1.25, 0.40, 1.85, 'oak', WARM_WOOD)
            S.block(-6.0, 1.25, g32 + 0.45, 2.2, 0.70, 0.82, 'piece', 0x626870)
            # Hair Box framed dark reflective mirrors + styling console + salon chairs (no big glowing square!)
            for hx in (4.8, 7.2):
                S.block(hx, 1.88, g32 + 1.48, 0.96, 0.06, 1.38, 'iron', 0x202328)
                S.block(hx, 1.84, g32 + 1.48, 0.84, 0.04, 1.26, 'glass', 0x2d353e)
                S.block(hx, 1.68, g32 + 0.76, 0.96, 0.30, 0.06, 'oak', WARM_WOOD)
                S.block(hx, 1.12, g32 + 0.46, 0.52, 0.52, 0.86, 'piece', 0x26292e)
            # Curbed concrete sidewalk apron along 30-32 west storefront + grounded wooden plank boardwalk
            S.block(0.0, -1.10, g32 - 0.05, 18.2, 2.2, 0.14, 'beton', 0xb6b2a8, ch=0.03)
            S.block(0.0, -3.2, g32 - 0.01, 1.65, 6.2, 0.15, 'oak', 0x9b8262)
            for lx in (-6.0, 0.0, 6.0):
                S.flat(lx - 1.8, lx + 1.8, 0.45, 0.85, g32 + 2.75, 'lampes', 0xffebd0)

    # Adecco red fascia wrap onto the Rue Carnot north corner (flush inside u=71.15..79.2, v=56.95)
    with S.local(75.20, 56.95, 0.0, pi):
        S.block(0.0, -0.06, parapet_z - 0.62, 8.1, 0.16, 0.88, 'paint', ADECCO_RED, ch=0.01)
        S.sign_text('Adecco', 0.0, -0.15, parapet_z - 0.62, 3.4, 0.38, CF_WHITE, 'lampes')
        S.shop_box(7.4, 2.2, g32, parapet_z - 1.08, back_col=0x4a4e54, floor_col=0x3d4147, glow_segs=2)
        S.slab(0.0, 0.06, g32 + 1.48, 7.4, 2.95, 0x2c3944, 'vitrine')


# ---------------------------------------------------------------------------
# 6. Priority B Neighbour — 8 Rue Carnot Point.P (329294, 21602287, 21602285)
# ---------------------------------------------------------------------------

def build_pointp(S):
    """8 Rue Carnot — Point.P (Panoramax 6a1e0765): light silver-grey trade hall
    (roof 47.95 m NGF), bold red/white POINT.P corner fascia, recessed trade entrance,
    and 2 covered yard racking sheds (21602287, 21602285) clear of way 245 (u=-88.5).
    """
    S.section('06 · Point.P (8 Rue Carnot)', 'Halle matériaux et comptoir pro')
    g_pp = S.terrain(-105.0, 18.0)
    toe = g_pp - 0.55
    roof_z = 47.95 - ORIGIN[1]       # LiDAR p50 = 47.95 m NGF (~6.9 m tall!)
    parapet_z = roof_z + 0.38

    # Main Point.P hall (light silver-grey cladding matching Panoramax 6a1e0765!)
    S.prism(ccw_xy(RING_POINTP_SHELL), toe, roof_z, 'tray', CF_SILVER, 2)
    # Full upper NE cladding wrap right behind the POINT.P corner fascia (eliminates upper-left overhang gap!)
    S.block(-102.82, 53.05, roof_z - 1.65, 15.4, 2.5, 3.30, 'tray', CF_SILVER)
    S.prism(ccw_xy(RING_POINTP_FULL), roof_z - 0.04, roof_z + 0.04, 'sport', 0x5b5f65, 2)
    S.solid(ccw_xy(RING_POINTP_FULL), toe, parapet_z, 'Point.P Matériaux')
    # Clear grass/shrubs over the entire Point.P tarmac forecourt & materials yard
    S.zone(rectangle(-117.5, -65.5, -19.5, 60.5))

    # Feathered terrain-conforming tarmac yard & forecourt (aligned flush taper along v=55.8 — zero step or notch!)
    g_fn = S.terrain(-105.0, 54.5)
    S.paved_pad(-115.4, -94.0, 54.0, 55.2, nu=6, nv=2, mat='sport', col=0x60646a, lift=0.045, feather=2.6)
    S.paved_pad(-94.8,  -64.2, -17.5, 52.8, nu=10, nv=16, mat='sport', col=0x60646a, lift=0.095, feather=3.0)
    # Low chamfered concrete showroom sidewalk apron flush along Point.P north entry (no thick overhanging step)
    S.block(-105.0, 55.3, g_fn + 0.02, 20.6, 2.2, 0.10, 'beton', 0xb6b2a8, ch=0.03)
    # Clean silver corner trim pilaster closing the NE vitrine return cleanly
    S.block(-97.15, 53.05, 0.5 * (g_fn + roof_z - 3.2), 0.24, 2.4, roof_z - 3.2 - g_fn + 0.2, 'tray', CF_SILVER)

    # Rue Carnot North corner frontage (u=-115..-95, v=54.3): bold red/white POINT.P fascia!
    pp_ceil = g_fn + 3.25
    with S.local(-105.0, 54.32, 0.0, pi):
        S.block(0.0, -0.08, parapet_z - 0.58, 20.4, 0.28, 1.25, 'paint', CF_WHITE, ch=0.02)
        S.block(0.0, -0.10, parapet_z - 1.22, 20.4, 0.30, 0.24, 'paint', POINTP_RED)
        # Bold POINT.P red badge + crisp lettering facing Rue Carnot approach
        S.block(-4.5, -0.23, parapet_z - 0.56, 7.2, 0.08, 0.86, 'paint', POINTP_RED)
        S.sign_text('POINT.P', -4.5, -0.28, parapet_z - 0.56, 5.8, 0.56, CF_WHITE, 'lampes')
        S.sign_text('MATERIAUX', 4.4, -0.24, parapet_z - 0.56, 6.2, 0.38, CF_SLATE, 'paint')
        # Recessed trade counter glazing & red entrance canopy cleanly inside recess u=[-110.5..-97.25]
        with S.local(-1.1, 0.0, 0.0):
            S.block(0.0, -1.05, pp_ceil + 0.16, 12.6, 2.20, 0.32, 'paint', POINTP_RED, ch=0.02)
            S.shop_box(12.2, 2.4, g_fn, pp_ceil, back_col=0x3d4249, floor_col=0x363a40, wall_glow=0x665e52, glow_segs=3)
            S.slab(0.0, 0.08, g_fn + 1.60, 12.2, 3.15, 0x293540, 'vitrine')
            if not S.low:
                for mx in span(-6.0, 6.0, 5):
                    S.block(mx, 0.04, g_fn + 1.60, 0.08, 0.12, 3.18, 'iron', CF_DARK)
                # Glazed entrance double door + dark rubber mat + stainless pull handles
                S.flat(-0.2, 2.0, -1.4, 0.2, g_fn + 0.085, 'matte', 0x22252a)
                for hs in (0.72, 1.08):
                    S.block(hs, -0.04, g_fn + 1.06, 0.035, 0.06, 0.45, 'iron', 0xc9cdd1)
                # Lived-in Point.P pro showroom: low trade counter + monitors + slatted tile/wood sample walls + tool racks!
                S.block(-2.6, 1.25, g_fn + 0.52, 4.6, 0.72, 1.04, 'piece', 0x4b5158)
                S.block(-2.6, 1.25, g_fn + 1.06, 4.68, 0.78, 0.05, 'oak', 0x9b7a54)
                for cx in (-3.8, -1.6):
                    S.block(cx, 1.18, g_fn + 1.28, 0.46, 0.06, 0.32, 'iron', CF_DARK)
                # Rear material sample display boards (terracotta, timber, stone & slate swatches — no big blank cubes!)
                for bi, (bx, bcol) in enumerate([(-4.4, 0x94523c), (-2.6, 0x8e7254), (-0.8, 0x767a80), (1.8, 0x5c646d), (3.8, 0x7c6852)]):
                    S.block(bx, 2.26, g_fn + 1.48, 1.25, 0.10, 1.75, 'iron', 0x2d3238)
                    for sy in range(3):
                        S.block(bx, 2.19, g_fn + 0.90 + sy * 0.54, 1.06, 0.06, 0.42, 'piece', mod(bcol, 0.85 + sy * 0.12))
                # Right-side low palletized building supplies & tool display stand
                S.block(3.4, 1.25, g_fn + 0.48, 2.4, 0.65, 0.92, 'iron', 0x3b424c)
                for px, pcol in [(2.6, 0xb85428), (3.4, 0x8c8a84), (4.2, 0x456282)]:
                    S.block(px, 1.22, g_fn + 1.08, 0.52, 0.42, 0.28, 'piece', pcol)
                for lx in (-3.6, 0.0, 3.6):
                    S.flat(lx - 1.3, lx + 1.3, 0.45, 0.95, g_fn + 3.05, 'lampes', 0xffebd0)
        # Exterior trade yard details along right/west facade wall (stacked pallets & steel protective bollards)
        if not S.low:
            for bx in (-8.8, -6.2, 6.2, 8.8):
                S.lathe(bx, -2.15, [(g_fn - 0.06, 0.065), (g_fn + 0.82, 0.062)], 'paint', YELLOW_SAFE, 8)
            S.block(7.8, -0.95, g_fn + 0.52, 2.6, 1.25, 0.96, 'oak', 0xa67e50)
    S.ceiling(rectangle(-110.2, -97.4, 54.3, 56.4), pp_ceil, name='Auvent comptoir Point.P')

    # East yard frontage return (u=-94.9, v=39.5..54.3) cleanly mitered flush at north corner!
    with S.local(-94.95, 46.9, 0.0, pi / 2):
        S.block(0.0, -0.06, parapet_z - 0.58, 14.6, 0.22, 1.25, 'paint', CF_WHITE)
        S.block(0.0, -0.08, parapet_z - 1.22, 14.6, 0.24, 0.24, 'paint', POINTP_RED)
        S.sign_text('POINT.P', 0.0, -0.20, parapet_z - 0.56, 6.2, 0.56, POINTP_RED, 'paint')

    # Authentic Point.P east yard elevation (u=-94.9, v=-16..39): plinth, pilasters, loading bays & rain hood (0 new lights!)
    with S.local(-94.92, 12.0, 0.0, pi / 2):
        g_ey = S.terrain(-94.9, 12.0)
        S.block(0.0, -0.02, g_ey + 0.34, 54.0, 0.14, 0.85, 'beton', CF_PLINTH)
        if not S.low:
            for py in span(-26.0, 26.0, 9):
                S.block(py, -0.04, 0.5 * (g_ey + roof_z), 0.16, 0.12, roof_z - g_ey, 'iron', CF_SLATE)
            # 2 Industrial yard loading shutters (v=27 -> x=-15, v=9 -> x=+3) with rubber seals, rain hood & bollards
            for bx, hood in [(-15.0, True), (3.0, False)]:
                for rs in (-2.05, 2.05):
                    S.block(bx + rs, -0.08, g_ey + 2.15, 0.22, 0.18, 4.15, 'matte', 0x202328)
                S.block(bx, -0.08, g_ey + 4.18, 4.30, 0.18, 0.22, 'matte', 0x202328)
                S.block(bx, -0.02, g_ey + 2.10, 3.85, 0.14, 4.05, 'iron', 0x525962)
                for sl in range(1, 8):
                    S.slab(bx, -0.10, g_ey + sl * 0.52, 3.65, 0.028, 0x2b2e33, 'matte')
                for bs in (-2.25, 2.25):
                    S.block(bx + bs, -0.35, g_ey + 0.52, 0.16, 0.16, 1.05, 'paint', YELLOW_SAFE)
                if hood:
                    S.block(bx, -0.78, g_ey + 4.46, 5.4, 1.45, 0.16, 'iron', CF_SLATE)
                    S.block(bx, -1.52, g_ey + 4.46, 4.8, 0.05, 0.36, 'paint', POINTP_RED)
                    S.sign_text('ENLEVEMENT MATERIAUX', bx, -1.56, g_ey + 4.46, 4.2, 0.20, CF_WHITE, 'paint')

    # Authentic Point.P east yard perimeter storage (u=-66..-69, v=6..38, >18 m clear of drive way 493706701!)
    if not S.low:
        # 3 Precast concrete aggregate storage U-bunkers (sand / gravel / crushed stone) hugging Galerie rear wall
        g_bk = S.terrain(-66.5, 30.0)
        for bi, (bv, hcol) in enumerate([(35.5, 0xc9b486), (30.5, 0x9b9890), (25.5, 0x7b7d80)]):
            S.block(-66.2, bv + 2.4, g_bk + 0.95, 3.6, 0.24, 1.85, 'beton', 0x96938b)
            if bi == 2:
                S.block(-66.2, bv - 2.4, g_bk + 0.95, 3.6, 0.24, 1.85, 'beton', 0x96938b)
            S.block(-64.5, bv, g_bk + 0.95, 0.26, 4.8, 1.85, 'beton', 0x96938b)
            # Sloped granular aggregate mound inside each bunker
            S.prism([(-67.6, g_bk + 0.12), (-64.6, g_bk + 0.12), (-64.6, g_bk + 1.45), (-65.8, g_bk + 1.38)],
                    bv - 2.2, bv + 2.2, 'matte', hcol, 1)
        S.solid(rectangle(-68.1, -64.3, 23.0, 38.0), g_bk - 0.2, g_bk + 1.9, 'Casiers granulats Point.P')
        # Neat row of palletized bricks, concrete blocks & bagged mortar south of bunkers (u=-66.8, v=8..21)
        g_pl = S.terrain(-66.8, 14.5)
        for pv, pcol, h_st in [
            (20.0, 0xa8553b, 1.15), (17.2, 0x8e9296, 1.25), (14.4, 0x456892, 1.05),
            (11.6, 0xa8553b, 1.15), ( 8.8, 0xb88f5a, 1.30),
        ]:
            S.block(-66.8, pv, g_pl + 0.12, 2.2, 2.1, 0.14, 'oak', 0x9c7b52)
            S.block(-66.8, pv, g_pl + 0.18 + h_st * 0.5, 2.0, 1.9, h_st, 'piece', pcol)
        S.solid(rectangle(-68.0, -65.6, 7.6, 21.2), g_pl - 0.2, g_pl + 1.6, 'Palettes matériaux Point.P')

    # 2 Covered Timber / Materials Cantilever Sheds (21602287 & 21602285) in south-east yard
    S.section('06 · Point.P (8 Rue Carnot)', 'Racks couverts et cour matériaux')
    for ring_sh, name_sh, top_ngf in [
        (RING_PP_SHED_N, 'Rack matériaux Nord Point.P', 46.15),
        (RING_PP_SHED_S, 'Rack matériaux Sud Point.P', 46.20),
    ]:
        us = [p[0] for p in ring_sh]
        vs = [p[1] for p in ring_sh]
        cu, cv = 0.5 * (min(us) + max(us)), 0.5 * (min(vs) + max(vs))
        sw, sd = max(us) - min(us), max(vs) - min(vs)
        gs = S.terrain(cu, cv)
        sh_top = top_ngf - ORIGIN[1]
        S.prism(ccw_xy(ring_sh), sh_top - 0.35, sh_top, 'tray', 0x7b8288, 2)
        for rx in span(min(us) + 1.2, max(us) - 1.2, 4):
            S.block(rx, cv, 0.5 * (gs + sh_top - 0.35), 0.18, 0.18, sh_top - 0.35 - gs + 0.15, 'iron', 0x3b4450)
            if not S.low:
                # Stacked lumber packs & palletized building blocks inside cantilever racks
                for lvl, col in [(0.70, 0xc99f65), (1.95, 0xb88c52), (3.15, 0xa87d48)]:
                    S.block(rx, cv, gs + lvl, 2.8, 2.6, 0.92, 'oak', col)
        S.solid(ccw_xy(ring_sh), gs - 0.3, sh_top, name_sh)
        S.zone(rectangle(min(us) - 0.8, max(us) + 0.8, min(vs) - 0.8, max(vs) + 0.8))


# ---------------------------------------------------------------------------
# 7. Parking-Lot Furniture, Pedestrian Islands & Street Lighting (No Bay Markings!)
# ---------------------------------------------------------------------------

def build_parking_context(S):
    """Trolley shelters, curbed landscaped divider islands, twin-head LED masts & bollards.
    All placed cleanly on bay dividers well clear of world.json driving ways; zero stall paint.
    """
    S.section('07 · Abords et parking', 'Abris chariots, îlots paysagers et mâts')

    shelters = [
        (-13.3, 17.0, 'Abri chariots Ouest'),
        ( 16.7, 16.5, 'Abri chariots Centre'),
        ( 31.7, 16.5, 'Abri chariots Est'),
    ]
    for su, sv, sname in shelters:
        gs = S.terrain(su, sv)
        sw, sl, sh = 2.35, 5.2, 2.25
        with S.local(su, sv, 0.0, 0.0):
            # Subtle concrete kerbed pad under trolley shelter
            S.block(0.0, 0.0, gs - 0.03, sw + 0.30, sl + 0.30, 0.14, 'beton', 0x9e9a90, ch=0.03)
            n_arc = 5 if S.low else 10
            pts_arc = [(-sw * 0.5 + sw * (i / n_arc), gs + sh - 0.35 + 0.35 * sin(pi * i / n_arc))
                       for i in range(n_arc + 1)]
            for (x0, z0), (x1, z1) in zip(pts_arc, pts_arc[1:]):
                S.quad((x0, -sl * 0.5, z0), (x1, -sl * 0.5, z1), (x1, sl * 0.5, z1), (x0, sl * 0.5, z0),
                       'glass', 0x7c97a8)
            for s in (-1, 1):
                for py in (-sl * 0.46, 0.0, sl * 0.46):
                    S.block(s * sw * 0.48, py, gs + (sh - 0.35) * 0.5, 0.07, 0.07, sh - 0.35 + 0.15, 'iron', 0x828990)
                S.block(s * sw * 0.48, 0.0, gs + 0.82, 0.06, sl, 0.10, 'paint', CF_RED)
                S.block(s * sw * 0.48, 0.0, gs + 0.25, 0.06, sl, 0.08, 'iron', 0x828990)
            if not S.low:
                # Two unmistakable nested chains of 7 French supermarket shopping trolleys inside exact shelter bounds!
                for lane_x in (-0.52, 0.52):
                    # Continuous nested chrome lower chassis rails + rear upright frames + red push-handles
                    S.block(lane_x, -0.25, gs + 0.20, 0.54, 2.75, 0.045, 'iron', 0xbac0c6)
                    for k in range(7):
                        ty = -1.65 + k * 0.34
                        # 4 caster wheels + upright rear handle tubes + red handle bar + coin lock
                        for ws in (-0.23, 0.23):
                            S.block(lane_x + ws, ty, gs + 0.08, 0.045, 0.09, 0.11, 'matte', 0x202328)
                            S.block(lane_x + ws, ty - 0.18, gs + 0.56, 0.032, 0.032, 0.72, 'iron', 0xc2c8ce)
                        # Solid chrome rimmed basket top/bottom + dark child-seat flap + bright red handlebar
                        S.block(lane_x, ty + 0.12, gs + 0.80, 0.52, 0.62, 0.04, 'iron', 0xc2c8ce)
                        S.block(lane_x, ty + 0.12, gs + 0.44, 0.44, 0.54, 0.04, 'iron', 0xa6acb2)
                        for bs in (-0.24, 0.24):
                            S.block(lane_x + bs, ty + 0.12, gs + 0.62, 0.028, 0.58, 0.36, 'iron', 0xb6bcc2)
                        S.block(lane_x, ty - 0.08, gs + 0.66, 0.44, 0.05, 0.26, 'paint', CF_DARK)
                        S.block(lane_x, ty - 0.19, gs + 0.93, 0.56, 0.055, 0.06, 'paint', CF_RED)
                        S.block(lane_x + 0.14, ty - 0.19, gs + 0.93, 0.09, 0.08, 0.08, 'paint', CF_BLUE)
                    # Front nose of the lead trolley in the nested chain
                    S.block(lane_x, 0.85, gs + 0.62, 0.48, 0.04, 0.38, 'iron', 0xc2c8ce)
                    for ws in (-0.21, 0.21):
                        S.block(lane_x + ws, 0.78, gs + 0.08, 0.045, 0.09, 0.11, 'matte', 0x202328)
            S.solid(rectangle(-sw * 0.55, sw * 0.55, -sl * 0.55, sl * 0.55), gs - 0.15, gs + sh, sname)
            S.zone(rectangle(-sw * 0.70, sw * 0.70, -sl * 0.70, sl * 0.70))

    # 6 Twin-head galvanized parking-lot LED masts on curbed landscaped islands (pulls eye through lot!)
    masts = [
        (-28.5, 25.0), (-13.3, 30.0), (1.6, 25.0),
        (16.7, 30.0),  (31.7, 25.0),  (46.8, 25.0),
    ]
    for mu, mv in masts:
        if S.low:
            continue
        gm = S.terrain(mu, mv)
        mh = 7.4
        # Curbed low concrete/mulch island with small ornamental shrub hedge around pole base
        S.block(mu, mv, gm + 0.03, 1.35, 2.40, 0.22, 'beton', 0x9b9890, ch=0.04)
        S.block(mu, mv, gm + 0.16, 1.12, 2.15, 0.06, 'matte', 0x4b3f35)
        for sy in (-0.65, 0.65):
            S.block(mu, mv + sy, gm + 0.36, 0.72, 0.65, 0.38, 'hedge', 0x546e36)
        S.lathe(mu, mv, [(gm - 0.10, 0.22), (gm + 0.42, 0.18)], 'beton', 0x9b9890, 8)
        S.lathe(mu, mv, [(gm + 0.40, 0.085), (gm + mh, 0.055)], 'iron', 0x7c838a, 8)
        S.block(mu, mv, gm + mh - 0.06, 1.55, 0.10, 0.09, 'iron', 0x7c838a)
        for s in (-0.72, 0.72):
            S.block(mu + s, mv, gm + mh - 0.12, 0.46, 0.24, 0.08, 'iron', CF_SLATE)
            S.flat(mu + s - 0.19, mu + s + 0.19, mv - 0.09, mv + 0.09, gm + mh - 0.165, 'lampes', 0xfff4dd)
            S.luminaire(mu + s, mv, gm + mh - 0.165, 4090, 98, 22, 0.21)
        S.solid(rectangle(mu - 0.68, mu + 0.68, mv - 1.20, mv + 1.20), gm - 0.1, gm + mh, 'Îlot mât parking')

    # Pedestrian safety bollards, bike hoops & bins hugging the storefront curb
    if not S.low:
        for bu, bv in [
            (-36.0, -7.8), (-29.5, -5.2), (-23.0, -3.7), (-17.1, -3.5),
            (-10.5, -4.2), (-4.0, -5.8), (2.5, -8.8),
            (34.0, -15.4), (39.5, -15.4), (44.0, -15.4), (49.5, -15.4),
        ]:
            gb = S.terrain(bu, bv)
            S.lathe(bu, bv, [(gb - 0.10, 0.065), (gb + 0.82, 0.062), (gb + 0.85, 0.045)], 'iron', CF_SLATE, 8)
            S.lathe(bu, bv, [(gb + 0.64, 0.068), (gb + 0.74, 0.068)], 'paint', CF_WHITE, 8)
        # Galvanized cycle-parking hoops near Carrefour west entrance pier
        gbk = S.terrain(-37.8, -8.5)
        for i in range(4):
            bx = -39.5 + i * 0.85
            S.beam((bx, -8.4, gbk), (bx, -8.4, gbk + 0.76), 0.048, 'iron', 0x868d94, sides=6)
            S.beam((bx, -7.8, gbk), (bx, -7.8, gbk + 0.76), 0.048, 'iron', 0x868d94, sides=6)
            S.beam((bx, -8.4, gbk + 0.76), (bx, -7.8, gbk + 0.76), 0.048, 'iron', 0x868d94, sides=6)
        # Roadside low landscaped hedge island bordering the Rue Carnot parking edge (Panoramax c1cdc308!)
        for hu in (-26.0, -12.0, 2.0):
            gh = S.terrain(hu, 60.5)
            S.block(hu, 60.5, gh + 0.04, 8.8, 1.85, 0.22, 'beton', 0x9b9890, ch=0.04)
            S.block(hu, 60.5, gh + 0.56, 8.2, 1.35, 0.86, 'hedge', 0x4f6832)
            S.solid(rectangle(hu - 4.4, hu + 4.4, 59.5, 61.5), gh - 0.1, gh + 1.1, 'Haie bordure Rue Carnot')


def build_scene(low=False):
    S = Fourchine(low=low)
    with S.local(0.0, 0.0, 0.0, SITE_RAD):
        build_carrefour(S)
        build_station(S)
        build_galerie(S)
        build_mr_bricolage(S)
        build_carnot32(S)
        build_pointp(S)
        build_parking_context(S)
    S.finish(
        'Zone commerciale de la Fourchine / ZI Sud (Rue Carnot) : Carrefour Market (26 Rue Carnot, '
        'rotonde vitrée et Drive), station-service 24/24 (auvent courbe, pompes détaillées, totem rouge, '
        'portique lavage et parc gaz), galerie commerciale (12–24 : Le Garden, Krys, Amplifon, MG Styl’Dog, '
        'Nath’n Hair), Mr. Bricolage (28), pavillon 30–32 (Adecco, Graines de Loire, Hair Box) et Point.P (8). '
        'Emprises IGN BD TOPO, altimétrie LiDAR HD, sol grade.npy et références Panoramax (atchisson, oct. 2026).'
    )


if __name__ == '__main__':
    build_scene(False)
    build_scene(True)
