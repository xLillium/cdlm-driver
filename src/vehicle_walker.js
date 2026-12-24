import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js'
import { clamp, damp, mix, random, smooth, TAU } from './math.js'
import { loadGlb } from './asset-url.js'

const V = THREE.Vector3
const Q = THREE.Quaternion
const DOWN = new V(0, -1, 0)
const thighLength = .42, shinLength = .414, maxReach = thighLength + shinLength - .0003
function softMinimum(a, b, band) {
  const overlap = Math.max(0, band - Math.abs(a - b))
  return Math.min(a, b) - overlap * overlap / (4 * band)
}
const wardrobe = [
  [0x30485a, 0x203446, 0x465964],
  [0xa6764a, 0x764d35, 0x364146],
  [0x69735f, 0x53594b, 0x304357],
  [0x79394b, 0x582635, 0x656861],
  [0xbdb299, 0x736658, 0x303a43],
  [0x345e67, 0x1c4149, 0x574641],
]
// Undyed wool, waxed cotton and faded denim: what people actually wear here.
const colors = [
  [0x6b3d36, 0x4a2a27, 0x2c3442], [0x4b5a5c, 0x2b3a3d, 0x4c443b],
  [0x2a3850, 0x1c2636, 0x55575a], [0x94774f, 0x6a5338, 0x2f3643],
  [0xa3957f, 0x776a56, 0x40424a], [0x4f5844, 0x3a4231, 0x3a3d47],
  [0x5a3240, 0x3c232b, 0x3e4a5c], [0x3d4047, 0x23252b, 0x665a4b],
]

// Shared woven bump and roughness atlas. The horizontal bands in the GLB
// UVs select smooth trim, broken twill, denim, hands, grained leather,
// two types of facial skin and hair. All seven people share this pair.
let textile
function fabric(source) {
  if (textile) return textile
  const width = 384, height = width * 8
  const data = new Uint8Array(width * height * 4)
  const albedo = new Uint8Array(data.length)
  const rng = random(37073)
  const rough = [162, 224, 212, 158, 129, 151, 161, 133]
  const hair = Float32Array.from({ length:width }, () => rng() - .5)
  for (let y=0; y<height; y++) {
    const band = Math.floor(y / width)
    const warp = 1 - (y % 2) * 2
    const v = (y % width + .5) / width
    const offset = Math.round(1.7 * Math.sin(v*14) + 2.4 * Math.cos(v*22))
    const stubble = band === 6 && v < .52
    const cheek = Math.max(0, 1 - Math.abs(v - .432) * 14)
    for (let x=0; x<width; x++) {
      const index = (x+y*width)*4
      const noise = rng() - .5
      const twill = ((x + (y >> 1)) & 3) < 2 ? -1 : 1
      let relief = band === 1 ? 37 * twill + 16 * warp + noise * 38
        : band === 2 ? 49 * twill + noise * 36
          : band === 3 ? 32 * noise : band === 4 ? 62 * noise : 19 * noise
      let dye = 251 + noise * 7
      let tint = 0
      if (band === 1 || band === 2) dye = 236 + relief * .221 + noise * 8
      if (band === 5 || band === 6) {
        const u = Math.abs((x+.5) / width - .5)
        const pore = rng() < .108 ? rng() * 37 : 0
        const freckle = u < .281 && rng() < cheek*.018 ? rng() * 92 : 0
        const beard = stubble && rng() < .292 && v < .147 + 2.47*u*u && u < .392
          ? 36 + rng()*124 : 0
        dye = 246 + noise * 12 - pore - freckle - beard
        tint = Math.min(7, (pore + freckle) * .22)
        relief = noise * 31 - pore * .62 + beard * .34
      } else if (band === 7) {
        const strand = hair[(x + width + offset) % width]
        dye = 211 + strand * 74 + noise * 11
        relief = strand * 83 + noise * 31
      }
      albedo[index] = clamp(dye + tint,0,255)
      albedo[index + 1] = clamp(dye - tint,0,255)
      albedo[index + 2] = clamp(dye - tint*1.7,0,255)
      albedo[index + 3] = 255
      data[index] = 128 + relief
      data[index + 1] = rough[band] + noise * 24 + .115 * relief
      data[index + 2] = band === 0 ? 77 : 0
      data[index + 3] = 255
    }
  }
  function texture(pixels) {
    const map = new THREE.DataTexture(pixels, width, height)
    map.wrapS = THREE.RepeatWrapping
    map.repeat.x = 4
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    return map
  }
  const grain = texture(data)
  textile = source.clone()
  textile.map = texture(albedo)
  textile.roughness = 1
  textile.metalness = .19
  textile.roughnessMap = textile.metalnessMap = textile.bumpMap = grain
  textile.bumpScale = .00096
  return textile
}

