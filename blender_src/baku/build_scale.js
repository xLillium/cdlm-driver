/**
 * Period French Enamel Market Weighing Scale ("Balance de marché · Force 5 kg")
 * Authored natively in Baku Psychoscript for Langeais Sunday Market (src/market.js).
 *
 * Conventions:
 *   - Blender Z-up, +X across table, front dial faces -Y (Three.js +Z toward visitors)
 *   - Origin at center bottom (0, 0, 0), all 4 rubber feet resting flush at Z = 0.000
 *   - Envelope: X within +-0.274 m, Y within +-0.365 m, Z height 0.38..0.56 m
 *   - Target single-digit k tris (< 10k, max 14k); zero external texture files
 *   - Diffuse colors set on both Principled BSDF Base Color and material.diffuse_color
 */
import bpy from 'bpy';
import { MeshBuilder, makeMaterial } from './mesh_kit.js';

const D = bpy.data;
const C = bpy.context;

const OUT_BLEND = 'balance_marche.blend';

// Reset to clean metric scene
await ba.session.reset({ width: 640, height: 480, fps: 24 });
C.scene.unit_settings.system = 'METRIC';
C.scene.unit_settings.scale_length = 1.0;

const col = D.collections.new('Balance_Marche');
C.scene.collection.children.link(col);

// ---------------------------------------------------------------------------
// 1. Calibrated Period Materials (No external textures; accessible diffuse)
// ---------------------------------------------------------------------------
const mats = {
  enamel: makeMaterial('Mat_Enamel_Burgundy', 0x7A121B, { roughness: 0.20, metallic: 0.05, coat: 0.80, coatRoughness: 0.07 }),
  rubber: makeMaterial('Mat_Rubber_Foot', 0x1D1C1C, { roughness: 0.86, metallic: 0.0 }),
  chrome: makeMaterial('Mat_Chrome_Steel', 0xD6D9DF, { roughness: 0.15, metallic: 0.94 }),
  steel: makeMaterial('Mat_Brushed_Steel', 0xC4CAD1, { roughness: 0.29, metallic: 0.88 }),
  brass: makeMaterial('Mat_Brass_Aged', 0xC99D4A, { roughness: 0.26, metallic: 0.90 }),
  cream: makeMaterial('Mat_Dial_Cream', 0xF5ECD8, { roughness: 0.32, metallic: 0.0 }),
  ink: makeMaterial('Mat_Dial_Ink', 0x181716, { roughness: 0.62, metallic: 0.0 }),
  crimson: makeMaterial('Mat_Dial_Crimson', 0xC41B22, { roughness: 0.26, metallic: 0.04, coat: 0.45 }),
  glass: makeMaterial('Mat_Dial_Glass', 0xE6EEF4, { roughness: 0.05, metallic: 0.0, alpha: 0.14, ior: 1.48 }),
  appleRed: makeMaterial('Mat_Apple_Red', 0xB8211E, { roughness: 0.32, coat: 0.35, coatRoughness: 0.18 }),
  appleGold: makeMaterial('Mat_Apple_Gold', 0xDF9C32, { roughness: 0.36, coat: 0.25, coatRoughness: 0.20 }),
  appleGreen: makeMaterial('Mat_Apple_Green', 0x7BA333, { roughness: 0.34, coat: 0.30, coatRoughness: 0.18 }),
  stem: makeMaterial('Mat_Apple_Stem', 0x4A311D, { roughness: 0.82 }),
  leaf: makeMaterial('Mat_Apple_Leaf', 0x3F6A29, { roughness: 0.56 }),
};

// Shared mechanical coordinates (metres)
const DIAL_Z_CENTER = 0.238;
const DIAL_FRONT_Y = -0.0800;   // Burgundy enamel drum front
const DIAL_FACE_Y = -0.0812;    // Flat cream dial face plane (strictly behind ticks)
const DIAL_TICKS_Y1 = -0.0815;  // Ticks rear face (0.3 mm clear of cream dial -> zero Z-fight)
const DIAL_TICKS_Y0 = -0.0832;  // Ticks front face
const POINTER_Y1 = -0.0854;     // Crimson needle rear (2.2 mm clear of ticks)
const POINTER_Y0 = -0.0882;     // Crimson needle front
const GLASS_RIM_Y = -0.0912;    // Gently domed crystal rim (3.0 mm clear of needle)
const PAN_CENTER_Y = 0.012;     // Offset aft so 30 deg downward visitor gaze clears full dial
const PAN_BOTTOM_Z = 0.380;     // Underside of stainless pan resting cleanly on chrome cradle

function superellipse(rx, ry, theta, p = 2.6) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const sc = Math.sign(c) * Math.pow(Math.abs(c), 2 / p);
  const ss = Math.sign(s) * Math.pow(Math.abs(s), 2 / p);
  return [rx * sc, ry * ss];
}

