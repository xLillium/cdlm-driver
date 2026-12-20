import { BufferGeometry, Float32BufferAttribute, Group, MathUtils, Vector3 } from 'three'
import { dressDoor } from './vehicle_door_trim.js'

// Sprung body space (metres, +Z aft). Hinge X is unsigned. The near-side
// door swings towards -X. Both mirrors and the driver's hands use this frame.
export const doorSpecs = {
  rive: { hingeX: .826, hingeZ: -.655, angle: 1.08, drop: .465, top: 1.195, rear: .614,
    handle: [.923, .658, .505], latch: [.590, .737, -.033], pull: [.60, .605, .08] },
  clio: { hingeX: .748, hingeZ: -.785, angle: 1.07, drop: .42, top: 1.289, rear: .43,
    handle: [.771, .824, .299], latch: [.657, .672, -.039], pull: [.623, .56, .11] },
}

// Inclusive vertex islands on the supplied GLBs, ordered driver then passenger.
// The islands remain in the original material batches, preserving the Clio's
// UVs and vertex shade, the RIVE's sprayed roundels and the sun depth stream.
// Independent of draw index changes made by the wiper and steering pivots.
const chipie = {
  Paint: [2786,3317, 3318,3844],
  Ink: [994,1078, 1569,1655, 1137,1568, 1716,2146, 4881,5077, 5078,5275],
  Felt: [64,71, 72,79], Liner: [208,691, 692,1179], Trim: [2161,4281, 4282,6397],
  Glass: [0,72, 73,145], Bright: [0,215, 216,429, 1612,1671, 1672,1731],
  Badge_Chipie: [0,33, 34,67], Satin: [216,311, 312,407],
  Upholstery_Watt: [0,24, 25,49], Cabin_detail: [36,83, 84,131],
}
const rive = {
  1: [14018,14329, 14330,14641], // mirror caps
  10: [5556,6281, 6282,7007], // door shut lines and mirror seals
  8: [6714,6746, 6747,6779], 5: [6586,7242, 7243,7899], 6: [944,1135, 1136,1327],
  4: [1967,2110, 2295,2438], 2: [967,1902, 2025,2960], 25: [0,473, 474,947],
  17: [120,239, 1960,2079], // leather armrest
}
// The GT cockpit insert uses body axes. Its belt trim, rocker mounts and
// chrome switches are independent indexed islands interleaved with vents.
const cabinParts = {
  VertexHide: [800,1684,108], CabinMetal: [552,1212,108], CabinBright: [280,776,216],
}
// Chipie has manual regulators. Each handle, knob and tip winds about the
// fixed centre spindle through four turns from the upper to lower stop.
const cranks = { Trim: [3531,3650,5648,5767], Ink: [1425,1496,2003,2074] }

// The GT was drawn as a continuous coachbuilt shell. Follow its rubber
// shut line around the lower door, stopping inside the window reveal.
// Each plane is an inward half-space in the exported frame (+X aft,
// +Y up, +Z left). The two sides share a cut profile.
const belt = (x, y, z) => .614 - .0155 - x
const skin = [
  (x,y,z) => Math.abs(z) - .535,
  (x,y) => y - .224,
  (x,y) => y + .048 * x - .212,
  (x,y) => y + .225 * x - .108,
  (x,y) => y + .73 * x + .24,
  (x,y) => x + .825 - .31 * y,
  (x,y) => x + .757 - .104 * y,
  (x,y) => .475 + .228 * y - x,
  (x,y) => .412 + .345 * y - x,
  (x,y) => .26 + .842 * y - x,
  (x,y) => .132 + 1.36 * y - x,
  (x,y) => y - .08 * x - .196,
]
// Continuous body enamel, frameless side glass, waist seal, chrome and
// inner upholstered bolster respectively. Only the RIVE needs these cuts.
const cuts = {
  1: [0, 9211, skin], 13: [1584,2443, [belt]],
  10: [3312,3611, [belt], 4842,5141], 5: [2592,2891, [belt], 3990,4289],
  16: [480,719, [(x,y) => .496 + .20 * y - x]],
}

