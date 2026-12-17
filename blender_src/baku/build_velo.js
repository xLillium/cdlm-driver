// Touring bicycle fittings for the municipal pool forecourt.
// Measure clearance in the reference scene, sculpt the pannier there,
// then return the parts to the local bike() frame used by lac.py.
import bpy from 'bpy';
import { MeshBuilder, makeMaterial } from './mesh_kit.js';

const D = bpy.data;
const C = bpy.context;

const VELO_DIR = '.';
const PISCINE_COPY = `${VELO_DIR}/landmark_piscine_copy.blend`;

// Exact transform measured from Fleurs • arceaux et bicyclette in landmark_piscine.blend
const BIKE_ORIGIN = [3.68751, 25.62679, 0.78176];
const BIKE_YAW = (30.85 + 90.0) * Math.PI / 180; // 2.1092304 rad
const CB = Math.cos(BIKE_YAW);
const SB = Math.sin(BIKE_YAW);

// Exact hub Z offsets measured from actual sloped pool forecourt vertices
const REAR_X = -0.542;
const FRONT_X = 0.516;
const REAR_HUB_Z = 0.3796;
const FRONT_HUB_Z = 0.3044;

// Existing frame reference points in bike() local coords (lac.py:434-446)
const CRANK = [-0.116, 0.0, 0.283];
const SEAT = [-0.249, 0.0, 0.812];
const BAR_HEAD = [0.340, 0.0, 0.732];
const BAR_TOP = [0.282, 0.0, 0.919];

// Closed manifold U-channel fender loft around wheel center
function addCurvedFender(builder, cx, cz, rInner, angleStartDeg, angleEndDeg, halfW, archDrop, thick, segs = 22, flareTail = true) {
  const cross = [
    [0.0,            -halfW],
    [archDrop * 0.7, -halfW * 0.72],
    [archDrop,        0.0],
    [archDrop * 0.7,  halfW * 0.72],
    [0.0,             halfW],
    [thick,           halfW * 0.96],
    [archDrop + thick, 0.0],
    [thick,          -halfW * 0.96],
  ];
  const rings = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const deg = angleStartDeg + (angleEndDeg - angleStartDeg) * t;
    const rad = deg * Math.PI / 180;
    const ca = Math.cos(rad), sa = Math.sin(rad);
    const flare = flareTail && t > 0.86 ? 1.0 + 0.16 * ((t - 0.86) / 0.14) : 1.0;
    rings.push(cross.map(([dr, y]) => {
      const rr = rInner + dr;
      return [cx + ca * rr, y * flare, cz + sa * rr];
    }));
  }
  builder.addLoft(rings, { capStart: true, capEnd: true });
}

// Closed manifold open-annulus ring in XZ centered at (cx, cy, cz)
function addAnnulusXZ(builder, cx, cy, cz, rIn, rOut, halfThickY, segs = 28) {
  const prof = [
    [rIn,  -halfThickY],
    [rOut, -halfThickY],
    [rOut,  halfThickY],
    [rIn,   halfThickY],
  ];
  const rings = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    rings.push(prof.map(([r, dy]) => [cx + ca * r, cy + dy, cz + sa * r]));
  }
  builder.addLoft(rings, { closedLoop: true });
}

function toWorldPositions(localPos) {
  const out = new Float32Array(localPos.length);
  for (let i = 0; i < localPos.length; i += 3) {
    const lx = localPos[i], ly = localPos[i + 1], lz = localPos[i + 2];
    out[i]     = BIKE_ORIGIN[0] + lx * CB - ly * SB;
    out[i + 1] = BIKE_ORIGIN[1] + lx * SB + ly * CB;
    out[i + 2] = BIKE_ORIGIN[2] + lz;
  }
  return out;
}

