import * as T from 'three/webgpu'
import {
  attribute, dot, frontFacing, fwidth, highpModelViewMatrix, mat3, materialColor,
  materialReference, negateOnBackSide, normalGeometry, normalViewGeometry, output, reference,
  normalWorld, positionGeometry, positionViewDirection, positionWorld, renderGroup, sampler,
  smoothstep, tangentView, texture, transpose, uniform, uv, vec2, vec3, vec4, wgslFn,
} from 'three/tsl'

// The compact finish number is the original Blender prefix. A separate
// domain disambiguates reused finishes (notably 04 on the rim, 10 on the
// handwheel). RGBA8 keeps the stream aligned without expanding it to floats.
// Openings behind the rear tyres, in the car's glTF frame (+X aft). Each
// plane is positive inside the removed corner of the bumper. The shell is
// clipped in memory. Rive37.glb and its baked vertex order stay untouched.
const corner = [
  (x, y, z) => Math.abs(z) - .802,
  (x, y) => .446 - y,
  (x, y, z) => .55*(Math.abs(z) - .802) + .83*(.446 - y) - .024,
  x => x - 1.5,
]
// A point on each cutting plane, forward inside the arch. Closing the cut
// towards it returns the sheet into a dark, solid wheel housing.
const returns = [[1.62, .22, .802], [1.62, .446, .90], [1.62, .4171, .802]]

// Clip one packed stream in place, so the doors, the sun's depth draw and the
// solid prepass keep the geometry they already hold. New vertices are only
// ever appended, blending every attribute along the split edge. `casters` are
// index subsets of the same stream. They reuse its cut edges, so a shadow
// keeps exactly the visible outline and adds no vertices of its own.
function clipCorner(geometry, segments, tag, casters = []) {
  const { index, attributes } = geometry
  const streams = Object.entries(attributes).map(([key, { array, itemSize }]) =>
    ({ key, itemSize, data: Array.from(array) }))
  const p = streams.find(s => s.key === 'position').data
  const splits = [], edges = new Map()
  const at = (plane, i) => plane(p[3*i], p[3*i+1], p[3*i+2])
  function cut(a, b, t, j) {
    const key = (j*1048576 + Math.min(a, b))*1048576 + Math.max(a, b)
    if (!edges.has(key)) {
      edges.set(key, p.length/3)
      splits.push(a, b, t)
      tag?.(a)
      for (const { data, itemSize: n } of streams)
        for (let k = 0; k < n; k++) data.push(data[n*a+k] + (data[n*b+k] - data[n*a+k])*t)
    }
    return edges.get(key)
  }
  function clip(index, border) {
    const triangles = []
    for (let k = 0; k < index.count; k += 3) {
      const face = [index.getX(k), index.getX(k+1), index.getX(k+2)]
      if (corner.some(plane => face.every(i => at(plane, i) <= 0))) {
        triangles.push(...face)
        continue
      }
      let polygon = face
      for (let j = 0; j < corner.length && polygon.length; j++) {
        const inside = [], outside = []
        let last = polygon.at(-1), before = at(corner[j], last)
        for (const i of polygon) {
          const d = at(corner[j], i)
          if ((before < 0) !== (d < 0)) {
            const v = cut(last, i, before/(before-d), j)
            inside.push(v)
            outside.push(v)
          }
          (d < 0 ? outside : inside).push(i)
          last = i
          before = d
        }
        for (let i = 2; i < outside.length; i++) triangles.push(outside[0], outside[i-1], outside[i])
        polygon = inside
      }
      let a = polygon.at(-1)
      if (border) for (const b of polygon) {
        for (let j = 0; j < returns.length; j++)
          if (Math.abs(at(corner[j], a)) < 1e-6 && Math.abs(at(corner[j], b)) < 1e-6)
            border.push([j, p.slice(3*a, 3*a+3), p.slice(3*b, 3*b+3)])
        a = b
      }
    }
    return triangles
  }
  return { streams, splits, triangles: clip(index, segments), casters: casters.map(c => clip(c)) }
}

function restream(geometry, { streams, triangles }) {
  for (const { key, itemSize, data } of streams)
    geometry.setAttribute(key, new T.Float32BufferAttribute(data, itemSize))
  geometry.setIndex(triangles)
}

// The rig and its batches keep every surface of the master. Only the dressed
// car opens the bumper. The return flanges, underfloor and the bulkhead
// between the rear tyres join the fittings, so there is no additional draw.
export function openRearCorners(group, { mesh, spans }) {
  const paint = group.children.find(m => m.isMesh && m.material.name.startsWith('01 ')).geometry
  const segments = []
  const shell = clipCorner(paint, segments)
  restream(paint, shell)
  // The rain exposure replays these splits after those of the doors.
  paint.userData = { ...paint.userData, doorSplits: [...(paint.userData.doorSplits ?? []), ...shell.splits] }

  const { geometry } = mesh, packed = geometry.attributes.position
  const base = spans.slice()
  // The sun draws its own subset of these faces from the same positions.
  const shadows = group.children.filter(m => m !== mesh && m.geometry?.attributes.position === packed)
  let start = packed.count
  const trim = clipCorner(geometry, null, i => {
    const { id } = base.find(s => i >= s.start && i < s.start + s.count) ?? spans.findLast(s => i >= s.start)
    spans.push({ start: start++, count: 1, id })
  }, shadows.map(m => m.geometry.index))
  const position = [], index = []
  const face = (...points) => {
    const o = position.length/3
    position.push(...points.flat())
    for (let k = 2; k < points.length; k++) index.push(o, o+k-1, o+k)
  }
  for (const [j, a, b] of segments) {
    const [x, y, z] = returns[j]
    face(a, b, [x, y, Math.sign(a[2])*z])
  }
  face([-.86, .132, -.80], [-.86, .132, .80], [2.02, .132, .80], [2.02, .132, -.80])
  face([1.53, .10, -.66], [1.53, .10, .66], [1.60, .52, .66], [1.60, .52, -.66])
  for (const s of [-1, 1])
    face([1.62, .112, s*.801], [2.03, .112, s*.801], [2.03, .20, s*.801], [1.62, .446, s*.801])
  const housing = new T.BufferGeometry()
  housing.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  housing.setIndex(index)
  housing.computeVertexNormals()
  const fixed = { color: [.0015, .0015, .0014], finish: [0, .94, 0, .1], enamel: [0] }
  const count = position.length/3
  for (const { key, data } of trim.streams) {
    const source = housing.attributes[key]?.array
    if (source) for (const v of source) data.push(v)
    else for (let i = 0; i < count; i++) data.push(...fixed[key])
  }
  for (const i of index) trim.triangles.push(start + i)
  spans.push({ start, count, id: 30 })
  restream(geometry, trim)
  // Share the new stream too, so the casters keep following the doors.
  shadows.forEach((shadow, i) => {
    shadow.geometry.setAttribute('position', geometry.attributes.position)
    shadow.geometry.setIndex(trim.casters[i])
  })
}

const BODY = 0, WHEEL = 1, GRIP = 2, CABIN = 3, GLOVE = 4, SUIT = 5, HARDWARE = 6
const PROJECTOR = 7, FOG = 8
const cabinFinish = { VertexHide: 16, CabinMetal: 7, CabinGold: 3, CabinBright: 6, Brass: 3 }

function cabinSpans(parts) {
  let start = 0
  return parts.map(part => {
    const { name, metalness } = part.material
    const count = part.geometry.attributes.position.count
    const domain = part.name.startsWith('Grip') ? GLOVE : name === 'VertexTextile' ? SUIT :
      name in cabinFinish ? CABIN : HARDWARE
    const id = cabinFinish[name] ?? (domain === GLOVE ? 10 : metalness > .5 ? 6 : 0)
    // Fingers point outboard on both hands. Mirror one seam layout.
    const right = domain === GLOVE && part.name === 'GripR'
    const span = { start, count, id, domain, right }
    start += count
    return span
  })
}