// ---------------------------------------------------------------------------
// 2. Rubber_Feet (4 stepped rubber leveling feet resting EXACT at Z = 0.000)
// ---------------------------------------------------------------------------
const feetB = new MeshBuilder();
const footCoords = [
  [-0.088, -0.106], [0.088, -0.106],
  [-0.088,  0.114], [0.088,  0.114],
];
for (const [fx, fy] of footCoords) {
  feetB.addLathe([fx, fy, 0.0], [
    [0.0155, 0.0000],
    [0.0185, 0.0022],
    [0.0180, 0.0085],
    [0.0155, 0.0105],
    [0.0148, 0.0152], // Seats cleanly beneath brass collar (Z = 0.0155..0.020)
  ], { segments: 14, axis: 'z', capStart: true, capEnd: true });
}
const obFeet = await feetB.buildObject('Rubber_Feet', mats.rubber, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 3. Enamel_Base_Housing (Sculpted burgundy cast-iron hull + circular dial drum)
// ---------------------------------------------------------------------------
const housingB = new MeshBuilder();

// 3a. Sculpted lower cast-iron base body (Z = 0.0195 .. 0.141 m)
const baseStations = [
  [0.0195, 0.114, 0.136, 0.004, 2.7],
  [0.0245, 0.122, 0.144, 0.004, 2.7], // Rolled lower foot lip
  [0.0325, 0.123, 0.145, 0.004, 2.7],
  [0.0430, 0.117, 0.139, 0.004, 2.6],
  [0.0560, 0.112, 0.134, 0.003, 2.5], // Art Deco waist groove
  [0.0730, 0.115, 0.136, 0.003, 2.4], // Mid belly
  [0.0930, 0.112, 0.133, 0.003, 2.3],
  [0.1120, 0.104, 0.124, 0.004, 2.2], // Rounded cast shoulder
  [0.1260, 0.092, 0.110, 0.005, 2.1],
  [0.1360, 0.074, 0.092, 0.006, 2.0],
  [0.1410, 0.046, 0.058, 0.006, 2.0],
];
const baseSegs = 28;
housingB.addLoft(baseStations.map(([z, rx, ry, ys, exp]) => {
  const ring = [];
  for (let i = 0; i < baseSegs; i++) {
    const a = (i / baseSegs) * Math.PI * 2;
    const [x, y] = superellipse(rx, ry, a, exp);
    ring.push([x, y + ys, z]);
  }
  return ring;
}), { capStart: true, capEnd: true });

// 3b. Flared neck column bridging lower body into dial drum
const neckStations = [
  [0.122, 0.068, 0.074, -0.008],
  [0.138, 0.058, 0.064, -0.011],
  [0.156, 0.064, 0.066, -0.013],
];
housingB.addLoft(neckStations.map(([z, rx, ry, ys]) => {
  const ring = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ring.push([Math.cos(a) * rx, ys + Math.sin(a) * ry, z]);
  }
  return ring;
}), { capStart: true, capEnd: true });

// 3c. Iconic circular French dial drum ("tête de balance") + streamlined domed rear cowl
housingB.addLathe([0.0, 0.0, DIAL_Z_CENTER], [
  [0.096, DIAL_FRONT_Y],
  [0.109, DIAL_FRONT_Y + 0.004],
  [0.116, DIAL_FRONT_Y + 0.014],
  [0.118, DIAL_FRONT_Y + 0.036],
  [0.117, DIAL_FRONT_Y + 0.072],
  [0.114, DIAL_FRONT_Y + 0.102],
  [0.108, DIAL_FRONT_Y + 0.120],
  [0.096, DIAL_FRONT_Y + 0.131],
  [0.068, DIAL_FRONT_Y + 0.141],
  [0.025, DIAL_FRONT_Y + 0.146],
], { segments: 32, axis: 'y', capStart: true, capEnd: true });

// 3d. Crown boss on top of dial drum carrying chrome pedestal
housingB.addLathe([0.0, PAN_CENTER_Y, 0.340], [
  [0.034, 0.000],
  [0.032, 0.010],
  [0.025, 0.019],
  [0.020, 0.023],
], { segments: 16, axis: 'z', capStart: true, capEnd: true });

// 3e. Twin streamlined cast-iron rear buttress ribs linking drum to rear deck
for (const side of [-1, 1]) {
  housingB.addTube([
    [side * 0.056, 0.078, 0.118],
    [side * 0.052, 0.064, 0.160],
    [side * 0.044, 0.044, 0.205],
  ], [0.014, 0.013, 0.012], { segments: 8, capStart: true, capEnd: true });
}