function buildAccessorySpecs() {
  const specs = [];

  // -------------------------------------------------------------------------
  // 1. Velo_Fenders_Alu: Curved brushed aluminium mudguards + slender V-stays
  // -------------------------------------------------------------------------
  const fendersB = new MeshBuilder();
  // Rear mudguard ends at 178 deg so classic French cream tail-tip ("bout blanc") wraps 177..196 deg
  addCurvedFender(fendersB, REAR_X, REAR_HUB_Z, 0.354, 22, 179, 0.030, 0.011, 0.0032, 20, false);
  // Front mudguard
  addCurvedFender(fendersB, FRONT_X, FRONT_HUB_Z, 0.354, 64, 206, 0.029, 0.010, 0.0032, 20, true);

  for (const deg of [148, 184]) {
    const r = deg * Math.PI / 180;
    const fx = REAR_X + Math.cos(r) * 0.358;
    const fz = REAR_HUB_Z + Math.sin(r) * 0.358;
    for (const s of [-1, 1]) {
      fendersB.addTube([
        [REAR_X + 0.008, s * 0.056, REAR_HUB_Z],
        [(REAR_X + fx) * 0.5, s * 0.048, (REAR_HUB_Z + fz) * 0.5],
        [fx, s * 0.026, fz],
      ], 0.0026, { segments: 6 });
    }
  }
  for (const deg of [160, 196]) {
    const r = deg * Math.PI / 180;
    const fx = FRONT_X + Math.cos(r) * 0.358;
    const fz = FRONT_HUB_Z + Math.sin(r) * 0.358;
    for (const s of [-1, 1]) {
      fendersB.addTube([
        [FRONT_X - 0.005, s * 0.052, FRONT_HUB_Z],
        [(FRONT_X + fx) * 0.5, s * 0.044, (FRONT_HUB_Z + fz) * 0.5],
        [fx, s * 0.025, fz],
      ], 0.0026, { segments: 6 });
    }
  }
  specs.push({
    name: 'Velo_Fenders_Alu', matKey: 'alu', hex: 0xCFD4DA,
    opts: { roughness: 0.24, metallic: 0.88 }, smooth: true, builder: fendersB,
  });

  // -------------------------------------------------------------------------
  // 2. Velo_Coach_Cream: Classic French rear fender "bout blanc" (177..196 deg)
  // -------------------------------------------------------------------------
  const creamB = new MeshBuilder();
  addCurvedFender(creamB, REAR_X, REAR_HUB_Z, 0.3545, 177, 196, 0.0308, 0.0112, 0.0034, 6, true);
  specs.push({
    name: 'Velo_Coach_Cream', matKey: 'coachCream', hex: 0xECE3CE,
    opts: { roughness: 0.28, metallic: 0.0, coat: 0.55, coatRoughness: 0.12 }, smooth: true, builder: creamB,
  });

  // -------------------------------------------------------------------------
  // 3. Velo_Drivetrain_Steel: True OPEN-SPOKED 5-arm chrome chainring + rear sprocket
  //    (Real daylight through spider arms — eliminates flat silver disc look!)
  // -------------------------------------------------------------------------
  const driveB = new MeshBuilder();
  const chainY = -0.045;
  // Open hollow outer chainring hoop (real void inside r = 0.024..0.068!)
  addAnnulusXZ(driveB, CRANK[0], chainY, CRANK[2], 0.068, 0.088, 0.0024, 28);
  // Subtle stepped inner tooth-carrier flange
  addAnnulusXZ(driveB, CRANK[0], chainY, CRANK[2], 0.062, 0.070, 0.0018, 24);
  // Central crank hub boss
  driveB.addLathe([CRANK[0], chainY, CRANK[2]], [
    [0.012, -0.006], [0.024, -0.005], [0.025, 0.005], [0.012, 0.006],
  ], { segments: 14, axis: 'y' });
  // 5 sculpted tapered crank spider arms spanning hub -> outer ring
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.18;
    const ca = Math.cos(a), sa = Math.sin(a);
    driveB.addTube([
      [CRANK[0] + ca * 0.020, chainY, CRANK[2] + sa * 0.020],
      [CRANK[0] + ca * 0.046, chainY, CRANK[2] + sa * 0.046],
      [CRANK[0] + ca * 0.072, chainY, CRANK[2] + sa * 0.072],
    ], [[0.0072, 0.0030], [0.0056, 0.0026], [0.0046, 0.0024]], { segments: 6 });
  }
  // Machined 3-speed rear freewheel sprocket cluster
  driveB.addLathe([REAR_X, chainY, REAR_HUB_Z], [
    [0.014, -0.008], [0.025, -0.007], [0.025, -0.003],
    [0.031, -0.002], [0.031,  0.003], [0.038,  0.004], [0.038, 0.008], [0.014, 0.009],
  ], { segments: 18, axis: 'y' });
  specs.push({
    name: 'Velo_Drivetrain_Steel', matKey: 'steel', hex: 0xC6CCD4,
    opts: { roughness: 0.24, metallic: 0.92 }, smooth: true, builder: driveB,
  });

  // -------------------------------------------------------------------------
  // 4. Velo_Chain_Dark: High-contrast dark oiled-steel chain wrapping both rings
  // -------------------------------------------------------------------------
  const chainB = new MeshBuilder();
  // Dark chain outer wrap on front chainring (front half-arc from -78 to +88 deg)
  const frontArc = [];
  for (let i = 0; i <= 14; i++) {
    const a = (-82 + (170 * i) / 14) * Math.PI / 180;
    frontArc.push([CRANK[0] + Math.cos(a) * 0.089, chainY, CRANK[2] + Math.sin(a) * 0.089]);
  }
  chainB.addTube(frontArc, 0.0048, { segments: 6 });
  // Dark chain wrap on rear sprocket (rear half-arc from 96 to 268 deg)
  const rearArc = [];
  for (let i = 0; i <= 10; i++) {
    const a = (96 + (172 * i) / 10) * Math.PI / 180;
    rearArc.push([REAR_X + Math.cos(a) * 0.036, chainY, REAR_HUB_Z + Math.sin(a) * 0.036]);
  }
  chainB.addTube(rearArc, 0.0046, { segments: 6 });
  // Upper & lower tangent chain runs connecting front & rear sprockets
  const dxC = REAR_X - CRANK[0], dzC = REAR_HUB_Z - CRANK[2];
  const distC = Math.hypot(dxC, dzC);
  const nxC = -dzC / distC, nzC = dxC / distC;
  for (const s of [-1, 1]) {
    chainB.addTube([
      [CRANK[0] + nxC * s * 0.088, chainY, CRANK[2] + nzC * s * 0.088],
      [REAR_X   + nxC * s * 0.036, chainY, REAR_HUB_Z + nzC * s * 0.036],
    ], 0.0046, { segments: 6 });
  }
  // Dark steel crank chainring bolt ring accent for visual contrast at hub
  addAnnulusXZ(chainB, CRANK[0], chainY - 0.0045, CRANK[2], 0.022, 0.028, 0.0014, 16);
  specs.push({
    name: 'Velo_Chain_Dark', matKey: 'chainDark', hex: 0x26292C,
    opts: { roughness: 0.42, metallic: 0.78 }, smooth: true, builder: chainB,
  });

  // -------------------------------------------------------------------------
  // 5. Velo_Chainguard_Teal: Smooth rounded French painted half-chainguard
  // -------------------------------------------------------------------------
  const guardB = new MeshBuilder();
  const guardY = -0.056;
  // Smooth curved front arc around upper front chainring + tapered tail to rear stay
  const guardPoly = [];
  for (let i = 0; i <= 8; i++) {
    const a = (-12 + (122 * i) / 8) * Math.PI / 180;
    guardPoly.push([CRANK[0] + Math.cos(a) * 0.101, CRANK[2] + Math.sin(a) * 0.101]);
  }
  guardPoly.push([REAR_X + 0.068, REAR_HUB_Z + 0.055]);
  guardPoly.push([REAR_X + 0.062, REAR_HUB_Z + 0.022]);
  for (let i = 6; i >= 0; i--) {
    const a = (-12 + (112 * i) / 6) * Math.PI / 180;
    guardPoly.push([CRANK[0] + Math.cos(a) * 0.064, CRANK[2] + Math.sin(a) * 0.064]);
  }
  guardB.addPrismXZ(guardPoly, guardY - 0.005, guardY + 0.011);
  specs.push({
    name: 'Velo_Chainguard_Teal', matKey: 'teal', hex: 0x1A4A48,
    opts: { roughness: 0.24, metallic: 0.06, coat: 0.65, coatRoughness: 0.10 }, smooth: false, builder: guardB,
  });

  // -------------------------------------------------------------------------
  // 6. Velo_Rear_Rack: Chrome parcel rack + seatpost quill + under-saddle rails + caliper arches
  // -------------------------------------------------------------------------
  const rackB = new MeshBuilder();
  const rackZ = REAR_HUB_Z + 0.378;
  const rackX0 = -0.845;
  const rackX1 = -0.355;
  const rackHW = 0.064;

  // Rear parcel rack platform & struts (Y <= +0.0695 -> >23 mm clear of +Y bike rack!)
  rackB.addTube([
    [rackX1, rackHW, rackZ],
    [rackX0 + 0.03, rackHW, rackZ],
    [rackX0, rackHW * 0.72, rackZ],
    [rackX0, -rackHW * 0.72, rackZ],
    [rackX0 + 0.03, -rackHW, rackZ],
    [rackX1, -rackHW, rackZ],
  ], 0.0055, { segments: 8 });
  for (const rx of [-0.79, -0.66, -0.53, -0.40]) {
    rackB.addTube([[rx, -rackHW, rackZ], [rx, rackHW, rackZ]], 0.0040, { segments: 6 });
  }
  rackB.addTube([[rackX0 + 0.01, 0.0, rackZ], [rackX1, 0.0, rackZ]], 0.0042, { segments: 6 });
  rackB.addTube([
    [-0.44, -0.044, rackZ + 0.004],
    [-0.76, -0.044, rackZ + 0.014],
    [-0.78,  0.000, rackZ + 0.017],
    [-0.76,  0.044, rackZ + 0.014],
    [-0.44,  0.044, rackZ + 0.004],
  ], 0.0032, { segments: 6 });
  for (const s of [-1, 1]) {
    rackB.addTube([
      [REAR_X - 0.010, s * 0.062, REAR_HUB_Z + 0.008],
      [-0.70, s * rackHW, rackZ - 0.14],
      [-0.78, s * rackHW, rackZ - 0.004],
    ], 0.0052, { segments: 7 });
    rackB.addTube([
      [REAR_X - 0.010, s * 0.062, REAR_HUB_Z + 0.008],
      [-0.48, s * rackHW, rackZ - 0.004],
    ], 0.0045, { segments: 6 });
    rackB.addTube([
      [rackX1, s * rackHW, rackZ],
      [-0.285, s * 0.022, rackZ - 0.012],
    ], 0.0045, { segments: 6 });
  }

  // COMPLETE SADDLE SUPPORT ASSEMBLY (replaces removed lac.py self.pied block!)
  // Chrome seat-cluster binder collar around SEAT = (-0.249, 0, 0.812)
  rackB.addLathe([SEAT[0], 0.0, SEAT[2] - 0.012], [
    [0.022, 0.000], [0.023, 0.010], [0.023, 0.022], [0.017, 0.025],
  ], { segments: 14, axis: 'z' });
  // Chrome seatpost quill rising along seat-tube angle into saddle clamp
  rackB.addTube([
    [SEAT[0] + 0.004, 0.0, SEAT[2] - 0.010],
    [-0.258, 0.0, 0.848],
    [-0.264, 0.0, 0.866],
  ], [0.0135, 0.0130, 0.0120], { segments: 10 });
  // Saddle rail clamp cradle block at top of seatpost
  rackB.addBox([-0.260, 0.0, 0.846], [0.038, 0.044, 0.024]);
  // Twin curved chrome under-saddle rails connecting nose lug -> seatpost clamp -> bottom of twin rear springs!
  for (const s of [-1, 1]) {
    rackB.addTube([
      [-0.148, s * 0.012, 0.858], // Front nose tension lug
      [-0.195, s * 0.021, 0.844],
      [-0.260, s * 0.022, 0.844], // Through seatpost clamp
      [-0.312, s * 0.040, 0.814],
      [-0.332, s * 0.048, 0.804], // Anchors cleanly into bottom of coiled rear spring!
    ], 0.0044, { segments: 7 });
  }

  // Compact chrome front & rear caliper brake arches (for brake cables to terminate cleanly!)
  // Front caliper arch hugging fork crown above front fender
  const fcX = 0.396, fcZ = FRONT_HUB_Z + 0.376;
  rackB.addTube([
    [fcX + 0.008, -0.036, fcZ - 0.046],
    [fcX + 0.002, -0.028, fcZ - 0.004],
    [fcX,          0.000, fcZ + 0.006],
    [fcX + 0.002,  0.028, fcZ - 0.004],
    [fcX + 0.008,  0.036, fcZ - 0.046],
  ], 0.0048, { segments: 6 });
  // Rear caliper arch clamped to seat stays just in front of rear rack
  const rcX = -0.320, rcZ = REAR_HUB_Z + 0.370;
  rackB.addTube([
    [rcX - 0.006, -0.036, rcZ - 0.048],
    [rcX - 0.002, -0.028, rcZ - 0.004],
    [rcX,          0.000, rcZ + 0.008],
    [rcX - 0.002,  0.028, rcZ - 0.004],
    [rcX - 0.006,  0.036, rcZ - 0.048],
  ], 0.0048, { segments: 6 });

  specs.push({
    name: 'Velo_Rear_Rack', matKey: 'rackChrome', hex: 0xC6CBD0,
    opts: { roughness: 0.24, metallic: 0.88 }, smooth: true, builder: rackB,
  });

  // -------------------------------------------------------------------------
  // 7. Velo_Leather_Pannier: Sculpted cognac-leather satchel on OPEN right (-Y) side
  // -------------------------------------------------------------------------
  const bagB = new MeshBuilder();
  const bagCX = -0.620;
  const bagYIn = -0.076;
  const bagYOut = -0.172;
  const bagYMid = (bagYIn + bagYOut) * 0.5;
  const bagZ0 = 0.500;
  const bagZ1 = 0.742;

  const bagStations = [
    [bagZ0,          0.142, 0.040],
    [bagZ0 + 0.018,  0.158, 0.048],
    [bagZ0 + 0.065,  0.165, 0.052],
    [bagZ0 + 0.135,  0.163, 0.050],
    [bagZ0 + 0.195,  0.158, 0.046],
    [bagZ1 - 0.012,  0.152, 0.043],
    [bagZ1,          0.140, 0.036],
  ];
  const bagSegs = 24;
  bagB.addLoft(bagStations.map(([z, rx, ry]) => {
    const ring = [];
    for (let i = 0; i < bagSegs; i++) {
      const a = (i / bagSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.55) * rx;
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.65) * ry;
      ring.push([bagCX + sx, bagYMid + sy, z]);
    }
    return ring;
  }), { capStart: true, capEnd: true });

  const flapSpine = [
    [bagYIn + 0.008,  bagZ1 - 0.002],
    [bagYMid,         bagZ1 + 0.012],
    [bagYOut - 0.006, bagZ1 + 0.004],
    [bagYOut - 0.012, bagZ1 - 0.048],
    [bagYOut - 0.010, bagZ1 - 0.102],
  ];
  bagB.addLoft(flapSpine.map(([y, z], k) => {
    const hw = k === flapSpine.length - 1 ? 0.148 : 0.162;
    const th = 0.0055;
    return [
      [bagCX - hw, y - th, z],
      [bagCX + hw, y - th, z],
      [bagCX + hw, y + th, z - 0.002],
      [bagCX - hw, y + th, z - 0.002],
    ];
  }), { capStart: true, capEnd: true });

  const strapRad = [[0.0105, 0.0032], [0.0105, 0.0032], [0.0105, 0.0032], [0.0105, 0.0032]];
  const loopRad = [[0.0085, 0.0032], [0.0085, 0.0032], [0.0085, 0.0032], [0.0085, 0.0032]];
  for (const sx of [bagCX - 0.088, bagCX + 0.088]) {
    bagB.addTube([
      [sx, bagYMid,         bagZ1 + 0.015],
      [sx, bagYOut - 0.012, bagZ1 + 0.004],
      [sx, bagYOut - 0.018, bagZ1 - 0.075],
      [sx, bagYOut - 0.016, bagZ1 - 0.165],
    ], strapRad, { segments: 6 });
    bagB.addTube([
      [sx, bagYIn + 0.002,  bagZ1 - 0.018],
      [sx, -rackHW - 0.008, rackZ + 0.006],
      [sx, -rackHW + 0.007, rackZ + 0.006],
      [sx, -rackHW + 0.007, rackZ - 0.012],
    ], loopRad, { segments: 6 });
  }
  specs.push({
    name: 'Velo_Leather_Pannier', matKey: 'leather', hex: 0x7D421C,
    opts: { roughness: 0.56, metallic: 0.0, coat: 0.12, coatRoughness: 0.35 }, smooth: true, builder: bagB,
  });

  // -------------------------------------------------------------------------
  // 8. Velo_Saddle_And_Grips: Complete Brooks-style leather saddle (no old pied!) + grips
  // -------------------------------------------------------------------------
  const saddleB = new MeshBuilder();
  // Full contoured touring saddle (X: -0.386..-0.114, Y: +-0.086 < 0.093 rack, Z: 0.844..0.892)
  const sadStations = [
    [-0.114, 0.017, 0.016, 0.876], // Rounded leather nose
    [-0.148, 0.025, 0.026, 0.874],
    [-0.198, 0.036, 0.030, 0.866], // Narrow pedalling waist
    [-0.258, 0.064, 0.034, 0.862], // Subtle dipped seat pan
    [-0.318, 0.086, 0.036, 0.868], // Ergonomic flared wings (<= +0.086 m clear of rack!)
    [-0.366, 0.081, 0.032, 0.876], // Raised rear cantle
    [-0.386, 0.048, 0.019, 0.879],
  ];
  const sadSegs = 18;
  saddleB.addLoft(sadStations.map(([x, ry, rz, zc]) => {
    const ring = [];
    for (let i = 0; i < sadSegs; i++) {
      const a = (i / sadSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const dz = sa > 0 ? Math.pow(sa, 0.72) * rz * 0.52 : sa * rz * 0.88;
      ring.push([x, ca * ry, zc + dz]);
    }
    return ring;
  }), { capStart: true, capEnd: true });

  // Twin stitched leather handlebar grips
  for (const s of [-1, 1]) {
    saddleB.addLathe([BAR_TOP[0], s * 0.178, BAR_TOP[2]], [
      [0.017, 0.000], [0.021, s * 0.008], [0.022, s * 0.045],
      [0.021, s * 0.088], [0.023, s * 0.112], [0.016, s * 0.120],
    ], { segments: 14, axis: 'y' });
  }
  specs.push({
    name: 'Velo_Saddle_And_Grips', matKey: 'leatherDark', hex: 0x4A2916,
    opts: { roughness: 0.44, metallic: 0.0, coat: 0.22, coatRoughness: 0.28 }, smooth: true, builder: saddleB,
  });

  // -------------------------------------------------------------------------
  // 9. Velo_Brass_Hardware: Buckles, saddle rivets & coiled springs, bell, brake levers,
  //    gold head-tube maker badge & slim gold chainguard coach pinstripe
  // -------------------------------------------------------------------------
  const brassB = new MeshBuilder();
  // Pannier roller buckles
  for (const sx of [bagCX - 0.088, bagCX + 0.088]) {
    const bz = bagZ1 - 0.112;
    const by = bagYOut - 0.021;
    brassB.addBox([sx, by, bz + 0.012], [0.026, 0.005, 0.0045]);
    brassB.addBox([sx, by, bz - 0.012], [0.026, 0.005, 0.0045]);
    brassB.addBox([sx - 0.011, by, bz], [0.0045, 0.005, 0.024]);
    brassB.addBox([sx + 0.011, by, bz], [0.0045, 0.005, 0.024]);
    brassB.addBox([sx, by - 0.002, bz + 0.002], [0.0035, 0.004, 0.018]);
  }
  // 5 Brooks copper/brass rivets across rear cantle (seated cleanly on z=0.892)
  for (const ry of [-0.056, -0.028, 0.0, 0.028, 0.056]) {
    const rx = -0.364 + Math.abs(ry) * 0.22;
    brassB.addLathe([rx, ry, 0.889], [[0.0045, 0.0], [0.0042, 0.0022], [0.0018, 0.0032]], { segments: 8, axis: 'z' });
  }
  // Twin coiled rear saddle springs connecting chrome rails (z=0.802) -> saddle cantle (z=0.858)!
  for (const s of [-1, 1]) {
    brassB.addLathe([-0.332, s * 0.048, 0.800], [
      [0.013, 0.000], [0.017, 0.009], [0.013, 0.018], [0.018, 0.027],
      [0.013, 0.036], [0.017, 0.045], [0.013, 0.054], [0.011, 0.058],
    ], { segments: 10, axis: 'z' });
  }
  // Domed brass bicycle bell on right inner handlebar
  brassB.addLathe([BAR_TOP[0] + 0.004, -0.125, BAR_TOP[2] + 0.016], [
    [0.014, 0.000], [0.026, 0.005], [0.027, 0.015], [0.021, 0.026], [0.010, 0.032],
  ], { segments: 14, axis: 'z' });
  // Twin brake levers beneath grips
  for (const s of [-1, 1]) {
    brassB.addTube([
      [BAR_TOP[0] + 0.014, s * 0.170, BAR_TOP[2] - 0.010],
      [BAR_TOP[0] + 0.048, s * 0.205, BAR_TOP[2] - 0.024],
      [BAR_TOP[0] + 0.056, s * 0.258, BAR_TOP[2] - 0.026],
    ], [0.0055, 0.0045, 0.0050], { segments: 6 });
  }
  // Classic French gold head-tube maker badge escutcheon on front of head tube (between bar & fork crown)
  brassB.addBox([0.343, 0.0, 0.785], [0.010, 0.022, 0.048], { rotY: -0.29 });
  // Slim tasteful gold coachwork pinstripe tracing outer face of teal chainguard
  brassB.addTube([
    [CRANK[0] + 0.082, guardY - 0.006, CRANK[2] + 0.026],
    [CRANK[0] + 0.048, guardY - 0.006, CRANK[2] + 0.072],
    [CRANK[0] - 0.016, guardY - 0.006, CRANK[2] + 0.083],
    [REAR_X + 0.074,   guardY - 0.006, REAR_HUB_Z + 0.040],
  ], 0.0022, { segments: 5 });

  specs.push({
    name: 'Velo_Brass_Hardware', matKey: 'brass', hex: 0xC99B46,
    opts: { roughness: 0.26, metallic: 0.90 }, smooth: true, builder: brassB,
  });

  // -------------------------------------------------------------------------
  // 10. Velo_Cables_Black: Graceful catenary brake cables + rubber taillight gasket + brake pads
  // -------------------------------------------------------------------------
  const cableB = new MeshBuilder();
  // Front brake cable: right lever barrel -> sweeping curve in front of head tube -> front caliper arch
  cableB.addTube([
    [BAR_TOP[0] + 0.020, -0.172, BAR_TOP[2] - 0.010],
    [0.365, -0.105, 0.875],
    [0.402, -0.040, 0.810],
    [0.402, -0.008, 0.735],
    [fcX,    0.000, fcZ + 0.006],
  ], 0.0026, { segments: 6 });
  // Rear brake cable: left lever -> smooth arc above 0.84m rack -> top tube -> rear caliper arch
  cableB.addTube([
    [BAR_TOP[0] + 0.020,  0.172, BAR_TOP[2] - 0.010],
    [0.348,  0.072, 0.865],
    [0.320, -0.016, 0.752],
    [0.100, -0.018, 0.768],
    [-0.180, -0.018, 0.794],
    [-0.285, -0.016, 0.785],
    [rcX,    0.000, rcZ + 0.008],
  ], 0.0026, { segments: 6 });
  // Front & rear rubber caliper brake pads hugging rims
  for (const s of [-1, 1]) {
    cableB.addBox([fcX + 0.009, s * 0.032, fcZ - 0.048], [0.026, 0.009, 0.011]);
    cableB.addBox([rcX - 0.007, s * 0.032, rcZ - 0.050], [0.026, 0.009, 0.011]);
  }
  // Contoured black rubber fender mounting gasket seating rear taillight flush onto curved fender!
  const tlRad = 176 * Math.PI / 180;
  const tlBaseX = REAR_X + Math.cos(tlRad) * 0.366;
  const tlBaseZ = REAR_HUB_Z + Math.sin(tlRad) * 0.366;
  cableB.addBox([tlBaseX - 0.002, 0.0, tlBaseZ], [0.020, 0.030, 0.048], { rotY: -0.08 });
  specs.push({
    name: 'Velo_Cables_Black', matKey: 'cableBlack', hex: 0x1E2022,
    opts: { roughness: 0.54, metallic: 0.08 }, smooth: true, builder: cableB,
  });

  // -------------------------------------------------------------------------
  // 11. Velo_Lights_Chrome + Velo_Headlamp_Lens + Velo_Taillight_Ruby
  //     Substantial head-tube clamp + curved L-arm for bullet headlamp & solid rear taillight hood
  // -------------------------------------------------------------------------
  const lampBodyB = new MeshBuilder();
  const lampLensB = new MeshBuilder();
  const tailRubyB = new MeshBuilder();

  const hlX = 0.448;
  const hlZ = FRONT_HUB_Z + 0.415; // 0.719 m
  // Head-tube clamp collar around head tube at (0.340, 0, 0.728) -> visibly attaches headlamp!
  lampBodyB.addLathe([0.340, 0.0, 0.720], [
    [0.024, 0.000], [0.025, 0.012], [0.025, 0.026], [0.023, 0.030],
  ], { segments: 14, axis: 'z' });
  // Substantial curved chrome L-bracket from head-tube collar directly into headlamp underside boss!
  lampBodyB.addTube([
    [0.352, 0.0, 0.730],
    [0.390, 0.0, 0.692],
    [hlX - 0.008, 0.0, 0.684],
    [hlX - 0.006, 0.0, hlZ - 0.022],
  ], [0.0068, 0.0062, 0.0060, 0.0075], { segments: 8 });
  // Classic torpedo/bullet chrome headlamp housing (+X forward)
  lampBodyB.addLathe([hlX, 0.0, hlZ], [
    [0.006, -0.052], [0.022, -0.036], [0.033, -0.012],
    [0.036,  0.018], [0.037,  0.032], [0.031,  0.034],
  ], { segments: 18, axis: 'x' });
  // Warm domed headlamp glass lens
  lampLensB.addLathe([hlX + 0.028, 0.0, hlZ], [
    [0.031, 0.000], [0.028, 0.007], [0.016, 0.011],
  ], { segments: 16, axis: 'x' });

  // Chrome rear taillight torpedo shroud seated directly onto the black rubber fender gasket
  lampBodyB.addBox([tlBaseX - 0.012, 0.0, tlBaseZ], [0.020, 0.026, 0.042], { rotY: -0.08 });
  tailRubyB.addLathe([tlBaseX - 0.020, 0.0, tlBaseZ], [
    [0.012, 0.000], [0.011, -0.009], [0.006, -0.013],
  ], { segments: 12, axis: 'x' });

  specs.push({
    name: 'Velo_Lights_Chrome', matKey: 'lampChrome', hex: 0xD8DCE2,
    opts: { roughness: 0.14, metallic: 0.95 }, smooth: true, builder: lampBodyB,
  });
  specs.push({
    name: 'Velo_Headlamp_Lens', matKey: 'headLens', hex: 0xF7E7BA,
    opts: { roughness: 0.08, metallic: 0.0, coat: 0.85, coatRoughness: 0.05 }, smooth: true, builder: lampLensB,
  });
  specs.push({
    name: 'Velo_Taillight_Ruby', matKey: 'tailRuby', hex: 0xC8181D,
    opts: { roughness: 0.14, metallic: 0.0, coat: 0.80, coatRoughness: 0.06 }, smooth: true, builder: tailRubyB,
  });

  return specs;
}