function clothes(mesh, idx, seed, resources) {
  // Pool the mesh topology. Only a resident's per-vertex wardrobe colours vary.
  const source = mesh.geometry
  const geo = new THREE.BufferGeometry()
  geo.index = source.index
  for (const [k, attr] of Object.entries(source.attributes)) geo.setAttribute(k, attr)
  const dyes = source.attributes.color.clone()
  const dyeGroup = source.attributes._dye
  const chosen = seed % 4 === 0 ? wardrobe[idx] : colors[seed % colors.length]
  const palette = chosen.map(c => new THREE.Color(c))
  const lookup = new Map(wardrobe[idx].map((c, i) => [c, palette[i]]))
  const tint = new THREE.Color()
  for (let i = 0; i < dyes.count; i++) {
    const dye = dyeGroup ? palette[dyeGroup.getX(i)-1] : lookup.get(tint.fromBufferAttribute(dyes, i).getHex())
    if (dye) {
      const tone = dyeGroup ? dyeGroup.getZ(i) / 255 : 1
      dyes.setXYZ(i, tone * dye.r, tone * dye.g, tone * dye.b)
    }
  }
  geo.setAttribute('color', dyes)
  mesh.geometry = geo
  resources.add(geo)
}

// Keep portraits for a long lens. Both levels share a pose and bone texture.
class PortraitLOD extends THREE.LOD {
  // Three uses the last visible level for its hysteresis band. A reflected
  // eye below the Loire must not change a face seen through the windscreen.
  streetByCamera = new WeakMap()
  update(camera) {
    // Keep the main lens choice during orthographic sun shadow passes.
    if (!camera.isPerspectiveCamera) return
    const factor = Math.tan(Math.PI * camera.fov / 360)
    const street = this.levels[1]
    street.distance = clamp(6.7 / factor, 8, 92)
    if (this.portraitDepth) {
      // Draw both only over the complementary coverage ramp in character-craft.
      const d = this.distanceToEye.setFromMatrixPosition(this.matrixWorld).distanceTo(camera.position)
      const split = clamp(6.7 * camera.zoom / factor, 8, 92)
      this.levels[0].object.visible = d <= split * .89
      street.object.visible = d > split * .89
      this.transition.visible = street.object.visible && d < split * 1.11
      this.portraitDepth.visible = d < Math.min(split * .75, 2.45 * camera.zoom / factor)
      return
    }
    street.object.visible = this.streetByCamera.get(camera) ?? false
    super.update(camera)
    this.streetByCamera.set(camera, street.object.visible)
  }
}