function finishFrame({ geometry, parent }, spans) {
  const { position, normal } = geometry.attributes
  const domain = parent.name === 'Handwheel' ? GRIP : parent.name.startsWith('Wheel_') ? WHEEL : BODY
  const detail = new Uint8Array(position.count * 4)
  const tangent = new T.Int8BufferAttribute(position.count * 4, 4, true)
  const n = new T.Vector3(), t = new T.Vector3()
  for (const { start, count, id, domain: frame = domain, right } of spans) {
    for (let i = start; i < start + count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      n.fromBufferAttribute(normal, i)
      detail[4*i] = id
      detail[4*i+1] = frame
      if (right) detail[4*i+2] = 255
      // The central projector dome and the amber fog glass share finishes
      // with the black trim and the pinstripe, respectively.
      const side = Math.abs(z)
      if (frame === BODY && x < -2 && side > .53 && y > .389 && id === 8)
        detail[4*i+1] = PROJECTOR
      if (frame === BODY && x < -2.22 && side > .31 && side < .47 && id === 4)
        detail[4*i+1] = FOG
      // The four turned shells are canted outward and staggered by 27.2 mm.
      // Encode axial distance to the rolled lip and inward-facing metal.
      if (frame === BODY && id === 5 && x > 1.94 && y < .315 && side > .47 && side < .73) {
        const outer = side > .6
        const dz = side - (outer ? .662 : .537)
        const dy = y - .251
        const depth = (outer ? 2.1712 : 2.1984) - x - dz*.054 - dy*.032
        const facing = (n.y*dy + n.z*Math.sign(z)*dz) / .046
        detail[4*i+2] = 255 * T.MathUtils.clamp(1 - depth/.22, 0, 1)
        detail[4*i+3] = 255 * T.MathUtils.smoothstep(-facing, .3, .95)
      }
      // A real tangent stream avoids the derivative fallback on UV-less
      // parts. Align scratches with the axis of rotation on turned stock.
      if (frame === WHEEL) t.set(-y, x, 0)
      else if (frame === BODY && id === 5 && x > 1.94 && y < .315) t.set(1, .032, Math.sign(z)*.054)
      else if (frame === BODY || frame === GRIP) t.set(0, 0, 1)
      else t.set(1, 0, 0)
      t.addScaledVector(n, -n.dot(t))
      if (t.lengthSq() < 1e-5) {
        if (Math.abs(n.y) < .9) t.set(0, 1, 0)
        else t.set(1, 0, 0)
        t.addScaledVector(n, -n.dot(t))
      }
      t.normalize()
      tangent.setXYZW(i, t.x, t.y, t.z, 1)
    }
  }
  geometry.setAttribute('craft', new T.Uint8BufferAttribute(detail, 4, true))
  geometry.setAttribute('tangent', tangent)
}

// Periodic, jittered grain cells. Store signed slopes in RG, valley depth
// in B and independent microfacets in A. Linear mip filtering integrates
// the slopes toward zero without a hash evaluated at grazing incidence.
function grainMap() {
  const size = 256, cells = 32
  let seed = 37
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const offsets = Float32Array.from({ length: cells*cells*2 }, random)
  const height = new Float32Array(size*size)
  const data = new Uint8Array(size*size*4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x*cells/size, v = y*cells/size
    let a = 9, b = 9
    for (let j = Math.floor(v)-1; j <= Math.floor(v)+1; j++) {
      for (let i = Math.floor(u)-1; i <= Math.floor(u)+1; i++) {
        const k = 2*((i & 31) + cells*(j & 31))
        const dx = i + .1 + .8*offsets[k] - u, dy = j + .1 + .8*offsets[k+1] - v
        const d = dx*dx + dy*dy
        if (d < a) { b = a; a = d }
        else b = Math.min(d, b)
      }
    }
    height[x+y*size] = .83*(1 - Math.exp(-5*(b-a))) + .17*random()
  }
  const h = (x, y) => height[(x & 255) + size*(y & 255)]
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = 4*(x+y*size)
    data[i] = 128 + 126*(h(x-1,y) - h(x+1,y))
    data[i+1] = 128 + 126*(h(x,y-1) - h(x,y+1))
    data[i+2] = 255*h(x,y)
    data[i+3] = 256*random()
  }
  const map = new T.DataTexture(data, size, size)
  map.name = 'RIVE · grain de peau'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// First interference order at three representative wavelengths. Snell's
// law contracts the optical path toward the silhouette. Use a tinted film
// with low modulation, keeping the substrate's original hue in the face.
const film = wgslFn(`
fn riveFilm(mu: f32, nm: f32, ior: f32) -> vec3f {
  let path = 12.56637 * nm * sqrt(ior*ior - 1.0 + mu*mu);
  return 0.5 + 0.5*cos(path / vec3f(640., 540., 455.));
}`)

// Shared finish payload, by column: base colour + roughness, tangent
// slopes + metalness + anisotropy, reflected fill + clearcoat, varnish
// slopes + coat roughness + local visibility. All lengths are in metres.
const lacquer = wgslFn(`
fn riveLacquer(p: vec3f, n: vec3f, mu: f32, pixel: f32, paint: vec3f, primary: bool, outside: bool,
               grain: texture_2d<f32>, smp: sampler) -> mat4x4f {
  // The roof is a single double-sided sheet. Its reverse faces the driver.
  if (!outside && p.y > 1.15 && n.y > .85) {
    let nap = textureSampleLevel(grain,smp,p.xz*19.,max(0.,log2(pixel*4864.)));
    let fibre = .75+.37*nap.b;
    let liner = vec3f(.040,.040,.042)*fibre;
    let front = 1.-smoothstep(-.12,.42,p.x);
    let nape = pow(saturate(1.-mu),2.2);
    let hem = 1.-smoothstep(.001,.006,abs(p.x+.012-.19*p.z*p.z));
    return mat4x4f(vec4f(liner,.85),vec4f((nap.rg-.502)*.096,0.,0.),
      vec4f(liner*(.22+.62*front)*(1.-.48*hem)+vec3f(.019,.020,.021)*nape*(.35+.75*front),0.),
      vec4f(0.,0.,.5,1.));
  }
  let w2 = n*n;
  let w4 = w2*w2;
  let w = w4 / max(dot(w4, vec3f(1)), 0.0001);
  var g = vec4f(.502,.502,.62,.5);
  if (pixel < .0032) {
    let q = p / .096;
    let mip = max(0., log2(pixel*2667.));
    g = textureSampleLevel(grain,smp,q.zy,mip)*w.x +
        textureSampleLevel(grain,smp,q.xz,mip)*w.y +
        textureSampleLevel(grain,smp,q.xy,mip)*w.z;
  }
  let flakes = 1. - smoothstep(.00035, .00165, pixel);
  let peel = (g.rg - vec2f(.502)) * (1.-smoothstep(.0008,.0032,pixel));
  let tilt = (vec2f(g.a,g.b*.4+g.r*.6) - vec2f(.5,.55)) * flakes;
  let face = 1. - mu;
  let layer = riveFilm(mu, 192., 1.46);
  let flop = mix(vec3f(.60,.99,.84), vec3f(.52,1.36,1.02), face);
  let tint = select(vec3f(1), flop + (layer-.5)*vec3f(.04,.12,.1)*face, primary);
  let glint = flakes * smoothstep(.74,.99,g.a);
  let pigment = paint*tint*(1. + glint*.17);
  // The Kamm tail terminates in an almost vertical panel. Roll the
  // reflection into the lip and recess the return above the louvres.
  let rear = smoothstep(1.87,2.01,p.x)*smoothstep(.74,.96,n.x);
  let crown = p.y + .018*cos(7.7*p.z);
  let roll = rear*smoothstep(.71,.868,crown);
  let bend = vec2f(0.,-.142*roll);
  let lip = smoothstep(.747,.837,crown)*rear*(1.-smoothstep(.837,.87,crown));
  let recess = rear*(1.-smoothstep(.685,.778,p.y))*smoothstep(.565,.68,p.y);
  let foot = smoothstep(.13,.5,p.y);
  let shade = mix(.46,1.,foot)*(1.-.54*recess);
  let broad = smoothstep(.3,.88,p.y)*(.045+.27*face*face);
  let fill = pigment*(glint*.055 + .54*lip + broad)*shade;
  let base = select(.238,.194,primary) - glint*.026 + (1.-flakes)*.014;
  let metal = select(.36,.79,primary);
  if (!primary) {
    return mat4x4f(vec4f(pigment,base), vec4f(tilt*.094+bend,metal,0.),
      vec4f(fill, .97), vec4f(peel*.009+bend,.055,shade));
  }
  // Dry spray and road dust climb the sills and the tail, densest in the
  // wake of each tyre. It buries the flake and scatters the clear coat.
  let side = abs(p.z);
  let ragged = p.y + .030*sin(p.x*9.+p.z*6.) + .10*(g.b-.62);
  let wake = max(1.-smoothstep(.05,.62,abs(p.x+.62)), smoothstep(1.55,1.95,p.x));
  let film = (1.-smoothstep(.13,.27+.17*wake,ragged))*(.40+.34*wake);
  // Below the plate the tail is a satin black diffuser. A folded black hem
  // finishes the openings behind the tyres.
  let aa = max(.0015,pixel);
  let aft = smoothstep(1.90,1.93,p.x);
  let valance = aft*(1.-smoothstep(.243-aa,.243+aa,p.y));
  let reach = min(min(side-.802,.446-p.y),.55*(side-.802)+.83*(.446-p.y)-.024);
  let hem = smoothstep(1.55,1.60,p.x)*smoothstep(-.015-aa,-.015+aa,reach);
  let black = max(valance,hem);
  let dye = mix(mix(pigment,vec3f(.068,.056,.041),film),vec3f(.0065,.0068,.0072)+film*vec3f(.012,.010,.007),black);
  return mat4x4f(
    vec4f(dye, mix(base+.33*film,.52,black)),
    vec4f(tilt*.094*(1.-film)+bend, mix(metal*(1.-.88*film),.12,black), 0.),
    vec4f(fill*(1.-film)*(1.-black), mix(1.-.80*film,.10,black)),
    vec4f(peel*.009+bend, .046+.26*film, shade*mix(1.,.55,black)));
}`, [film])