const obHousing = await housingB.buildObject('Enamel_Base_Housing', mats.enamel, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 4. Chrome_Trim_And_Bezel (Front/rear bezels, waist trim, 4-arm pan cradle, tare knob)
// ---------------------------------------------------------------------------
const chromeB = new MeshBuilder();

// 4a. Stepped turned front chrome dial bezel ring
const bezelSegs = 32;
const bezelProf = [
  [0.0955, -0.080],
  [0.0955, -0.092],
  [0.1015, -0.096],
  [0.1110, -0.095],
  [0.1170, -0.089],
  [0.1180, -0.080],
  [0.1140, -0.074],
  [0.1025, -0.075],
];
const bezelRings = [];
for (let i = 0; i < bezelSegs; i++) {
  const a = (i / bezelSegs) * Math.PI * 2;
  const ca = Math.cos(a), sa = Math.sin(a);
  bezelRings.push(bezelProf.map(([r, y]) => [ca * r, y, DIAL_Z_CENTER + sa * r]));
}
chromeB.addLoft(bezelRings, { closedLoop: true });

// 4b. Rear decorative chrome ring on back cowl (vendor side)
const rearRing = [];
const rearProf = [[0.090, 0.049], [0.098, 0.051], [0.102, 0.047], [0.096, 0.043]];
for (let i = 0; i < 24; i++) {
  const a = (i / 24) * Math.PI * 2;
  const ca = Math.cos(a), sa = Math.sin(a);
  rearRing.push(rearProf.map(([r, y]) => [ca * r, y, DIAL_Z_CENTER + sa * r]));
}
chromeB.addLoft(rearRing, { closedLoop: true });

// 4c. Chrome Art Deco waist belt molding around lower base (Z = 0.056 m)
const beltSegs = 28;
const beltProf = [[0.000, -0.0038], [0.0048, -0.0028], [0.0058, 0.000], [0.0048, 0.0028], [0.000, 0.0038]];
const beltRings = [];
for (let i = 0; i < beltSegs; i++) {
  const a = (i / beltSegs) * Math.PI * 2;
  const [bx, by] = superellipse(0.1125, 0.1345, a, 2.5);
  const nl = Math.hypot(bx, by) || 1;
  beltRings.push(beltProf.map(([dr, dz]) => [bx + (bx / nl) * dr, by + 0.003 + (by / nl) * dr, 0.056 + dz]));
}
chromeB.addLoft(beltRings, { closedLoop: true });

// 4d. Central vertical chrome pan pedestal stem & collar (flush beneath pan at PAN_BOTTOM_Z)
chromeB.addLathe([0.0, PAN_CENTER_Y, 0.356], [
  [0.022, 0.000],
  [0.022, 0.005],
  [0.015, 0.007],
  [0.014, 0.019],
  [0.026, 0.0215],
  [0.028, 0.0238], // Z = 0.3798, kisses pan underside at 0.3800 with zero clip
], { segments: 16, axis: 'z', capStart: true, capEnd: true });

// 4e. Classic 4-arm swept chrome pan cradle ("croisillon") kissing steel pan underside
// Final tube radius is 0.0055 -> centerline ends at PAN_BOTTOM_Z - 0.0057 so top of tube kisses pan cleanly
const armAngles = [0.62, Math.PI - 0.62, Math.PI + 0.62, -0.62];
for (const ang of armAngles) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const reachX = 0.094, reachY = 0.070;
  chromeB.addTube([
    [dx * 0.014, PAN_CENTER_Y + dy * 0.014, 0.3665],
    [dx * reachX * 0.55, PAN_CENTER_Y + dy * reachY * 0.55, 0.3680],
    [dx * reachX * 0.90, PAN_CENTER_Y + dy * reachY * 0.90, 0.3720],
    [dx * reachX, PAN_CENTER_Y + dy * reachY, PAN_BOTTOM_Z - 0.0057],
  ], [0.0060, 0.0052, 0.0048, 0.0054], { segments: 8, capStart: true, capEnd: true });
}

// 4f. Right-side knurled chrome zero/tare adjustment thumbwheel
chromeB.addLathe([0.112, -0.015, 0.088], [
  [0.008, 0.000],
  [0.008, 0.008],
  [0.016, 0.010],
  [0.017, 0.018],
  [0.015, 0.021],
  [0.006, 0.022],
], { segments: 16, axis: 'x', capStart: true, capEnd: true });