// ===========================================================================
// PART A: Open scratch landmark_piscine_copy.blend, add fitted world-space
//         accessories, sculpt leather pannier, verify clearances & export bike.glb
// ===========================================================================
await ba.session.open({ path: PISCINE_COPY });

const accCol = D.collections.new('Velo_Accessoires');
C.scene.collection.children.link(accCol);

const specs = buildAccessorySpecs();
const worldObjects = [];

for (const s of specs) {
  const mat = makeMaterial('Mat_' + s.name, s.hex, s.opts);
  const mesh = D.meshes.new(s.name + '_Mesh');
  const ob = D.objects.new(s.name, mesh);
  accCol.objects.link(ob);
  ob.data.materials.append(mat);
  await bulk.mesh_upload({
    object: ob.name,
    positions: toWorldPositions(s.builder.pos),
    face_vertices: new Int32Array(s.builder.fv),
    face_sizes: new Int32Array(s.builder.fs),
    smooth: s.smooth,
  });
  worldObjects.push(ob);
}

await ba.snapshot.save({ name: 'velo_pre_sculpt' });

// Organic supple-leather fullness on the cognac pannier pouch in world space
const bagCenterW = [
  BIKE_ORIGIN[0] + (-0.620) * CB - (-0.172) * SB,
  BIKE_ORIGIN[1] + (-0.620) * SB + (-0.172) * CB,
  BIKE_ORIGIN[2] + 0.590,
];
const sculptPannier = await ba.mesh.sculpt_strokes({
  object: 'Velo_Leather_Pannier',
  space: 'world',
  recalc_normals: true,
  strokes: [
    { op: 'inflate', at: bagCenterW, radius: 0.085, strength: 0.0055 },
  ],
});