// Separate the grain scale from the much larger upholstery patterns. The
// needle holes and stitches fade to their area average before Nyquist.
const hide = wgslFn(`
fn riveHide(p: vec3f, n: vec3f, mu: f32, pixel: f32, rgb: vec3f, id: i32, frame: i32,
            grain: texture_2d<f32>, smp: sampler) -> mat4x4f {
  let rim = frame == 2 && id == 10;
  let dash = frame == 3;
  let seat = frame == 0 && id == 17 && p.x > .25;
  let across = abs(abs(p.z)-.337);
  let shoulder = abs(p.y-.78);
  let insert = id == 18 || (seat && across < .147 && shoulder < .22 && n.x < -.45);
  let an = abs(n);
  var st = select(p.zy,p.xy,an.z > an.x);
  if (an.y > max(an.x,an.z)) { st = p.xz; }
  let wheel = vec2f(p.z, dot(p.xy,vec2f(-.347,.938)));
  let radius = length(wheel);
  var palm = 0.;
  if (rim) {
    // Integer repeats around the handwheel close the seam at +/- pi.
    let theta = atan2(wheel.y,wheel.x);
    st = vec2f(theta*.15852,radius-.159);
    // Measure both grips from the crown in the rotating rim's own frame.
    let angle = abs(theta-1.570796);
    palm = smoothstep(.34,.59,angle)*(1.-smoothstep(.86,1.12,angle));
  }
  // Fitted lining, visors and pillar trims, all above the window sills.
  let lining = dash && id == 16 && (p.y > 1.08 || (p.y > .742 && abs(p.x) > .528 && p.z < .56));
  let brow = dash && p.z < -.148 && p.z > -.478 && p.y > .758 && abs(p.x) < .55;
  let dark = rgb.r < .06;
  let suede = (id == 16 && !brow && dark && frame != 2) || frame == 5;
  let skin = (brow || rim) && !lining;
  // Stretch the hide over the outboard rolls without moving the punch
  // grid. Native +Z is the driver's entry side, including the squab.
  var hideUV = st;
  var wear = 0.;
  if (frame == 0 && id == 17 && p.y < .96) {
    let roll = smoothstep(.468,.522,abs(p.z))*(1.-smoothstep(.54,.57,abs(p.z)));
    let entry = roll*(1.-smoothstep(.51,.81,p.y))*select(.42,1.,p.z>0.);
    wear = entry*smoothstep(-.13,.09,p.x);
    hideUV.y += .0028*entry*sin(36.*st.y+13.*st.x);
  }
  let nap = textureSampleLevel(grain,smp,hideUV*vec2f(17.,21.),max(0.,log2(pixel*4900.)));
  var relief = (nap.b-.62)*.42 + (nap.a-.5)*.24;
  var slope = (nap.rg-vec2f(.502))*select(.26,.13,suede);
  var rough = select(.475,.824,suede) - relief*.31;
  if (lining) {
    // Alcantara has no pebbles, only a short brushed pile.
    let pile = textureSampleLevel(grain,smp,st*vec2f(61.,43.),max(0.,log2(pixel*15600.)));
    relief = (pile.b-.62)*.20+(pile.a-.5)*.16;
    slope = (pile.rg-vec2f(.502))*.07;
    rough = .88;
  }
  // Full-grain hide around the driver. A second, coarser octave draws the
  // pebbles that survive at arm's length, with polished crowns and dark,
  // dull creases. It is the same tile, so the sampler budget is unchanged.
  var valley = 0.;
  if (skin) {
    let pebble = textureSampleLevel(grain,smp,hideUV*vec2f(11.6,10.3)+vec2f(.31,.17),max(0.,log2(pixel*2800.)));
    valley = 1.-smoothstep(.16,.58,pebble.b);
    slope += (pebble.rg-vec2f(.502))*.54;
    rough += .13*valley-.055*(1.-valley);
  }
  rough -= .08*palm + .047*wear;
  // Hands and wax keep a low polish on the crowns of the rim and binnacles.
  let polish = select(0.,1.-valley,skin);
  slope *= 1.-.19*palm-.12*wear;
  var base = rgb*select(1.13,1.35,dark);
  var ao = 1.;
  var thread = 0.;
  if (brow && dark) {
    let hem = smoothstep(-.265,-.181,p.z)*smoothstep(.76,.799,p.y);
    base = mix(base,vec3f(.096,.037,.021),hem*.76);
  }
  if (rim) { base += vec3f(.0068,.0050,.0038)*(.4+.6*polish); }
  if (insert || rim) {
    let grid = st/.004;
    let hole = fract(grid + vec2f(.5*f32(i32(floor(grid.y)) & 1),0.))-.5;
    let d = length(hole);
    let resolve = 1.-smoothstep(.0008,.0023,pixel);
    let punch = 1.-smoothstep(.09,.215,d);
    let bevel = 1.-smoothstep(.025,.105,abs(d-.205));
    ao *= mix(.95,1.-.68*punch,resolve);
    slope -= hole*(1.15*bevel*resolve);
    rough += .064*punch*resolve;
    base *= vec3f(1.14,1.03,.96);
  }
  if (seat || id == 18) {
    // Welt and a narrow blind seam follow the backrest and headrest.
    let width = select(.156,.109,p.y > .99);
    let seam = abs(across-width+max(0.,shoulder-.112)*.14);
    let crease = 1.-smoothstep(.001,.012,seam);
    let edge = 1.-smoothstep(.003,.032,abs(across-.18));
    ao *= 1.-.4*crease-.19*edge;
    rough += .06*max(crease,edge);
    thread = (1.-smoothstep(.0006,.0025,abs(seam-.005))) * (.54+.4*cos(p.y*860.));
    thread *= 1.-smoothstep(.001,.004,pixel);
    if (p.y < .98 && n.x > .65) {
      let channel = cos((across+.24*shoulder*shoulder)*115.);
      ao *= .89+.105*channel;
      slope.x += .048*sin((across+.24*shoulder*shoulder)*115.);
    }
  }
  if (rim || brow) {
    let u = select(p.x,st.x,rim);
    let path = select(p.z+.201+.016*pow(saturate(abs(p.x-select(.074,-.335,p.x<-.09))/
                   select(.131,.212,p.x<-.09)),3.),abs(st.y)-.0107,rim);
    let d = abs(path);
    let welt = 1.-smoothstep(.0004,.0036,d);
    let aa = clamp(pixel*.45,.00012,.001);
    let stitch = 1.-smoothstep(.00053-aa,.00073+aa,d);
    let pitch = abs(fract(u/.006-.12)-.5);
    thread = stitch*(1.-smoothstep(.228,.4,pitch))*(1.-smoothstep(.0016,.0032,pixel));
    ao *= 1.-.44*welt;
    rough += .06*welt;
    slope.y += sign(path)*welt*.18;
  }
  let contrast = vec3f(.55,.226,.069);
  base = mix(base,contrast,thread*.79)*(1.+relief)*ao;
  ao *= 1.-.30*valley;
  let edge = pow(saturate(1.-mu),3.);
  let sky = .24+.76*saturate(.52+.48*n.y);
  let fibre = (select(.027,.039,suede)+.008*palm)*edge + .004;
  var bounce = (base*select(.49,.72,dark) + vec3f(.9,.96,1.)*fibre*ao)*sky;
  // The headrest and the parcel shelf mask different parts of the sky.
  // Attenuate indirect light and the local window fill in the upholstery,
  // before the separate solar glass draw adds its reflection.
  var open = 1.;
  if (seat) {
    let back = smoothstep(.16,.76,n.x);
    let neck = (1.-smoothstep(.112,.172,across))*(1.-smoothstep(.008,.052,abs(p.y-.979)));
    let lower = 1.-smoothstep(.765,.934,p.y);
    let bolster = 1.-smoothstep(.001,.028,abs(across-.155));
    let cushion = 1.-smoothstep(.94,1.008,p.y);
    open = 1.-back*(.49*neck + cushion*(.36*lower+.18*bolster));
  } else if (dash && id == 16 && p.z >= .699 && p.y <= .819) {
    // The fitted liner uses cabin coordinates (+Z rearward). Two recessed
    // speaker grilles are centred 284 mm either side of the tunnel.
    let x = abs(p.x);
    let grille = length(vec2f(x-.284,p.z-.906));
    let lip = 1.-smoothstep(.112,.148,grille);
    let seatShade = (1.-smoothstep(.70,.963,p.z))*(1.-smoothstep(.135,.288,abs(x-.337)));
    let surround = smoothstep(.43,.58,x);
    open = (1.-.44*lip)*(1.-.38*seatShade)*(1.-.32*surround);
  }
  // Oiled crowns catch a warm sheen where the hide rolls out of sight.
  if (skin) {
    let lit = .35+.65*saturate(.5+.5*n.y);
    bounce += (vec3f(.066,.049,.036)*edge*(1.-.8*valley)
      + vec3f(.0060,.0056,.0052)*polish*smoothstep(.1,.95,n.y))*lit;
  }
  if (lining) {
    // Light enters low, through the windscreen, and dies out over the seats.
    // The raised nap returns it at grazing angles, even with n facing down.
    let front = 1.-smoothstep(-.12,.42,p.z);
    let nape = pow(saturate(1.-mu),2.2);
    bounce = base*(.22+.62*front) + vec3f(.019,.020,.021)*nape*(.35+.75*front);
  }
  return mat4x4f(vec4f(base,rough),vec4f(slope,0.,select(0.,.32,skin)),
    vec4f(bounce*(1.+relief)*open,select(.055,0.,suede)+.026*palm+.075*polish),vec4f(slope*.3*polish,.42-.06*palm-.04*polish,ao*open));
}`)