function split(geometry, cut, motion) {
  const { position, normal } = geometry.attributes
  const p = Array.from(position.array), n = Array.from(normal.array), index = geometry.index.array
  const [first, last, planes, otherFirst, otherLast] = cut
  const edges = new Map(), moving = new Map(), triangles = []
  // Replay these exact interpolations on the GT's baked exposure field.
  const doorSplits = planes === skin ? [] : null
  const border = doorSplits ? new Set() : null
  const selected = i => (i >= first && i <= last) || (i >= otherFirst && i <= otherLast)
  function vertex(a, b, t) {
    const id = p.length / 3
    doorSplits?.push(a,b,t)
    for (let k = 0; k < 3; k++) {
      p.push(MathUtils.lerp(p[3*a+k], p[3*b+k], t))
      n.push(MathUtils.lerp(n[3*a+k], n[3*b+k], t))
    }
    return id
  }
  function edge(a, b, t, plane) {
    const key = (plane * 65536 + Math.min(a,b)) * 65536 + Math.max(a,b)
    if (!edges.has(key)) edges.set(key, vertex(a,b,t))
    return edges.get(key)
  }
  function duplicate(i) {
    if (!moving.has(i)) moving.set(i, vertex(i,i,0))
    return moving.get(i)
  }
  function fan(polygon) {
    for (let j = 2; j < polygon.length; j++) triangles.push(polygon[0],polygon[j-1],polygon[j])
  }
  function boundary(polygon) {
    let a = polygon.at(-1)
    for (const b of polygon) {
      // Interior edges occur in opposing pairs. The remaining segments
      // describe the measured lip of the detached body in its rest pose.
      if (!border.delete(b*65536+a)) border.add(a*65536+b)
      a = b
    }
  }
  function distance(plane, i) {
    return plane(p[3*i],p[3*i+1],p[3*i+2])
  }
  for (let k = 0; k < index.length; k += 3) {
    const a = index[k], b = index[k+1], c = index[k+2]
    // Narrow phase avoids cutting the bonnet, wheel housings and rear deck.
    if (!selected(a) || !selected(b) || !selected(c) ||
        (planes === skin && (Math.abs(p[a*3]) > .87 || p[a*3+1] > .89))) {
      triangles.push(a,b,c)
      continue
    }
    let polygon = [a,b,c]
    for (let j = 0; j < planes.length && polygon.length; j++) {
      const plane = planes[j]
      const inside = [], outside = []
      let prev = polygon.at(-1), before = distance(plane,prev)
      for (const i of polygon) {
        const d = distance(plane,i)
        if ((before < 0) !== (d < 0)) {
          const v = edge(prev,i,before / (before-d),j)
          inside.push(v)
          outside.push(v)
        }
        if (d >= 0) inside.push(i)
        else outside.push(i)
        prev = i
        before = d
      }
      fan(outside)
      polygon = inside
    }
    if (polygon.length) {
      if (border) boundary(polygon)
      fan(polygon.map(duplicate))
    }
  }
  for (const i of moving.values()) motion[p[3*i+2] > 0 ? 0 : 1].push(i)
  const result = new BufferGeometry()
  if (doorSplits) result.userData.doorSplits = doorSplits
  if (border) result.userData.rim = Array.from(border, edge => [Math.floor(edge/65536),edge%65536])
  result.setAttribute('position', new Float32BufferAttribute(p,3))
  result.setAttribute('normal', new Float32BufferAttribute(n,3))
  result.setIndex(triangles)
  return result
}

// Slide each pane on its curved regulator. Once the lower edge enters the
// door, keep submerged vertices inside the scraper instead of letting the
// leading corner emerge from the inner card. The same vertices are the
// support mesh for cockpit rain.
function lower(spec, x, y, z, drop, out) {
  const clio = spec === doorSpecs.clio
  const beltY = clio ? .875 + .028 * (x+.69)
    : .725 + .145 * Math.max(0,x+.07)**2 + .157 * Math.max(0,-x-.16)**2
  const level = Math.min(y, Math.max(beltY, y - drop * spec.drop))
  const depth = clio ? .2148 + .214 * (y+level-1.76)
    : .05 + .624 * (y+level-1.5) - .302 * x + .848 * x*x
  out.y = level
  out.z = z + Math.sign(z) * (y-level) * depth
}

function stream(mesh, id, spec, resources) {
  const isClio = spec === doorSpecs.clio
  const islands = isClio ? chipie[id] : rive[id]
  const cut = !isClio && cuts[id]
  const cabin = cabinParts[id]
  if (!islands && !cut && !cabin) return
  const glass = id === 13 || id === 'Glass'
  const indices = [[],[]]
  if (islands) for (let i = 0; i < islands.length; i += 2)
    for (let v = islands[i]; v <= islands[i+1]; v++) indices[(i/2)%2].push(v)
  // clioControls already owns the writable streams for console equipment.
  const source = mesh.geometry
  if (cabin) {
    for (let side=0; side<2; side++) {
      const start = 3*cabin[side]
      indices[side].push(...new Set(source.index.array.subarray(start,start+3*cabin[2])))
    }
  }
  const geometry = cut ? split(source, cut, indices) : source.userData.clioControls ? source : source.clone()
  if (geometry !== source) {
    resources.push(geometry)
    mesh.geometry = geometry
  }
  if (glass) geometry.userData = { ...geometry.userData, doorSpec:spec }
  // The door can extend past the bounds of small decal and handle draws.
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius += 1.4
  const frames = indices.map(ids => {
    const rest = {}
    for (const key of ['position','normal','tangent']) {
      const attr = geometry.attributes[key]
      if (!attr) continue
      const data = rest[key] = new Float32Array(ids.length*3)
      for (let j = 0; j < ids.length; j++) {
        const i = ids[j]
        data[3*j] = attr.getX(i)
        data[3*j+1] = attr.getY(i)
        data[3*j+2] = attr.getZ(i)
      }
    }
    return { ids, rest, start: Math.min(...ids), stop: Math.max(...ids)+1 }
  })
  return { mesh, id, frames, glass, cabin, crank:cranks[id], geometry, offset: 0 }
}

