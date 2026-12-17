"""4 Place Pierre de Brosse — Langeais Optique (IGN BD TOPO batiment.327506).

Single-story hipped-roof commercial pavilion facing Place Pierre de Brosse and
the Château de Langeais entrance, directly west of Maison de Rabelais (327507).

Authored in metres in Blender Z-up from local IGN BD TOPO footprint 327506,
IGN LiDAR HD ground grid (bourg_sol.h16), BAN address 4 Place Pierre de Brosse,
and June 27, 2026 CC-BY-SA-4.0 Panoramax street-level visual references
(collection bcbd9ac1-a955-4f14-8f5e-e19ac8ffd281, producer atchisson).
All geometry and signage are procedural Blender meshes; zero third-party images.

Run headless with Blender:
    blender -b --factory-startup --threads 2 --python-exit-code 1 --python blender_src/brosse.py
"""
from pathlib import Path
import math
import sys
from math import cos, sin, hypot, atan2

sys.path.insert(0, str(Path(__file__).parent))

import bpy
from pierre import Pierre
from pavillon import rectangle, mod, tint, mix, lin, span

# ---------------------------------------------------------------------------
# Surveyed site datum & exact IGN BD TOPO batiment.327506 footprint
# ---------------------------------------------------------------------------
ORIGIN = [40.1, 42.6, -56.6]   # Game world [X_east, Y_ngf, Z_south = -N_rel]
RANGE = 210
BUILDINGS = [327506]

# Exact 7-vertex BD TOPO polygon in CCW local Blender (x = E - ox, y = oz - Z).
# In CCW order, each edge(a, b) has +X left->right from outside, +Y inward, -Y street.
RING = [
    (-4.90,  2.31),  # 0: NW corner (35.20, -58.91)
    (-1.00, -6.00),  # 1: SW street corner (39.10, -50.60)
    ( 3.00, -7.09),  # 2: SE entrance corner (43.10, -49.51)
    ( 2.10, -1.19),  # 3: E alley mid (42.20, -55.41)
    ( 1.60,  1.70),  # 4: E alley jog (41.70, -58.30)
    ( 2.30,  1.81),  # 5: E rear step (42.40, -58.41)
    ( 1.80,  6.10),  # 6: NE garden corner (41.90, -62.70)
]

# Architectural heights relative to ORIGIN[1] = 42.60 m NGF
Z_FOOT = -1.65       # Deep skirt below NW/NE garden drop (41.46 m NGF -> -1.14 local)
Z_PLINTH = 0.62      # Pale limestone soubassement top & side vitrine sill
Z_EAVE = 3.55        # Eave soffit / dark cornice line (~46.15 m NGF)
Z_RIDGE = 5.80       # Hipped slate roof ridge (~48.40 m NGF, matching Maison de Rabelais)

# Palette calibrated to June 2026 Panoramax daylight views & Langeais material tones
CREPI_BUFF = 0xddd1c1
CREPI_SIDE = 0xd7cab9
PLINTH_STONE = 0xc9c2b5
BRONZE_DARK = 0x35302c
FASCIA_BROWN = 0x453b35
AWNING_TAUPE = 0xb1a89f
AWNING_VALANCE = 0x4b403a
VALANCE_INK = 0xebe6de
FASCIA_INK = 0x312b27
GLASS_SHOP = 0x3d444a
# Warm, darker boutique timber & backlit niche palette (prevents flat white blowout under glass)
INTERIOR_WALL = 0x4b3c31
INTERIOR_SIDE = 0x3e322a
INTERIOR_WOOD = 0x6b4e37
INTERIOR_SLAT_A = 0x7e5d40
INTERIOR_SLAT_B = 0x5d432e
INTERIOR_CABINET = 0x463427
INTERIOR_NICHE_BACK = 0xa9947b
INTERIOR_PLINTH = 0x8b6b4c
INTERIOR_LINEN = 0xc7b69d
INTERIOR_LED = 0xffdfb0
CHROME = 0xb8bec2
BRASS = 0xb99658
ZINC_DARK = 0x5d6266
ZINC_PIPE = 0x7a7f82
SLATE_TONE = 0x9aa2ad
BRICK_FLUE = 0xb67b5e
POT_TERRA = 0xa96547
SPOT_BULB = 0xffe4be

# Authentic eyewear frame + lens combinations for boutique display niches
EYEWEAR_STYLES = (
    (0x23201e, 0x36434d),  # Matte black / smoke lens
    (0x6c3e22, 0x58422f),  # Havana tortoiseshell / warm amber
    (0xb99658, 0x3a4845),  # Brushed gold / bottle-green sun
    (0x6b262a, 0x463d42),  # Deep burgundy / light smoke
    (0x283a52, 0x3d4c59),  # Matte navy / slate tint
    (0x4c4d39, 0x4b4638),  # Olive acetate / warm grey
)