// Unlined driving gloves in the frame of the hand: Y stacks the fingers
// 20 mm apart, +Z faces the driver, and `right` mirrors X so that the
// fingers always lie outboard. The race suit's palette is kept as a mask
// for its pads, piping and thread, along with its baked occlusion.
const glove = wgslFn(`
fn riveGlove(p: vec3f, n: vec3f, mu: f32, pixel: f32, rgb: vec3f, right: bool,
             grain: texture_2d<f32>, smp: sampler) -> mat4x4f {
  let x = select(-p.x,p.x,right);
  let an = abs(n);
  var st = select(p.zy,p.xy,an.z > an.x);
  if (an.y > max(an.x,an.z)) { st = p.xz; }
  let pebble = textureSampleLevel(grain,smp,st*vec2f(15.,13.4),max(0.,log2(pixel*3700.)));
  let nap = textureSampleLevel(grain,smp,st*vec2f(5.3,6.1)+.23,max(0.,log2(pixel*1500.)));
  let valley = 1.-smoothstep(.16,.58,pebble.b);
  let piping = rgb.g > .075 && rgb.r < .06;
  let thread = rgb.r > .12;
  let pad = smoothstep(.014,.027,rgb.g);
  var occlusion = clamp(rgb.g/mix(.0091,.036,pad),.42,1.);
  var base = mix(vec3f(.0235,.0160,.0118),vec3f(.0330,.0208,.0140),pad);
  if (piping) { base = vec3f(.215,.080,.030); occlusion = clamp(rgb.g/.17,.42,1.); }
  if (thread) { base = vec3f(.235,.150,.082); occlusion = 1.; }
  let hide = !piping && !thread;
  // Hide polished over the bones and dull where it creases.
  base *= (1.+.34*(nap.b-.62))*(1.-.30*valley);
  var slope = (pebble.rg-vec2f(.502))*.40 + (nap.rg-vec2f(.502))*.10;
  var rough = .37+.13*valley-.08*(nap.b-.62);
  var stitch = 0.;
  var crown = 0.;
  if (hide) {
    let along = (p.y-.033)/.02;
    // Seams are planes of constant Y. Drop them where the hide lies flat in
    // that plane, or a single thread would spread over the whole knuckle.
    let steep = 1.-smoothstep(.42,.72,an.y);
    let hand = steep*smoothstep(-.016,-.004,x)*smoothstep(-.042,-.034,p.y)*(1.-smoothstep(.040,.047,p.y));
    crown = hand*(.5+.5*cos(6.283185*along));
    // A welt between two fingers, saddle stitched along both edges.
    let gap = abs(fract(along)-.5)*.02;
    let aa = clamp(pixel*.5,.00012,.0012);
    let welt = hand*(1.-smoothstep(.0004,.0019+aa,gap));
    let pitch = abs(fract((x+p.z)/.0038)-.5);
    let offset = (fract(along)-.5)*.02;
    stitch = hand*(1.-smoothstep(.00025,.0004+aa,abs(offset-.0027)))*(1.-smoothstep(.22,.38,pitch))
      *(1.-smoothstep(.0009,.0024,pixel));
    occlusion *= 1.-.55*welt;
    rough += .10*welt;
    slope.y += .20*welt*sign(fract(along)-.5);
    // Small ventilation holes, on the panels between the finger welts only.
    let grid = st/.0050;
    let hole = fract(grid+vec2f(.5*f32(i32(floor(grid.y))&1),0.))-.5;
    let d = length(hole);
    let resolve = 1.-smoothstep(.0009,.0026,pixel);
    let field = hand*smoothstep(.0042,.0056,gap)*(1.-.8*pad);
    let punch = (1.-smoothstep(.07,.16,d))*field;
    occlusion *= mix(1.-.03*field,1.-.58*punch,resolve);
    slope -= hole*(.6*(1.-smoothstep(.03,.09,abs(d-.17)))*resolve*field);
    base = mix(base,vec3f(.215,.128,.062),stitch*.85);
    rough += .10*stitch-.055*crown;
  }
  // The windscreen lights the hand from above. Oiled crowns return it as a
  // narrow edge before the hide turns out of sight.
  let sky = .22+.78*saturate(.48+.52*n.y);
  let edge = pow(saturate(1.-mu),3.);
  let roll = smoothstep(.30,.92,n.y);
  let gleam = .0008+.0165*roll*roll+.0085*crown*smoothstep(-.1,.6,n.y)+.080*edge;
  let bounce = (base*.52+vec3f(.96,.97,1.)*gleam*(1.-.62*valley))*sky*occlusion;
  return mat4x4f(vec4f(base*occlusion,rough),vec4f(slope,0.,0.),
    vec4f(bounce,select(.04,.26,hide)),vec4f(slope*.35,.37+.12*valley,occlusion));
}`)

// 2 over, 2 under. Alternating tows catch the sky in orthogonal
// directions; the resin above them carries an uninterrupted reflection.
const carbon = wgslFn(`
fn riveTwill(st: vec2f, pixel: f32, mu: f32) -> mat4x4f {
  let grid = st/.0034;
  let diag = fract(dot(floor(grid),vec2f(.25)));
  let warp = diag < .5;
  let coord = select(grid.y,grid.x,warp);
  let arc = 6.283185*coord;
  let resolved = 1.-smoothstep(.0006,.0025,pixel);
  let tow = (.5-.5*cos(arc))*select(.63,1.,warp);
  let band = cos(dot(grid,vec2f(1.570796)))*(1.-smoothstep(.002,.006,pixel));
  let yarn = .45 + (tow-.4)*resolved + .22*band;
  let slope = select(vec2f(0.,1.),vec2f(1.,0.),warp)*sin(arc)*resolved*.058;
  let base = vec3f(.009,.013,.017)*(.62+1.4*yarn);
  return mat4x4f(vec4f(base,.39-.09*yarn),vec4f(slope,.39,.2),
    vec4f(base*(1.-mu)*.34,.43),vec4f(0.,0.,.205,.83));
}`)

