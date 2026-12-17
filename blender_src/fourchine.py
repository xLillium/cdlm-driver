"""Zone de la Fourchine / ZI Sud (Rue Carnot) — Carrefour Market, Station-service,
Galerie commerciale (12–24 Rue Carnot) & Mr. Bricolage (28 Rue Carnot).

Authored in metres in Blender Z-up from local IGN BD TOPO footprints, IGN LiDAR HD
(0505-6696.laz), 20 cm BD ORTHO (ortho8.jpg), BAN house numbers and OSM tenant tags.
Samples data/wide/grade.npy directly so every plinth, island, curb and threshold sits
flush on the playable driving surface without touching shared terrain generators.

Run headless with Blender 5.3.1:
    blender -b --factory-startup --python-exit-code 1 --python blender_src/fourchine.py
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
RANGE = 340
SITE_DEG = 30.9                  # ENE Rue Carnot / retail park axis
SITE_RAD = math.radians(SITE_DEG)

# 9 verified IGN BD TOPO building IDs replaced by this assembly
BUILDINGS = [
    329363,    # Carrefour Market main hall + arched NW entrance (26 Rue Carnot)
    20062944,  # Carrefour Market rear delivery / reserve hall (Rue Lavoisier)
    329365,    # East service link corridor
    329359,    # Station-service Carrefour Market fuel canopy (Rue Carnot)
    329361,    # Galerie commerciale retail strip (12-24 Rue Carnot)
    329362,    # Galerie commerciale continuous covered promenade canopy
    329364,    # Mr. Bricolage main store (28 Rue Carnot)
    329366,    # Mr. Bricolage east materials / bati depot
    329367,    # Mr. Bricolage NE covered garden / materials shelter
]

# Surveyed BD TOPO rings in local site (u = ENE, v = NNW toward Rue Carnot) frame
# Carrefour main hall shell clipped behind the cantilevered curved front brow (v <= -10.0)
# and recessed at the glazed entrance vestibule & Drive bay so interiors are genuinely open.
RING_CARREFOUR_SHELL = [
    (-46.63, -10.05), (-31.60, -10.05), (-31.60, -12.80), (-3.40, -12.80),
    (-3.40, -10.05), (10.20, -10.05), (10.20, -11.90), (22.80, -11.90),
    (22.80, -10.07), (26.96, -10.07), (26.90, -18.54), (27.02, -37.61),
    (26.99, -59.85), (7.22, -59.79), (7.05, -62.60), (6.97, -67.80),
    (2.20, -67.98), (2.42, -62.74), (-62.16, -62.78), (-62.10, -28.21),
    (-46.49, -28.22), (-46.68, -16.46),
]
RING_RESERVE = [(-55.39, -62.76), (-3.55, -62.79), (-4.14, -72.34), (-55.35, -72.22)]
RING_LINK = [(7.05, -62.60), (27.00, -62.77), (26.99, -59.85), (7.22, -59.79)]
RING_STATION = [(30.53, 43.03), (36.62, 42.89), (37.16, 55.85), (31.08, 56.22)]
# Galerie 329361: solid backing shell recessed 1.9 m behind the storefront glazing line
RING_GALERIE_FULL = [(-61.65, -16.36), (-48.74, -16.39), (-49.15, 45.04), (-61.99, 44.80)]
RING_GALERIE_BACK = [(-61.65, -16.36), (-50.90, -16.39), (-51.15, 45.04), (-61.99, 44.80)]
RING_AUVENT = [(-48.74, -16.39), (-46.68, -16.46), (-46.63, -9.96), (-47.09, 44.97), (-49.15, 45.04)]
# Mr. Bricolage 329364: recessed 2.1 m across the glazed front entrance bay u=[34.4..49.0]
RING_BRICO_FULL = [
    (26.90, -18.54), (27.02, -37.61), (30.61, -37.66), (30.70, -63.59),
    (48.28, -63.62), (48.49, -37.76), (56.64, -37.97), (56.46, -18.40),
]
RING_BRICO_SHELL = [
    (26.90, -18.54), (27.02, -37.61), (30.61, -37.66), (30.70, -63.59),
    (48.28, -63.62), (48.49, -37.76), (56.64, -37.97), (56.46, -18.40),
    (49.10, -18.45), (49.10, -20.65), (34.30, -20.65), (34.30, -18.52),
]
RING_BRICO_DEPOT = [(48.28, -63.62), (56.53, -63.66), (56.64, -37.97), (48.49, -37.76)]
RING_BRICO_SHELTER = [(56.46, -18.40), (60.18, -18.42), (60.45, -38.04), (56.64, -37.97)]

# Palette (modern French commercial retail architecture — crisp, realistic, restrained)
CF_BLUE = 0x134a94
CF_RED = 0xd4262b
CF_WHITE = 0xf2f4f6
CF_SILVER = 0xd2d7dc
CF_SLATE = 0x2f353d
CF_DARK = 0x22262b
CF_PLINTH = 0x52575e

BRICO_RED = 0xc62328
BRICO_CHAR = 0x3b4047
BRICO_STEEL = 0x8e949b

GAL_CREAM = 0xe8e4dc
GAL_CHAR = 0x2d3238
KRYS_BLUE = 0x16386b
AMPLI_CORAL = 0xd23b3c
PET_TEAL = 0x2f6c6a
SALON_DARK = 0x26292e
WARM_WOOD = 0x9c6e44
YELLOW_SAFE = 0xe2b11e
FUEL_GREEN = 0x228b3b
FUEL_BLUE = 0x1c5bb0
WASH_BLUE = 0x2a73a8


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
    # Exact scripts/geo.py mapping: RECT = (-3500, -2700, 2800, 1700), MID = SHIFT - 0.5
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

    def sign_text(self, text, x, y, z, w, h, ink=0xffffff, mat='lampes', align='CENTER', depth=0.0):
        """Crisp 3D font-outline signage facing local -Y (zero external texture atlas)."""
        if self.low:
            return
        if not hasattr(self, 'glyphs'):
            self.glyphs = {}
        if text not in self.glyphs:
            f = bpy.data.curves.new('FourchineGlyph', 'FONT')
            f.body = text
            f.resolution_u = 3
            f.fill_mode = 'FRONT'
            obj = bpy.data.objects.new('FourchineGlyphObj', f)
            bpy.context.scene.collection.objects.link(obj)
            bpy.context.view_layer.update()
            dg = bpy.context.evaluated_depsgraph_get()
            mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
            A = np.array([v.co[:2] for v in mesh.vertices], dtype=np.float64)
            span_xy = np.maximum(np.ptp(A, axis=0), 1e-5)
            A = (A - (A.max(axis=0) + A.min(axis=0)) * 0.5) / span_xy
            F = [tuple(p.vertices) for p in mesh.polygons if len(p.vertices) >= 3]
            self.glyphs[text] = (A, F)
            bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.meshes.remove(mesh)
            bpy.data.curves.remove(f)
        A, F = self.glyphs[text]
        x += {'LEFT': 0.5, 'RIGHT': -0.5, 'CENTER': 0.0}[align] * w
        verts = [(x + w * u, y, z + h * v) for u, v in A]
        valid = []
        for poly in F:
            p0, p1, p2 = verts[poly[0]], verts[poly[1]], verts[poly[2]]
            ux, uz = p1[0] - p0[0], p1[2] - p0[2]
            vx, vz = p2[0] - p0[0], p2[2] - p0[2]
            if abs(ux * vz - uz * vx) * 0.5 > 1e-8:
                valid.append(poly)
        if valid:
            self.put(verts, valid, mat, ink)
        if depth > 0.002 and valid:
            back = [(x + w * u, y + depth, z + h * v) for u, v in A]
            self.put(back, [tuple(reversed(p)) for p in valid], 'paint', CF_DARK)

    def carrefour_logo(self, x, y, z, size=1.35, lit=True):
        """Geometric Carrefour diamond chevron emblem facing local -Y.
        Keep white backing in lampes (warm glow) and colored chevrons in paint so
        ShopLights emissive never washes out the red/blue chroma at dusk or night.
        """
        if self.low:
            self.slab(x, y, z, size * 1.15, size * 0.85, CF_BLUE, 'paint')
            return
        back_m = 'lampes' if lit else 'paint'
        s = size * 0.5
        diamond = [
            (x - s * 1.18, y + 0.014, z),
            (x, y + 0.014, z - s * 0.86),
            (x + s * 1.18, y + 0.014, z),
            (x, y + 0.014, z + s * 0.86),
        ]
        self.panel3(diamond, back_m, CF_WHITE)
        red_l = [
            (x - s * 1.05, y, z),
            (x - s * 0.34, y, z - s * 0.66),
            (x - s * 0.14, y, z - s * 0.44),
            (x - s * 0.58, y, z),
            (x - s * 0.14, y, z + s * 0.44),
            (x - s * 0.34, y, z + s * 0.66),
        ]
        self.put(red_l, [(0, 1, 2, 3), (0, 3, 4, 5)], 'paint', CF_RED)
        blue_r = [
            (x + s * 1.05, y, z),
            (x + s * 0.18, y, z + s * 0.70),
            (x - s * 0.02, y, z + s * 0.42),
            (x + s * 0.36, y, z + s * 0.18),
            (x + s * 0.36, y, z - s * 0.18),
            (x - s * 0.02, y, z - s * 0.42),
            (x + s * 0.18, y, z - s * 0.70),
        ]
        self.put(blue_r, [(0, 1, 2, 3), (0, 3, 4), (0, 4, 5, 6)], 'paint', CF_BLUE)

    def brico_emblem(self, x, y, z, size=1.1):
        """Stylized Mr. Bricolage red/white pitched-house emblem facing local -Y."""
        if self.low:
            return
        s = size * 0.5
        self.slab(x, y + 0.014, z, size * 1.05, size * 1.05, CF_WHITE, 'lampes')
        roof = [(x - s * 0.85, y, z + s * 0.05), (x + s * 0.85, y, z + s * 0.05), (x, y, z + s * 0.82)]
        self.panel3(roof, 'paint', BRICO_RED)
        self.slab(x, y, z - s * 0.38, size * 0.62, size * 0.48, BRICO_RED, 'paint')
        self.slab(x, y - 0.008, z - s * 0.46, size * 0.22, size * 0.32, CF_WHITE, 'lampes')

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
                'IGN BD TOPO, LiDAR HD (0505-6696.laz), BD ORTHO (ortho8.jpg), '
                'BAN Rue Carnot et OpenStreetMap. Façades et aménagements interprétés.'
            ),
        }
        self.write(meta)
        if not self.low:
            out = ROOT / 'blender_src' / ('quartier_' + self.asset + '.json')
            out.write_text(json.dumps(val, ensure_ascii=False, indent=1) + '\n', encoding='utf8')


# ---------------------------------------------------------------------------
# Building & Forecourt Assemblies
# ---------------------------------------------------------------------------

def build_carrefour(S):
    """Carrefour Market (329363), rear reserve (20062944) and east link (329365)."""
    S.section('01 · Carrefour Market', 'Halle principale et auvent courbe')
    g_main = S.terrain(-15.0, -30.0)
    toe = g_main - 0.55
    roof_z = 45.67 - ORIGIN[1]       # 4.67 m local (LiDAR p50 = 45.67 m NGF)
    parapet_z = roof_z + 0.45        # 5.12 m local

    # Main hall shell: clipped straight behind the cantilevered curved brow (v <= -10.05)
    # and recessed at the glazed entrance vestibule (-31.6..-3.4) & Drive bay (10.2..22.8).
    main_ring = ccw_xy(RING_CARREFOUR_SHELL)
    S.prism(main_ring, toe, roof_z, 'tray', CF_SILVER, 2)
    # Upper spandrel beam closing the roof line above the recessed vestibule & Drive glazing
    S.block(-17.5, -11.4, roof_z - 0.62, 28.4, 2.8, 1.24, 'tray', CF_SILVER)
    S.block(16.5, -11.0, roof_z - 0.72, 12.8, 1.9, 1.44, 'tray', CF_SILVER)
    # Dark gravel/membrane flat roof deck
    S.prism(main_ring, roof_z - 0.04, roof_z + 0.04, 'sport', 0x62666b, 2)

    # Perimeter coping, pilasters & dark plinth on solid exterior walls
    for a, b in zip(main_ring, main_ring[1:] + [main_ring[0]]):
        seg_len = hypot(b[0] - a[0], b[1] - a[1])
        if seg_len < 0.35:
            continue
        mx, my = (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5
        # Skip exterior cladding inside the recessed glazing bays & under the curved brow
        in_vestibule = (-31.8 <= mx <= -3.2 and my > -13.0)
        in_drive = (10.0 <= mx <= 23.0 and my > -12.1)
        if in_vestibule or in_drive:
            continue
        with S.edge(a, b) as L:
            S.block(L * 0.5, 0.08, parapet_z - 0.22, L + 0.06, 0.26, 0.46, 'panel', CF_WHITE)
            S.block(L * 0.5, 0.06, parapet_z + 0.03, L + 0.10, 0.32, 0.08, 'iron', CF_SLATE)
            S.block(L * 0.5, -0.02, g_main + 0.42, L + 0.04, 0.10, 0.96, 'beton', CF_PLINTH)
            if not S.low and L > 8.0:
                n_pil = max(1, int(L / 6.5))
                for k in range(1, n_pil):
                    px = L * k / n_pil
                    S.block(px, -0.03, (g_main + roof_z) * 0.5, 0.16, 0.12, roof_z - g_main, 'iron', CF_SLATE)

    # Collisions & clearing for main hall (keep recessed arched entrance bay & Drive open!)
    S.solid(rectangle(-46.65, 26.98, -62.78, -10.10), toe, parapet_z + 3.2, 'Carrefour Market')
    S.solid(rectangle(-62.16, -46.49, -62.78, -28.21), toe, parapet_z, 'Carrefour Réserve Ouest')
    S.zone(rectangle(-63.5, 28.0, -73.5, -3.5))

    # --- Signature Cantilevered Curved Arched Entrance Brow (LiDAR 47.4..49.35 m NGF) ---
    S.section('01 · Carrefour Market', 'Façade courbe et galerie d’entrée')
    g_front = S.terrain(-17.5, -6.0)
    soffit_z = 44.35 - ORIGIN[1]     # 3.35 m local (~3.45 m clear walk-under headroom)
    arch_u0, arch_u1 = -39.0, 3.53
    arch_mid = 0.5 * (arch_u0 + arch_u1)
    arch_half = 0.5 * (arch_u1 - arch_u0)

    def arch_v(u):
        # Smooth parabolic fit matching the 7 BD TOPO curve vertices
        t = max(-1.0, min(1.0, (u - arch_mid) / arch_half))
        return -9.87 + 5.65 * (1.0 - t * t)

    def arch_top_z(u):
        # LiDAR profile: ~47.35 m at shoulders rising to 49.35 m NGF at apex
        t = max(-1.0, min(1.0, (u - arch_mid) / arch_half))
        return (47.35 + 2.00 * (1.0 - t * t)) - ORIGIN[1]

    steps = 6 if S.low else 26
    us = span(arch_u0, arch_u1, steps)
    for i, (u0, u1) in enumerate(zip(us, us[1:])):
        v0, v1 = arch_v(u0), arch_v(u1)
        z0, z1 = arch_top_z(u0), arch_top_z(u1)
        # Outer white Alucobond-style curved fascia panel (elevated above soffit_z!)
        S.quad((u0, v0, soffit_z), (u1, v1, soffit_z), (u1, v1, z1), (u0, v0, z0), 'panel', CF_WHITE)
        # Roof deck sloping cleanly back to main roof behind v = -10.05
        S.quad((u0, v0, z0), (u1, v1, z1), (u1, -10.05, z1 - 0.50), (u0, -10.05, z0 - 0.50), 'tray', CF_SLATE)
        # Flat pale ceiling soffit underneath the cantilevered curved canopy
        S.quad((u0, -10.05, soffit_z), (u1, -10.05, soffit_z), (u1, v1, soffit_z), (u0, v0, soffit_z), 'paint', 0xe4e7eb)
        # Dark slate top coping rim
        S.quad((u0, v0 + 0.04, z0 - 0.24), (u1, v1 + 0.04, z1 - 0.24),
               (u1, v1 + 0.04, z1 + 0.08), (u0, v0 + 0.04, z0 + 0.08), 'iron', CF_SLATE)
        # Continuous crisp blue & red Carrefour accent bands along lower edge of curved fascia
        S.quad((u0, v0 + 0.04, soffit_z), (u1, v1 + 0.04, soffit_z),
               (u1, v1 + 0.04, soffit_z + 0.22), (u0, v0 + 0.04, soffit_z + 0.22), 'paint', CF_BLUE)
        S.quad((u0, v0 + 0.04, soffit_z + 0.22), (u1, v1 + 0.04, soffit_z + 0.22),
               (u1, v1 + 0.04, soffit_z + 0.44), (u0, v0 + 0.04, soffit_z + 0.44), 'paint', CF_RED)
        # Subtle vertical composite panel joints on the curved brow
        if not S.low and i > 0 and i % 3 == 0:
            S.beam((u0, v0 + 0.03, soffit_z + 0.46), (u0, v0 + 0.03, z0 - 0.24), 0.035, 'iron', 0xb6bcc2)
    # Shoulder end-caps tying the curved canopy back into v = -10.05
    for end_u in (arch_u0, arch_u1):
        ev = arch_v(end_u)
        ez = arch_top_z(end_u)
        S.block(end_u, 0.5 * (ev - 10.05), 0.5 * (soffit_z + ez), 0.35, max(0.35, ev + 10.05), ez - soffit_z, 'panel', CF_WHITE)

    # Structural steel columns supporting the cantilevered curved canopy + bright soffit LEDs
    for uc in (-34.5, -26.2, -17.7, -9.2, -1.2):
        vc = arch_v(uc) - 0.48
        gc = S.terrain(uc, vc)
        S.lathe(uc, vc, [(gc - 0.20, 0.16), (gc + 0.90, 0.16), (soffit_z + 0.06, 0.14)], 'iron', CF_SLATE, 10)
        if not S.low:
            S.lathe(uc, vc, [(gc, 0.19), (gc + 0.55, 0.19)], 'paint', CF_RED, 10)
            S.lathe(uc, vc, [(gc + 0.55, 0.19), (gc + 0.72, 0.19)], 'paint', CF_WHITE, 10)
    if not S.low:
        for ul in span(-33.5, -1.5, 9):
            vl = 0.5 * (arch_v(ul) - 9.95)
            S.flat(ul - 0.70, ul + 0.70, vl - 0.18, vl + 0.18, soffit_z - 0.015, 'lampes', 0xfff5e4)

    # Prominent backlit CARREFOUR MARKET sign proud of the curved brow apex (zero clipping!)
    sign_u = arch_mid
    sign_v = arch_v(sign_u) + 0.34
    sign_z = soffit_z + 2.22
    with S.local(sign_u, sign_v, 0.0, pi):
        # Architectural signboard box mounted on brackets off the curved fascia
        S.block(0.0, 0.14, sign_z, 19.6, 0.24, 2.38, 'paint', CF_SLATE, ch=0.02)
        for bx in (-8.4, -3.0, 3.0, 8.4):
            # Mounting struts reaching back cleanly into the curved white fascia
            S.block(bx, 0.95, sign_z, 0.18, 1.45, 0.18, 'iron', CF_DARK)
        S.carrefour_logo(-7.4, -0.02, sign_z, size=1.88, lit=True)
        S.sign_text('CARREFOUR', 0.9, -0.02, sign_z + 0.44, 12.6, 0.88, CF_WHITE, 'lampes', depth=0.04)
        S.sign_text('MARKET', 0.9, -0.02, sign_z - 0.52, 8.6, 0.72, 0xe83036, 'paint', depth=0.04)

    # Open recessed glazed entry vestibule at u=[-31.6..-3.4], v=-10.05..-12.80!
    with S.local(-17.5, -10.12, 0.0, pi):
        # Warm glowing retail interior back wall, checkout bays & ceiling light rows
        S.slab(0.0, 2.58, g_front + 1.72, 28.0, 3.45, 0xf2e6cf, 'nuit')
        S.slab(0.0, 2.52, g_front + 0.58, 28.0, 1.15, 0xd8ccb6, 'piece')
        # Pale ceramic vestibule floor slab
        S.flat(-14.0, 14.0, -0.20, 2.65, g_front + 0.03, 'beton', 0xd5d2c8)
        if not S.low:
            for j in range(-3, 4):
                S.block(j * 3.6, 1.72, g_front + 0.52, 1.25, 0.88, 1.04, 'piece', 0xcfd6dc)
                S.block(j * 3.6, 1.80, g_front + 2.75, 2.30, 0.12, 0.36, 'piece', CF_RED if j % 2 else CF_BLUE)
            for strip_y in (0.65, 1.75):
                S.flat(-12.6, 12.6, strip_y - 0.16, strip_y + 0.16, g_front + 3.26, 'lampes', 0xfff3de)
        # Tall glazed storefront curtain wall (vitrine + anthracite aluminum mullions)
        S.slab(0.0, 0.12, g_front + 1.70, 27.8, 3.36, 0x3b4956, 'vitrine')
        if not S.low:
            for k in range(13):
                mx = -13.9 + k * 2.316
                S.block(mx, 0.08, g_front + 1.70, 0.075, 0.12, 3.38, 'iron', CF_DARK)
            S.block(0.0, 0.08, g_front + 3.36, 27.9, 0.14, 0.11, 'iron', CF_DARK)
            S.block(0.0, 0.08, g_front + 2.42, 27.9, 0.10, 0.08, 'iron', CF_DARK)
            # Paired automatic sliding glass doors (ENTREE / SORTIE)
            for dx, lbl in [(-4.6, 'ENTREE'), (4.6, 'SORTIE')]:
                S.block(dx, -0.02, g_front + 2.55, 3.85, 0.24, 0.38, 'paint', CF_BLUE if lbl == 'ENTREE' else CF_SLATE)
                S.sign_text(lbl, dx, -0.15, g_front + 2.55, 1.85, 0.22, CF_WHITE, 'lampes')
                for s in (-1, 1):
                    S.block(dx + s * 1.88, 0.02, g_front + 1.22, 0.09, 0.16, 2.44, 'iron', CF_SLATE)
                S.slab(dx, -0.01, g_front + 1.12, 3.55, 0.07, CF_WHITE, 'paint')
                S.slab(dx, -0.01, g_front + 1.48, 3.55, 0.07, CF_WHITE, 'paint')
            # Flanked backlit retail promo posters on the solid wall piers outside the vestibule
            for px in (-16.8, 16.8):
                S.block(px, -0.06, g_front + 1.68, 1.65, 0.10, 2.15, 'iron', CF_SLATE)
                S.slab(px, -0.12, g_front + 1.68, 1.45, 1.92, 0xf2e8d6, 'piece')
                S.slab(px, -0.13, g_front + 2.28, 1.45, 0.36, CF_RED if px < 0 else CF_BLUE, 'paint')

    # Walkable entrance promenade & ceiling cover under the arched brow
    S.floor(rectangle(-36.0, 2.0, -10.05, -4.50), g_front + 0.03, name='Parvis Carrefour Market')
    S.ceiling(rectangle(-35.0, 1.5, -10.05, -5.00), soffit_z, name='Auvent Carrefour Market')

    # --- NE Carrefour Drive pickup bay (u=[10.2..22.8], recessed v=-10.07..-11.90) ---
    with S.local(16.5, -10.12, 0.0, pi):
        g_drv = S.terrain(0.0, -1.0)
        S.block(0.0, -0.95, g_drv + 3.35, 14.5, 2.00, 0.38, 'paint', CF_BLUE, ch=0.02)
        S.sign_text('DRIVE', 0.0, -1.98, g_drv + 3.35, 3.4, 0.30, CF_WHITE, 'lampes')
        S.slab(0.0, 1.68, g_drv + 1.55, 12.4, 2.95, 0xe8dec9, 'nuit')
        S.slab(0.0, 0.10, g_drv + 1.55, 12.4, 2.95, 0x3b4956, 'vitrine')
        if not S.low:
            for s in (-5.8, 0.0, 5.8):
                S.block(s, -1.75, g_drv + 1.65, 0.14, 0.14, 3.35, 'iron', CF_SLATE)
            for s, txt in [(-3.0, '1'), (3.0, '2')]:
                S.block(s, -0.04, g_drv + 2.55, 0.58, 0.08, 0.58, 'paint', CF_WHITE)
                S.sign_text(txt, s, -0.09, g_drv + 2.55, 0.25, 0.34, CF_BLUE, 'paint')

    # --- Rooftop skylights (3 rows matching ortho8.jpg) & HVAC chillers ---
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
    res_top = 47.77 - ORIGIN[1]      # 6.77 m local
    S.prism(res_ring, g_res - 0.55, res_top, 'tray', 0xbcc3ca, 2)
    S.prism(res_ring, res_top - 0.04, res_top + 0.04, 'sport', 0x5c6065, 2)
    S.solid(res_ring, g_res - 0.55, res_top, 'Réserve Carrefour')
    with S.local(-29.5, -72.30, 0.0, 0.0):
        S.block(0.0, 0.12, res_top + 0.18, 51.4, 0.28, 0.36, 'iron', CF_SLATE)
        for dx in (-16.0, -6.5, 5.0, 14.5):
            S.block(dx, -0.02, g_res + 2.05, 3.6, 0.16, 4.1, 'iron', 0x4b5159)
            if not S.low:
                for sl in range(1, 8):
                    S.slab(dx, -0.11, g_res + sl * 0.52, 3.3, 0.03, 0x2b2e33, 'matte')
                for s in (-1.95, 1.95):
                    S.block(dx + s, -0.35, g_res + 0.55, 0.20, 0.20, 1.15, 'paint', YELLOW_SAFE)
    link_ring = ccw_xy(RING_LINK)
    link_top = 45.52 - ORIGIN[1]
    S.prism(link_ring, g_res - 0.55, link_top, 'tray', 0xb2b9c0, 2)
    S.solid(link_ring, g_res - 0.55, link_top, 'Liaison technique')


def build_station(S):
    """Station-service Carrefour Market (329359), pump island, Rue Carnot totem & wash bay."""
    S.section('02 · Station-service', 'Auvent carburants 24h/24')
    u0, u1 = 30.53, 37.16
    v0, v1 = 42.89, 56.22
    uc = 0.5 * (u0 + u1)
    vc = 0.5 * (v0 + v1)
    cw, cl = u1 - u0, v1 - v0
    g_st = S.terrain(uc, vc)

    soffit_z = 45.25 - ORIGIN[1]     # 4.25 m local (~4.30 m drive-under clearance!)
    fascia_top = 46.17 - ORIGIN[1]   # 5.17 m local (LiDAR p75/p90 = 46.25 m NGF)
    fascia_h = fascia_top - soffit_z

    # Crisp modern flat canopy box
    S.block(uc, vc, 0.5 * (soffit_z + fascia_top), cw, cl, fascia_h, 'paint', CF_WHITE, ch=0.03)
    S.flat(u0 + 0.12, u1 - 0.12, v0 + 0.12, v1 - 0.12, fascia_top + 0.01, 'tray', 0x9aa2aa)
    # Signature Carrefour blue top band + red lower band on all 4 fascia edges
    for side_y, ang in [(v1 + 0.02, pi), (v0 - 0.02, 0.0)]:
        with S.local(uc, side_y, 0.0, ang):
            S.slab(0.0, -0.01, fascia_top - 0.14, cw + 0.02, 0.24, CF_BLUE, 'paint')
            S.slab(0.0, -0.01, soffit_z + 0.14, cw + 0.02, 0.24, CF_RED, 'paint')
            S.carrefour_logo(-1.75, -0.03, 0.5 * (soffit_z + fascia_top), size=0.58, lit=True)
            S.sign_text('24h/24', 0.85, -0.03, 0.5 * (soffit_z + fascia_top), 2.5, 0.34, CF_BLUE, 'paint')
    for side_x, ang in [(u0 - 0.02, -pi / 2), (u1 + 0.02, pi / 2)]:
        with S.local(side_x, vc, 0.0, ang):
            S.slab(0.0, -0.01, fascia_top - 0.14, cl + 0.02, 0.24, CF_BLUE, 'paint')
            S.slab(0.0, -0.01, soffit_z + 0.14, cl + 0.02, 0.24, CF_RED, 'paint')
            S.carrefour_logo(-4.2, -0.03, 0.5 * (soffit_z + fascia_top), size=0.58, lit=True)
            S.sign_text('CARREFOUR MARKET', 0.65, -0.03, 0.5 * (soffit_z + fascia_top), 7.6, 0.34, CF_SLATE, 'paint')

    # Recessed LED soffit lighting panels (8 bright warm-white ceiling luminaires)
    if not S.low:
        for lu in (uc - 1.65, uc + 1.65):
            for lv in span(v0 + 2.0, v1 - 2.0, 3):
                S.flat(lu - 0.55, lu + 0.55, lv - 0.32, lv + 0.32, soffit_z - 0.012, 'lampes', 0xfff8eb)

    # Central raised pump island (leaves TWO 2.65 m drive-under lanes completely open!)
    S.section('02 · Station-service', 'Îlot pompes et bornes CB')
    isl_w = 1.24
    isl_v0, isl_v1 = v0 + 1.4, v1 - 1.4
    S.block(uc, vc, g_st + 0.02, isl_w, isl_v1 - isl_v0, 0.32, 'beton', 0xb6b2a8, ch=0.04)
    for pv in (vc - 3.25, vc + 3.25):
        S.block(uc, pv, 0.5 * (g_st + soffit_z), 0.38, 0.42, soffit_z - g_st + 0.15, 'iron', CF_SLATE, ch=0.02)
        if not S.low:
            S.block(uc, pv, g_st + 0.65, 0.44, 0.48, 0.92, 'paint', CF_WHITE)
            S.block(uc, pv, g_st + 0.26, 0.46, 0.50, 0.24, 'paint', CF_RED)
            S.block(uc, pv, soffit_z - 0.45, 0.85, 0.10, 0.38, 'paint', CF_BLUE)

    # 2 double-sided multi-fuel dispensers (with CB terminal, screen & colored nozzles)
    for pv in (vc - 1.35, vc + 1.35):
        S.block(uc, pv, g_st + 1.05, 0.84, 1.18, 1.88, 'paint', CF_WHITE, ch=0.02)
        S.block(uc, pv, g_st + 1.92, 0.88, 1.24, 0.26, 'paint', CF_BLUE)
        S.block(uc, pv, g_st + 0.38, 0.88, 1.22, 0.42, 'iron', CF_SLATE)
        if not S.low:
            for side in (-1, 1):
                sx = uc + side * 0.435
                S.block(sx, pv, g_st + 1.46, 0.03, 0.78, 0.46, 'paint', CF_DARK)
                S.block(sx + side * 0.016, pv, g_st + 1.48, 0.012, 0.64, 0.28, 'lampes', 0xd8f0ff)
                for k, ncol in enumerate((YELLOW_SAFE, FUEL_GREEN, FUEL_GREEN, FUEL_BLUE)):
                    ny = pv - 0.33 + k * 0.22
                    S.block(sx + side * 0.025, ny, g_st + 0.98, 0.07, 0.11, 0.22, 'paint', ncol)
                    S.beam((sx + side * 0.04, ny, g_st + 1.55), (sx + side * 0.08, ny, g_st + 0.85), 0.026, 'matte', 0x1a1c1e, sides=6)

    if not S.low:
        for tip_v in (isl_v0 + 0.25, isl_v1 - 0.25):
            for s in (-0.42, 0.42):
                S.lathe(uc + s, tip_v, [(g_st - 0.1, 0.055), (g_st + 0.88, 0.055)], 'paint', YELLOW_SAFE, 8)
            S.beam((uc - 0.42, tip_v, g_st + 0.86), (uc + 0.42, tip_v, g_st + 0.86), 0.10, 'paint', YELLOW_SAFE, sides=8)
            S.block(uc, tip_v + (0.65 if tip_v > vc else -0.65), g_st + 0.46, 0.36, 0.36, 0.72, 'iron', 0x454a50)

    S.solid(rectangle(uc - 0.68, uc + 0.68, isl_v0 - 0.15, isl_v1 + 0.15), g_st - 0.2, soffit_z, 'Îlot pompes station')
    S.ceiling(rectangle(u0, u1, v0, v1), soffit_z, name='Auvent station-service')
    S.zone(rectangle(u0 - 1.5, u1 + 1.5, v0 - 1.5, v1 + 1.5))

    # --- Rue Carnot Fuel Totem (LiDAR peak at u=19.64, v=59.10, z_max=46.94 m NGF) ---
    S.section('02 · Station-service', 'Totem carburants Rue Carnot')
    tu, tv = 19.64, 59.10
    gt = S.terrain(tu, tv)
    totem_h = 5.75
    with S.local(tu, tv, 0.0, 0.0):
        # Solid embedded concrete plinth (extends 0.30 m below grade, zero shadow gap)
        S.block(0.0, 0.0, gt + 0.02, 1.95, 0.70, 0.62, 'beton', 0x9c9890, ch=0.03)
        S.block(0.0, 0.0, gt + totem_h * 0.5 + 0.20, 1.68, 0.36, totem_h, 'paint', CF_WHITE, ch=0.03)
        S.block(0.0, 0.0, gt + totem_h - 0.22, 1.72, 0.40, 0.90, 'paint', CF_BLUE, ch=0.02)
        S.block(0.0, 0.0, gt + 0.52, 1.72, 0.40, 0.65, 'paint', CF_RED, ch=0.02)
        for face_ang in (0.0, pi):
            with S.local(0.0, 0.0, 0.0, face_ang):
                S.carrefour_logo(-0.48, -0.21, gt + totem_h - 0.22, size=0.46, lit=True)
                S.sign_text('24h/24', 0.28, -0.21, gt + totem_h - 0.22, 0.78, 0.24, CF_WHITE, 'lampes')
                # 4 fuel grade strips with crisp geometric amber LED blank dashes (no fabricated prices)
                grades = [
                    ('GAZOLE', YELLOW_SAFE, 4.15),
                    ('SP95-E10', FUEL_GREEN, 3.35),
                    ('SP98', FUEL_GREEN, 2.55),
                    ('E85', FUEL_BLUE, 1.75),
                ]
                for label, gcol, gz in grades:
                    S.block(0.0, -0.19, gt + gz, 1.48, 0.04, 0.58, 'paint', CF_DARK)
                    S.block(-0.68, -0.21, gt + gz, 0.10, 0.02, 0.50, 'paint', gcol)
                    S.sign_text(label, -0.32, -0.215, gt + gz, 0.54, 0.15, CF_WHITE, 'paint')
                    if not S.low:
                        # Clean amber LED blank indicators ("— . — —")
                        for dx in (0.12, 0.34, 0.49, 0.63):
                            S.slab(dx, -0.216, gt + gz, 0.10, 0.032, 0xffb347, 'lampes')
                        S.slab(0.23, -0.216, gt + gz - 0.06, 0.032, 0.032, 0xffb347, 'lampes')
        S.solid(rectangle(-1.02, 1.02, -0.40, 0.40), gt - 0.3, gt + totem_h + 0.2, 'Totem carburants')
        S.zone(rectangle(-1.8, 1.8, -1.2, 1.2))

    # --- High-Pressure Car Wash, Tire Inflation & Gas Bottle Cage (LiDAR u=10..17.5, v=44..50.5) ---
    S.section('02 · Station-service', 'Lavage auto, gonflage et bouteilles de gaz')
    wu, wv = 13.8, 47.4
    gw = S.terrain(wu, wv)
    wash_w, wash_l = 4.8, 6.4
    wash_ceil = 43.65 - ORIGIN[1]    # 2.65 m local (~2.70 m clear wash height)
    wash_top = 44.10 - ORIGIN[1]     # 3.10 m local (LiDAR max = 44.15 m NGF)
    with S.local(wu, wv, 0.0, 0.0):
        S.block(0.0, 0.0, 0.5 * (wash_ceil + wash_top), wash_w + 0.3, wash_l + 0.3, wash_top - wash_ceil, 'paint', CF_WHITE, ch=0.02)
        S.block(0.0, 0.0, wash_top - 0.12, wash_w + 0.34, wash_l + 0.34, 0.20, 'paint', WASH_BLUE)
        for s in (-1, 1):
            S.block(s * wash_w * 0.5, 0.0, 0.5 * (gw + wash_ceil), 0.14, wash_l - 0.6, wash_ceil - gw - 0.2, 'glass', 0x5d8eb0)
            for py in (-wash_l * 0.45, 0.0, wash_l * 0.45):
                S.block(s * wash_w * 0.5, py, 0.5 * (gw + wash_ceil), 0.16, 0.16, wash_ceil - gw + 0.2, 'iron', 0x707880)
            S.solid(rectangle(s * wash_w * 0.5 - 0.18, s * wash_w * 0.5 + 0.18, -wash_l * 0.5, wash_l * 0.5),
                    gw - 0.2, wash_top, 'Paroi station lavage')
        if not S.low:
            S.flat(-1.2, 1.2, -1.6, 1.6, wash_ceil - 0.015, 'lampes', 0xf2f9ff)
            # Properly oriented LAVAGE signs on both N (+v) and S (-v) ends
            S.sign_text('LAVAGE', 0.0, -wash_l * 0.5 - 0.18, wash_top - 0.18, 2.2, 0.26, CF_WHITE, 'lampes')
            with S.local(0.0, wash_l * 0.5 + 0.18, 0.0, pi):
                S.sign_text('LAVAGE', 0.0, 0.0, wash_top - 0.18, 2.2, 0.26, CF_WHITE, 'lampes')
        S.ceiling(rectangle(-wash_w * 0.5, wash_w * 0.5, -wash_l * 0.5, wash_l * 0.5), wash_ceil, name='Portique lavage auto')
        # Adjacent technical cabin, inflation post & mesh gas cylinder cage
        S.block(-wash_w * 0.5 - 1.15, -0.5, gw + 1.15, 1.9, 3.2, 2.7, 'panel', CF_SILVER)
        S.block(-wash_w * 0.5 - 1.15, 2.1, gw + 1.05, 1.6, 1.8, 2.1, 'wire', 0xadb4ba)
        if not S.low:
            for k in range(3):
                for j in range(2):
                    cx = -wash_w * 0.5 - 1.55 + j * 0.72
                    cy = 1.55 + k * 0.55
                    S.lathe(cx, cy, [(gw + 0.05, 0.15), (gw + 0.58, 0.15), (gw + 0.65, 0.08)],
                            'paint', CF_BLUE if (k + j) % 2 else CF_RED, 8)
            S.block(wash_w * 0.5 + 0.95, 1.6, gw + 0.72, 0.42, 0.36, 1.58, 'paint', CF_BLUE)
            with S.local(wash_w * 0.5 + 0.95, 1.79, 0.0, pi):
                S.sign_text('AIR', 0.0, 0.0, gw + 1.25, 0.28, 0.14, CF_WHITE, 'paint')
        S.solid(rectangle(-wash_w * 0.5 - 2.2, -wash_w * 0.5 - 0.15, -2.2, 3.1), gw - 0.2, gw + 2.6, 'Local lavage et gaz')
        S.zone(rectangle(-wash_w * 0.5 - 2.8, wash_w * 0.5 + 1.6, -wash_l * 0.5 - 0.8, wash_l * 0.5 + 0.8))


def build_galerie(S):
    """Galerie commerciale (329361 + 329362 canopy, 12–24 Rue Carnot) with 5 OSM tenants."""
    S.section('03 · Galerie commerciale', 'Corps principal et galerie couverte')
    g_gal = S.terrain(-55.0, 14.0)
    toe = g_gal - 0.55
    roof_z = 45.27 - ORIGIN[1]       # 4.27 m local (LiDAR p50 = 45.27 m NGF)
    auvent_top = 45.77 - ORIGIN[1]   # 4.77 m local (LiDAR p50 = 45.77 m NGF)
    auvent_bot = 44.55 - ORIGIN[1]   # 3.55 m local (~3.51 m clear walk-under height)

    # Rear solid body of 329361 recessed 1.9 m behind storefront line so vitrines have real depth!
    gal_back = ccw_xy(RING_GALERIE_BACK)
    S.prism(gal_back, toe, roof_z, 'panel', GAL_CREAM, 2)
    # Full continuous roof slab over 329361 above auvent_bot (covering the 1.9 m recessed shop interiors)
    gal_full = ccw_xy(RING_GALERIE_FULL)
    S.prism(gal_full, auvent_bot - 0.08, roof_z, 'panel', GAL_CREAM, 2)
    S.prism(gal_full, roof_z - 0.04, roof_z + 0.04, 'sport', 0x61656a, 2)
    # Solid end walls closing north (v = +45) & south (v = -16.4) faces of the 1.9 m shop depth
    S.block(-50.05, 44.95, 0.5 * (toe + roof_z), 2.35, 0.24, roof_z - toe, 'panel', GAL_CREAM)
    S.block(-49.85, -16.32, 0.5 * (toe + roof_z), 2.35, 0.24, roof_z - toe, 'panel', GAL_CREAM)
    S.solid(gal_full, toe, auvent_top, 'Galerie commerciale')

    # Continuous overhanging covered gallery walkway (329362)
    auv_ring = ccw_xy(RING_AUVENT)
    S.prism(auv_ring, auvent_bot, auvent_top, 'paint', GAL_CHAR, 2)
    S.prism(auv_ring, auvent_top - 0.06, auvent_top + 0.04, 'iron', CF_SLATE, 2)
    # Pale soffit plate beneath canopy + slim columns along outer edge u = -46.92
    S.flat(-49.10, -46.85, -16.2, 44.9, auvent_bot - 0.01, 'paint', 0xe5e3dc)
    # Smooth gallery pavement slab flush with ground
    S.flat(-50.90, -46.65, -16.3, 45.0, g_gal + 0.03, 'beton', 0xd0cdc3)
    for cv in span(-15.0, 44.0, 11):
        gc = S.terrain(-46.95, cv)
        S.block(-46.95, cv, 0.5 * (gc + auvent_bot), 0.16, 0.16, auvent_bot - gc + 0.15, 'iron', GAL_CHAR)
        if not S.low and cv < 42.0:
            S.flat(-48.2, -47.6, cv + 2.1, cv + 3.2, auvent_bot - 0.02, 'lampes', 0xfff0d4)

    S.floor(rectangle(-48.95, -46.65, -16.3, 45.0), g_gal + 0.04, name='Galerie marchande')
    S.ceiling(rectangle(-49.00, -46.70, -16.3, 45.0), auvent_bot, name='Auvent galerie commerciale')
    S.zone(rectangle(-63.0, -46.2, -17.2, 46.2))

    # 5 OSM-verified shopfronts facing +u (parking lot) along the surveyed east edge of 329361!
    # In local(u, v, 0, +pi/2): local -Y faces +u (parking lot!), +X runs North (+v), +Y goes IN (-u)!
    S.section('03 · Galerie commerciale', 'Vitrines et enseignes (12–24 Rue Carnot)')
    shops = [
        # (v_north, v_south, name, fascia_col, text_col, interior_col, style)
        (44.4, 32.6, 'LE GARDEN',   WARM_WOOD,   CF_WHITE,    0xf4dfb8, 'restaurant'),
        (32.2, 20.4, 'KRYS',        KRYS_BLUE,   CF_WHITE,    0xe8f1f8, 'optician'),
        (20.0,  8.2, 'AMPLIFON',    CF_WHITE,    AMPLI_CORAL, 0xf2ebe0, 'clinic'),
        ( 7.8, -3.6, "MG STYL'DOG", PET_TEAL,    0xf7efd8,    0xece5d4, 'pet'),
        (-4.0,-15.6, "NATH'N HAIR", SALON_DARK,  0xe8d5b0,    0xf4e4ca, 'salon'),
    ]
    # Exact east frontage line of 329361: u(v) = -48.74 + (-49.15 - (-48.74)) * (v + 16.39) / 61.43
    def gal_east_u(v):
        return -48.74 + (-0.41) * (v + 16.39) / 61.43

    for vn, vs, title, fcol, tcol, icol, style in shops:
        vmid = 0.5 * (vn + vs)
        sw = vn - vs
        u_face = gal_east_u(vmid)
        gs = S.terrain(u_face, vmid)
        with S.local(u_face, vmid, 0.0, pi / 2):
            # Demising party pilasters between shops
            for s in (-1, 1):
                S.block(s * (sw * 0.5 - 0.08), 0.90, 0.5 * (gs + auvent_bot), 0.18, 1.95, auvent_bot - gs, 'panel', GAL_CREAM)
            # Colored shop fascia band directly under gallery soffit
            fmat = 'oak' if style == 'restaurant' else 'paint'
            S.block(0.0, -0.04, auvent_bot - 0.42, sw - 0.22, 0.14, 0.72, fmat, fcol, ch=0.01)
            if style == 'clinic':
                S.slab(0.0, -0.12, auvent_bot - 0.72, sw - 0.28, 0.10, AMPLI_CORAL, 'paint')
            # Crisp 3D shopfront sign facing +u (use paint for colored text on light fascia)
            lw = min(sw * 0.62, len(title) * 0.44)
            tmat = 'paint' if style == 'clinic' else 'lampes'
            S.sign_text(title, 0.0, -0.125, auvent_bot - 0.40, lw, 0.36, tcol, tmat)
            # Recessed shop interior (+Y = inside building) & clear vitrine glazing
            win_h = auvent_bot - 0.80 - gs
            win_z = gs + win_h * 0.5
            S.slab(0.0, 1.82, win_z, sw - 0.36, win_h, icol, 'nuit')
            S.slab(0.0, 0.06, win_z, sw - 0.38, win_h - 0.06, 0x3b4852, 'vitrine')
            S.block(0.0, 0.02, gs + 0.14, sw - 0.20, 0.16, 0.28, 'iron', GAL_CHAR)
            if not S.low:
                for mx in span(-sw * 0.46, sw * 0.46, 5):
                    S.block(mx, 0.03, win_z, 0.065, 0.12, win_h, 'iron', GAL_CHAR)
                for k in (-2.8, 0.0, 2.8):
                    if style == 'restaurant':
                        S.block(k, 1.05, gs + 0.42, 0.85, 0.85, 0.78, 'piece', 0x875f3d)
                        S.lathe(k, 1.05, [(gs + 2.05, 0.14), (gs + 2.22, 0.08)], 'lampes', 0xffdda8, 8)
                    elif style == 'salon':
                        S.block(k, 1.55, gs + 1.45, 0.92, 0.08, 1.45, 'lampes', 0xffeacc)
                        S.block(k, 1.15, gs + 0.45, 0.55, 0.55, 0.85, 'piece', 0x3a3d42)
                    else:
                        S.block(k, 1.25, gs + 1.05, 1.65, 0.35, 1.65, 'piece', 0xdcd7ce)
                S.flat(-sw * 0.38, sw * 0.38, 0.65, 1.15, gs + win_h - 0.12, 'lampes', 0xfff0d4)
                S.block(0.0, -0.01, gs + 1.08, 1.08, 0.08, 2.16, 'iron', GAL_CHAR)
                S.slab(0.0, 0.01, gs + 1.08, 0.92, 1.98, 0x3b4852, 'vitrine')
                S.block(0.36, -0.06, gs + 1.05, 0.035, 0.06, 0.42, 'iron', 0xc9cdd1)

    if not S.low:
        gn = S.terrain(-54.0, 46.5)
        for pu in (-59.5, -55.0, -50.5):
            S.block(pu, 46.8, gn + 0.32, 2.2, 0.55, 0.64, 'oak', WARM_WOOD, ch=0.02)
            S.block(pu, 46.8, gn + 0.72, 2.0, 0.42, 0.28, 'hedge', 0x5c743a)


def build_mr_bricolage(S):
    """Mr. Bricolage (329364 main hall, 329366 east bati depot, 329367 NE garden shelter)."""
    S.section('04 · Mr. Bricolage', 'Magasin principal (28 Rue Carnot)')
    g_br = S.terrain(41.5, -35.0)
    toe = g_br - 0.55
    roof_z = 46.60 - ORIGIN[1]       # 5.60 m local (LiDAR p50 = 46.60 m NGF)
    fascia_top = 47.45 - ORIGIN[1]   # 6.45 m local (LiDAR p99 = 47.48 m NGF)

    # Main L-shaped building shell recessed 2.1 m across the glazed front entrance bay!
    brico_shell = ccw_xy(RING_BRICO_SHELL)
    S.prism(brico_shell, toe, roof_z, 'tray', BRICO_CHAR, 2)
    # Upper beam closing the front wall above the glazed entrance canopy
    S.block(41.7, -19.55, roof_z - 1.10, 15.0, 2.25, 2.20, 'tray', BRICO_CHAR)
    S.prism(ccw_xy(RING_BRICO_FULL), roof_z - 0.04, roof_z + 0.04, 'sport', 0x565a60, 2)
    S.solid(ccw_xy(RING_BRICO_FULL), toe, fascia_top, 'Mr. Bricolage')
    S.zone(rectangle(26.5, 61.8, -64.8, -15.5))

    # Front NW signature Mr. Bricolage red crowning fascia & open glazed entrance
    g_front = S.terrain(41.7, -18.0)
    ent_soffit = 44.30 - ORIGIN[1]   # 3.30 m local (~3.40 m clear entrance canopy)
    with S.local(41.7, -18.42, 0.0, pi):
        w_front = 29.6
        # Bold Mr. Bricolage red upper fascia band with crisp white coping
        S.block(0.0, -0.08, fascia_top - 0.85, w_front + 0.16, 0.34, 1.65, 'paint', BRICO_RED, ch=0.02)
        S.block(0.0, -0.10, fascia_top + 0.02, w_front + 0.24, 0.40, 0.14, 'paint', CF_WHITE)
        S.block(0.0, -0.06, fascia_top - 1.72, w_front + 0.12, 0.26, 0.12, 'paint', CF_WHITE)
        # Prominent backlit Mr.Bricolage 3D signage + pitched-house emblem
        S.brico_emblem(-8.2, -0.27, fascia_top - 0.85, size=1.22)
        S.sign_text('Mr.Bricolage', 1.4, -0.27, fascia_top - 0.84, 15.2, 0.92, CF_WHITE, 'lampes', depth=0.04)
        # Protective overhanging entrance canopy (projecting 2.4 m toward parking)
        S.block(0.0, -1.25, ent_soffit + 0.18, 15.6, 2.55, 0.34, 'paint', BRICO_CHAR, ch=0.02)
        S.slab(0.0, -2.54, ent_soffit + 0.18, 15.6, 0.22, BRICO_RED, 'paint')
        S.flat(-7.4, 7.4, -2.4, 2.2, g_front + 0.03, 'beton', 0xcac6bc)
        if not S.low:
            for cx in (-7.2, -2.4, 2.4, 7.2):
                S.block(cx, -2.25, 0.5 * (g_front + ent_soffit), 0.16, 0.16, ent_soffit - g_front + 0.15, 'iron', BRICO_CHAR)
            for lx in (-5.0, 0.0, 5.0):
                S.flat(lx - 0.7, lx + 0.7, -1.6, -1.0, ent_soffit - 0.015, 'lampes', 0xfff4e0)
        # Fully unoccluded glazed storefront & automatic DIY doors!
        S.slab(0.0, 2.10, g_front + 1.65, 14.6, 3.25, 0xefe3cb, 'nuit')
        S.slab(0.0, 0.08, g_front + 1.65, 14.6, 3.25, 0x3b4852, 'vitrine')
        if not S.low:
            for mx in span(-7.3, 7.3, 6):
                S.block(mx, 0.04, g_front + 1.65, 0.08, 0.14, 3.25, 'iron', CF_DARK)
            # Interior orange/grey DIY racking aisles clearly visible through glazing
            for rx in (-4.8, -1.6, 1.6, 4.8):
                S.block(rx, 1.45, g_front + 1.25, 0.45, 0.75, 2.25, 'piece', 0xc95a2b if rx > 0 else 0x8a9199)
            S.flat(-6.5, 6.5, 0.6, 1.3, g_front + 3.08, 'lampes', 0xfff5e2)
            # Flanking backlit DIY promo lightboxes + outdoor seasonal planter pallets
            for px, lbl in [(-11.4, 'JARDIN'), (11.4, 'BATI')]:
                S.block(px, -0.06, g_front + 2.35, 3.8, 0.12, 0.56, 'paint', BRICO_RED)
                S.sign_text(lbl, px, -0.13, g_front + 2.35, 2.2, 0.30, CF_WHITE, 'lampes')
                S.block(px, -1.15, g_front + 0.45, 3.6, 1.3, 0.88, 'oak', 0xb68b58)
                S.block(px, -1.15, g_front + 1.05, 3.2, 1.0, 0.36, 'hedge', 0x587236)

    S.floor(rectangle(33.8, 49.6, -18.4, -15.8), g_front + 0.03, name='Entrée Mr. Bricolage')
    S.ceiling(rectangle(33.9, 49.5, -18.42, -15.90), ent_soffit, name='Auvent entrée Mr. Bricolage')

    # --- NE Covered Garden / Bati Shelter (329367, roof 44.15 m NGF, open-sided) ---
    S.section('04 · Mr. Bricolage', 'Abri jardin et cour matériaux')
    g_sh = S.terrain(58.5, -28.0)
    sh_top = 44.15 - ORIGIN[1]       # 3.15 m local (LiDAR p50 = 44.15 m NGF)
    sh_bot = 43.65 - ORIGIN[1]       # 2.65 m local (~2.67 m clear shelter height)
    S.prism(ccw_xy(RING_BRICO_SHELTER), sh_bot, sh_top, 'tray', BRICO_STEEL, 2)
    # Local +pi/2 so -Y faces +u (outward to east yard/aisle)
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

    # --- East Materials Depot (329366, roof 44.05 m NGF) ---
    dep_ring = ccw_xy(RING_BRICO_DEPOT)
    g_dep = S.terrain(52.5, -50.5)
    dep_top = 44.05 - ORIGIN[1]      # 3.05 m local (LiDAR p50 = 44.05 m NGF)
    S.prism(dep_ring, g_dep - 0.45, dep_top, 'tray', BRICO_STEEL, 2)
    S.prism(dep_ring, dep_top - 0.04, dep_top + 0.04, 'sport', 0x5c6064, 2)
    S.solid(dep_ring, g_dep - 0.45, dep_top, 'Dépôt matériaux Mr. Bricolage')


def build_parking_context(S):
    """Trolley shelters, twin-head LED parking masts and promenade bollards — all clear of aisles."""
    S.section('05 · Abords et parking', 'Abris chariots et mâts d’éclairage')

    shelters = [
        (-13.3, 17.0, 'Abri chariots Ouest'),
        ( 16.7, 16.5, 'Abri chariots Centre'),
        ( 31.7, 16.5, 'Abri chariots Est'),
    ]
    for su, sv, sname in shelters:
        gs = S.terrain(su, sv)
        sw, sl, sh = 2.35, 5.2, 2.25
        with S.local(su, sv, 0.0, 0.0):
            n_arc = 5 if S.low else 10
            pts_arc = [(-sw * 0.5 + sw * (i / n_arc), gs + sh - 0.35 + 0.35 * sin(pi * i / n_arc))
                       for i in range(n_arc + 1)]
            for (x0, z0), (x1, z1) in zip(pts_arc, pts_arc[1:]):
                S.quad((x0, -sl * 0.5, z0), (x1, -sl * 0.5, z1), (x1, sl * 0.5, z1), (x0, sl * 0.5, z0),
                       'glass', 0x7c97a8)
            for s in (-1, 1):
                for py in (-sl * 0.46, 0.0, sl * 0.46):
                    S.block(s * sw * 0.48, py, gs + (sh - 0.35) * 0.5, 0.07, 0.07, sh - 0.35 + 0.15, 'iron', 0x828990)
                S.block(s * sw * 0.48, 0.0, gs + 0.82, 0.06, sl, 0.10, 'paint', CF_BLUE)
                S.block(s * sw * 0.48, 0.0, gs + 0.25, 0.06, sl, 0.08, 'iron', 0x828990)
            if not S.low:
                for lane_x in (-0.52, 0.52):
                    for k in range(5):
                        ty = -1.6 + k * 0.48
                        S.block(lane_x, ty, gs + 0.62, 0.54, 0.40, 0.48, 'wire', 0xb6bcc2)
                        S.block(lane_x, ty - 0.18, gs + 0.92, 0.56, 0.04, 0.05, 'paint', CF_RED)
            S.solid(rectangle(-sw * 0.52, sw * 0.52, -sl * 0.52, sl * 0.52), gs - 0.15, gs + sh, sname)
            S.zone(rectangle(-sw * 0.65, sw * 0.65, -sl * 0.65, sl * 0.65))

    masts = [
        (-28.5, 25.0), (-13.3, 30.0), (1.6, 25.0),
        (16.7, 30.0),  (31.7, 25.0),  (46.8, 25.0),
    ]
    for mu, mv in masts:
        if S.low:
            continue
        gm = S.terrain(mu, mv)
        mh = 7.4
        S.lathe(mu, mv, [(gm - 0.20, 0.26), (gm + 0.42, 0.22)], 'beton', 0x9b9890, 8)
        S.lathe(mu, mv, [(gm + 0.40, 0.085), (gm + mh, 0.055)], 'iron', 0x7c838a, 8)
        S.block(mu, mv, gm + mh - 0.06, 1.55, 0.10, 0.09, 'iron', 0x7c838a)
        for s in (-0.72, 0.72):
            S.block(mu + s, mv, gm + mh - 0.12, 0.46, 0.24, 0.08, 'iron', CF_SLATE)
            if not S.low:
                S.flat(mu + s - 0.19, mu + s + 0.19, mv - 0.09, mv + 0.09, gm + mh - 0.165, 'lampes', 0xfff4dd)
        S.solid(rectangle(mu - 0.28, mu + 0.28, mv - 0.28, mv + 0.28), gm - 0.1, gm + mh, 'Mât parking')

    if not S.low:
        for bu, bv in [
            (-36.0, -7.8), (-29.5, -5.2), (-23.0, -3.7), (-17.1, -3.5),
            (-10.5, -4.2), (-4.0, -5.8), (2.5, -8.8),
            (34.0, -15.4), (39.5, -15.4), (44.0, -15.4), (49.5, -15.4),
        ]:
            gb = S.terrain(bu, bv)
            S.lathe(bu, bv, [(gb - 0.10, 0.065), (gb + 0.82, 0.062), (gb + 0.85, 0.045)], 'iron', CF_SLATE, 8)
            S.lathe(bu, bv, [(gb + 0.64, 0.068), (gb + 0.74, 0.068)], 'paint', CF_WHITE, 8)


def build_scene(low=False):
    S = Fourchine(low=low)
    with S.local(0.0, 0.0, 0.0, SITE_RAD):
        build_carrefour(S)
        build_station(S)
        build_galerie(S)
        build_mr_bricolage(S)
        build_parking_context(S)
    S.finish(
        'Zone commerciale de la Fourchine / ZI Sud (Rue Carnot) : Carrefour Market (26 Rue Carnot), '
        'station-service 24h/24 et lavage, galerie commerciale (12–24 Rue Carnot : Le Garden, Krys, '
        'Amplifon, MG Styl’Dog, Nath’n Hair) et Mr. Bricolage (28 Rue Carnot). Emprises IGN BD TOPO, '
        'altimétrie LiDAR HD et sol data/wide/grade.npy. Enseignes et détails interprétés.'
    )


if __name__ == '__main__':
    build_scene(False)
    build_scene(True)