for (const ob of worldObjects) {
  await ba.mesh.bmesh_ops({ object: ob.name, ops: [{ op: 'recalc_normals' }] });
}
C.view_layer.update();

const existingMeshName = 'Fleurs • arceaux et bicyclette';
const clrPannier = await ba.spatial.clearance({ a: 'Velo_Leather_Pannier', b: existingMeshName });
const clrRearRack = await ba.spatial.clearance({ a: 'Velo_Rear_Rack', b: existingMeshName });
const clrFenders = await ba.spatial.clearance({ a: 'Velo_Fenders_Alu', b: existingMeshName });
const clrDrive = await ba.spatial.clearance({ a: 'Velo_Drivetrain_Steel', b: existingMeshName });
const clrLights = await ba.spatial.clearance({ a: 'Velo_Lights_Chrome', b: existingMeshName });

await ba.session.save({ path: `${VELO_DIR}/landmark_piscine_upgraded.blend` });

const worldNames = worldObjects.map(o => o.name);
const worldGlb = await ba.export.glb({
  path: `${VELO_DIR}/bike.glb`,
  objects: worldNames,
});

// Transform sculpted pannier back into local bike() frame
const sculptedBagWorld = (await bulk.mesh_read({ object: 'Velo_Leather_Pannier', evaluated: false })).positions;
const sculptedBagLocal = new Float32Array(sculptedBagWorld.length);
for (let i = 0; i < sculptedBagWorld.length; i += 3) {
  const dx = sculptedBagWorld[i] - BIKE_ORIGIN[0];
  const dy = sculptedBagWorld[i + 1] - BIKE_ORIGIN[1];
  const dz = sculptedBagWorld[i + 2] - BIKE_ORIGIN[2];
  sculptedBagLocal[i]     =  dx * CB + dy * SB;
  sculptedBagLocal[i + 1] = -dx * SB + dy * CB;
  sculptedBagLocal[i + 2] =  dz;
}