function leg(get, side) {
  const name = side < 0 ? 'L' : 'R'
  const upper = get('Thigh' + name), lower = get('Calf' + name), shoe = get('Foot' + name)
  const foot = new V(), hip = new V(), knee = new V(), ankle = new V()
  const dir = new V(), bend = new V(), link = new V()
  const qa = new Q(), qb = new Q(), qf = new Q(), joint = new Q()
  const euler = new THREE.Euler()
  let pitch = 0, floor = 0, lift = 0, footYaw = null, bank = 0
  return {
    side, hip, knee, ankle, foot, shoe, upper, lower, orientation: qf,
    plant(contact) {
      floor = contact.ground
      lift = contact.lift
      footYaw = contact.yaw
      bank = contact.roll
      pitch = contact.sole + contact.pitch
      const pivot = contact.pitch > 0 ? .086 : -.178
      const support = .083 * Math.cos(contact.pitch) + pivot * Math.sin(contact.pitch)
      // Rotate the ankle about the planted edge of the shoe. The heel
      // or toe stays over the same patch of paving through weight transfer.
      const roll = .083 * Math.sin(contact.pitch) + pivot * (1 - Math.cos(contact.pitch))
      foot.set(contact.x, floor + lift, contact.z)
      ankle.set(foot.x + roll*Math.sin(footYaw), foot.y + support, foot.z + roll*Math.cos(footYaw))
    },
    sit(ground, scale, dt, variant, atTable) {
      footYaw = null; bank = 0
      floor = damp(floor, clamp(ground / scale, -.16, .16), 29, dt)
      const gap = variant % 2 ? .085 : .138
      pitch = lift = 0
      ankle.set(gap * side, .083 + floor, -.421 - .044 * side * Math.cos(variant * 1.72))
      // Tuck the shoes behind the central pedestal and opposite patron.
      // Keep the hips, seat, upper body and all navigation anchors fixed.
      if (atTable) {
        // The rotated tripod at seat 350 crosses the narrower stance.
        const wide = variant === 350
        ankle.set((wide ? .127 : .104) * side / scale, ankle.y, -(wide ? .24 : .211) / scale)
      }
      foot.set(ankle.x * scale, floor * scale, ankle.z * scale)
    },
    // Feet move backwards at exactly ground speed during stance. The cubic
    // swing matches that velocity at lift-off and the following heel strike.
    target(t, stride, activity, run, ground, scale, dt) {
      footYaw = null; bank = 0
      const stance = Math.min(mix(.57, .337, run), mix(.677, .73, run) / stride)
      floor = damp(floor, clamp(ground / scale, -.24, .24), 29, dt)
      const reach = stride * stance * .5
      let z = 0
      const toe = mix(.34, .58, run)
      const heel = mix(.175, .073, run)
      if (t <= stance) {
        const f = t / stance
        z = (t - stance * .5) * stride
        pitch = heel * (1 - smooth(0, .22, f)) - toe * smooth(.706, 1, f)
        lift = 0
      } else {
        const f = (t - stance) / (1 - stance)
        const m = stride * (1 - stance)
        z = reach * (1 - 2 * f * f * (3 - 2 * f)) + m * f * (1 - f) * (1 - 2 * f)
        pitch = mix(-toe, heel, smooth(.18, .86, f)) - (.055 + .64 * run) * Math.sin(Math.PI * f)
        lift = Math.sin(Math.PI * f) ** 1.21 * mix(.071, .295, run) * (1.11 - .22 * f)
      }
      z += mix(.024, .085, run)
      pitch *= activity
      lift *= activity
      // The toe of a sole curves up by 8 mm. Let a push-off settle on to it
      // instead of leaving daylight between the shoe and the paving.
      const spring = pitch < 0 ? Math.min(.008, -.042 * Math.sin(pitch)) : 0
      const support = .083 * Math.cos(pitch) + (pitch > 0 ? .086 : -.178) * Math.sin(pitch) - spring
      const separation = mix(.123, mix(.089, .068, run), activity)
      ankle.set(separation * side, support + floor + lift, mix(.032 * side, z, activity))
      foot.set(ankle.x * scale, (floor + lift) * scale, ankle.z * scale)
    },
    ceiling(hips) {
      hip.copy(upper.position).applyQuaternion(hips.quaternion)
      hip.x += hips.position.x
      hip.z += hips.position.z
      const horiz = (ankle.x - hip.x) ** 2 + (ankle.z - hip.z) ** 2
      return ankle.y + Math.sqrt(Math.max(.04, maxReach * maxReach - horiz)) - hip.y
    },
    solve(hips, activity, turn) {
      hip.y += hips.position.y
      dir.subVectors(ankle, hip)
      const reach = Math.max(.001, dir.length())
      dir.multiplyScalar(1 / reach)
      bend.set(.129 * side, 0, -1)
      bend.addScaledVector(dir, -bend.dot(dir)).normalize()
      const a = thighLength, b = shinLength
      const along = clamp((reach * reach + a * a - b * b) / (2 * reach), 0, a)
      const offset = Math.sqrt(Math.max(0, a * a - along * along))
      knee.copy(hip).addScaledVector(dir, along).addScaledVector(bend, offset)
      qa.setFromUnitVectors(DOWN, link.subVectors(knee, hip).normalize())
      qb.setFromUnitVectors(DOWN, link.subVectors(ankle, knee).normalize())
      const yaw = footYaw ?? (-side * mix(.122, .036, activity) + turn * .019)
      qf.setFromEuler(euler.set(pitch, yaw, bank, 'YXZ'))
      // A joint rebuilds its Euler angles after every quaternion operation.
      // Compose off the rig and hand each joint only the result.
      upper.quaternion.copy(joint.copy(hips.quaternion).invert().multiply(qa))
      lower.quaternion.copy(joint.copy(qa).invert().multiply(qb))
      shoe.quaternion.copy(joint.copy(qb).invert().multiply(qf))
    },
  }
}