// The front housings are part of the fittings draw. Match the canted
// LED frame used below, without adding a separate mesh or depth pass.
const projector = wgslFn(`
fn riveProjector(p: vec3f, eye: vec3f, pixel: f32, fog: bool, drive: f32) -> mat4x4f {
  let axis = normalize(select(vec3f(-1.,.26,.347),vec3f(-1.,0.,.092),fog));
  let u = normalize(vec3f(-axis.z,0.,axis.x));
  let v = cross(u,axis);
  let origin = select(vec3f(-2.15,.5237,.6862),vec3f(-2.2515,.305,.3922),fog);
  let offset = vec3f(p.xy,abs(p.z))-origin;
  let q = vec2f(dot(offset,u),dot(offset,v));
  let r = length(q);
  let ray = vec3f(eye.xy,eye.z*sign(p.z));
  let cup = q - vec2f(dot(ray,u),dot(ray,v))*.011;
  let d = length(cup);
  let visibility = 1.-smoothstep(.0015,.0048,pixel);
  let ridges = cos(select(d*956.,q.x*698.,fog))*visibility;
  let arc = q.y-.016+q.x*q.x*7.;
  let sky = exp2(-11700.*arc*arc-900.*q.x*q.x);
  let mask = 1.-smoothstep(.003,.012,abs(r-.049));
  let bezel = 1.-smoothstep(.113,.122,r);
  let core = 1.-smoothstep(.011,.044,d);
  let light = drive/(drive+2.);
  var fill = vec3f(.115,.19,.27)*(.3+.23*ridges+1.4*sky+core*light);
  fill += vec3f(.63,.77,.9)*(.28*sky+.14*core);
  fill *= (.42+.58*bezel)*(1.-.84*mask);
  if (fog) {
    fill = vec3f(.56,.164,.012)*(.59+.22*ridges+.41*sky+.22*core);
  }
  return mat4x4f(vec4f(.018,.031,.046,.2), vec4f(.032*ridges,0.,.45,0.),
    vec4f(fill,.81), vec4f(0.,0.,.119,1.));
}`)

const fittings = wgslFn(`
fn riveFittings(p: vec3f, n: vec3f, mu: f32, pixel: f32, rgb: vec3f, f: vec4f,
                tag: vec4f, eye: vec3f, drive: f32, grain: texture_2d<f32>, smp: sampler) -> mat4x4f {
  let id = i32(round(tag.x*255.));
  let frame = i32(round(tag.y*255.));
  let body = frame == 0;
  let wheel = frame == 1;
  let side = abs(p.z);
  if (body && (id == 2 || id == 4 || id == 25)) {
    var layers = riveLacquer(p,n,mu,pixel,rgb,false,true,grain,smp);
    layers[1].z = f.x;
    return layers;
  }
  if (frame == 7 || frame == 8) {
    return riveProjector(p,eye,pixel,frame == 8,drive);
  }
  if (frame == 4) { return riveGlove(p,n,mu,pixel,rgb,tag.z > .5,grain,smp); }
  if ((id >= 16 && id <= 19) || frame == 5 || (frame == 2 && id == 10)) {
    return riveHide(p,n,mu,pixel,rgb,id,frame,grain,smp);
  }
  if (body && id == 8 && (p.y < .22 || (p.y < .48 && side > .84))) {
    let vertical = select(p.xy,p.zy,abs(n.x)>abs(n.z));
    var twill = riveTwill(select(vertical,p.xz,abs(n.y)>.52),pixel,mu);
    // Warm road film below the sill, densest just aft of the front tyre.
    let wake = 1.-smoothstep(.02,.85,abs(p.x+.89));
    let film = (1.-smoothstep(.115,.24,p.y))*(.62+.38*wake);
    twill[0] += vec4f(.0028,.0021,.0013,.042)*film;
    twill[3].z += .038*film;
    // The splitter behind the tail is unlacquered, so it stays under the
    // paint instead of holding a bright strip of sky above the road.
    let raw = smoothstep(1.9,1.95,p.x);
    twill[0].a += .17*raw;
    twill[1].z *= 1.-.6*raw;
    twill[2].w *= 1.-.82*raw;
    return twill;
  }
  var base = rgb;
  var metal = f.x;
  var rough = f.y;
  var coat = f.z;
  var slope = vec2f(0.);
  var brush = 0.;
  var fill = vec3f(0.);
  var ao = 1.;
  if (wheel && (id == 11 || id == 12 || id == 10)) {
    let radius = length(p.xy);
    let tread = smoothstep(.312,.339,radius);
    let radial = radius*3350.;
    let visible = 1.-smoothstep(.00045,.0013,pixel);
    let grit = textureSampleLevel(grain,smp,p.xy*12.,max(0.,log2(pixel*3072.)));
    let dust = tread*smoothstep(.058,.103,side);
    // Three rain channels and angled shoulder blocks across the crown.
    let crown = smoothstep(.335,.343,radius);
    let theta = atan2(p.y,p.x);
    let block = 1.-smoothstep(.0035,.011,pixel);
    let channel = smoothstep(.70,.93,cos(side*136.6))*(1.-smoothstep(.102,.112,side));
    let sipe = smoothstep(.80,.96,cos(theta*68.+side*46.))*smoothstep(.060,.074,side);
    let cut = crown*block*max(channel,sipe*.8);
    slope = (grit.rg-.502)*.13 + vec2f(0.,.047*sin(radial)*visible);
    // Warm, sun-baked compound. The worn tread is a shade paler than the wall.
    base = vec3f(.0190,.0165,.0142)*(.82+visible*.105*cos(radial)+.17*grit.b)
      + vec3f(.0125,.0112,.0098)*(.25*tread+.55*dust);
    base *= 1.-.82*cut;
    ao = 1.-.75*cut;
    // Matte rubber scatters a little low sky into the open arch. Keep it
    // neutral and well under the paint, or the tyre reads as a mud flap.
    let band = 1.-smoothstep(.35,.85,abs(n.z));
    fill = vec3f(.0158,.0153,.0147)*(.10+.90*band*tread)*(.62+.55*grit.b)*(1.-.88*cut);
    rough = .88-.043*tread+(grit.a-.5)*.035;
    metal = 0.;
  } else if (body && (id == 9 || id == 10) && p.y > .80 && p.x > -.68 && p.x < 1.05 && side < .665
             && n.y < .45 && n.z*sign(p.z) < .35) {
    // The same trim carries the windscreen header and the pillars. Wrap its
    // cabin side in charcoal suede instead of leaving a black outline.
    let nap = textureSampleLevel(grain,smp,select(p.xz,p.xy,abs(n.z)>.6)*19.,max(0.,log2(pixel*4864.)));
    let front = 1.-smoothstep(-.12,.42,p.x);
    let nape = pow(saturate(1.-mu),2.2);
    base = vec3f(.029,.029,.031)*(.62+.58*nap.b);
    slope = (nap.rg-.502)*.11;
    rough = .86;
    metal = 0.;
    coat = 0.;
    fill = base*(.24+.62*front)+vec3f(.019,.020,.021)*nape*(.35+.75*front);
  } else if (id == 9 || id == 10) {
    ao = select(.73,.41,id == 9);
    base *= ao;
    rough = select(.68,.9,id == 9);
    metal = 0.;
  } else if (id == 3 || id == 5 || id == 6 || id == 7 || id == 8 || (wheel && id == 4)) {
    let gold = id == 3 || (wheel && id == 4);
    let bright = id == 5;
    let cut = select(p.zy,p.xy,abs(n.z)>.65);
    let tool = select(cut,vec2f(length(p.xy),p.z),wheel);
    let scratches = textureSampleLevel(grain,smp,tool*vec2f(2.,11.),max(0.,log2(pixel*2816.)));
    let grainDepth = (scratches.a-.5)*(1.-smoothstep(.0004,.0016,pixel));
    slope.y = grainDepth*.056;
    brush = select(.42,.285,bright);
    rough = select(.273,.187,bright)+grainDepth*.103;
    metal = max(.79,metal);
    if (gold) { rough += .026; brush = .49; }
    let rim = saturate(1.-(1.-tag.z)*(.22/.036));
    // Keep the rolled outer edge bright. Carbon builds inside the first
    // 36 mm of the bore, leaving a narrow amber/violet transition.
    let pipe = select(0.,1.,body && bright && p.x>1.9 && p.y<.33 && tag.z>.004);
    let depth = (1.-tag.z)*.22;
    let lip = pipe*(1.-smoothstep(.0030,.0085,depth));
    let soot = tag.w*smoothstep(.0045,.014,depth);
    // Smoked titanium behind a narrow polished roll.
    base = mix(base,mix(vec3f(.150,.128,.118),vec3f(.43,.40,.36),lip),pipe);
    rough = mix(rough,mix(.34,.20,lip),pipe);
    // The bezels sink into the panel instead of outlining each lamp.
    let bezel = select(0.,1.,body && bright && p.x>2.03 && p.y>.44 && p.y<.66 && side>.37);
    base *= 1.-.80*bezel;
    if (rim > 0. || soot > 0.) {
      let heat = smoothstep(.06,.94,rim);
      let oxide = riveFilm(mu,mix(42.,85.,heat),2.16);
      let stain = mix(vec3f(1.,.73,.37),vec3f(.54,.51,.86),smoothstep(.52,.97,heat));
      base *= mix(vec3f(1.),stain*(.84+.25*oxide)*1.25,heat*(.80+.13*tag.w)*(1.-.35*lip));
      base = mix(base,vec3f(.0021,.0018,.0016),soot);
      rough += .48*soot;
      metal *= 1.-.91*soot;
      ao *= 1.-.96*soot;
      coat *= 1.-soot;
    }
    if (body && id == 7 && (p.x > 2. || p.x < -2.)) {
      let grille = p.zy*vec2f(81.,83.);
      let d = length(fract(grille + vec2f(.5*f32(i32(floor(grille.y))&1),0.))-.5);
      let vent = mix(.36,1.-smoothstep(.19,.42,d),1.-smoothstep(.002,.007,pixel));
      let lip = smoothstep(-.55,.8,n.y);
      ao = (.75+.25*lip)*(1.-.67*vent);
      rough += .17*vent;
      base *= ao;
      slope.y += .09*(lip-.5);
    }
    // Broad reflection from the window opening on shadowed bezels and
    // lettering. Keep the angular lobe in the physical lighting model.
    let hardware = frame >= 2 || (abs(p.x+.15)<.08 && p.y>.68);
    // The three console bezels and the armrest rockers are in cabin
    // axes. The lever and dial surrounds use the native coachwork axes.
    let switches = frame == 3 && ((abs(p.x+.088)<.04 && p.y>.7 && abs(p.z+.16)<.045) ||
      (abs(p.x)>.53 && p.y<.665));
    let dials = body && hardware && side<.21 && p.y<.85;
    let lever = body && abs(p.x-.05)<.035 && side<.036 && p.y>.51 && p.y<.73;
    if (switches || dials || lever) {
      let wipe = select(p.z,p.x,switches) + .29*p.y;
      let streak = sin(wipe*382.)*(1.-smoothstep(.001,.006,pixel));
      rough -= .029+.012*streak+.015*grainDepth;
    }
    let badge = body && bright && p.x>2.12 && side<.33 && abs(p.y-.56)<.05;
    let stripe = smoothstep(-.38,.83,n.y);
    fill = base*(.018+.056*stripe)*ao*(1.-pipe)*(1.-bezel);
    if (body && id == 7) { fill += base*(.04+.19*stripe); }
    if (hardware || badge) {
      // Wide and narrow window reflections on the turned bezels. The
      // convex section passes through both, with a dark line between.
      let y = n.y*mu*2. - .31;
      let window = smoothstep(.24,.57,y)*(1.-smoothstep(.67,1.12,y));
      let edge = 1.-smoothstep(.017,.19,abs(y+.12));
      let brushed = .064 + .052*stripe + .43*window + .091*edge;
      fill += base*brushed*(1.+grainDepth*.42);
    }
    if (badge) {
      let horizon = .55+.019*p.z;
      fill += base*mix(.041,.47,smoothstep(horizon-.003,horizon+.018,p.y));
    }
  }
  return mat4x4f(vec4f(base,rough),vec4f(slope,metal,brush),
    vec4f(fill,coat),vec4f(0.,0.,f.w,ao));
}`, [lacquer, hide, glove, carbon, projector])