// ===========================================================================
// PART B: Build clean local-origin scene (bike() frame: +X forward, +Z up)
//         Read final normals and winding after the Blender mesh operations.
// ===========================================================================
await ba.session.reset({ width: 640, height: 480, fps: 24 });
C.scene.unit_settings.system = 'METRIC';
C.scene.unit_settings.scale_length = 1.0;

const localCol = D.collections.new('Velo_Accessoires_Local');
C.scene.collection.children.link(localCol);

const localObjects = [];
const jsonParts = [];
for (const s of specs) {
  const mat = makeMaterial('Mat_' + s.name, s.hex, s.opts);
  const mesh = D.meshes.new(s.name + '_Mesh');
  const ob = D.objects.new(s.name, mesh);
  localCol.objects.link(ob);
  ob.data.materials.append(mat);
  const posArr = s.name === 'Velo_Leather_Pannier' ? sculptedBagLocal : new Float32Array(s.builder.pos);
  await bulk.mesh_upload({
    object: ob.name,
    positions: posArr,
    face_vertices: new Int32Array(s.builder.fv),
    face_sizes: new Int32Array(s.builder.fs),
    smooth: s.smooth,
  });
  await ba.mesh.bmesh_ops({ object: ob.name, ops: [{ op: 'recalc_normals' }] });
  localObjects.push(ob);

  // Post-recalc_normals readback so JSON face winding matches Blender outward normals exactly
  const local = await bulk.mesh_read({ object: ob.name, evaluated: false });
  const roundedPos = Array.from(local.positions, v => Math.round(v * 100000) / 100000);
  const faces = [];
  let cursor = 0;
  for (let i = 0; i < local.face_sizes.length; i++) {
    const k = local.face_sizes[i];
    faces.push(Array.from(local.face_vertices.slice(cursor, cursor + k)));
    cursor += k;
  }
  jsonParts.push({
    name: s.name,
    material: 'Mat_' + s.name,
    lacMat: s.opts.metallic > 0.5 ? 'iron' : (s.opts.coat > 0.4 ? 'paint' : 'matte'),
    hex: '0x' + s.hex.toString(16).padStart(6, '0'),
    roughness: s.opts.roughness ?? 0.4,
    metallic: s.opts.metallic ?? 0.0,
    smooth: s.smooth,
    verts: roundedPos,
    faces,
  });
}
C.view_layer.update();

