/**
 * Reusable Psychoscript procedural geometry & material kit for Baku 0.7.x.
 * Builds clean, manifold, outward-oriented meshes uploaded via bulk.mesh_upload.
 */
import bpy from 'bpy';

const D = bpy.data;
const C = bpy.context;

export function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function hexToLinearRGBA(hex, alpha = 1.0) {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b), alpha];
}

/**
 * Create a Principled BSDF material with no external textures and explicit
 * diffuse color accessible both via BSDF Base Color and material.diffuse_color.
 */
export function makeMaterial(name, hex, opts = {}) {
  const {
    roughness = 0.4,
    metallic = 0.0,
    coat = 0.0,
    coatRoughness = 0.1,
    alpha = 1.0,
    ior = 1.45,
    specular = 0.5,
  } = opts;
  const existing = D.materials.get(name);
  if (existing) D.materials.remove(existing);
  const mat = D.materials.new({ name });
  mat.use_nodes = true;
  const rgba = hexToLinearRGBA(hex, alpha);
  mat.diffuse_color = rgba;
  mat.roughness = roughness;
  mat.metallic = metallic;
  const bsdf = mat.node_tree.nodes.get('Principled BSDF');
  if (bsdf) {
    const setIn = (sockName, val) => {
      const s = bsdf.inputs.get(sockName);
      if (s) s.default_value = val;
    };
    setIn('Base Color', [rgba[0], rgba[1], rgba[2], 1.0]);
    setIn('Roughness', roughness);
    setIn('Metallic', metallic);
    setIn('IOR', ior);
    setIn('Specular IOR Level', specular);
    if (coat > 0) {
      setIn('Coat Weight', coat);
      setIn('Coat Roughness', coatRoughness);
    }
    if (alpha < 0.999) {
      setIn('Alpha', alpha);
    }
  }
  return mat;
}