const point = new Vector3()
function swing(stream, side, spec, c, s, drop, shift) {
  const lane = side < 0 ? 0 : 1
  const { ids, rest, start, stop } = stream.frames[lane]
  const { geometry, offset, crank, cabin } = stream
  const wind = drop * 8 * Math.PI
  const wc = Math.cos(wind), ws = Math.sin(wind)
  for (const key of ['position','normal','tangent']) {
    const data = rest[key]
    if (!data) continue
    const attr = geometry.attributes[key]
    const position = key === 'position'
    const x0 = position ? (cabin ? side * spec.hingeX : spec.hingeZ - shift) : 0
    const z0 = position ? (cabin ? spec.hingeZ - shift : -side * spec.hingeX) : 0
    for (let j = 0; j < ids.length; j++) {
      point.fromArray(data,3*j)
      if (stream.glass && drop && position)
        lower(spec, point.x+shift, point.y, point.z, drop, point)
      if (crank && drop && ids[j] >= crank[2*lane] && ids[j] <= crank[2*lane+1]) {
        const x = point.x + (position ? .295 : 0)
        const y = point.y - (position ? .511 : 0)
        point.x = x*wc - y*ws - (position ? .295 : 0)
        point.y = x*ws + y*wc + (position ? .511 : 0)
      }
      const dx = point.x - x0, dz = point.z - z0
      attr.setXYZ(ids[j]+offset, x0 + c*dx + s*dz, point.y, z0 - s*dx + c*dz)
    }
    // Hidden glazing may go many frames between uploads. Merge the changed
    // interval with pending console/door work instead of accumulating ranges.
    const lo = (start+offset)*attr.itemSize, hi = (stop+offset)*attr.itemSize
    const dirty = attr.updateRanges[0]
    if (dirty) {
      const end = Math.max(hi,dirty.start+dirty.count)
      dirty.start = Math.min(lo,dirty.start)
      dirty.count = end-dirty.start
    } else attr.addUpdateRange(lo,hi-lo)
    attr.needsUpdate = true
  }
}

export function doorRig(body, native, mirrors, model, resources) {
  const spec = doorSpecs[model.id]
  if (!spec) return
  const clio = model.id === 'clio'
  const panel = native.getObjectByName(clio ? 'Chassis' : 'RIVE_37_GT_Surface')
  const streams = []
  for (const mesh of panel.children) {
    if (!mesh.isMesh) continue
    const id = clio ? mesh.material.name : parseInt(mesh.material.name,10)
    const part = stream(mesh,id,spec,resources)
    if (part) streams.push(part)
  }
  body.getObjectByName('RIVE cabin')?.traverse(mesh => {
    if (!mesh.isMesh || !cabinParts[mesh.material.name]) return
    streams.push(stream(mesh,mesh.material.name,spec,resources))
  })
  function mount(side) {
    const pivot = new Group(), leaf = new Group()
    pivot.name = side < 0 ? 'Driver door' : 'Passenger door'
    pivot.position.set(side * spec.hingeX, 0, spec.hingeZ)
    leaf.position.copy(pivot.position).negate()
    body.add(pivot)
    pivot.add(leaf)
    leaf.add(mirrors[side < 0 ? 1 : 2].parent)
    const trim = dressDoor(body,leaf,model,side,resources,streams.find(p => p.id===1)?.geometry)
    let angle = 0, window = 0
    function anchor(out, local) {
      return leaf.localToWorld(out.set(side*local[0], local[1], local[2]))
    }
    return {
      pivot, leaf,
      handleWorld: (out, inner = false) => anchor(out, inner ? spec.latch : spec.handle),
      pullWorld: out => anchor(out, spec.pull),
      update(open, drop) {
        const next = side * spec.angle * MathUtils.clamp(open || 0,0,1)
        drop = MathUtils.clamp(drop || 0,0,1)
        if (next === angle && drop === window) return
        const c = Math.cos(next), s = Math.sin(next)
        for (const part of streams)
          if (angle !== next || part.glass || part.crank) swing(part,side,spec,c,s,drop,model.shift)
        pivot.rotation.y = angle = next
        window = drop
        trim.visible = angle !== 0
      },
    }
  }
  const driver = mount(-1), passenger = mount(1)
  return {
    driver, passenger,
    update(state) {
      driver.update(state.doorOpen, state.windowOpen)
      passenger.update(state.passengerDoorOpen, state.passengerWindowOpen)
    },
    // Batch assembly preserves vertex order. Point subsequent motion at the
    // packed buffers, which are also used by the sun's depth-only geometry.
    bind(batches, inside) {
      const body = batches?.find(b => b.mesh.parent === panel)
      if (!body) return
      for (const part of streams) {
        if (part.cabin && inside) {
          for (const mesh of inside.parts) {
            if (mesh === part.mesh) break
            part.offset += mesh.geometry.attributes.position.count
          }
          part.geometry = inside.mesh.geometry
          continue
        }
        const span = body.spans.find(s => s.id === part.id)
        if (!span) continue
        part.geometry = body.mesh.geometry
        part.offset = span.start
      }
    },
  }
}