def _offset_polygon(pts, offsets):
    """Outward miter-offset of a CCW 2D polygon with per-edge outward distances."""
    n = len(pts)
    lines = []
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        dx, dy = x1 - x0, y1 - y0
        L = hypot(dx, dy)
        # Outward unit normal for CCW ring is (dy/L, -dx/L)
        nx, ny = dy / L, -dx / L
        d = offsets[i]
        lines.append((x0 + nx * d, y0 + ny * d, dx / L, dy / L))
    out = []
    for i in range(n):
        ax, ay, adx, ady = lines[(i - 1) % n]
        bx, by, bdx, bdy = lines[i]
        det = adx * bdy - ady * bdx
        if abs(det) < 1e-5:
            out.append((bx, by))
        else:
            t = ((bx - ax) * bdy - (by - ay) * bdx) / det
            out.append((ax + t * adx, ay + t * ady))
    return out


def _slope_uv(tri, tile=4.0):
    """Horizontal-course UV projection on a sloped roof triangle."""
    p0, p1, p2 = tri
    # Find lowest horizontal edge (closest z pair) to define u axis along eave
    edges = [(p0, p1), (p1, p2), (p2, p0)]
    a, b = min(edges, key=lambda e: abs(e[1][2] - e[0][2]))
    ux, uy = b[0] - a[0], b[1] - a[1]
    uL = max(1e-5, hypot(ux, uy))
    ux, uy = ux / uL, uy / uL
    # Upslope vector perpendicular to horizontal u in XY, rising in Z
    # Use cross product of triangle normal with horizontal u
    e1 = (p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
    e2 = (p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
    nx = e1[1] * e2[2] - e1[2] * e2[1]
    ny = e1[2] * e2[0] - e1[0] * e2[2]
    nz = e1[0] * e2[1] - e1[1] * e2[0]
    # v = n x u (points upslope)
    vx = -nz * uy
    vy = nz * ux
    vz = nx * uy - ny * ux
    if vz < 0:
        vx, vy, vz = -vx, -vy, -vz
    vL = max(1e-5, math.sqrt(vx * vx + vy * vy + vz * vz))
    vx, vy, vz = vx / vL, vy / vL, vz / vL
    uvs = []
    for p in tri:
        dx, dy, dz = p[0] - a[0], p[1] - a[1], p[2] - a[2]
        u = (dx * ux + dy * uy) / tile
        v = (dx * vx + dy * vy + dz * vz) / tile
        uvs.append((u, v))
    return uvs


class Brosse(Pierre):
    """4 Place Pierre de Brosse — Langeais Optique."""

    def __init__(self, low=False):
        super().__init__('brosse', ORIGIN, RANGE, low)
        self.ids.extend(BUILDINGS)

    def _awning(self, cx, z_head, width, proj, drop, label, valign_ink=VALANCE_INK, box_h=0.17, box_d=0.16):
        """Dark fascia cassette, sloped taupe canvas awning, valance + lettering."""
        z_front = z_head - drop
        val_h = 0.20
        # Dark cassette housing anchored on facade
        self.block(cx, -box_d * 0.45, z_head + box_h * 0.35, width + 0.12, box_d, box_h, 'paint', FASCIA_BROWN, ch=0.008)
        # Sloping canvas canopy (top + subtle thickness so visible from below)
        hw = width * 0.5
        p0 = (cx - hw, -0.02, z_head)
        p1 = (cx + hw, -0.02, z_head)
        p2 = (cx + hw, -proj, z_front)
        p3 = (cx - hw, -proj, z_front)
        # Top face + underside face
        self.quad(p0, p1, p2, p3, 'tissu', AWNING_TAUPE)
        if not self.low:
            th = 0.024
            q0 = (cx - hw, -0.02, z_head - th)
            q1 = (cx + hw, -0.02, z_head - th)
            q2 = (cx + hw, -proj, z_front - th)
            q3 = (cx - hw, -proj, z_front - th)
            self.quad(q3, q2, q1, q0, 'tissu', mod(AWNING_TAUPE, 0.72))
            # Side triangular gussets / awning arms
            for s in (-1, 1):
                sx = cx + s * (hw - 0.12)
                self.beam((sx, -0.03, z_head - 0.16), (sx, -proj + 0.04, z_front - 0.03), 0.034, 'iron', BRONZE_DARK)
            # Front roll bar
            self.block(cx, -proj, z_front - 0.015, width + 0.02, 0.045, 0.045, 'iron', BRONZE_DARK)
        # Hanging valance strip
        self.block(cx, -proj - 0.008, z_front - val_h * 0.5, width, 0.018, val_h, 'tissu', AWNING_VALANCE)
        if label and not self.low:
            # Crisp painted valance lettering (mat='paint', non-emissive so zero phantom luminaires)
            tw = min(width - 0.28, max(0.70, len(label) * 0.112))
            self.sign_text(label, cx, -proj - 0.022, z_front - val_h * 0.5, tw, 0.115, ink=valign_ink, mat='paint')

    def _wall_lamp(self, x, z, arm=0.22):
        """Compact architectural bracket spotlight (warm Nuit lens, zero streetlamp bloat)."""
        if self.low:
            return
        # Wall backplate
        self.block(x, -0.02, z, 0.10, 0.04, 0.12, 'iron', BRONZE_DARK)
        # Projecting arm & hood
        self.beam((x, -0.03, z), (x, -arm, z - 0.03), 0.024, 'iron', BRONZE_DARK)
        self.block(x, -arm - 0.02, z - 0.045, 0.13, 0.09, 0.055, 'iron', BRONZE_DARK, ch=0.008)
        # Subtle glowing warm optical lens on underside (Nuit = gentle emissive, not a 12m streetlamp)
        self.quad(
            (x - 0.048, -arm + 0.015, z - 0.075),
            (x + 0.048, -arm + 0.015, z - 0.075),
            (x + 0.048, -arm - 0.055, z - 0.075),
            (x - 0.048, -arm - 0.055, z - 0.075),
            'nuit', SPOT_BULB,
        )

    def _glasses(self, x, y, z, style_idx=0, yaw=0.0, scale=1.0, on_stand=True):
        """Sculpted pair of eyeglasses (two framed lenses, nose bridge, open temples)."""
        frame_col, lens_col = EYEWEAR_STYLES[style_idx % len(EYEWEAR_STYLES)]
        mat_frame = 'iron' if frame_col == BRASS else 'paint'
        with self.local(x, y, z, yaw):
            # Dimensions scaled slightly (~1.15x life) so silhouettes read crisply through glass
            eye_w = 0.062 * scale
            eye_h = 0.046 * scale
            rim_t = 0.0075 * scale
            rim_d = 0.009 * scale
            sep = 0.041 * scale   # Half-center spacing between left & right lenses
            z_mid = 0.012 * scale + eye_h * 0.5
            # Optional slim display cradle / nose riser
            if on_stand:
                self.block(0.0, 0.014 * scale, 0.004 * scale, 0.064 * scale, 0.044 * scale, 0.008 * scale, 'piece', INTERIOR_LINEN)
                self.block(0.0, 0.008 * scale, 0.016 * scale, 0.010 * scale, 0.008 * scale, 0.024 * scale, 'iron', CHROME)
            # Left & right open lens rims + subtly tinted lenses
            for s in (-1, 1):
                ex = s * sep
                self.frame(ex, 0.0, z_mid - eye_h * 0.5, eye_w, eye_h, rim_t, rim_d, frame_col, mat=mat_frame)
                self.slab(ex, 0.002 * scale, z_mid, eye_w - rim_t * 1.4, eye_h - rim_t * 1.4, lens_col, 'iron')
                # End-piece lug + swept-back open temple arm (reads clearly from 3/4 street angles)
                tx = s * (sep + eye_w * 0.5 + 0.004 * scale)
                tz = z_mid + eye_h * 0.24
                self.block(tx, 0.048 * scale, tz, 0.006 * scale, 0.098 * scale, 0.007 * scale, mat_frame, frame_col)
                # Subtle temple ear-tip bend downward at rear
                self.block(tx, 0.098 * scale, tz - 0.010 * scale, 0.006 * scale, 0.016 * scale, 0.018 * scale, mat_frame, frame_col)
            # Sculpted nose bridge connecting the two rims
            bridge_w = max(0.010, (sep - eye_w * 0.5) * 2.0 + rim_t)
            self.block(0.0, -0.001 * scale, z_mid + eye_h * 0.14, bridge_w, rim_d, rim_t * 1.05, mat_frame, frame_col)

    def _niche_tower(self, cx, y_front, z_base, w, h, cols, rows, depth=0.34, style_offset=0):
        """Framed walnut cabinet with warm backlit display niches and rows of eyeglasses."""
        st = 0.036  # Cabinet frame / divider thickness
        y_mid = y_front + depth * 0.5
        y_back = y_front + depth
        # Outer dark walnut cabinet surround (sides, top, bottom)
        self.block(cx - w * 0.5 + st * 0.5, y_mid, z_base + h * 0.5, st, depth, h, 'paint', INTERIOR_CABINET)
        self.block(cx + w * 0.5 - st * 0.5, y_mid, z_base + h * 0.5, st, depth, h, 'paint', INTERIOR_CABINET)
        self.block(cx, y_mid, z_base + st * 0.5, w, depth, st, 'paint', INTERIOR_CABINET)
        self.block(cx, y_mid, z_base + h - st * 0.5, w, depth, st, 'paint', INTERIOR_CABINET)

        cell_w = (w - st * (cols + 1)) / cols
        cell_h = (h - st * (rows + 1)) / rows
        # Internal vertical dividers & horizontal warm oak shelves
        for c in range(1, cols):
            vx = cx - w * 0.5 + st * (c + 0.5) + cell_w * c
            self.block(vx, y_mid, z_base + h * 0.5, st, depth - 0.02, h - st * 2, 'paint', INTERIOR_WOOD)
        for r in range(1, rows):
            sz = z_base + st * (r + 0.5) + cell_h * r
            self.block(cx, y_mid, sz, w - st * 2, depth - 0.01, st * 0.85, 'paint', INTERIOR_WOOD)

        # Warm lit backing + concealed top LED strip + sculpted eyewear inside every niche
        for r in range(rows):
            n_z0 = z_base + st * (r + 1) + cell_h * r
            n_z1 = n_z0 + cell_h
            for c in range(cols):
                n_x = cx - w * 0.5 + st * (c + 1) + cell_w * (c + 0.5)
                # Warm sandstone-cream backlit niche panel (rich contrast against dark walnut frame)
                back_tone = INTERIOR_NICHE_BACK if (r + c) % 2 == 0 else mod(INTERIOR_NICHE_BACK, 0.90)
                self.quad(
                    (n_x - cell_w * 0.49, y_back - 0.01, n_z0),
                    (n_x + cell_w * 0.49, y_back - 0.01, n_z0),
                    (n_x + cell_w * 0.49, y_back - 0.01, n_z1),
                    (n_x - cell_w * 0.49, y_back - 0.01, n_z1),
                    'piece', back_tone,
                )
                # Concealed slim warm LED bar tucked under niche ceiling (emissive Nuit strip, zero new lamps)
                self.quad(
                    (n_x - cell_w * 0.42, y_front + 0.05, n_z1 - 0.008),
                    (n_x + cell_w * 0.42, y_front + 0.05, n_z1 - 0.008),
                    (n_x + cell_w * 0.42, y_front + 0.09, n_z1 - 0.008),
                    (n_x - cell_w * 0.42, y_front + 0.09, n_z1 - 0.008),
                    'nuit', INTERIOR_LED,
                )
                # Arrange 2 pairs of glasses side-by-side in wide niches, or 1 centered in compact niches
                if cell_w >= 0.46:
                    offsets = (-cell_w * 0.24, cell_w * 0.24)
                else:
                    offsets = (0.0,)
                for k, dx in enumerate(offsets):
                    idx = style_offset + r * 3 + c * 2 + k
                    yaw = 0.14 if (k == 0 and len(offsets) > 1) else (-0.14 if len(offsets) > 1 else (0.10 if (r + c) % 2 == 0 else -0.10))
                    self._glasses(n_x + dx, y_front + depth * 0.40, n_z0 + 0.002, style_idx=idx, yaw=yaw, scale=1.18, on_stand=True)

    def _display_interior(self, cx, z0, w, h, depth=1.05, is_door_bay=False):
        """Boutique optician room: warm dark timber slats, lit walnut niches & sculpted eyewear."""
        # Ensure Piece rear wall clears practical-survey.js threshold (w > 2.0, h > 1.8)
        bw = max(w + 0.18, 2.06)
        bh = max(h + 0.24, 1.88)
        bz = z0 + bh * 0.5 - 0.06
        y_back = depth
        # Full Piece rear wall facing -Y (rich espresso-walnut so it never blows out to flat white)
        self.quad(
            (cx - bw * 0.5, y_back, bz - bh * 0.5),
            (cx + bw * 0.5, y_back, bz - bh * 0.5),
            (cx + bw * 0.5, y_back, bz + bh * 0.5),
            (cx - bw * 0.5, y_back, bz + bh * 0.5),
            'piece', INTERIOR_WALL,
        )
        if self.low:
            return
        # Darker warm side walls, warm oak floor & matte dark-bronze ceiling enclosure
        hw = bw * 0.5
        z_bot = bz - bh * 0.5
        z_top = bz + bh * 0.5
        self.quad((cx - hw, 0.14, z_bot), (cx - hw, y_back, z_bot), (cx - hw, y_back, z_top), (cx - hw, 0.14, z_top), 'piece', INTERIOR_SIDE)
        self.quad((cx + hw, y_back, z_bot), (cx + hw, 0.14, z_bot), (cx + hw, 0.14, z_top), (cx + hw, y_back, z_top), 'piece', INTERIOR_SIDE)
        self.quad((cx - hw, 0.14, z_top), (cx + hw, 0.14, z_top), (cx + hw, y_back, z_top), (cx - hw, y_back, z_top), 'piece', mod(INTERIOR_SIDE, 0.85))
        self.quad((cx - hw, y_back, z_bot), (cx + hw, y_back, z_bot), (cx + hw, 0.14, z_bot), (cx - hw, 0.14, z_bot), 'paint', INTERIOR_WOOD)

        # Architectural vertical timber slats along rear wall for rich shadow rhythm & depth
        n_slats = max(10, int(bw / 0.125))
        slat_step = (bw - 0.08) / n_slats
        for i in range(n_slats):
            sx = cx - (bw - 0.08) * 0.5 + (i + 0.5) * slat_step
            col = INTERIOR_SLAT_A if i % 2 == 0 else INTERIOR_SLAT_B
            self.block(sx, y_back - 0.024, bz, 0.044, 0.036, bh - 0.06, 'paint', col)

        # Recessed warm ceiling light cove near front transom
        self.quad(
            (cx - w * 0.44, 0.28, z0 + h - 0.03),
            (cx + w * 0.44, 0.28, z0 + h - 0.03),
            (cx + w * 0.44, 0.38, z0 + h - 0.03),
            (cx - w * 0.44, 0.38, z0 + h - 0.03),
            'nuit', INTERIOR_LED,
        )

        if is_door_bay:
            # Left & right flanking illuminated walnut eyewear niche towers behind side glazing
            for side_idx, (sx, sw) in enumerate(((cx - w * 0.365, 0.58), (cx + w * 0.345, 0.68))):
                # Lower walnut cabinet base with dark recessed plinth kick
                self.block(sx, 0.56, z0 + 0.06, sw - 0.04, 0.38, 0.12, 'paint', 0x261f1a)
                self.block(sx, 0.54, z0 + 0.40, sw, 0.42, 0.58, 'paint', INTERIOR_CABINET)
                self.block(sx, 0.54, z0 + 0.70, sw + 0.02, 0.44, 0.035, 'paint', INTERIOR_PLINTH)
                # 3-tier backlit eyewear display tower above credenza
                self._niche_tower(sx, 0.36, z0 + 0.72, sw, 1.18, cols=1, rows=3, depth=0.34, style_offset=side_idx * 4)
            # Clear entrance aisle opening onto deep warm shop reception desk & optical mirror
            self.block(cx, y_back - 0.28, z0 + 0.46, 1.12, 0.42, 0.92, 'paint', INTERIOR_CABINET)
            self.block(cx, y_back - 0.28, z0 + 0.94, 1.16, 0.46, 0.04, 'paint', INTERIOR_PLINTH)
            # Warm linen eyewear tray + brass mirror + two display pairs on reception desk
            self.block(cx - 0.22, y_back - 0.30, z0 + 0.97, 0.34, 0.20, 0.016, 'piece', INTERIOR_LINEN)
            self._glasses(cx - 0.29, y_back - 0.32, z0 + 0.98, style_idx=1, yaw=0.18, scale=1.15, on_stand=False)
            self._glasses(cx - 0.14, y_back - 0.32, z0 + 0.98, style_idx=2, yaw=-0.12, scale=1.15, on_stand=False)
            # Small brass optical counter mirror on right of counter
            self.block(cx + 0.28, y_back - 0.26, z0 + 1.07, 0.016, 0.016, 0.22, 'iron', BRASS)
            self.block(cx + 0.28, y_back - 0.26, z0 + 1.18, 0.16, 0.022, 0.20, 'iron', BRASS)
            self.slab(cx + 0.28, y_back - 0.275, z0 + 1.18, 0.135, 0.175, 0x8ea0ab, 'iron')
            # Warm backlit horizontal wall showcase above rear counter
            self._niche_tower(cx, y_back - 0.26, z0 + 1.24, 1.10, 0.62, cols=2, rows=2, depth=0.22, style_offset=2)
        else:
            # Side street vitrines (LANGEAIS & OPTIQUE): low warm wood credenza + framed lit niche grid
            # Step 1: Lower walnut credenza + foreground featured linen presentation pads
            self.block(cx, 0.56, z0 + 0.15, w - 0.10, 0.72, 0.30, 'paint', INTERIOR_CABINET)
            self.block(cx, 0.55, z0 + 0.31, w - 0.08, 0.74, 0.032, 'paint', INTERIOR_PLINTH)
            n_front = 4 if w > 2.2 else 3
            for i in range(n_front):
                fx = cx + (i - (n_front - 1) * 0.5) * ((w - 0.38) / max(1, n_front - 1))
                # Stepped warm oak & cream linen foreground display riser
                riser_h = 0.065 if i % 2 == 0 else 0.105
                self.block(fx, 0.36, z0 + 0.325 + riser_h * 0.5, 0.24, 0.18, riser_h, 'paint', INTERIOR_WOOD)
                self.block(fx, 0.36, z0 + 0.325 + riser_h + 0.008, 0.22, 0.16, 0.016, 'piece', INTERIOR_LINEN)
                self._glasses(fx, 0.33, z0 + 0.325 + riser_h + 0.016, style_idx=i + (0 if w > 2.2 else 3),
                              yaw=0.16 if i % 2 == 0 else -0.14, scale=1.22, on_stand=True)
            # Step 2: Framed multi-column backlit walnut niche cabinet behind foreground risers
            cols = 3 if w > 2.2 else 2
            cab_w = w - 0.22
            self._niche_tower(cx, 0.56, z0 + 0.34, cab_w, 1.16, cols=cols, rows=3, depth=0.34,
                              style_offset=1 if w > 2.2 else 4)

    def build_entrance_facade(self):
        """Edge e5 (V6 -> V5, 4.15 m): main Place Pierre de Brosse shopfront."""
        self.section('01 · Place Pierre de Brosse', 'Façade entrée · OPTIQUE')
        with self.edge(RING[1], RING[2]) as W:
            # Sample actual pavement elevation at threshold
            g_l = self.terrain(0.6, -0.15)
            g_r = self.terrain(W - 0.6, -0.15)
            z_thresh = min(g_l, g_r) - 0.02
            bay_cx = W * 0.50
            bay_w = 2.62
            bay_h = 2.34 - z_thresh
            bay = (bay_cx, z_thresh, bay_w, bay_h)

            # Pierced outer render envelope above plinth (real reveal cut for storefront)
            upper_bay = (bay_cx, Z_PLINTH, bay_w, 2.34 - Z_PLINTH)
            self.envelope(0.0, W, 0.0, Z_PLINTH, Z_EAVE, [upper_bay], mat='crepi', c=CREPI_BUFF, depth=0.28)
            # Plinth left and right of entrance opening (real reveal down to pavement)
            self.stripwall(0.0, bay_cx - bay_w * 0.5, -0.015, Z_FOOT, Z_PLINTH, mat='mineral', c=PLINTH_STONE, depth=0.29)
            self.stripwall(bay_cx + bay_w * 0.5, W, -0.015, Z_FOOT, Z_PLINTH, mat='mineral', c=PLINTH_STONE, depth=0.29)
            # Flush stone doorstep threshold
            self.block(bay_cx, 0.06, z_thresh - 0.05, bay_w + 0.14, 0.36, 0.10, 'mineral', mod(PLINTH_STONE, 0.92))

            # Storefront interior room (deep boutique foyer + flanking eyewear niche towers)
            self._display_interior(bay_cx, z_thresh, bay_w, bay_h, depth=1.56, is_door_bay=True)

            # Dark charcoal-bronze perimeter frame & mullions
            y_gl = 0.12
            self.frame(bay_cx, y_gl, z_thresh, bay_w, bay_h, 0.065, 0.09, BRONZE_DARK, mat='paint')
            # Door jamb mullions: left panel (0.72m), center-left door (0.98m), right panel (0.92m)
            x_m1 = bay_cx - bay_w * 0.5 + 0.72
            x_m2 = x_m1 + 0.98
            for xm in (x_m1, x_m2):
                self.block(xm, y_gl, z_thresh + bay_h * 0.5, 0.052, 0.082, bay_h - 0.04, 'paint', BRONZE_DARK)
            # Transom bar at door head (2.06 m above threshold)
            z_tr = z_thresh + 2.02
            self.block(bay_cx, y_gl, z_tr, bay_w - 0.06, 0.075, 0.052, 'paint', BRONZE_DARK)
            # Door bottom kickplate & mid rail + vertical pull bar
            door_cx = 0.5 * (x_m1 + x_m2)
            self.block(door_cx, y_gl - 0.01, z_thresh + 0.11, 0.92, 0.06, 0.22, 'paint', BRONZE_DARK)
            if not self.low:
                # Brushed stainless vertical entrance pull handle
                self.beam((x_m1 + 0.14, y_gl - 0.07, z_thresh + 0.82), (x_m1 + 0.14, y_gl - 0.07, z_thresh + 1.38), 0.024, 'iron', CHROME, sides=8)
                for hz in (z_thresh + 0.88, z_thresh + 1.32):
                    self.beam((x_m1 + 0.14, y_gl - 0.01, hz), (x_m1 + 0.14, y_gl - 0.07, hz), 0.016, 'iron', CHROME, sides=6)

            # Continuous recessed Vitrine glazing quad (scanned by practical-survey.js)
            self.slab(bay_cx, y_gl + 0.03, z_thresh + bay_h * 0.5, bay_w - 0.10, bay_h - 0.10, GLASS_SHOP, 'vitrine')

            # Taupe sloping entrance awning + valance 'LANGEAIS OPTIQUE' (slim cassette per pano_1)
            self._awning(bay_cx, z_head=2.74, width=2.92, proj=1.08, drop=0.44, label='LANGEAIS OPTIQUE', box_h=0.13, box_d=0.14)
            # Walk-under rain shelter ceiling under entrance awning
            self.cover(rectangle(bay_cx - 1.46, bay_cx + 1.46, -1.08, 0.02), 2.28)

            # Bold freestanding dark-bronze 3D fascia lettering 'O P T I Q U E' above awning
            if not self.low:
                self.sign_text('O P T I Q U E', bay_cx, -0.055, 3.16, 3.24, 0.34, ink=FASCIA_INK, mat='paint', depth=0.048)
            else:
                self.block(bay_cx, -0.04, 3.16, 3.20, 0.06, 0.28, 'paint', FASCIA_INK)

            # Three compact gooseneck brackets illuminating OPTIQUE sign
            for lx in (bay_cx - 1.15, bay_cx, bay_cx + 1.15):
                self._wall_lamp(lx, 3.44, arm=0.26)

    def build_street_side_facade(self):
        """Edge e6 (V0 -> V6, 9.18 m): WSW street wall with LANGEAIS & OPTIQUE vitrines."""
        self.section('02 · Rue du Château', 'Façade vitrines · LANGEAIS / OPTIQUE')
        with self.edge(RING[0], RING[1]) as W:
            # Two surveyed display vitrines matching pano_2 proportions:
            # North (left) vitrine wider ('LANGEAIS'), South (right) narrower ('OPTIQUE'),
            # leaving solid corner pier toward Place Pierre de Brosse (right).
            bays = [
                (2.74, Z_PLINTH, 2.46, 1.68, 'LANGEAIS'),
                (5.82, Z_PLINTH, 1.92, 1.68, 'OPTIQUE'),
            ]
            openings = [(cx, z0, bw, bh) for cx, z0, bw, bh, _ in bays]

            # Pierced warm render wall & continuous stone plinth down to Z_FOOT
            self.envelope(0.0, W, 0.0, Z_PLINTH, Z_EAVE, openings, mat='crepi', c=CREPI_BUFF, depth=0.28)
            self.stripwall(0.0, W, -0.016, Z_FOOT, Z_PLINTH, mat='mineral', c=PLINTH_STONE, depth=0.295)
            # Subtle chamfered plinth coping strip along full length
            if not self.low:
                self.block(W * 0.5, -0.025, Z_PLINTH + 0.012, W + 0.04, 0.045, 0.042, 'mineral', mod(PLINTH_STONE, 1.04))

            y_gl = 0.12
            for cx, z0, bw, bh, label in bays:
                # Projecting stone sill under vitrine
                self.block(cx, -0.032, z0 - 0.022, bw + 0.14, 0.12, 0.068, 'mineral', mod(PLINTH_STONE, 1.06), ch=0.01)
                # Recessed interior optician vitrine box (Piece back + lit walnut niches & eyewear)
                self._display_interior(cx, z0, bw, bh, depth=1.02, is_door_bay=False)
                # Dark bronze window frame + slim vertical mullion
                self.frame(cx, y_gl, z0, bw, bh, 0.062, 0.088, BRONZE_DARK, mat='paint')
                if not self.low and bw > 2.2:
                    self.block(cx, y_gl + 0.01, z0 + bh * 0.5, 0.036, 0.065, bh - 0.08, 'paint', BRONZE_DARK)
                # Clean recessed Vitrine glazing quad
                self.slab(cx, y_gl + 0.032, z0 + bh * 0.5, bw - 0.09, bh - 0.09, GLASS_SHOP, 'vitrine')
                # Matching dark cassette + taupe sloping awning + valance lettering
                self._awning(cx, z_head=2.72, width=bw + 0.16, proj=1.06, drop=0.42, label=label)
                # Walk-under rain cover under awning
                self.cover(rectangle(cx - (bw + 0.16) * 0.5, cx + (bw + 0.16) * 0.5, -1.06, 0.02), 2.28)
                # Rectangular facade wall box light above cassette (visible in pano_2)
                self._wall_lamp(cx, 3.16, arm=0.14)

            # Vertical zinc rainwater downspout at NW corner (x ~ 0.14 m, visible in pano_2)
            if not self.low:
                g_nw = self.terrain(0.14, -0.10)
                self.pipe(0.14, -0.04, g_nw - 0.15, Z_EAVE - 0.05, over=0.22, c=ZINC_PIPE)

    def build_rear_and_alley_walls(self):
        """Edges e4, e3, e2, e1, e0 closing the exact 7-vertex BD TOPO footprint."""
        self.section('03 · Murs de cour et ruelle', 'Murs arrière et ruelle Rabelais')
        for idx in (2, 3, 4, 5, 6):
            a = RING[idx]
            b = RING[(idx + 1) % len(RING)]
            with self.edge(a, b) as W:
                self.stripwall(0.0, W, 0.0, Z_PLINTH, Z_EAVE, mat='crepi', c=CREPI_SIDE, depth=0.26)
                self.stripwall(0.0, W, -0.012, Z_FOOT, Z_PLINTH, mat='mineral', c=mod(PLINTH_STONE, 0.94), depth=0.275)
                # Subtle dark eave band along rear & alley
                self.block(W * 0.5, -0.02, Z_EAVE - 0.06, W + 0.04, 0.08, 0.14, 'paint', FASCIA_BROWN)

    def build_roof(self):
        """Watertight hipped dark slate roof, zinc hip rolls, gutters & NW chimney."""
        self.section('04 · Toiture ardoise', 'Croupe ardoise, faîtage zinc et cheminée')
        # Outward eave overhang per edge: generous on street/garden, tight on east alley near 327507
        # Edge order: 0:e6(WSW), 1:e5(SE front), 2:e4(E alley), 3:e3(E alley), 4:e2(E jog), 5:e1(E rear), 6:e0(NW garden)
        overhangs = [0.26, 0.26, 0.16, 0.16, 0.14, 0.16, 0.24]
        eave = _offset_polygon(RING, overhangs)

        # Central ridge endpoints: align r_n - r_s EXACTLY parallel to long WSW eave (e0 -> e1)
        # so the primary street roof slope (e_pts[0], e_pts[1], r_s, r_n) is 100% mathematically coplanar.
        e6_dx = eave[0][0] - eave[1][0]
        e6_dy = eave[0][1] - eave[1][1]
        e6_len = hypot(e6_dx, e6_dy)
        r_s = (0.55, -3.55, Z_RIDGE)
        r_n = (r_s[0] + 5.75 * (e6_dx / e6_len), r_s[1] + 5.75 * (e6_dy / e6_len), Z_RIDGE)
        e_pts = [(x, y, Z_EAVE) for x, y in eave]
        w_pts = [(x, y, Z_EAVE) for x, y in RING]

        # Coplanar WSW street slope quad + 7 watertight outward-facing roof triangles
        wsw_quad = [e_pts[0], e_pts[1], r_s, r_n]
        uv_q = None if self.low else _slope_uv((e_pts[0], e_pts[1], r_s), tile=3.6)
        if uv_q is not None:
            # Extend planar horizontal-course UV to 4th quad vertex r_n
            p0, p1 = e_pts[0], e_pts[1]
            ux, uy = (p1[0] - p0[0]) / e6_len, (p1[1] - p0[1]) / e6_len
            e1v = (p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
            e2v = (r_s[0] - p0[0], r_s[1] - p0[1], r_s[2] - p0[2])
            nx = e1v[1] * e2v[2] - e1v[2] * e2v[1]
            ny = e1v[2] * e2v[0] - e1v[0] * e2v[2]
            nz = e1v[0] * e2v[1] - e1v[1] * e2v[0]
            vx, vy, vz = -nz * uy, nz * ux, nx * uy - ny * ux
            if vz < 0:
                vx, vy, vz = -vx, -vy, -vz
            vL = math.sqrt(vx * vx + vy * vy + vz * vz)
            vx, vy, vz = vx / vL, vy / vL, vz / vL
            dx, dy, dz = r_n[0] - p0[0], r_n[1] - p0[1], r_n[2] - p0[2]
            uv_q.append(((dx * ux + dy * uy) / 3.6, (dx * vx + dy * vy + dz * vz) / 3.6))
        self.panel3(wsw_quad, 'slate', SLATE_TONE, uv=uv_q)

        tris = [
            (e_pts[1], e_pts[2], r_s),      # Front SE hip (over e5 OPTIQUE)
            (e_pts[2], e_pts[3], r_s),      # E alley slope south
            (e_pts[3], r_n, r_s),           # E alley slope central
            (e_pts[3], e_pts[4], r_n),      # E alley slope mid-north
            (e_pts[4], e_pts[5], r_n),      # E jog facet
            (e_pts[5], e_pts[6], r_n),      # E rear facet
            (e_pts[6], e_pts[0], r_n),      # NW garden hip (over e0)
        ]
        for tri in tris:
            uv = None if self.low else _slope_uv(tri, tile=3.6)
            self.panel3(tri, 'slate', SLATE_TONE, uv=uv)

        # Closed dark soffit underside & perimeter fascia skirt so zero hollow underside
        n = len(RING)
        for i in range(n):
            j = (i + 1) % n
            # Soffit quad (facing down)
            self.quad(w_pts[i], w_pts[j], e_pts[j], e_pts[i], 'paint', mod(FASCIA_BROWN, 0.78))
            # Outer eave fascia lip
            ea = e_pts[i]
            eb = e_pts[j]
            fa = (ea[0], ea[1], Z_EAVE - 0.14)
            fb = (eb[0], eb[1], Z_EAVE - 0.14)
            self.quad(fa, fb, eb, ea, 'paint', FASCIA_BROWN)

        # Half-round dark zinc gutters along street & garden eaves (e6, e5, e0)
        if not self.low:
            for idx in (0, 1, 6):
                a = eave[idx]
                b = eave[(idx + 1) % n]
                with self.edge(a, b) as W:
                    self.gutter(0.02, W - 0.02, 0.0, Z_EAVE - 0.02)

            # Raised zinc ridge & hip rolls (characteristic Loire valley slate detailing in pano_1/pano_2)
            for p, q, rad in (
                (r_s, r_n, 0.075),
                (e_pts[0], r_n, 0.055),
                (e_pts[1], r_s, 0.055),
                (e_pts[2], r_s, 0.055),
                (e_pts[6], r_n, 0.055),
            ):
                p_up = (p[0], p[1], p[2] + 0.03)
                q_up = (q[0], q[1], q[2] + 0.03)
                self.beam(p_up, q_up, rad, 'iron', ZINC_DARK, sides=6)
            # Subtle twin zinc ridge finials
            for rx, ry, rz in (r_s, r_n):
                self.lathe(rx, ry, [(rz, 0.065), (rz + 0.10, 0.048), (rz + 0.24, 0.018), (rz + 0.30, 0.008)], 'iron', ZINC_DARK, n=8)

        # Modest masonry chimney stack peeking behind NW/NE slope (matching pano_2 & pano_4)
        # Reuses crepi/mineral/matte (zero extra texture sets or draw calls for a tiny rear stack)
        cx, cy = -1.25, 2.55
        z_ch_base = Z_EAVE + 0.70
        z_ch_top = Z_RIDGE + 0.24
        self.block(cx, cy, 0.5 * (z_ch_base + z_ch_top), 0.72, 0.54, z_ch_top - z_ch_base, 'crepi', BRICK_FLUE)
        self.block(cx, cy, z_ch_top + 0.04, 0.82, 0.64, 0.085, 'mineral', PLINTH_STONE, ch=0.012)
        if not self.low:
            for dx in (-0.18, 0.18):
                self.lathe(
                    cx + dx, cy,
                    [(z_ch_top + 0.07, 0.115), (z_ch_top + 0.26, 0.105), (z_ch_top + 0.30, 0.125), (z_ch_top + 0.34, 0.095)],
                    'matte', POT_TERRA, n=10,
                )

    def register_collision_and_clear(self):
        """Exact BD TOPO collision solid and tight vegetation clear ring."""
        self.solid(RING, Z_FOOT, Z_RIDGE + 0.45, name='Langeais Optique')
        # Tight clear ring around 327506 only (never encroaches on Maison de Rabelais or garden trees)
        clear_ring = _offset_polygon(RING, [0.35, 0.35, 0.15, 0.15, 0.12, 0.15, 0.25])
        self.zone(clear_ring)


def build_scene(low=False):
    S = Brosse(low=low)
    S.build_entrance_facade()
    S.build_street_side_facade()
    S.build_rear_and_alley_walls()
    S.build_roof()
    S.register_collision_and_clear()
    S.finish(
        '4 Place Pierre de Brosse — Langeais Optique (IGN BD TOPO batiment.327506). '
        'Pavillon commercial en rez-de-chaussée à toiture ardoise à quatre croupes, '
        'enseigne OPTIQUE, trois stores taupe (LANGEAIS OPTIQUE / LANGEAIS / OPTIQUE), '
        'vitrines aménagées et cheminée nord-ouest. Emprise BD TOPO, altimétrie LiDAR HD '
        'bourg_sol.h16 et références visuelles Panoramax CC-BY-SA-4.0 (atchisson, 27 juin 2026).'
    )


if __name__ == '__main__':
    build_scene(False)
    build_scene(True)