const composeLocal = THREE.Object3D.prototype.updateMatrix
const descend = THREE.Object3D.prototype.updateMatrixWorld
const skinned = THREE.SkinnedMesh.prototype.updateMatrixWorld

// A rig's joints in parent-first order. Anything with its own update rules
// keeps them: it is listed, but left to walk its own subtree.
function flatten(root) {
  const list = []
  const add = (node, up) => {
    const skin = node.updateMatrixWorld === skinned
    const own = node.updateMatrix !== composeLocal || !skin && node.updateMatrixWorld !== descend
    const entry = { node, up, parent: up ? up.node : root, own, skin, count: node.children.length, force: false,
      position: node.position, quaternion: node.quaternion, scale: node.scale,
      local: node.matrix, world: node.matrixWorld }
    list.push(entry)
    if (!own) for (const child of node.children) add(child, entry)
  }
  for (const child of root.children) add(child, null)
  return { count: root.children.length, list }
}

// Props come and go in a hand. Notice any change of shape before posing.
function sameShape(root, rig) {
  if (!rig || root.children.length !== rig.count) return false
  for (const { node, parent, own, count } of rig.list)
    if (node.parent !== parent || !own && node.children.length !== count) return false
  return true
}

// The crowd is a large part of the scene's matrix walk. This gives the same
// matrices as Object3D.updateMatrixWorld, with each joint's parts to hand
// instead of looking them up across several node classes on every frame.
class ResidentRoot extends THREE.Group {
  rig = null
  updateMatrixWorld(force) {
    if (!this.visible) return
    if (this.matrixAutoUpdate) this.updateMatrix()
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.matrixWorldAutoUpdate === true) {
        if (this.parent === null) this.matrixWorld.copy(this.matrix)
        else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix)
      }
      this.matrixWorldNeedsUpdate = false
      force = true
    }
    if (!sameShape(this, this.rig)) this.rig = flatten(this)
    const rootWorld = this.matrixWorld
    for (const entry of this.rig.list) {
      const { node, up, local, world } = entry
      let moved = up ? up.force : force
      if (entry.own) {
        node.updateMatrixWorld(moved)
        continue
      }
      if (node.matrixAutoUpdate) {
        if (node.pivot === null) local.compose(entry.position, entry.quaternion, entry.scale)
        else node.updateMatrix()
        moved = true
      } else if (node.matrixWorldNeedsUpdate) moved = true
      if (moved) {
        if (node.matrixWorldAutoUpdate === true) world.multiplyMatrices(up ? up.world : rootWorld, local)
        node.matrixWorldNeedsUpdate = false
      }
      entry.force = moved
      // As SkinnedMesh does after its own matrices.
      if (entry.skin) node.bindMatrixInverse.copy(node.bindMode === THREE.AttachedBindMode ? world : node.bindMatrix).invert()
    }
  }
}