const baseNormal = negateOnBackSide(normalViewGeometry)
const facing = dot(baseNormal, positionViewDirection).abs().saturate()
const localEye = transpose(mat3(highpModelViewMatrix)).mul(positionViewDirection)
const footprint = fwidth(positionGeometry).length().mul(.58).max(.00001)
const variance = smoothstep(.015, .35, fwidth(baseNormal).length())

function finishMaterial(material, stage, map, headlamp) {
  const p = positionGeometry, n = normalGeometry
  const tile = texture(map)
  let layers
  if (headlamp) {
    layers = fittings(p, n, facing, footprint, attribute('color', 'vec3'), attribute('finish', 'vec4'),
      attribute('craft', 'vec4'), localEye, headlamp, tile, sampler(tile)).toVar()
  } else if (material.name.startsWith('16 ')) {
    // The relocatable parcel shelf shares geometry with the original dash.
    layers = hide(p, n, facing, footprint, materialColor.rgb, 16, BODY, tile, sampler(tile)).toVar()
  } else {
    layers = lacquer(p, n, facing, footprint, materialColor.rgb, true, frontFacing, tile, sampler(tile)).toVar()
  }
  const pigment = layers[0], micro = layers[1], sky = layers[2], coat = layers[3]
  const axis = headlamp ? tangentView : highpModelViewMatrix.mul(vec4(.59, 0, 1, 0)).xyz
  const across = baseNormal.cross(axis)
  const along = across.cross(baseNormal)
  const tilt = slope => baseNormal.add(along.mul(slope.x)).add(across.mul(slope.y)).normalize()
  material.vertexColors = false
  material.colorNode = pigment.rgb
  material.metalnessNode = micro.z
  material.normalNode = tilt(micro.xy)
  material.clearcoatNormalNode = tilt(coat.xy)
  material.clearcoatNode = sky.a
  // Metallic paint is mostly reflection. In a narrow street the walls take
  // the sky from both lobes, and the enamel falls to a dark bottle green.
  const open = headlamp ? null : stage.skylight.openness
  material.aoNode = open ? coat.w.mul(open.mul(.30).add(.70)) : coat.w
  // Broaden both lobes with the normal cone within a screen pixel. Three's
  // physical GGX model handles DFG multi-scatter compensation for direct
  // and environment light, also for the anisotropic tangent/bitangent pair.
  material.roughnessNode = pigment.a.add(variance.mul(.084)).min(1)
  material.clearcoatRoughnessNode = coat.z.max(.044).add(variance.mul(.139)).min(1)
  if (headlamp) material.anisotropyNode = vec2(micro.w, 0)
  // Only the reverse of the painted roof belongs to the cabin.
  const shell = open && !material.name.startsWith('16 ')
  const local = shell ? sky.rgb.mul(frontFacing.select(open.pow2().mul(.34).add(.10), 1)) : sky.rgb
  let fill = local.mul(stage.ambientGain)
  const dials = stage.player?.userData.dialLight
  if (dials) {
    const inside = shell ? frontFacing.select(0, 1) : 1
    fill = fill.add(pigment.rgb.mul(coat.w).min(.20).add(.026).mul(dialSpill(dials)).mul(inside))
  }
  material.outputNode = vec4(output.rgb.add(fill), output.a)
}

// The inner carmine and amber optics are on a different axis from the
// outer pair. Project into their actual tangent planes, including toe-out.
// Move only the virtual reflector, leaving the moulded prisms on the dome.
const tail = wgslFn(`
fn riveTail(q: vec2f, ray: vec3f, px: f32, id: i32, drive: f32, daylight: f32) -> mat2x3f {
  let r = length(q);
  let amber = id == 22;
  // Bend the sight line into the moulded cover, then intersect the bowl
  // z = -D(1-s*s). Everything below lies on that recessed surface.
  let into = refract(-ray,normalize(vec3f(q*.34,1.)),.667);
  let slope = into.xy/max(.35,-into.z);
  let D = .92;
  let b = max(.18,1.+2.*D*dot(q,slope));
  let c = D*max(0.,1.-r*r);
  let t = 2.*c/(b+sqrt(b*b+4.*D*dot(slope,slope)*c));
  let hit = q+slope*t;
  let s = length(hit);
  let theta = atan2(hit.y,hit.x+1e-6);
  let n = normalize(vec3f(-2.*D*hit,1.));
  let fine = 1.-smoothstep(.05,.16,px);
  let steps = .5+.5*cos(s*44.)*fine;
  let vanes = .5+.5*cos(theta*26.)*fine*smoothstep(.2,.4,s);
  // The lower half of the parabola faces the sky. The upper half and the
  // sleeve around it stay black, which is what reads as depth.
  let sky = pow(saturate(dot(n,vec3f(0.,.83,.56))),2.2);
  let well = 1.-smoothstep(.80,.93,s);
  let mirror = (.018+.62*sky*(.62+.38*steps)*(.72+.28*vanes))*well;
  let tint = select(vec3f(.80,.0065,.011),vec3f(.92,.17,.006),amber);
  let glass = pow(tint,vec3f(1.+.35*t));
  // Edge-lit annulus on the bowl, with its individual emitters resolved
  // up close, and a compact filament suspended ahead of the vertex.
  let soft = min(.16,px*.7);
  let ring = 1.-smoothstep(.026,.058+soft,abs(s-.71));
  let emitters = 1.+.30*cos(theta*30.)*fine;
  let focus = q+slope*.40;
  let d2 = dot(focus,focus);
  let w = .115+.45*soft;
  let core = exp(-d2/(w*w))*(.0132/(w*w));
  let halo = exp(-d2/.17);
  let power = drive/(drive+2.4);
  let run = max(power,select(.085,.008,amber));
  let gasket = 1.-smoothstep(.90-px*.5,.97+px*.5,r);
  var light = glass*(ring*emitters*2.7*run + halo*.85*power + .10*power*mirror);
  light += mix(tint,vec3f(1.,.50,.24),.10+.62*smoothstep(.05,.5,power))*core*(4.8*power+select(.55,.0,amber));
  light += glass*mirror*daylight*select(.34,.13,amber);
  // Fresnel return of the smooth outer cover, strongest around the dome.
  let mu = saturate(dot(normalize(vec3f(q*.42,1.)),ray));
  let f = .035+.965*pow(1.-mu,5.);
  let dome = q*.39+ray.xy*.34;
  let arc = dome.y-.319+.64*dome.x*dome.x;
  let glint = exp2(-900.*arc*arc-9.*dome.x*dome.x);
  light += vec3f(.72,.86,1.)*daylight*(f*.42+glint*.30);
  return mat2x3f(glass*.05*mirror*gasket, light*gasket);
}`)

