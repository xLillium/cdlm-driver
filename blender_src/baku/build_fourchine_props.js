/**
 * La Fourchine (Carrefour Market & Station-service 24/24) — Baku Hero Props
 *
 * Builds three high-visibility, zero-texture procedural prop assemblies natively
 * in Baku 0.7.4 Psychoscript using mesh_kit.js:
 *   1. dispenser  : Modern French Carrefour 24/24 multi-fuel dispenser (sculpted
 *                   beveled housing, overhanging red crown, overhead stainless
 *                   hose-retractor bridge, 8 ergonomic pistol-grip fuel nozzles
 *                   in B7/E10/E5/E85 colours, 8 gravity-draped catenary hoses,
 *                   and anti-peep CB 24/24 payment terminals aligned with
 *                   fourchine.py's existing LCD/sign_text planes).
 *   2. island_end : Smoothly bent tubular yellow safety crash hoop with bolted
 *                   flanges + authentic French station glove/paper/litter totem.
 *   3. trolley    : Open-wire French supermarket shopping trolley (tapered tubular
 *                   chassis, 4 swivel casters, true see-through wire basket,
 *                   child seat flap, Carrefour red push-handle & blue coin lock),
 *                   proportioned to nest cleanly in chains inside the 3 shelters.
 *
 * Outputs (all relative to script root, zero absolute paths):
 *   - fourchine_props.blend (side-by-side inspection layout)
 *   - dispenser.glb, island_end.glb, trolley.glb (manifold QA via ba.export.glb)
 *   - fourchine_props.json (post-recalc_normals local meshes for fourchine.py)
 */
import bpy from 'bpy';
import { MeshBuilder, makeMaterial } from './mesh_kit.js';

const D = bpy.data;
const C = bpy.context;

const { cos, sin, PI } = Math;

// Helper: rounded-rectangle (superellipse) loft in Z
function addRoundedBox(builder, cx, cy, z0, z1, wx, wy, { exp = 6.0, bevel = 0.02, segs = 24 } = {}) {
  const rx = wx * 0.5, ry = wy * 0.5;
  const b = Math.min(bevel, (z1 - z0) * 0.25, rx * 0.25, ry * 0.25);
  const stations = b > 0.001
    ? [[z0, rx - b, ry - b], [z0 + b, rx, ry], [z1 - b, rx, ry], [z1, rx - b, ry - b]]
    : [[z0, rx, ry], [z1, rx, ry]];
  const rings = stations.map(([z, a, d]) => {
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const t = (i / segs) * PI * 2;
      const ct = cos(t), st = sin(t);
      const sx = Math.sign(ct) * Math.pow(Math.abs(ct), 2 / exp) * a;
      const sy = Math.sign(st) * Math.pow(Math.abs(st), 2 / exp) * d;
      ring.push([cx + sx, cy + sy, z]);
    }
    return ring;
  });
  builder.addLoft(rings, { capStart: true, capEnd: true });
}

// Helper: smooth quadratic Bezier polyline sampler
function samplePolyline(pts, stepsPerSeg = 3) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t, t3 = t2 * t;
      // Catmull-Rom spline for smooth, kink-free hoses & bent tubes
      const v = [0, 1, 2].map(k =>
        0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
      );
      out.push(v);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ===========================================================================