function character(template, variant, seed, craft) {
  const human = variant < 0
  const rng = random(seed)
  const resources = new Set()
  const root = human ? new THREE.Group() : new ResidentRoot()
  root.name = human ? 'RIVE 37 / On foot' : 'Langeais / Resident ' + seed
  const figure = cloneRig(template)
  const get = name => figure.getObjectByName(name)
  const scale = human ? 1 : (variant % 2 ? .914 : .971) + .079 * rng()
  figure.scale.setScalar(scale)
  root.add(figure)
  const proxy = get('StreetLOD')
  const near = get('HumanSurface')
  const lod = proxy && near ? new PortraitLOD() : null
  if (lod) {
    lod.name = 'Portrait and street'
    near.parent.add(lod)
    lod.addLevel(near, 0)
    lod.addLevel(proxy, 12, .11)
    proxy.visible = false
    proxy.skeleton = near.skeleton
  }
  const outfit = Math.floor(8 * rng()) + seed * 3
  figure.traverse(o => {
    if (!o.isSkinnedMesh) return
    resources.add(o.skeleton)
    o.castShadow = true
    o.receiveShadow = true
    // Bound the entire walk cycle once, including a running stride.
    o.boundingSphere = new THREE.Sphere(new V(0, .896, 0), 1.141)
    if (o.material.name === 'VertexCloth' && o.geometry.attributes.uv) o.material = fabric(o.material)
    craft?.dress(o, variant)
    if (!human) clothes(o, variant, outfit, resources)
  })
  if (craft && lod) {
    lod.distanceToEye = new V()
    craft.portraitPasses(lod, near)
  }
  const hips = get('Hips'), spine = get('Spine'), chest = get('Chest')
  const neck = get('Neck'), head = get('Head')
  const limbs = [-1, 1].map(s => leg(get, s))
  const arms = ['L', 'R'].map(suffix => ({
    clavicle: get('Clavicle' + suffix), upper: get('Upper' + suffix),
    fore: get('Fore' + suffix), hand: get('Hand' + suffix),
  }))
  const lids = ['L','R'].map(s => get('Blink' + s)).filter(Boolean)
  for (const lid of lids) lid.userData.open = lid.position.y
  const feet = limbs.map(l => l.foot)
  let phase = human ? 0 : rng(), time = rng() * 20, activity = 0, turn = 0, run = 0, stride = 1.32
  const pace = human ? 1 : .947 + .109 * rng()
  const blinkInterval = 2.92 + 2.17 * rng()
  const facing = rng() < .5 ? 1 : -1
  // A resident's fingers stay curled on a table: the wrist lifts until the
  // little finger and the thumb just touch it. Slimmer hands need less.
  const restingPalm = human ? 1.59 : variant % 2 ? 1.647 : 1.676
  const idleLean = (rng() - .5) * .075
  // Nobody swings both arms alike, or as far as the next person.
  const ease = human ? 1 : .78 + .44 * rng(), armBias = human ? 1 : .72 + .46 * rng()
  const orient = new Q(), shoulder = new V(), pos = new V(), trunkOrigin = new V()
  const first = new Q(), second = new Q(), euler = new THREE.Euler()
  const toast = new Q(), wrist = new Q(), elbow = new V(), rim = new V()
  const joint = new Q(), forearm = new Q()
  const trunk = [hips, spine, chest]
  function seated(state, dt, breath, glance) {
    const bench = clamp(state.seatHeight ?? .46, .32, .62)
    const table = state.tableHeight != null
    const incline = (table ? -.127 : -.029) + idleLean + .009 * breath
    const talk = Math.sin(time * 1.871) * Math.sin(time * .582)
    const look = clamp((state.look || 0) + glance * 1.73, -.94, .94)
    activity = turn = run = 0
    hips.position.set(.007 * facing, bench / scale + .081, .007)
    hips.rotation.set(-.022, .027 * facing, .014 * facing, 'YXZ')
    spine.rotation.set(incline, .027 * facing + look * .095, .014 * breath, 'YXZ')
    chest.rotation.set(-.012 + .011 * talk, .089 * look, -.021 * facing, 'YXZ')
    neck.rotation.set(.017 - .21 * incline, .206 * look, .033 * talk, 'YXZ')
    head.rotation.set(.032 - .25 * incline + .037 * talk, .667 * look, -.023 * facing, 'YXZ')
    const tableY = table ? state.tableHeight / scale : 0
    // Work in the figure frame. Root yaw, position and a sloping world
    // transform never affect the lengths of the upper arm and forearm.
    trunkOrigin.set(0,0,0)
    orient.identity()
    for (const bone of trunk) {
      trunkOrigin.add(pos.copy(bone.position).applyQuaternion(orient))
      orient.multiply(bone.quaternion)
    }
    for (let i=0; i<2; i++) {
      const leg = limbs[i], arm = arms[i], s = leg.side
      leg.sit((i ? state.groundR : state.groundL) || 0, scale, dt, seed, (craft || human) && table)
      leg.ceiling(hips)
      leg.solve(hips, 0, 0)
      const active = s === facing ? 1 : .22
      arm.clavicle.rotation.set(0, .051 * s, .022 * s * (1 + breath))
      shoulder.copy(trunkOrigin).add(pos.copy(arm.clavicle.position).applyQuaternion(orient))
      joint.copy(orient).multiply(arm.clavicle.quaternion)
      shoulder.add(pos.copy(arm.upper.position).applyQuaternion(joint))
      // Elbows stay just above a café edge. At a bench the wrist height
      // follows the thigh, including when a seat is unusually low.
      const lift = table
        ? Math.acos(clamp((shoulder.y - tableY - .054 - .005*active*talk) / .30, .332, .947))
        : .239 + .046 * active * talk
      const elbowY = shoulder.y - .30 * Math.cos(lift)
      const wristY = table ? tableY + .0471 + .003*active*talk
        : mix(leg.hip.y, leg.knee.y, .698) + .112 + .004*active*talk
      const reach = Math.acos(clamp((elbowY - wristY) / .262, -.76, .9))
      first.setFromEuler(euler.set(lift, (table ? -.119 : .161) * s, 0, 'YXZ'))
      second.setFromEuler(euler.set(reach, (table ? .29 : .219) * s + .071*talk, 0, 'YXZ'))
      // Bring the cup in towards the lips in the figure frame. Cancel the
      // forearm rotation at the wrist so the coffee stays level until then.
      const sip = i === 1 && state.sip || 0
      if (sip) {
        first.slerp(toast.setFromEuler(euler.set(1.54, .02, 0, 'YXZ')), sip)
        elbow.copy(DOWN).applyQuaternion(second)
        rim.copy(DOWN).applyQuaternion(toast.setFromEuler(euler.set(2.325, 2.60, 0, 'YXZ')))
        toast.setFromUnitVectors(elbow, rim)
        second.premultiply(wrist.identity().slerp(toast, sip))
        first.premultiply(toast.setFromAxisAngle(rim.set(0, 1, 0), -.68 * sip * (1 - sip)))
      }
      arm.upper.quaternion.copy(joint.invert().multiply(first))
      arm.fore.quaternion.copy(forearm.copy(first).invert().multiply(second))
      arm.hand.rotation.set((table ? restingPalm : 1.279) - reach + (table ? -.016 : .028) * active * talk,
        s * (table ? 1.452 : 1.241), -.033 * s, 'XYZ')
      if (sip) {
        wrist.copy(second).invert().multiply(toast.setFromEuler(euler.set(.84, .19, -.22)))
        arm.hand.quaternion.slerp(wrist, sip)
      }
    }
  }
  function update(state = {}, dt = 0) {
    dt = clamp(dt, 0, .166)
    const velocity = typeof state === 'number' ? state : state.speed || 0
    const speed = Math.abs(velocity) / scale
    activity = damp(activity, smooth(.014, .64, speed), 18, dt)
    run = damp(run, smooth(1.86, 3.43, speed), 9, dt)
    turn = damp(turn, clamp(state.turn || 0, -4.1, 4.1), 8, dt)
    time += dt
    const breath = Math.sin(time * 2.73)
    const glance = human ? 0 : Math.sin(time * .82) * .079 + Math.sin(time * 1.383) * .043
    const age = time % blinkInterval
    const blink = state.blink ?? smooth(0, .077, age) * (1 - smooth(.088, .212, age))
    for (const lid of lids) lid.position.y = lid.userData.open - .00831 * blink
    if (state.pose === 'seated') {
      seated(state, dt, breath, glance)
      return
    }
    const gait = state.gait
    if (gait) {
      phase = gait.phase
      stride = gait.stride
      activity = gait.activity
      run = gait.run
      limbs[0].plant(gait.left)
      limbs[1].plant(gait.right)
    } else {
      stride = mix(clamp(.84 + .284 * speed, .812, 1.547), clamp(1.64 + .221 * speed, 1.81, 2.884), run) * pace
      phase = (phase + dt * velocity / (scale * stride) + 1) % 1
      limbs[0].target(phase, stride, activity, run, state.groundL || 0, scale, dt)
      limbs[1].target((phase + .5) % 1, stride, activity, run, state.groundR || 0, scale, dt)
    }
    const cycle = phase * TAU
    const sway = Math.sin(cycle) * activity
    const twist = (limbs[0].ankle.z - limbs[1].ankle.z) * mix(.158, .248, run) * activity
    hips.position.x = -mix(.024, .017, run) * sway
    hips.position.z = mix(.006, .021, run) * activity
    hips.rotation.set(-run * .026, twist, -.039 * sway, 'YXZ')
    const ceiling = softMinimum(limbs[0].ceiling(hips), limbs[1].ceiling(hips), .023)
    const bob = mix(.017 * Math.cos(cycle * 2), .024 * Math.sin(cycle * 2), run) * activity
    const floor = ((state.groundL || 0) + (state.groundR || 0)) * .5 / scale
    // Weight rides over a nearly straight leg at a stroll.
    const target = .919 + floor - mix(.024, .065, run) * activity - bob + breath * .002 * (1 - activity)
    hips.position.y = softMinimum(ceiling, target, .013)
    const lean = clamp(turn * speed * .048, -.253, .253)
    spine.rotation.set(-.031 - .127 * run - breath * .006 - (gait?.lean || 0), -.84 * twist, .059 * sway + lean * .55, 'YXZ')
    chest.rotation.set(.023 - .062 * run + .014 * Math.cos(2 * cycle) * activity,
      -.872 * twist + .03 * turn, -.017 * sway + lean * .41, 'YXZ')
    neck.rotation.set(.015 + .081 * run + breath * .008, turn * .075 + glance * .61,
      -lean * .26 + .014 * sway, 'YXZ')
    head.rotation.set(.062 * run + .012 * Math.sin(2 * cycle) * activity + .011 * Math.sin(1.39*time),
      clamp((state.look || 0) + .09 * turn + .517 * twist + glance, -.89, .89),
      -lean * .32 + .018 * Math.sin(time*.886), 'YXZ')
    for (let i = 0; i < 2; i++) {
      const limb = limbs[i]
      limb.solve(hips, activity, turn)
      // Opposite arm and leg advance together, with an elbow drive on runs.
      // At a stroll the arm hangs and is carried by the shoulder: it swings
      // further forward than back, and the elbow only folds on the way up.
      const s = limb.side, arm = arms[i]
      const swing = clamp(limb.ankle.z * 2.46, -1, 1) * activity * (i === 0 ? 1 : armBias)
      const lag = Math.sin(cycle + i*Math.PI - .391) * activity
      arm.clavicle?.rotation.set(.019 * lag, s * (.134 * swing + .022 * breath),
        s * (.033 * breath + .049 * lag + .029 * run), 'YXZ')
      // Settle gestures and loads before setting a joint: every write to a
      // rotation recomputes its quaternion.
      let raise = mix(-.094, -.633, run) + swing * mix(.272 * ease, .78, run)
      let out = s * (mix(.071, .151, run) + .013 * breath)
      let bend = mix(.236, 1.262, run) + .045 * activity + swing * mix(.115, -.082, run) + lag * .042
      let roll = -.096 * s * swing
      if (i === 0 && state.gesture) {
        raise += .64 * state.gesture
        bend += 1.05 * state.gesture
        roll -= .35 * state.gesture
      }
      if (i === 1 && state.carry) {
        raise *= .29
        out += .074
        bend *= .42
      }
      arm.upper.rotation.set(raise, -s * (.061 + .147 * run + .008 * breath), out, 'ZXY')
      arm.fore.rotation.set(bend, roll, -.048 * s)
      arm.hand.rotation.set(-.081 - .04 * swing + .071 * lag, -.119 * s + .051 * s * lag,
        -.043 * s - .023 * s * breath, 'XYZ')
    }
  }
  update({}, 0)
  return {
    root, update, feet, legs: limbs, head, scale, lod, arms, lids, hips, spine, chest, neck,
    get stride() { return stride * scale },
    get phase() { return phase },
    dispose() {
      root.removeFromParent()
      for (const item of resources) item.dispose()
    },
  }
}

export function walkerFactory(prototypes) {
  const driver = character(prototypes[0], -1, 37)
  let craft
  return Object.assign(driver, {
    installCraft(system) {
      craft = system
      driver.root.traverse(o => { if (o.isSkinnedMesh) craft.dress(o, -1) })
    },
    createLocal(seed = 1) {
      seed = Math.abs(Math.trunc(seed))
      const variant = seed % (prototypes.length - 1)
      return character(prototypes[variant + 1], variant, seed, craft)
    },
  })
}

export async function loadWalker() {
  const loader = new GLTFLoader()
  const keys = ['walker', 'local_a', 'local_b', 'local_c', 'local_d', 'local_e', 'local_f']
  const models = await Promise.all(keys.map(async key =>
    (await loadGlb(loader, 'vehicle_' + key)).scene))
  return walkerFactory(models)
}