let lx0 = 1e9, ly0 = 1e9, lz0 = 1e9, lx1 = -1e9, ly1 = -1e9, lz1 = -1e9;
let maxYBelowRack = -1e9;
for (const p of jsonParts) {
  for (let i = 0; i < p.verts.length; i += 3) {
    const x = p.verts[i], y = p.verts[i + 1], z = p.verts[i + 2];
    lx0 = Math.min(lx0, x); lx1 = Math.max(lx1, x);
    ly0 = Math.min(ly0, y); ly1 = Math.max(ly1, y);
    lz0 = Math.min(lz0, z); lz1 = Math.max(lz1, z);
    if (z < 0.865) maxYBelowRack = Math.max(maxYBelowRack, y);
  }
}

await ba.session.save({ path: `${VELO_DIR}/bike_local.blend` });
const localGlb = await ba.export.glb({
  path: `${VELO_DIR}/bike_local.glb`,
  objects: localObjects.map(o => o.name),
});

if (localGlb.non_manifold_edges || localGlb.degenerate_tris || maxYBelowRack >= 0.09) {
  throw Error('Invalid pool bicycle geometry or rack clearance');
}
fs.write('bike_local.json', JSON.stringify({
  frame: 'lac.py bike() local (+X forward, +Y left toward Arceau rack at +0.093..+0.151, -Y open right side, +Z up)',
  piscineTransform: {
    origin: BIKE_ORIGIN,
    yawRad: BIKE_YAW,
    yawDeg: 120.85,
    rearHubZ: REAR_HUB_Z,
    frontHubZ: FRONT_HUB_Z,
  },
  localBounds: {
    x: [Number(lx0.toFixed(4)), Number(lx1.toFixed(4))],
    y: [Number(ly0.toFixed(4)), Number(ly1.toFixed(4))],
    z: [Number(lz0.toFixed(4)), Number(lz1.toFixed(4))],
  },
  parts: jsonParts,
}) + '\n');

return {
  worldGlb,
  localGlb,
  sculptPannier,
  localBounds: {
    x: [Number(lx0.toFixed(4)), Number(lx1.toFixed(4))],
    y: [Number(ly0.toFixed(4)), Number(ly1.toFixed(4))],
    z: [Number(lz0.toFixed(4)), Number(lz1.toFixed(4))],
    maxYBelowRack865mm: Number(maxYBelowRack.toFixed(4)),
    rackMinY: 0.0932,
  },
  clearances_vs_existing_mm: {
    pannier: Number(clrPannier.gap_mm.toFixed(2)),
    rear_rack: Number(clrRearRack.gap_mm.toFixed(2)),
    fenders: Number(clrFenders.gap_mm.toFixed(2)),
    drivetrain: Number(clrDrive.gap_mm.toFixed(2)),
    lights: Number(clrLights.gap_mm.toFixed(2)),
  },
};