// 1. FUEL DISPENSER ASSEMBLY (local Z = 0 is g_st; concrete island top = 0.18)
//    Car lanes face -X and +X (faces at X = +-0.39 m match fourchine.py LCDs)
// ===========================================================================
function buildDispenser() {
  const baseSlate = new MeshBuilder();
  const headWhite = new MeshBuilder();
  const crownRed = new MeshBuilder();
  const trimChrome = new MeshBuilder();
  const bezelDark = new MeshBuilder();
  const hosesBlack = new MeshBuilder();
  const nozYellow = new MeshBuilder();
  const nozGreen = new MeshBuilder();
  const nozBlue = new MeshBuilder();

  // Lower sculpted hydraulic cabinet (Z = 0.165 .. 1.07 m, seats cleanly into 0.18 island)
  addRoundedBox(baseSlate, 0, 0, 0.22, 1.07, 0.77, 1.11, { exp: 7.5, bevel: 0.022, segs: 16 });
  // Recessed stainless scuff plinth skirt at island deck
  addRoundedBox(trimChrome, 0, 0, 0.165, 0.23, 0.74, 1.08, { exp: 7.5, bevel: 0.008, segs: 16 });

  // Upper sculpted satin-white meter head (Z = 1.07 .. 2.02 m)
  addRoundedBox(headWhite, 0, 0, 1.07, 2.02, 0.75, 1.07, { exp: 7.0, bevel: 0.022, segs: 16 });
  // Overhanging curved Carrefour red crown canopy (Z = 2.01 .. 2.22 m)
  addRoundedBox(crownRed, 0, 0, 2.01, 2.22, 0.84, 1.16, { exp: 6.5, bevel: 0.026, segs: 16 });

  // Overhead stainless tubular hose-retractor bridge (arches gracefully over crown)
  trimChrome.addTube(samplePolyline([
    [0, -0.53, 2.16],
    [0, -0.53, 2.34],
    [0, -0.32, 2.38],
    [0,  0.32, 2.38],
    [0,  0.53, 2.34],
    [0,  0.53, 2.16],
  ], 2), 0.024, { segments: 6 });
  // Twin vertical stainless side crash rails guarding the nozzle wings
  for (const sy of [-0.565, 0.565]) {
    trimChrome.addTube([
      [0, sy, 0.24],
      [0, sy, 2.04],
    ], 0.018, { segments: 6 });
  }

  // Symmetric dual-lane detailing (side = -1 faces -X lane, side = +1 faces +X lane)
  for (const side of [-1, 1]) {
    const fx = side * 0.390; // Exact face plane matching fourchine.py uc + side * 0.39

    // Recessed gloss-black meter surround bezel (outer face at 0.424 -> flush behind 0.428 LCDs!)
    bezelDark.addBox([fx + side * 0.014, 0.0, 1.66], [0.040, 0.65, 0.56]);
    bezelDark.addBox([fx + side * 0.052, 0.0, 1.945], [0.072, 0.66, 0.026]); // Rain visor brow

    // Integrated CB 24/24 card-payment terminal (outer face at 0.456 -> flush behind 0.462 keypad & 0.463 screen!)
    bezelDark.addBox([fx + side * 0.036, 0.0, 1.18], [0.060, 0.34, 0.36]);
    // Anti-peep PIN privacy hood framing keypad (Z = 1.01..1.19, clears Z = 1.28 blue CB screen!)
    for (const ky of [-0.125, 0.125]) {
      bezelDark.addBox([fx + side * 0.095, ky, 1.10], [0.058, 0.014, 0.16]);
    }
    bezelDark.addBox([fx + side * 0.095, 0.0, 1.185], [0.058, 0.264, 0.014]);
    // Stainless contactless reader trim & card-insert slot bezel
    trimChrome.addBox([fx + side * 0.066, side * 0.12, 1.28], [0.016, 0.048, 0.095]);
    // Lower hydraulic service-door horizontal trim groove & stainless handle recess
    trimChrome.addBox([fx + side * 0.004, 0.0, 0.96], [0.014, 0.64, 0.016]);
    bezelDark.addBox([fx + side * 0.006, 0.0, 0.64], [0.018, 0.12, 0.036]);

    // 4 Side-Wing Nozzle Holsters + Ergonomic Curved Pistol-Grip Fuel Nozzles + Sweeping Hoses!
    // Matches fourchine.py fang = side * pi/2 -> world Y = side * localX (aligns B7/E10/E5/E85 colours!)
    const wingNozzles = [
      { ny: side * -0.48, sgn: side * -1, col: 'yellow' }, // B7 Gazole
      { ny: side * -0.38, sgn: side * -1, col: 'green'  }, // SP95-E10
      { ny: side *  0.38, sgn: side *  1, col: 'green'  }, // SP98-E5
      { ny: side *  0.48, sgn: side *  1, col: 'blue'   }, // Superethanol E85
    ];
    for (const { ny, sgn, col } of wingNozzles) {
      const nozB = col === 'yellow' ? nozYellow : (col === 'green' ? nozGreen : nozBlue);

      // Recessed dark nozzle holster pocket in side wing
      bezelDark.addBox([fx, ny, 1.23], [0.055, 0.082, 0.28]);
      // Overhead stainless spring-retractor swivel turret on bridge
      trimChrome.addLathe([side * 0.16, ny, 2.30], [
        [0.016, 0.0], [0.018, 0.07], [0.012, 0.085],
      ], { segments: 6, axis: 'z' });

      // Ergonomic curved pistol-grip fuel nozzle seated cleanly into holster:
      trimChrome.addTube([
        [fx + side * 0.058, ny, 1.24],
        [fx + side * 0.036, ny, 1.30],
        [fx + side * 0.006, ny, 1.35],
      ], [0.011, 0.010, 0.009], { segments: 6 });
      nozB.addBox([fx + side * 0.068, ny, 1.195], [0.054, 0.052, 0.155], { rotY: side * 0.28 });
      nozB.addTube([
        [fx + side * 0.062, ny, 1.255],
        [fx + side * 0.118, ny, 1.225],
        [fx + side * 0.114, ny, 1.145],
        [fx + side * 0.078, ny, 1.125],
      ], 0.0065, { segments: 5 });
      trimChrome.addTube([
        [fx + side * 0.084, ny, 1.235],
        [fx + side * 0.096, ny, 1.160],
      ], 0.0045, { segments: 4 });
      trimChrome.addLathe([fx + side * 0.078, ny, 1.095], [
        [0.013, 0.0], [0.015, 0.018], [0.013, 0.035],
      ], { segments: 6, axis: 'z' });

      // Smooth gravity-draped catenary black rubber fuel hose
      const hyOut = ny + sgn * 0.055;
      const hoseCtrl = [
        [side * 0.16,        ny,               2.31],
        [side * 0.43,        ny + sgn * 0.02,  2.24],
        [fx + side * 0.095,  hyOut,            1.86],
        [fx + side * 0.125,  hyOut + sgn*0.02, 1.26],
        [fx + side * 0.115,  hyOut,            0.68],
        [fx + side * 0.095,  ny + sgn * 0.015, 0.52],
        [fx + side * 0.082,  ny,               0.80],
        [fx + side * 0.078,  ny,               1.105],
      ];
      hosesBlack.addTube(samplePolyline(hoseCtrl, 1), 0.0145, { segments: 6 });
    }
  }

  return [
    { name: 'Pump_Base_Slate',  lacMat: 'iron',  hex: 0x2C323A, roughness: 0.34, metallic: 0.72, smooth: true, builder: baseSlate },
    { name: 'Pump_Head_White',  lacMat: 'paint', hex: 0xECEEF0, roughness: 0.28, metallic: 0.04, smooth: true, builder: headWhite },
    { name: 'Pump_Crown_Red',   lacMat: 'paint', hex: 0xC81E24, roughness: 0.26, metallic: 0.06, smooth: true, builder: crownRed },
    { name: 'Pump_Trim_Chrome', lacMat: 'iron',  hex: 0xB8BFC6, roughness: 0.22, metallic: 0.88, smooth: true, builder: trimChrome },
    { name: 'Pump_Bezel_Dark',  lacMat: 'matte', hex: 0x1B1E22, roughness: 0.56, metallic: 0.08, smooth: false, builder: bezelDark },
    { name: 'Pump_Hoses_Black', lacMat: 'matte', hex: 0x181A1D, roughness: 0.72, metallic: 0.02, smooth: true, builder: hosesBlack },
    { name: 'Pump_Noz_Yellow',  lacMat: 'paint', hex: 0xE6B81A, roughness: 0.34, metallic: 0.04, smooth: true, builder: nozYellow },
    { name: 'Pump_Noz_Green',   lacMat: 'paint', hex: 0x1E8A44, roughness: 0.34, metallic: 0.04, smooth: true, builder: nozGreen },
    { name: 'Pump_Noz_Blue',    lacMat: 'paint', hex: 0x1A6CC4, roughness: 0.34, metallic: 0.04, smooth: true, builder: nozBlue },
  ];
}