const reflector = wgslFn(`
fn riveOptic(p: vec3f, eye: vec3f, id: i32, drive: f32, daylight: f32) -> mat3x3f {
  let rear = p.x > 0.;
  let outer = abs(p.z) > .596;
  let fog = !rear && abs(p.z) < .51;
  let side = sign(p.z);
  let origin = select(
    select(vec3f(-2.15,.5237,.6862),vec3f(-2.256,.305,.3926),fog),
    select(vec3f(2.1721,.5522,.4875),vec3f(2.1251,.5521,.7083),outer), rear);
  let axis = normalize(select(select(vec3f(-1.,.26,.347),vec3f(-1.,0.,0.),fog),
    vec3f(1.,.03,select(.117,.244,outer)),rear));
  let u = normalize(vec3f(-axis.z,0.,axis.x));
  let v = cross(u,axis);
  let basis = mat3x3f(u,v,axis);
  let mirror = vec3f(1.,1.,side);
  let ray = transpose(basis)*(eye*mirror);
  let radius = select(select(.125,.067,fog),.09,rear);
  var q = (transpose(basis)*(p*mirror-origin)).xy/radius;
  if (!rear && id == 22 && !fog) {
    q = (abs(p.zy)-vec2f(.688,.356))/vec2f(.096,.012);
  }
  let r = length(q);
  let px = max(.0001,length(fwidth(q)));
  let width = min(.085,px*.52);
  if (rear) {
    let lamp = riveTail(q,ray,px,id,drive,daylight);
    return mat3x3f(lamp[0],lamp[1],(basis*vec3f(q*.24,0.))*mirror);
  }
  let cup = q - ray.xy/max(.54,ray.z)*(.22*saturate(1.-r*r));
  let d = length(cup);
  let theta = atan2(cup.y,cup.x+1e-6);
  let facets = 1.-smoothstep(.07,.2,px/max(d,.01));
  let spokes = cos(18.*theta)*facets;
  let rings = 1.-smoothstep(.04,.135,px);
  let fresnel = cos(39.27*r)*rings;
  let flute = cos(34.*d + .85*spokes)*rings;
  let cut = smoothstep(.44-width,.48+width,r)*(1.-smoothstep(.49-width,.53+width,r));
  let well = smoothstep(.045,.35,d)*(1.-smoothstep(.32,.54,d));
  let corona = 1.-smoothstep(.022,.114+width,abs(r-.815));
  let gasket = 1.-smoothstep(.89-width,.976+width,r);
  let bevel = 1.-smoothstep(.006,.026+width,abs(r-.906));
  let dome = q*.39 + ray.xy*.34;
  let arc = dome.y-.319+.64*dome.x*dome.x;
  let glint = exp2(-570.*arc*arc-8.*dome.x*dome.x);
  let core = .405-.135*q.y+.17*flute+.26*spokes+.225*fresnel+.62*well;
  let pattern = max(.038,core+.96*corona-.66*cut);
  let amber = id == 22;
  let red = id == 23 || id == 24;
  let tint = select(select(vec3f(1.,.85,.61),vec3f(1.,.184,.006),amber),
                    vec3f(1.,.006,.009),red);
  let power = drive / (drive + select(2.7,3.8,id==23));
  let base = tint*select(.47,.245,red)*pattern*gasket;
  let idle = select(.092,.16,amber);
  let light = tint*(idle*pattern + power*(.12+pattern*.74) + .177*corona)*gasket;
  let sky = vec3f(.76,.87,1.)*daylight*(.21*glint+.088*bevel)*gasket;
  let bend = (basis*vec3f(q*(.21+.047*fresnel),0.))*mirror;
  return mat3x3f(base,light+sky,bend);
}`, [tail])

function lensMaterial(m, stage) {
  m.userData.opticId = parseInt(m.name, 10)
  const id = materialReference('userData.opticId', 'int')
  // The red optics wake with the dusk, ahead of the driver's own switch.
  const { dusk, night } = stage.optics
  const running = id.greaterThan(22).select(dusk.max(night).mul(1.5), 0)
  const optic = reflector(positionGeometry, localEye, id,
    materialReference('emissiveIntensity', 'float').max(running), stage.ambientGain).toVar()
  const dome = highpModelViewMatrix.mul(vec4(optic[2], 0)).xyz
  m.colorNode = optic[0]
  m.emissiveNode = optic[1]
  m.metalness = .085
  m.roughnessNode = variance.mul(.12).add(.24)
  m.clearcoat = 1
  m.clearcoatNormalNode = baseNormal.add(dome).normalize()
  m.clearcoatRoughnessNode = variance.mul(.14).add(.055)
  m.userData.opticalLens = true
}