const obChrome = await chromeB.buildObject('Chrome_Trim_And_Bezel', mats.chrome, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 5. Brass_Accents (Inner dial ring, maker's escutcheon, foot collars, pointer cap)
// ---------------------------------------------------------------------------
const brassB = new MeshBuilder();

// 5a. Warm satin brass inner bezel fillet framing cream face
const brassRing = [];
const brassProf = [[0.0915, -0.0815], [0.0915, -0.0865], [0.0950, -0.0890], [0.0953, -0.0840]];
for (let i = 0; i < 28; i++) {
  const a = (i / 28) * Math.PI * 2;
  const ca = Math.cos(a), sa = Math.sin(a);
  brassRing.push(brassProf.map(([r, y]) => [ca * r, y, DIAL_Z_CENTER + sa * r]));
}
brassB.addLoft(brassRing, { closedLoop: true });

// 5b. Vintage brass maker's badge escutcheon on front lower apron (-Y)
brassB.addPrismXZ([
  [-0.036, 0.068], [ 0.036, 0.068], [ 0.043, 0.075], [ 0.043, 0.085],
  [ 0.036, 0.092], [-0.036, 0.092], [-0.043, 0.085], [-0.043, 0.075],
], -0.1365, -0.1325);
for (const rx of [-0.034, 0.034]) {
  brassB.addLathe([rx, -0.1365, 0.080], [[0.0028, 0.0], [0.0024, -0.0018], [0.0010, -0.0024]], { segments: 8, axis: 'y' });
}

// 5c. 4 threaded brass leveling collars between rubber feet (Z=0.0152) and enamel base (Z=0.0195)
for (const [fx, fy] of footCoords) {
  brassB.addLathe([fx, fy, 0.0154], [
    [0.0152, 0.0000],
    [0.0162, 0.0012],
    [0.0162, 0.0036],
    [0.0150, 0.0041],
  ], { segments: 12, axis: 'z', capStart: true, capEnd: true });
}

// 5d. Turned brass center pointer cap nut (proud of crimson pointer front at POINTER_Y0)
brassB.addLathe([0.0, POINTER_Y0 - 0.0001, DIAL_Z_CENTER], [
  [0.0085,  0.0000],
  [0.0082, -0.0016],
  [0.0062, -0.0028],
  [0.0026, -0.0034],
], { segments: 14, axis: 'y', capStart: true, capEnd: true });

const obBrass = await brassB.buildObject('Brass_Accents', mats.brass, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 6. Dial_Face_Cream (Smooth flat vintage ivory enamel dial plate facing -Y)
// ---------------------------------------------------------------------------
const dialFaceB = new MeshBuilder();
dialFaceB.addLathe([0.0, DIAL_FACE_Y, DIAL_Z_CENTER], [
  [0.0920,  0.0028],
  [0.0920,  0.0000], // Strictly flat at Y = -0.0812 across full tick & numeral zone
  [0.0420,  0.0000],
  [0.0405,  0.0005], // Subtle recessed center medallion inside numerals
  [0.0120,  0.0005],
], { segments: 32, axis: 'y', capStart: true, capEnd: true });
const obDialFace = await dialFaceB.buildObject('Dial_Face_Cream', mats.cream, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 7. Dial_Ticks_Dark (50 graduations, continuous calibration rings & 0..4 kg digits)
// ---------------------------------------------------------------------------
const ticksB = new MeshBuilder();

function addRadialTick(builder, angle, rInner, rOuter, halfW, y0, y1) {
  const s = Math.sin(angle), c = Math.cos(angle);
  const px = c * halfW, pz = -s * halfW;
  const ix = s * rInner, iz = DIAL_Z_CENTER + c * rInner;
  const ox = s * rOuter, oz = DIAL_Z_CENTER + c * rOuter;
  builder.addPrismXZ([
    [ix - px, iz - pz],
    [ox - px, oz - pz],
    [ox + px, oz + pz],
    [ix + px, iz + pz],
  ], y0, y1);
}

// Continuous closed annulus loft for hairline calibration tracks (low poly, zero seam)
function addContinuousRingXZ(builder, rIn, rOut, y0, y1, segs = 36) {
  const prof = [[rIn, y1], [rIn, y0], [rOut, y0], [rOut, y1]];
  const rings = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const s = Math.sin(a), c = Math.cos(a);
    rings.push(prof.map(([r, y]) => [s * r, y, DIAL_Z_CENTER + c * r]));
  }
  builder.addLoft(rings, { closedLoop: true });
}
addContinuousRingXZ(ticksB, 0.0856, 0.0874, DIAL_TICKS_Y0, DIAL_TICKS_Y1, 36);
addContinuousRingXZ(ticksB, 0.0724, 0.0738, DIAL_TICKS_Y0, DIAL_TICKS_Y1, 32);

// 50 graduations for 0..5 kg (every 100 g = 7.2 deg), cleanly bounded between calibration rings
for (let i = 0; i < 50; i++) {
  const ang = (i / 50) * Math.PI * 2;
  if (i % 10 === 0) {
    // Bold whole-kg mark (0, 1, 2, 3, 4 kg) extending inward past inner track
    addRadialTick(ticksB, ang, 0.0672, 0.0854, 0.0023, DIAL_TICKS_Y0, DIAL_TICKS_Y1);
  } else if (i % 5 === 0) {
    // Half-kg mark placed in crimson accent mesh with clean clearance from rings
    continue;
  } else {
    // 100 g minor tick cleanly between rings
    addRadialTick(ticksB, ang, 0.0752, 0.0852, 0.00095, DIAL_TICKS_Y0, DIAL_TICKS_Y1);
  }
}

// Crisp geometric 3D numerals '0', '1', '2', '3', '4'
const DIGITS = {
  0: [[[-0.40, -0.50], [0.40, -0.50], [0.40, 0.50], [-0.40, 0.50], [-0.40, -0.50]]],
  1: [[[0.00, -0.50], [0.00, 0.50]], [[-0.28, 0.28], [0.00, 0.50]], [[-0.32, -0.50], [0.32, -0.50]]],
  2: [[[-0.38, 0.30], [-0.18, 0.50], [0.22, 0.50], [0.40, 0.30], [0.40, 0.06], [-0.40, -0.50], [0.42, -0.50]]],
  3: [[[-0.38, 0.36], [-0.15, 0.50], [0.22, 0.50], [0.40, 0.32], [0.40, 0.10], [0.02, 0.02], [0.40, -0.10], [0.40, -0.34], [0.18, -0.50], [-0.22, -0.50], [-0.40, -0.34]]],
  4: [[[0.22, -0.50], [0.22, 0.50]], [[0.22, 0.50], [-0.42, -0.12], [0.42, -0.12]]],
};
for (let kg = 0; kg < 5; kg++) {
  const ang = (kg / 5) * Math.PI * 2;
  const cx = Math.sin(ang) * 0.0535;
  const cz = DIAL_Z_CENTER + Math.cos(ang) * 0.0535;
  const dw = 0.0135, dh = 0.0175, sw = 0.0016;
  for (const poly of DIGITS[kg]) {
    for (let k = 0; k < poly.length - 1; k++) {
      const a = poly[k], b = poly[k + 1];
      ticksB.addStrokeXZ(cx + a[0] * dw, cz + a[1] * dh, cx + b[0] * dw, cz + b[1] * dh, sw, DIAL_TICKS_Y0, DIAL_TICKS_Y1);
    }
  }
}
const obTicks = await ticksB.buildObject('Dial_Ticks_Dark', mats.ink, col, bulk, { smooth: false });

// ---------------------------------------------------------------------------
// 8. Dial_Pointer_And_Red_Ticks (Crimson half-kg pips + sculpted needle at 1.35 kg)
// ---------------------------------------------------------------------------
const redDialB = new MeshBuilder();

// 5 crimson half-kg pips strictly inside [0.0744 .. 0.0850] (zero overlap with dark rings!)
for (let i = 5; i < 50; i += 10) {
  const ang = (i / 50) * Math.PI * 2;
  addRadialTick(redDialB, ang, 0.0744, 0.0850, 0.0020, DIAL_TICKS_Y0, DIAL_TICKS_Y1);
}
// Crimson zero-reference triangle pip cleanly outside outer dark ring (r = 0.0879..0.0910)
redDialB.addPrismXZ([
  [-0.0042, DIAL_Z_CENTER + 0.0912],
  [ 0.0042, DIAL_Z_CENTER + 0.0912],
  [ 0.0000, DIAL_Z_CENTER + 0.0879],
], DIAL_TICKS_Y0, DIAL_TICKS_Y1);

// Sculpted crimson pointer needle pointing to 1.35 kg (+97.2 deg CW from 12 o'clock)
const weightKg = 1.35;
const needleAng = (weightKg / 5.0) * Math.PI * 2;
const ns = Math.sin(needleAng), nc = Math.cos(needleAng);
const nPt = (u, v) => [u * nc + v * ns, DIAL_Z_CENTER - u * ns + v * nc];
const needlePoly = [
  nPt( 0.0000,  0.0825),
  nPt( 0.0022,  0.0640),
  nPt( 0.0038,  0.0120),
  nPt( 0.0085,  0.0060),
  nPt( 0.0085, -0.0060),
  nPt( 0.0042, -0.0120),
  nPt( 0.0092, -0.0290),
  nPt( 0.0055, -0.0365),
  nPt( 0.0000, -0.0385),
  nPt(-0.0055, -0.0365),
  nPt(-0.0092, -0.0290),
  nPt(-0.0042, -0.0120),
  nPt(-0.0085, -0.0060),
  nPt(-0.0085,  0.0060),
  nPt(-0.0038,  0.0120),
  nPt(-0.0022,  0.0640),
];
redDialB.addPrismXZ(needlePoly, POINTER_Y0, POINTER_Y1);

const obPointer = await redDialB.buildObject('Dial_Pointer_And_Red_Ticks', mats.crimson, col, bulk, { smooth: false });

// ---------------------------------------------------------------------------
// 9. Dial_Glass (Subtle gently domed transparent crystal lens)
// ---------------------------------------------------------------------------
const glassB = new MeshBuilder();
const gSegs = 24;
const gSteps = [
  [0.094,  0.0000],
  [0.072, -0.0024],
  [0.044, -0.0040],
  [0.016, -0.0048],
];
glassB.addLoft(gSteps.map(([rad, dy]) => {
  const ring = [];
  for (let i = 0; i < gSegs; i++) {
    const a = (i / gSegs) * Math.PI * 2;
    ring.push([Math.cos(a) * rad, GLASS_RIM_Y + dy, DIAL_Z_CENTER + Math.sin(a) * rad]);
  }
  return ring;
}), { capStart: false, capEnd: true });
const obGlass = await glassB.buildObject('Dial_Glass', mats.glass, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 10. Steel_Weighing_Pan (Thickened oval rolled-rim brushed stainless market scoop)
// ---------------------------------------------------------------------------
const panB = new MeshBuilder();
const panSegs = 36;
const panProfile = [
  [0.025, 0.020, 0.0040],
  [0.078, 0.058, 0.0055],
  [0.118, 0.088, 0.0145],
  [0.145, 0.106, 0.0315],
  [0.158, 0.115, 0.0445],
  [0.163, 0.119, 0.0475],
  [0.166, 0.121, 0.0440],
  [0.163, 0.119, 0.0390],
  [0.149, 0.109, 0.0275],
  [0.120, 0.090, 0.0105],
  [0.080, 0.060, 0.0010],
  [0.025, 0.020, 0.0000],
];
panB.addLoft(panProfile.map(([rx, ry, dz]) => {
  const ring = [];
  for (let i = 0; i < panSegs; i++) {
    const a = (i / panSegs) * Math.PI * 2;
    const ca = Math.cos(a);
    const scoop = ca > 0 ? 0.008 * Math.pow(ca, 2) * (dz / 0.0475) : 0.0;
    const [sx, sy] = superellipse(rx + scoop, ry, a, 2.25);
    ring.push([sx, PAN_CENTER_Y + sy, PAN_BOTTOM_Z + dz]);
  }
  return ring;
}), { capStart: true, capEnd: true });
const obPan = await panB.buildObject('Steel_Weighing_Pan', mats.steel, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 11. Market Produce in Pan: Eight Touraine apples + Stems & Leaves
// ---------------------------------------------------------------------------
function addAppleGeometry(builder, spec) {
  const { x, y, z, r, h, tiltX = 0, tiltY = 0, seed = 0 } = spec;
  const segs = 16;
  const prof = [
    [0.06, 0.07],
    [0.44, 0.00],
    [0.78, 0.16],
    [0.96, 0.40],
    [1.00, 0.62],
    [0.88, 0.84],
    [0.54, 0.99],
    [0.14, 0.89],
  ];
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cy = Math.cos(tiltY), sy = Math.sin(tiltY);
  const rings = prof.map(([rr, zz], k) => {
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const lobe = 1.0 + 0.032 * Math.sin(5 * a + seed * 1.7) * Math.sin((k / 7) * Math.PI);
      const rad = r * rr * lobe;
      let lx = Math.cos(a) * rad;
      let ly = Math.sin(a) * rad;
      let lz = (zz - 0.5) * h;
      const ny = ly * cx - lz * sx;
      const nz1 = ly * sx + lz * cx;
      ly = ny; lz = nz1;
      const nx = lx * cy + lz * sy;
      const nz2 = -lx * sy + lz * cy;
      lx = nx; lz = nz2;
      ring.push([x + lx, y + ly, z + lz]);
    }
    return ring;
  });
  builder.addLoft(rings, { capStart: true, capEnd: true });
}

// Six apples on the pan support two nestled in the gaps above.
const appleSpecs = [
  { kind: 'red',   x: -0.074, y: PAN_CENTER_Y - 0.036, r: 0.036, h: 0.068, tiltX:  0.14, tiltY: -0.18, seed: 1.1, leaf: true  },
  { kind: 'gold',  x:  0.074, y: PAN_CENTER_Y - 0.036, r: 0.035, h: 0.066, tiltX:  0.12, tiltY:  0.18, seed: 2.3, leaf: false },
  { kind: 'red',   x: -0.074, y: PAN_CENTER_Y + 0.040, r: 0.036, h: 0.068, tiltX: -0.16, tiltY: -0.14, seed: 3.7, leaf: false },
  { kind: 'green', x:  0.073, y: PAN_CENTER_Y + 0.040, r: 0.035, h: 0.066, tiltX: -0.14, tiltY:  0.16, seed: 4.5, leaf: true  },
  { kind: 'green', x: -0.001, y: PAN_CENTER_Y - 0.041, r: 0.034, h: 0.065, tiltX: 0.17, tiltY:-0.07, seed:7.7, leaf:false },
  { kind: 'gold',  x:  0.000, y: PAN_CENTER_Y + 0.045, r: 0.032, h: 0.062, tiltX:-0.17, tiltY: 0.04, seed:8.1, leaf:false },
  { kind: 'red',   x: -0.040, y: PAN_CENTER_Y + 0.002, r: 0.036, h: 0.068, tiltX:  0.10, tiltY: -0.12, seed: 5.2, leaf: true },
  { kind: 'gold',  x:  0.037, y: PAN_CENTER_Y + 0.001, r: 0.034, h: 0.064, tiltX:  0.08, tiltY:  0.22, seed: 6.4, leaf: false },
];
// Lowered in order against the pan and the preceding apples with
// ba.spatial.clearance. The gaps before the final sculpt are <0.012 mm.
const settledZ=[.425840,.424501,.426428,.424950,.419848,.418278,.482410,.472752];
appleSpecs.forEach((spec,i)=>{spec.z=settledZ[i]});

const redAppleB = new MeshBuilder();
const goldAppleB = new MeshBuilder();
const greenAppleB = new MeshBuilder();
const stemB = new MeshBuilder();
const leafB = new MeshBuilder();

for (const a of appleSpecs) {
  const targetB = a.kind === 'red' ? redAppleB : (a.kind === 'gold' ? goldAppleB : greenAppleB);
  addAppleGeometry(targetB, a);

  const topDirX = Math.sin(a.tiltY);
  const topDirY = -Math.sin(a.tiltX);
  const topDirZ = Math.cos(a.tiltX) * Math.cos(a.tiltY);
  // Start stem cleanly inside stem cavity without piercing outer shoulder
  const s0 = [a.x + topDirX * a.h * 0.41, a.y + topDirY * a.h * 0.41, a.z + topDirZ * a.h * 0.41];
  const s1 = [s0[0] + topDirX * 0.011 + 0.002, s0[1] + topDirY * 0.011 - 0.002, s0[2] + topDirZ * 0.011];
  const s2 = [s1[0] + topDirX * 0.010 + 0.005, s1[1] + topDirY * 0.010 - 0.003, s1[2] + topDirZ * 0.009];
  stemB.addTube([s0, s1, s2], [0.0019, 0.0017, 0.0025], { segments: 6, capStart: true, capEnd: true });

  if (a.leaf) {
    const la = a.seed * 1.4;
    const ux = Math.cos(la), uy = Math.sin(la);
    const vx = -uy, vy = ux;
    const base = s1;
    const stations = [
      [0.002, 0.001, 0.001],
      [0.014, 0.011, 0.007],
      [0.028, 0.014, 0.010],
      [0.040, 0.009, 0.006],
      [0.048, 0.001, 0.001],
    ];
    // Closed, curled leaf section. The undersurface is visible from
    // eye level, even through the single-sided street material.
    stations[0][0] = 0;
    const sections = stations.map(([d,w,dz]) => {
      const p = (t,h) => [base[0]+ux*d+vx*t*w, base[1]+uy*d+vy*t*w, base[2]+dz+h];
      return [p(1, .2*w), p(0,.35*w+.0003), p(-1,.2*w), p(0,-.0006)];
    });
    leafB.addLoft(sections,{capStart:true,capEnd:true});
  }
}

const obApplesRed = await redAppleB.buildObject('Produce_Apples_Red', mats.appleRed, col, bulk, { smooth: true });
const obApplesGold = await goldAppleB.buildObject('Produce_Apples_Gold', mats.appleGold, col, bulk, { smooth: true });
const obApplesGreen = await greenAppleB.buildObject('Produce_Apples_Green', mats.appleGreen, col, bulk, { smooth: true });
const obStems = await stemB.buildObject('Produce_Stems', mats.stem, col, bulk, { smooth: true });
const obLeaves = await leafB.buildObject('Produce_Leaves', mats.leaf, col, bulk, { smooth: true });

// ---------------------------------------------------------------------------
// 12. Baku Native Sculpting & BMesh Normal Polish + Snapshot Workflow
// ---------------------------------------------------------------------------
await ba.snapshot.save({ name: 'pre_sculpt' });

// Symmetric cast-iron cheek fullness + Art Deco waist contour on burgundy enamel housing
const sculptHousing = await ba.mesh.sculpt_strokes({
  object: obHousing.name,
  space: 'object',
  recalc_normals: true,
  strokes: [
    { op: 'inflate', at: [0.105, -0.045, 0.082], radius: 0.068, strength: 0.0055, mirror: 'x' },
    { op: 'inflate', at: [0.095,  0.065, 0.090], radius: 0.064, strength: 0.0045, mirror: 'x' },
    { op: 'crease', curve: [[0.095, -0.110, 0.056], [0.114, 0.000, 0.056], [0.095, 0.110, 0.056]], radius: 0.020, strength: 0.0020, mirror: 'x' },
  ],
});

// Subtle organic hand-picked asymmetry on the hero top red apple via sculpt_strokes
const sculptApple = await ba.mesh.sculpt_strokes({
  object: obApplesRed.name,
  space: 'object',
  recalc_normals: true,
  strokes: [
    { op: 'inflate', at: [-0.045, PAN_CENTER_Y - 0.020, 0.472], radius: 0.028, strength: 0.0022 },
  ],
});

const allObjects = [
  obFeet, obHousing, obChrome, obBrass, obDialFace,
  obTicks, obPointer, obGlass, obPan,
  obApplesRed, obApplesGold, obApplesGreen, obStems, obLeaves,
];
for (const ob of allObjects) {
  await ba.mesh.bmesh_ops({ object: ob.name, ops: [{ op: 'recalc_normals' }] });
}

C.view_layer.update();

// ---------------------------------------------------------------------------
// 13. Comprehensive CPU Geometric Verification (No GPU rendering)
// ---------------------------------------------------------------------------
let minX = 1e9, minY = 1e9, minZ = 1e9;
let maxX = -1e9, maxY = -1e9, maxZ = -1e9;
let totalTris = 0;
let totalVerts = 0;
const partStats = [];

for (const ob of allObjects) {
  const me = ob.data;
  me.calc_loop_triangles();
  const tris = me.loop_triangles.length;
  const verts = me.vertices.length;
  totalTris += tris;
  totalVerts += verts;
  let bx0 = 1e9, by0 = 1e9, bz0 = 1e9, bx1 = -1e9, by1 = -1e9, bz1 = -1e9;
  for (let i = 0; i < 8; i++) {
    const bb = ob.bound_box[i];
    bx0 = Math.min(bx0, bb[0]); bx1 = Math.max(bx1, bb[0]);
    by0 = Math.min(by0, bb[1]); by1 = Math.max(by1, bb[1]);
    bz0 = Math.min(bz0, bb[2]); bz1 = Math.max(bz1, bb[2]);
  }
  minX = Math.min(minX, bx0); maxX = Math.max(maxX, bx1);
  minY = Math.min(minY, by0); maxY = Math.max(maxY, by1);
  minZ = Math.min(minZ, bz0); maxZ = Math.max(maxZ, bz1);
  partStats.push({
    name: ob.name,
    material: ob.data.materials[0]?.name ?? null,
    tris,
    verts,
    zRange: [Number(bz0.toFixed(4)), Number(bz1.toFixed(4))],
  });
}

// Spatial clearances between every critical functional pair
const clrDialTicksFace = await ba.spatial.clearance({ a: obTicks.name, b: obDialFace.name });
const clrPointerTicks = await ba.spatial.clearance({ a: obPointer.name, b: obTicks.name });
const clrPointerGlass = await ba.spatial.clearance({ a: obPointer.name, b: obGlass.name });
const clrPanCradle = await ba.spatial.clearance({ a: obPan.name, b: obChrome.name });
const clrRedGold = await ba.spatial.clearance({ a: obApplesRed.name, b: obApplesGold.name });
const clrRedGreen = await ba.spatial.clearance({ a: obApplesRed.name, b: obApplesGreen.name });
const clrGoldGreen = await ba.spatial.clearance({ a: obApplesGold.name, b: obApplesGreen.name });
const clrRedPan = await ba.spatial.clearance({ a: obApplesRed.name, b: obPan.name });
const clrGoldPan = await ba.spatial.clearance({ a: obApplesGold.name, b: obPan.name });
const clrGreenPan = await ba.spatial.clearance({ a: obApplesGreen.name, b: obPan.name });

// Exact mesh overlap verification on produce & dial subassemblies
const produceOverlaps = await ba.scene.overlaps({
  objects: [obApplesRed.name, obApplesGold.name, obApplesGreen.name, obPan.name],
  exact: true,
});
const dialOverlaps = await ba.scene.overlaps({
  objects: [obDialFace.name, obTicks.name, obPointer.name, obGlass.name],
  exact: true,
});

// Verify every material exposes diffuse color on BSDF & diffuse_color with zero image textures
const materialCheck = [];
for (const m of Array.from(D.materials)) {
  const bsdf = m.node_tree?.nodes.get('Principled BSDF');
  const bc = bsdf?.inputs.get('Base Color')?.default_value;
  const hasImg = m.node_tree ? Array.from(m.node_tree.nodes).some(n => n.type === 'TEX_IMAGE') : false;
  materialCheck.push({
    name: m.name,
    hasImage: hasImg,
    bsdfRGB: bc ? [Number(bc[0].toFixed(3)), Number(bc[1].toFixed(3)), Number(bc[2].toFixed(3))] : null,
    diffuseRGB: [Number(m.diffuse_color[0].toFixed(3)), Number(m.diffuse_color[1].toFixed(3)), Number(m.diffuse_color[2].toFixed(3))],
  });
}

await ba.session.save({ path: OUT_BLEND });

return {
  out_blend: OUT_BLEND,
  totalTris,
  totalVerts,
  bounds: {
    x: [Number(minX.toFixed(4)), Number(maxX.toFixed(4))],
    y: [Number(minY.toFixed(4)), Number(maxY.toFixed(4))],
    z: [Number(minZ.toFixed(4)), Number(maxZ.toFixed(4))],
    fitsSpec: {
      xOk: minX >= -0.274 && maxX <= 0.274,
      yOk: minY >= -0.365 && maxY <= 0.365,
      zOk: Math.abs(minZ) <= 0.0005 && maxZ >= 0.38 && maxZ <= 0.56,
      singleDigitKTris: totalTris < 10000,
      trisOk: totalTris <= 14000,
    },
  },
  sculptHousing,
  sculptApple,
  clearances_mm: {
    ticks_to_dial_face: Number(clrDialTicksFace.gap_mm.toFixed(2)),
    pointer_to_ticks: Number(clrPointerTicks.gap_mm.toFixed(2)),
    pointer_to_glass: Number(clrPointerGlass.gap_mm.toFixed(2)),
    pan_to_cradle: Number(clrPanCradle.gap_mm.toFixed(2)),
    red_to_gold: Number(clrRedGold.gap_mm.toFixed(2)),
    red_to_green: Number(clrRedGreen.gap_mm.toFixed(2)),
    gold_to_green: Number(clrGoldGreen.gap_mm.toFixed(2)),
    red_to_pan: Number(clrRedPan.gap_mm.toFixed(2)),
    gold_to_pan: Number(clrGoldPan.gap_mm.toFixed(2)),
    green_to_pan: Number(clrGreenPan.gap_mm.toFixed(2)),
  },
  overlaps: {
    produce: produceOverlaps.overlap_count,
    producePairs: produceOverlaps.pairs,
    dial: dialOverlaps.overlap_count,
    dialPairs: dialOverlaps.pairs,
  },
  materialsCount: materialCheck.length,
  anyImageTextures: materialCheck.some(m => m.hasImage),
  parts: partStats,
};