// ===========================================================================
// 2. ISLAND END ASSEMBLY (local Z = 0 is g_st; concrete island top = 0.18;
//    +Y points outward off the end of the island toward tarmac at Y = +0.65)
// ===========================================================================
function buildIslandEnd() {
  const hoopYellow = new MeshBuilder();
  const binSlate = new MeshBuilder();
  const binRed = new MeshBuilder();
  const binChrome = new MeshBuilder();
  const binDark = new MeshBuilder();

  // Smoothly bent U-shaped tubular yellow safety crash barrier seated on concrete island (Z = 0.16..0.88)
  const hoopPts = [];
  const rBend = 0.13;
  hoopPts.push([-0.42, 0.0, 0.16]);
  hoopPts.push([-0.42, 0.0, 0.88 - rBend]);
  for (let i = 1; i <= 5; i++) {
    const a = PI - (PI * 0.5) * (i / 5);
    hoopPts.push([-0.42 + rBend + cos(a) * rBend, 0.0, 0.88 - rBend + sin(a) * rBend]);
  }
  for (let i = 0; i <= 5; i++) {
    const a = PI * 0.5 - (PI * 0.5) * (i / 5);
    hoopPts.push([0.42 - rBend + cos(a) * rBend, 0.0, 0.88 - rBend + sin(a) * rBend]);
  }
  hoopPts.push([0.42, 0.0, 0.16]);
  hoopYellow.addTube(hoopPts, 0.046, { segments: 10 });
  // Low horizontal knee-guard crossbar + bolted base flanges
  hoopYellow.addTube([[-0.39, 0.0, 0.44], [0.39, 0.0, 0.44]], 0.026, { segments: 8 });
  for (const sx of [-0.42, 0.42]) {
    binSlate.addLathe([sx, 0.0, 0.165], [[0.088, 0.0], [0.088, 0.022], [0.056, 0.032]], { segments: 12, axis: 'z' });
  }

  // Authentic French service-station glove/paper-towel & waste totem on tarmac (Y = +0.65, Z = -0.03..1.04)
  const by = 0.65;
  addRoundedBox(binDark,  0.0, by, -0.03, 0.07, 0.43, 0.41, { exp: 6.0, bevel: 0.01, segs: 16 });
  addRoundedBox(binSlate, 0.0, by,  0.06, 0.88, 0.40, 0.38, { exp: 6.5, bevel: 0.016, segs: 20 });
  // Curved Carrefour red rain-hood lid + brand collar band
  addRoundedBox(binRed,   0.0, by,  0.87, 1.03, 0.42, 0.40, { exp: 5.5, bevel: 0.032, segs: 20 });
  binRed.addBox([0.0, by, 0.24], [0.412, 0.392, 0.06]);
  // Recessed waste-chute openings on both lane faces (-X and +X) with stainless flap bezels
  for (const s of [-1, 1]) {
    binChrome.addBox([s * 0.200, by, 0.68], [0.018, 0.24, 0.16]);
    binDark.addBox([s * 0.206, by, 0.67], [0.016, 0.20, 0.11]);
    // Paper-towel / disposable diesel-glove dispenser pocket below chute
    binChrome.addBox([s * 0.202, by, 0.44], [0.022, 0.22, 0.15]);
    binDark.addBox([s * 0.212, by, 0.42], [0.012, 0.14, 0.04]);
  }

  return [
    { name: 'End_Hoop_Yellow', lacMat: 'paint', hex: 0xEAB618, roughness: 0.32, metallic: 0.06, smooth: true, builder: hoopYellow },
    { name: 'End_Bin_Slate',   lacMat: 'iron',  hex: 0x393E45, roughness: 0.36, metallic: 0.68, smooth: true, builder: binSlate },
    { name: 'End_Bin_Red',     lacMat: 'paint', hex: 0xC81E24, roughness: 0.28, metallic: 0.06, smooth: true, builder: binRed },
    { name: 'End_Bin_Chrome',  lacMat: 'iron',  hex: 0xB0B6BC, roughness: 0.24, metallic: 0.86, smooth: true, builder: binChrome },
    { name: 'End_Bin_Dark',    lacMat: 'matte', hex: 0x191C20, roughness: 0.68, metallic: 0.04, smooth: false, builder: binDark },
  ];
}