export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.fv = [];
    this.fs = [];
    this.vCount = 0;
  }

  addVert(x, y, z) {
    const idx = this.vCount++;
    this.pos.push(x, y, z);
    return idx;
  }

  addFace(indices) {
    if (indices.length < 3) return;
    for (let i = 0; i < indices.length; i++) this.fv.push(indices[i]);
    this.fs.push(indices.length);
  }

  /**
   * Loft through an array of closed rings (each ring = array of [x,y,z] of equal length n).
   * If capStart/capEnd are true, closes ends with a center-pole fan (manifold).
   * If closedLoop is true, connects last ring back to ring 0 (torus/ring).
   */
  addLoft(rings, { closedLoop = false, capStart = false, capEnd = false, flip = false } = {}) {
    const m = rings.length;
    if (m < 2) return;
    const n = rings[0].length;
    const base = this.vCount;
    for (let r = 0; r < m; r++) {
      for (let i = 0; i < n; i++) {
        const p = rings[r][i];
        this.addVert(p[0], p[1], p[2]);
      }
    }
    const segs = closedLoop ? m : m - 1;
    for (let r = 0; r < segs; r++) {
      const r0 = base + r * n;
      const r1 = base + ((r + 1) % m) * n;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (flip) {
          this.addFace([r0 + i, r1 + i, r1 + j, r0 + j]);
        } else {
          this.addFace([r0 + i, r0 + j, r1 + j, r1 + i]);
        }
      }
    }
    if (capStart && !closedLoop) {
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < n; i++) {
        cx += rings[0][i][0]; cy += rings[0][i][1]; cz += rings[0][i][2];
      }
      const cIdx = this.addVert(cx / n, cy / n, cz / n);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (flip) this.addFace([cIdx, base + i, base + j]);
        else this.addFace([cIdx, base + j, base + i]);
      }
    }
    if (capEnd && !closedLoop) {
      let cx = 0, cy = 0, cz = 0;
      const last = rings[m - 1];
      const rLast = base + (m - 1) * n;
      for (let i = 0; i < n; i++) {
        cx += last[i][0]; cy += last[i][1]; cz += last[i][2];
      }
      const cIdx = this.addVert(cx / n, cy / n, cz / n);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (flip) this.addFace([cIdx, rLast + j, rLast + i]);
        else this.addFace([cIdx, rLast + i, rLast + j]);
      }
    }
  }

  /**
   * Lathe around Z (default) or Y axis.
   * profile = array of [r, axialPos].
   */
  addLathe(center, profile, { segments = 28, axis = 'z', capStart = true, capEnd = true, phase = 0, scaleXY = [1, 1] } = {}) {
    const [ox, oy, oz] = center;
    const rings = [];
    for (let k = 0; k < profile.length; k++) {
      const [rad, ax] = profile[k];
      const ring = [];
      for (let i = 0; i < segments; i++) {
        const a = phase + (i / segments) * Math.PI * 2;
        const ca = Math.cos(a) * rad * scaleXY[0];
        const sa = Math.sin(a) * rad * scaleXY[1];
        if (axis === 'z') ring.push([ox + ca, oy + sa, oz + ax]);
        else if (axis === 'y') ring.push([ox + ca, oy + ax, oz + sa]);
        else ring.push([ox + ax, oy + ca, oz + sa]);
      }
      rings.push(ring);
    }
    this.addLoft(rings, { capStart, capEnd });
  }

  /**
   * Swept circular/elliptical tube along a 3D polyline with parallel-transport frame.
   */
  addTube(points, radii, { segments = 12, capStart = true, capEnd = true } = {}) {
    const m = points.length;
    if (m < 2) return;
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norm = (v) => {
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    };
    const cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

    const tangents = [];
    for (let i = 0; i < m; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(m - 1, i + 1)];
      tangents.push(norm(sub(next, prev)));
    }
    let up = Math.abs(tangents[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let u = norm(cross(tangents[0], up));
    let v = norm(cross(tangents[0], u));

    const rings = [];
    for (let i = 0; i < m; i++) {
      if (i > 0) {
        const t = tangents[i];
        // Re-orthogonalize u against new tangent (parallel transport)
        const d = dot(u, t);
        u = norm([u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]);
        v = norm(cross(t, u));
      }
      const p = points[i];
      const rad = Array.isArray(radii) ? radii[i] : radii;
      const rx = Array.isArray(rad) ? rad[0] : rad;
      const ry = Array.isArray(rad) ? rad[1] : rad;
      const ring = [];
      for (let s = 0; s < segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        const ca = Math.cos(a) * rx;
        const sa = Math.sin(a) * ry;
        ring.push([
          p[0] + u[0] * ca + v[0] * sa,
          p[1] + u[1] * ca + v[1] * sa,
          p[2] + u[2] * ca + v[2] * sa,
        ]);
      }
      rings.push(ring);
    }
    this.addLoft(rings, { capStart, capEnd });
  }

  /**
   * Axis-aligned or Z-rotated / Y-rotated box centered at [cx, cy, cz].
   */
  addBox(center, size, { rotZ = 0, rotY = 0, rotX = 0 } = {}) {
    const [cx, cy, cz] = center;
    const [hx, hy, hz] = [size[0] * 0.5, size[1] * 0.5, size[2] * 0.5];
    const raw = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy,  hz], [hx, -hy,  hz], [hx, hy,  hz], [-hx, hy,  hz],
    ];
    const cx0 = Math.cos(rotX), sx0 = Math.sin(rotX);
    const cy0 = Math.cos(rotY), sy0 = Math.sin(rotY);
    const cz0 = Math.cos(rotZ), sz0 = Math.sin(rotZ);
    const b = this.vCount;
    for (let i = 0; i < 8; i++) {
      let [x, y, z] = raw[i];
      if (rotX) { const ny = y * cx0 - z * sx0; const nz = y * sx0 + z * cx0; y = ny; z = nz; }
      if (rotY) { const nx = x * cy0 + z * sy0; const nz = -x * sy0 + z * cy0; x = nx; z = nz; }
      if (rotZ) { const nx = x * cz0 - y * sz0; const ny = x * sz0 + y * cz0; x = nx; y = ny; }
      this.addVert(cx + x, cy + y, cz + z);
    }
    this.addFace([b + 3, b + 2, b + 1, b + 0]); // -Z
    this.addFace([b + 4, b + 5, b + 6, b + 7]); // +Z
    this.addFace([b + 0, b + 1, b + 5, b + 4]); // -Y
    this.addFace([b + 2, b + 3, b + 7, b + 6]); // +Y
    this.addFace([b + 1, b + 2, b + 6, b + 5]); // +X
    this.addFace([b + 3, b + 0, b + 4, b + 7]); // -X
  }

  /**
   * Extrude a 2D CCW polygon in XZ plane along Y (from y0 to y1) — ideal for dial graphics facing -Y.
   */
  addPrismXZ(polyXZ, y0, y1) {
    const n = polyXZ.length;
    if (n < 3) return;
    const b = this.vCount;
    for (let i = 0; i < n; i++) this.addVert(polyXZ[i][0], y0, polyXZ[i][1]);
    for (let i = 0; i < n; i++) this.addVert(polyXZ[i][0], y1, polyXZ[i][1]);
    const front = [];
    const back = [];
    for (let i = 0; i < n; i++) {
      front.push(b + i);
      back.push(b + n + (n - 1 - i));
    }
    this.addFace(front);
    this.addFace(back);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.addFace([b + j, b + i, b + n + i, b + n + j]);
    }
  }

  /**
   * Add a stroked polyline segment in the XZ dial plane (extruded in Y from y0 to y1).
   */
  addStrokeXZ(ax, az, bx, bz, halfW, y0, y1) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return;
    const nx = (-dz / len) * halfW;
    const nz = (dx / len) * halfW;
    // Slight endcap extension so miter joints meet cleanly
    const ex = (dx / len) * halfW * 0.65;
    const ez = (dz / len) * halfW * 0.65;
    this.addPrismXZ([
      [ax - ex + nx, az - ez + nz],
      [bx + ex + nx, bz + ez + nz],
      [bx + ex - nx, bz + ez - nz],
      [ax - ex - nx, az - ez - nz],
    ], y0, y1);
  }

  /**
   * Create a Blender Mesh Object in the target collection and upload geometry via bulk.mesh_upload.
   */
  async buildObject(name, material, collection, bulk, { smooth = true } = {}) {
    const mesh = D.meshes.new(name + '_Mesh');
    const ob = D.objects.new(name, mesh);
    collection.objects.link(ob);
    if (material) ob.data.materials.append(material);
    await bulk.mesh_upload({
      object: ob.name,
      positions: new Float32Array(this.pos),
      face_vertices: new Int32Array(this.fv),
      face_sizes: new Int32Array(this.fs),
      smooth,
    });
    return ob;
  }
}