// Each of the five discs is the mouth of a well, 10 mm deep. Follow the eye
// down to the printed plate, or to the turned wall beside it, and up again
// to a needle standing clear of the scale. All shadows are cast in the
// plate's own plane. `view` points to the eye along right, up and out, and
// every length is a fraction of the 51.5 mm opening.
const dial = wgslFn(`
fn riveDial(q: vec2f, view: vec3f, sweep: vec4f, index: i32, px: f32, glow: f32, day: f32,
            print: texture_2d<f32>, smp: sampler) -> vec3f {
  let amber = vec3f(1.,.50,.16);
  let eye = view.xy/max(view.z,.3);
  let depth = .20;
  let at = q-eye*depth;
  let r = length(at);
  let mouth = length(q);
  let floorAt = at*min(1.,.985/max(r,.001));
  let c = textureSampleLevel(print,smp,vec2f((f32(index)+.5+floorAt.x*.5)/5.,.5+floorAt.y*.5),0.).rgb;
  let bright = max(c.r,max(c.g,c.b));
  let ink = smoothstep(.09,.36,bright);
  let spin = atan2(at.y,at.x)-1.25-1.4*(eye.x-eye.y);
  let sun = pow(abs(cos(spin)),14.)*smoothstep(.06,.3,r);
  // The leather brow shades the top of the well. Daylight falls from above.
  let lip = smoothstep(.66,1.12,length(at+vec2f(.04,.17)));
  let crease = smoothstep(.76,1.,r);
  let level = .24+.76*saturate(day*1.3);
  var plate = c*(1.+1.3*sun*(1.-ink))*(1.-.80*lip)*(1.-.52*crease)*level;
  // After dusk a ring of lamps behind the lip grazes the engine turning.
  let ring = .17+.80*exp(-4.6*max(0.,1.-r));
  let lamp = c*ink*vec3f(1.04,.80,.49)*(.80+.24*r)
    + (c*(1.-ink)*(1.1+2.6*sun)+vec3f(.0035))*amber*ring*2.1;
  plate = mix(plate,lamp*(1.-.30*lip),glow);
  let hasHand = index != 2;
  let angle = select(select(select(sweep.w,sweep.z,index == 3),sweep.y,index == 1),sweep.x,index == 0);
  let dir = vec2f(cos(angle),sin(angle));
  let perp = vec2f(-dir.y,dir.x);
  if (hasHand) {
    let s = at+vec2f(-.030,.072);
    let u = clamp(dot(s,dir),-.14,.82);
    let off = length(s-dir*u)-mix(.020,.007,saturate(u/.82));
    let umbra = max(1.-smoothstep(-.006,.044,off),1.-smoothstep(.07,.15,length(s)));
    plate *= 1.-umbra*mix(.86,.66,glow);
  }
  // Satin wall. Its lower half looks up at the windows, the rest is dark.
  let low = .5-.5*at.y/max(r,.001);
  let wall = vec3f(.060,.063,.066)*(.10+.95*low*low)*level*(1.-.7*glow)
    + amber*glow*(.030+.17*exp(-9.*max(0.,r-.985)));
  var shade = mix(plate,wall,smoothstep(.978-px,.992+px,r));
  if (hasHand) {
    let top = q-eye*depth*.40;
    let u = dot(top,dir);
    let v = dot(top,perp);
    let w = mix(.0205,.0075,saturate(u/.82));
    let hand = 1.-smoothstep(-px*.6,px*.6,max(abs(v)-w,max(u-.82,-u-.14)));
    // A roof-shaped section: one flank takes the light, one keeps its colour.
    let flank = smoothstep(-.25,.25,v/w*sign(perp.y+.0001));
    let paint = vec3f(.98,.135,.046)*mix(.46,1.05,flank)+vec3f(.10,.075,.05)*flank;
    shade = mix(shade,paint*mix(level,1.,glow),hand);
    let boss = q-eye*depth*.24;
    let hub = length(boss);
    let up = .5+.5*dot(boss/max(hub,.001),vec2f(-.36,.93))*smoothstep(.0,.05,hub);
    let dome = mix(vec3f(.006,.007,.008),vec3f(.088,.090,.092),up*up)*mix(level,.8,glow);
    shade = mix(shade,dome,1.-smoothstep(.088-px,.088+px,hub));
    let gilt = vec3f(.80,.46,.15)*(.16+.98*up*up);
    shade = mix(shade,gilt*mix(level,.8,glow),1.-smoothstep(.046-px,.046+px,hub));
  }
  // Domed sapphire over the mouth. It mirrors the two side windows behind
  // the driver, bent by the curvature, and the pale lining between them.
  let n = normalize(vec3f(q*.31,1.));
  let v3 = normalize(view);
  let mirror = 2.*dot(n,v3)*n-v3;
  let fresnel = .040+.96*pow(1.-saturate(dot(n,v3)),5.);
  let side = vec2f(abs(mirror.x+.10)-.42,mirror.y-.23-.18*mirror.x*mirror.x);
  let pane = (1.-smoothstep(.13,.24,abs(side.x)))*(1.-smoothstep(.09,.20,abs(side.y)));
  let sky = vec3f(.80,.91,1.)*day*(fresnel+.016)*(3.1*pane+.24);
  let chamfer = smoothstep(.945,.965,mouth)*(1.-smoothstep(.985,1.,mouth));
  let edge = chamfer*(vec3f(.075,.082,.088)*day*(.3+.9*saturate(.5+.5*q.y))+amber*glow*.055);
  return shade*(1.-fresnel)+(sky+edge)*(1.-.7*saturate(bright*ink));
}`)

export function sapphireDials(map, stage, { glow, pointers }) {
  const m = new T.MeshBasicNodeMaterial({ map, toneMapped: false })
  const at = uv().x.mul(5)
  const q = vec2(at.fract(), uv().y).mul(2).sub(1)
  // The cluster leans back by atan(.37), like the original bezels.
  const eye = vec3(localEye.x, dot(localEye, vec3(0, .93786, -.34701)), dot(localEye, vec3(0, .34701, .93786)))
  const tile = texture(map)
  m.colorNode = dial(q, eye, pointers, at.floor().toInt().clamp(0, 4), fwidth(uv().y).mul(2).clamp(.001, .2),
    glow, stage.ambientGain, tile, sampler(tile))
  return m
}

// Amber return of the lit cluster on whatever faces it, in the car's own
// frame. The two pods are short line sources: take the nearest point on
// each, so there is no loop over the five dials and no light in the scene.
export function dialSpill({ glow, frame }) {
  const at = uniform(frame).setGroup(renderGroup)
  const axes = transpose(mat3(at))
  const p = axes.mul(positionWorld.sub(at.element(3).xyz)), n = axes.mul(normalWorld)
  const pod = (from, to) => {
    const ray = vec3(p.x.clamp(from, to), .776, -.112).sub(p)
    const r2 = dot(ray, ray).add(.0016)
    const l = ray.mul(r2.inverseSqrt())
    // The dials look back at the driver. Their edge-lit crystals also leak
    // sideways, over the bezels and the hide around them.
    const leaves = dot(l, vec3(0, -.347, -.938)).max(0).mul(.90).add(.095)
    const meets = dot(n, l).mul(.72).add(.28).max(0)
    return leaves.mul(meets).div(r2.mul(26).add(r2.mul(r2).mul(110)).add(.12))
  }
  const flux = pod(-.47, -.201).add(pod(.02, .128).mul(.72))
  return vec3(1, .53, .20).mul(flux.mul(1.7).div(flux.mul(.42).add(1))).mul(glow)
}

// WetStreet adds the local paint return after the material output. Apply a
// hue-preserving shoulder there, before the transport MRT takes its copy.
// Lacquer and chrome carry a real sun glint past the bloom threshold, up to
// 4.5 times diffuse white. Lamp cores stop at 2.9, keeping their hue.
function limitReturns(stage, finishes) {
  const pipeline = stage.renderer.contextNode.value
  const previous = pipeline.getOutput
  pipeline.getOutput = (color, builder) => {
    const shaded = previous(color, builder)
    const m = builder.material
    if (!finishes.has(m)) return shaded
    const peak = shaded.r.max(shaded.g).max(shaded.b).max(.76)
    const excess = peak.sub(.76)
    const room = m.userData.opticalLens ? 2.14 : 3.74
    const gain = excess.mul(room).div(excess.add(room)).add(.76).div(peak)
    return vec4(shaded.rgb.mul(gain), shaded.a)
  }
}

export function dressRive(stage, batches, cabin, mats, resources) {
  const map = grainMap()
  resources.push(map)
  const finishes = new WeakSet()
  const batched = new Set()
  const shell = batches.find(b => b.mesh.parent.name === 'RIVE_37_GT_Surface')
  if (shell) openRearCorners(shell.mesh.parent, shell)
  for (const { mesh, spans } of batches) {
    finishFrame(mesh, spans)
    batched.add(mesh.material)
  }
  // The resident and driver shading claims every surface still named after
  // the race suit. The gloves are cut from the same hide as the rim.
  for (const part of cabin.inside?.parts ?? []) {
    if (!part.name.startsWith('Grip')) continue
    part.material = part.material.clone()
    part.material.name = 'RIVE · gants de conduite'
    resources.push(part.material)
  }
  for (const batch of [cabin.inside, cabin.hardware]) {
    if (!batch) continue
    batch.craft()
    finishFrame(batch.mesh, cabinSpans(batch.parts))
    batched.add(batch.mesh.material)
  }
  // Coachwork may have already promoted the enamel and installed its
  // parallax-corrected environment. Retain the same node and colour object.
  const lamps = { 20: 'Headlamp', 22: 'Amber', 23: 'Lens', 24: 'Brake' }
  stage.player.traverse(mesh => {
    if (!mesh.isMesh) return
    const original = mesh.material
    // Clip-space Z sorting on a reversed-depth camera can shade the
    // street behind the entire cabin. Seed depth with the opaque car in
    // its existing draws. Leave windows, shadows and spray in their passes.
    if (mesh.layers.isEnabled(0) && !original.transparent && mesh.renderOrder === 0)
      mesh.renderOrder = -1
    const id = parseInt(original.name, 10)
    if (id !== 1 && !lamps[id] && mesh.name !== 'Fitted parcel shelf') return
    const node = stage.renderer.library.fromMaterial(original)
    if (!node) return
    if (node !== original) resources.push(node)
    if (lamps[id]) {
      lensMaterial(node, stage)
      mats[lamps[id]] = node
    } else finishMaterial(node, stage, map)
    mesh.material = node
    finishes.add(node)
  })
  const drive = reference('emissiveIntensity', 'float', mats.Headlamp)
  for (const m of batched) {
    // The calipers and arches belong to the steering/body frame. Only
    // surfaces parented to the actual wheel pivots get the rolling exposure.
    m.rollingSurface = attribute('craft', 'vec4').y.mul(255).round().equal(WHEEL)
    finishMaterial(m, stage, map, drive)
    finishes.add(m)
  }
  limitReturns(stage, finishes)
}