// ===========================================================================
// 3. OPEN-WIRE FRENCH SUPERMARKET TROLLEY (Caddie / Wanzl Carrefour style)
//    Local Z = 0.000 is caster contact on shelter pad; +Y is trolley nose.
//    Ultra-clean open tubular & wire-cage geometry (~420 tris/cart) that nests!
// ===========================================================================
function buildTrolley() {
  const wireChrome = new MeshBuilder();
  const handleRed = new MeshBuilder();
  const lockBlue = new MeshBuilder();
  const wheelsDark = new MeshBuilder();

  // 4 Swivel caster wheels resting flush at Z = 0.000 + angled forks
  const casters = [
    [-0.225, -0.35], [0.225, -0.35],
    [-0.175,  0.34], [0.175,  0.34],
  ];
  for (const [wx, wy] of casters) {
    // 8-sided caster wheel disc kissing Z = 0.000 cleanly (radius 0.048, center 0.046 -> flat bottom at 0.000)
    wheelsDark.addLathe([wx, wy, 0.046], [
      [0.048, -0.013], [0.048, 0.013],
    ], { segments: 8, axis: 'x' });
    wireChrome.addTube([
      [wx, wy, 0.052],
      [wx, wy + 0.018, 0.138],
    ], 0.010, { segments: 4 });
  }

  // Tapered tubular lower U-chassis + swept rear upright handle posts (open frame, 4-sided chrome tubes!)
  wireChrome.addTube([
    [-0.235, -0.38, 0.145],
    [-0.180,  0.36, 0.140],
    [ 0.180,  0.36, 0.140],
    [ 0.235, -0.38, 0.145],
  ], 0.011, { segments: 4 });
  wireChrome.addTube([[-0.225, -0.28, 0.148], [0.225, -0.28, 0.148]], 0.0085, { segments: 4 });

  for (const s of [-1, 1]) {
    wireChrome.addTube([
      [s * 0.235, -0.38, 0.145],
      [s * 0.245, -0.34, 0.460],
      [s * 0.258, -0.38, 0.855],
      [s * 0.264, -0.44, 0.945],
    ], 0.011, { segments: 4 });
  }

  // TRUE OPEN WIRE-CAGE BASKET (4-sided slim wire rods -> crisp see-through lattice at ~520 tris/cart!)
  const btmLoop = [
    [-0.235, -0.32, 0.46], [-0.190, 0.41, 0.49], [0.190, 0.41, 0.49], [0.235, -0.32, 0.46],
  ];
  const midLoop = [
    [-0.245, -0.335, 0.65], [-0.201, 0.425, 0.63], [0.201, 0.425, 0.63], [0.245, -0.335, 0.65],
  ];
  const topLoop = [
    [-0.255, -0.35, 0.84], [-0.212, 0.44, 0.77], [0.212, 0.44, 0.77], [0.255, -0.35, 0.84],
  ];
  wireChrome.addTube(btmLoop, 0.0075, { segments: 4 });
  wireChrome.addTube(midLoop, 0.0048, { segments: 4 });
  wireChrome.addTube(topLoop, 0.0085, { segments: 4 });

  // Open side wire ribs (3 per side) + 2 front nose ribs + 2 floor bars
  for (const s of [-1, 1]) {
    for (let k = 1; k <= 3; k++) {
      const t = k / 4;
      const xb = s * (0.235 + (0.190 - 0.235) * t);
      const yb = -0.32 + (0.41 - (-0.32)) * t;
      const zb = 0.46 + (0.49 - 0.46) * t;
      const xt = s * (0.255 + (0.212 - 0.255) * t);
      const yt = -0.35 + (0.44 - (-0.35)) * t;
      const zt = 0.84 + (0.77 - 0.84) * t;
      wireChrome.addTube([[xb, yb, zb], [xt, yt, zt]], 0.0042, { segments: 4 });
    }
  }
  for (const fx of [-0.085, 0.085]) {
    wireChrome.addTube([[fx * 0.92, 0.41, 0.49], [fx, 0.44, 0.77]], 0.0045, { segments: 4 });
    wireChrome.addTube([[fx * 1.15, -0.32, 0.46], [fx * 0.92, 0.41, 0.49]], 0.0045, { segments: 4 });
  }

  // Molded dark-grey hinged child-seat back gate & folded seat deck
  wheelsDark.addBox([0.0, -0.325, 0.69], [0.46, 0.018, 0.22], { rotX: 0.14 });
  wheelsDark.addBox([0.0, -0.225, 0.59], [0.44, 0.18, 0.016]);

  // Iconic Carrefour bright red ergonomic tubular push-handle + red front corner bumper guards!
  handleRed.addLathe([0.0, -0.44, 0.945], [
    [0.019, -0.270], [0.022, -0.245], [0.021, 0.245], [0.019, 0.270],
  ], { segments: 6, axis: 'x' });
  for (const s of [-1, 1]) {
    handleRed.addBox([s * 0.216, 0.442, 0.768], [0.036, 0.038, 0.046]); // Red front corner bumper cap
  }

  // Signature Carrefour blue euro coin-lock housing on right side of push handle
  lockBlue.addBox([0.145, -0.44, 0.945], [0.088, 0.056, 0.064]);

  return [
    { name: 'Trolley_Wire_Chrome', lacMat: 'iron',  hex: 0xC4CACF, roughness: 0.22, metallic: 0.88, smooth: true,  builder: wireChrome },
    { name: 'Trolley_Handle_Red',  lacMat: 'paint', hex: 0xC81E24, roughness: 0.30, metallic: 0.04, smooth: true,  builder: handleRed },
    { name: 'Trolley_Lock_Blue',   lacMat: 'paint', hex: 0x12509E, roughness: 0.32, metallic: 0.04, smooth: false, builder: lockBlue },
    { name: 'Trolley_Wheels_Dark', lacMat: 'matte', hex: 0x24282E, roughness: 0.72, metallic: 0.06, smooth: true,  builder: wheelsDark },
  ];
}

// ===========================================================================
// BUILD, RECALC NORMALS, EXPORT INDIVIDUAL GLBs FOR MANIFOLD QA, & BAKE JSON
// ===========================================================================
await ba.session.reset({ width: 640, height: 480, fps: 24 });
C.scene.unit_settings.system = 'METRIC';
C.scene.unit_settings.scale_length = 1.0;

const assemblyDefs = {
  dispenser:  { offset: [0.0, 0.0, 0.0], specs: buildDispenser() },
  island_end: { offset: [2.4, 0.0, 0.0], specs: buildIslandEnd() },
  trolley:    { offset: [4.6, 0.0, 0.0], specs: buildTrolley() },
};

const assembliesJson = {};
const glbMetrics = {};
const boundsReport = {};

for (const [key, { offset, specs }] of Object.entries(assemblyDefs)) {
  const col = D.collections.new('Fourchine_' + key);
  C.scene.collection.children.link(col);

  const obs = [];
  const partsOut = [];
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;

  for (const s of specs) {
    const mat = makeMaterial('Mat_' + s.name, s.hex, { roughness: s.roughness, metallic: s.metallic });
    const mesh = D.meshes.new(s.name + '_Mesh');
    const ob = D.objects.new(s.name, mesh);
    col.objects.link(ob);
    ob.data.materials.append(mat);
    await bulk.mesh_upload({
      object: ob.name,
      positions: new Float32Array(s.builder.pos),
      face_vertices: new Int32Array(s.builder.fv),
      face_sizes: new Int32Array(s.builder.fs),
      smooth: s.smooth,
    });
    await ba.mesh.bmesh_ops({ object: ob.name, ops: [{ op: 'recalc_normals' }] });
    obs.push(ob);

    // Read post-recalc_normals local geometry for JSON baking (exact outward winding!)
    const local = await bulk.mesh_read({ object: ob.name, evaluated: false });
    const roundedPos = Array.from(local.positions, v => Math.round(v * 10000) / 10000);
    for (let i = 0; i < roundedPos.length; i += 3) {
      x0 = Math.min(x0, roundedPos[i]);     x1 = Math.max(x1, roundedPos[i]);
      y0 = Math.min(y0, roundedPos[i + 1]); y1 = Math.max(y1, roundedPos[i + 1]);
      z0 = Math.min(z0, roundedPos[i + 2]); z1 = Math.max(z1, roundedPos[i + 2]);
    }
    const faces = [];
    let cursor = 0;
    for (let i = 0; i < local.face_sizes.length; i++) {
      const k = local.face_sizes[i];
      faces.push(Array.from(local.face_vertices.slice(cursor, cursor + k)));
      cursor += k;
    }
    partsOut.push({
      name: s.name,
      lacMat: s.lacMat,
      hex: '0x' + s.hex.toString(16).padStart(6, '0'),
      smooth: s.smooth,
      verts: roundedPos,
      faces,
    });
  }
  C.view_layer.update();

  // Export assembly at local origin for manifold/degenerate QA via ba.export.glb
  glbMetrics[key] = await ba.export.glb({
    path: `${key}.glb`,
    objects: obs.map(o => o.name),
  });
  boundsReport[key] = {
    x: [Number(x0.toFixed(4)), Number(x1.toFixed(4))],
    y: [Number(y0.toFixed(4)), Number(y1.toFixed(4))],
    z: [Number(z0.toFixed(4)), Number(z1.toFixed(4))],
  };
  assembliesJson[key] = partsOut;

  // Offset side-by-side ONLY for the saved inspection .blend
  for (const ob of obs) ob.location = offset;
}
C.view_layer.update();

await ba.session.save({ path: './fourchine_props.blend' });

fs.write('fourchine_props.json', JSON.stringify({
  note: 'Local-frame Baku hero props for blender_src/fourchine.py (dispenser, island_end, trolley)',
  bounds: boundsReport,
  assemblies: assembliesJson,
}) + '\n');

return {
  glbMetrics,
  boundsReport,
  totalBudget: {
    dispenser_x2: glbMetrics.dispenser.triangles * 2,
    island_end_x2: glbMetrics.island_end.triangles * 2,
    trolley_x30: glbMetrics.trolley.triangles * 30,
    grandTotalAddedTris:
      glbMetrics.dispenser.triangles * 2 +
      glbMetrics.island_end.triangles * 2 +
      glbMetrics.trolley.triangles * 30,
  },
};
