import * as THREE from 'three'

const V = THREE.Vector3
const UP = new V(0, 1, 0)
const clamp = THREE.MathUtils.clamp
const TAU = Math.PI * 2

// The supplied RIVE keeps all stationary parts in one batch per material.
// Split the original driver's wheel away from the dash in memory. Attributes
// remain shared on the GPU. The GLB and the original source files are untouched.
export function separateRiveWheel(model) {
  const panel = model.getObjectByName('RIVE_37_GT_Surface')
  const wheel = new THREE.Group()
  wheel.name = 'Handwheel'
  wheel.position.set(-.073, .759, .348)
  const axis = new V(1, .37, 0).normalize()
  const p = new V()
  const limits = {
    '05': [.046, .054, .0036], // horn chrome
    '06': [0, .158, .014],    // three spokes
    '10': [.142, .176, .016], // leather rim
    '16': [0, .049, .025],    // padded centre
  }
  for (const mesh of panel.children) {
    const prefix = mesh.material.name.slice(0, 2)
    if (!limits[prefix]) continue
    const [near, far, thickness] = limits[prefix]
    const { attributes, index } = mesh.geometry
    const mask = new Uint8Array(attributes.position.count)
    for (let i = 0; i < mask.length; i++) {
      p.fromBufferAttribute(attributes.position, i).sub(wheel.position)
      const z = p.dot(axis)
      const r2 = p.lengthSq() - z * z
      if (Math.abs(z) <= thickness && r2 >= near * near && r2 <= far * far) mask[i] = 1
    }
    const original = [], moving = [], shelf = []
    for (let k = 0; k < index.count; k += 3) {
      const a = index.getX(k), b = index.getX(k + 1), c = index.getX(k + 2)
      // The display model's horizontal parcel shelf just crosses the curved
      // rear deck. Seat that piece 26 mm lower, under the removable liner.
      const rear = prefix === '16' && [a,b,c].every(i =>
        attributes.position.getX(i) > .652 && attributes.position.getY(i) >= .714 &&
        Math.abs(attributes.position.getZ(i)) <= .642)
      const dest = rear ? shelf : mask[a] && mask[b] && mask[c] ? moving : original
      dest.push(a, b, c)
    }
    if (!moving.length) continue
    const part = new THREE.BufferGeometry()
    for (const [key, attr] of Object.entries(attributes)) part.setAttribute(key, attr)
    part.setIndex(moving)
    mesh.geometry.setIndex(original)
    const extracted = new THREE.Mesh(part, mesh.material)
    extracted.name = 'RIVE_Wheel_' + prefix
    extracted.position.copy(wheel.position).negate()
    wheel.add(extracted)
    if (shelf.length) {
      const board = new THREE.BufferGeometry()
      for (const [key, attr] of Object.entries(attributes)) board.setAttribute(key, attr)
      board.setIndex(shelf)
      const parcel = new THREE.Mesh(board, mesh.material)
      parcel.position.y = -.026
      parcel.name = 'Fitted parcel shelf'
      model.add(parcel)
    }
  }
  model.add(wheel)
}

function moveLink(obj, start, end, length, direction, axis, normal, basis) {
  direction.subVectors(end, start)
  obj.position.copy(start)
  obj.scale.y = direction.length() / length
  // Orient both sleeves in the elbow's bending plane. A shortest-arc
  // quaternion from world up can twist rapidly as the humerus points down.
  direction.normalize()
  normal.crossVectors(axis, direction).normalize()
  obj.quaternion.setFromRotationMatrix(basis.makeBasis(axis, direction, normal))
}

function armSolver(driver, side, base, rotor, radius, free) {
  const suffix = side < 0 ? 'L' : 'R'
  const upper = driver.getObjectByName('Upper' + suffix)
  const fore = driver.getObjectByName('Fore' + suffix)
  const glove = driver.getObjectByName('Grip' + suffix)
  // Solve the right hand in the sprung frame so countersteer cannot
  // drag it off the shift lever, parking brake or dashboard.
  if (free) base.parent.add(glove)
  else rotor.add(glove)
  const gripAngle = .012 * side
  glove.position.set(side * radius * Math.cos(gripAngle), radius * Math.sin(.012), 0)
  glove.rotation.z = gripAngle
  const shoulder = new V(.173 * side, .361, .095)
  const cuff = new V(.016 * side, -.024, .061)
  const palm = cuff.clone().applyQuaternion(glove.quaternion).add(glove.position)
  const rim = glove.position.clone(), grip = glove.quaternion.clone(), rotation = new THREE.Quaternion()
  const wrist = new V(), dir = new V(), elbow = new V(), pole = new V(), link = new V()
  const axis = new V(), normal = new V(), basis = new THREE.Matrix4()
  const a = .234, b = .244
  return {
    upper, fore, glove, wrist, shoulder, elbow,
    solve(hand) {
      // The wrist follows a fixed point on the glove, rather than a guessed
      // steering angle. Transform it into seated-driver space before the solve.
      const reach = hand?.reach || 0
      if (free) {
        rotation.multiplyQuaternions(base.quaternion, rotor.quaternion)
        glove.position.copy(rim).applyQuaternion(rotation).add(base.position)
        glove.quaternion.multiplyQuaternions(rotation, grip)
        if (reach) {
          // Lift clear of the rim, then settle onto the moving handle.
          const arc = 4 * reach * (1 - reach)
          glove.position.lerp(hand.position, reach)
          glove.position.x += .048 * arc
          glove.position.y += .051 * arc
          glove.position.z += .092 * arc
          glove.quaternion.slerp(hand.rotation, reach)
        }
        wrist.copy(cuff).applyQuaternion(glove.quaternion).add(glove.position).sub(driver.position)
      } else {
        wrist.copy(palm).applyQuaternion(rotor.quaternion).applyQuaternion(base.quaternion)
          .add(base.position).sub(driver.position)
      }
      dir.subVectors(wrist, shoulder)
      const d = Math.max(.001, dir.length())
      dir.multiplyScalar(1 / d)
      pole.set(.435 * side, -1, .12 + reach * .88)
      pole.addScaledVector(dir, -pole.dot(dir)).normalize()
      const along = clamp((d * d + a * a - b * b) / (2 * d), 0, a)
      const height = Math.sqrt(Math.max(0, a * a - along * along))
      elbow.copy(shoulder).addScaledVector(dir, along).addScaledVector(pole, height)
      axis.crossVectors(pole, dir).normalize()
      moveLink(upper, shoulder, elbow, a, link, axis, normal, basis)
      moveLink(fore, elbow, wrist, b, link, axis, normal, basis)
    },
  }
}

function riveDetails(rotor, resources) {
  const brass = new THREE.MeshStandardMaterial({ color: 0xe9aa51, metalness: .66, roughness: .29 })
  const ivory = new THREE.MeshStandardMaterial({ color: 0xffefc6, metalness: .15, roughness: .34 })
  resources.push(brass, ivory)
  function trim(geo, mat, x, y, z) {
    const piece = new THREE.Mesh(geo, mat)
    piece.position.set(x, y, z)
    piece.name = 'RIVE cockpit detail'
    resources.push(geo)
    rotor.add(piece)
    return piece
  }
  trim(new THREE.TorusGeometry(.148, .0011, 4, 56), brass, 0, 0, .011)
  trim(new THREE.TorusGeometry(.034, .0014, 5, 28), brass, 0, 0, .0245)
  trim(new THREE.TorusGeometry(.159, .0161, 8, 8, .165), ivory, 0, 0, 0).rotation.z = Math.PI / 2 - .0825
  const logo = new THREE.Shape()
  logo.moveTo(-.013, -.015)
  for (const [x, y] of [[-.007, .015], [.01, .015], [.016, .009], [.014, .002],
    [.006, -.003], [.014, -.015], [.006, -.015], [0, -.004], [-.004, -.004], [-.006, -.015]]) {
    logo.lineTo(x, y)
  }
  const hole = new THREE.Path()
  hole.moveTo(-.001, .009)
  hole.lineTo(-.003, .002)
  hole.lineTo(.006, .002)
  hole.lineTo(.009, .009)
  logo.holes.push(hole)
  trim(new THREE.ShapeGeometry(logo), brass, 0, 0, .025)
}

export function cockpitRig(body, native, prototype, spec, resources) {
  const driver = prototype.clone(true)
  driver.position.fromArray(spec.seat)
  driver.name = 'Driver'
  driver.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = false
      obj.receiveShadow = true
    }
  })
  body.add(driver)
  const head = driver.getObjectByName('Helmet')
  const neutral = head.position.clone()
  const base = new THREE.Group()
  base.name = 'Steering column'
  base.position.fromArray(spec.wheel)
  base.rotation.x = -Math.atan(spec.tilt)
  body.add(base)
  const rotor = new THREE.Group()
  rotor.name = 'Rotating rim'
  base.add(rotor)
  const original = native.getObjectByName('Handwheel')
  const axis = new V(1, spec.tilt, 0).normalize()
  if (spec.id === 'rive') riveDetails(rotor, resources)
  const links = [-1, 1].map(side => armSolver(driver, side, base, rotor, spec.radius, side > 0))
  let busy = false
  return {
    driver, head, links, rotor, original, base,
    // Called after the normal pose. The left arm stays on the rotating
    // rim even while leaning forward. Give the mechanical controls priority.
    touch(hand) {
      if (busy || !driver.visible) return false
      driver.position.z = spec.seat[2] - hand.reach * hand.lean
      links[0].solve()
      links[1].solve(hand)
      return true
    },
    update(state, hand) {
      busy = hand?.reach > 0
      driver.position.z = spec.seat[2]
      // A quick rack keeps the palms on the leather even at full road lock.
      const turn = 1.74 * Math.tanh(3.43 * state.steer) + state.rimKick
      original.quaternion.setFromAxisAngle(axis, turn)
      rotor.rotation.z = turn
      // The gloves are separate from the torso, so hiding the figure alone
      // would leave two hands behind after the player stepped out.
      driver.visible = !state.parked
      head.visible = !(state.cockpit || state.parked)
      links[0].glove.visible = links[1].glove.visible = !state.parked
      if (state.parked) return
      links[0].solve()
      links[1].solve(hand)
      // The torso is braced in the seat. Gaze leads the wheel, while the
      // neck follows the slower sprung mass through a shift or a stop.
      const lateral = clamp(state.ay * .072 - state.roll * 5, -1, 1)
      const surge = clamp(state.ax * .057 + state.pitch * 7 - state.shiftImpulse * .32, -1, 1)
      head.position.copy(neutral)
      head.position.x += lateral * .017
      head.position.z += surge * .021
      head.rotation.y = clamp(state.steer * .86 + state.omega * .19 + lateral * .089, -.46, .46)
      head.rotation.z = -.084 * lateral
      head.rotation.x = .015 + surge * .094
    },
  }
}

function surface(width, height, side, depth) {
  // Flat rounded glass with horizontally reversed UVs. The side screens
  // select the outer fields of the same panoramic reverse camera texture.
  const contour = [], uv = [.5 + side * -.214, .5], points = [0, 0, 0], indices = []
  const count = 52
  const power = v => Math.sign(v) * Math.pow(Math.abs(v), side ? .71 : .32)
  for (let j = 0; j < count; j++) {
    const angle = j * TAU / count
    const x = power(Math.cos(angle)), y = power(Math.sin(angle))
    contour.push(new THREE.Vector2(x * width * .532, y * height * .588))
    points.push(x * width * .5, y * height * .5, 0)
    uv.push(uv[0] - x * (side ? .283 : .499), .5 + y * .498)
    indices.push(0, j + 1, (j + 1) % count + 1)
  }
  const glass = new THREE.BufferGeometry()
  glass.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  glass.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  glass.setIndex(indices)
  glass.computeVertexNormals()
  const surround = new THREE.ExtrudeGeometry(new THREE.Shape(contour), {
    depth, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 3,
  })
  surround.translate(0, 0, -depth - .005)
  return [glass, surround]
}

export function mountMirrors(body, spec, resources) {
  const frame = new THREE.MeshStandardMaterial({ color: 0x162128, metalness: .62, roughness: .27 })
  const silver = new THREE.MeshStandardMaterial({ color: 0xe7fbff, metalness: .99, roughness: .055 })
  const live = new THREE.MeshBasicMaterial({ color: 0xe9f1fb })
  resources.push(frame, silver, live)
  const mirrors = [0, -1, 1].map(side => {
    const pivot = new THREE.Group()
    const [x, y, z, width, height] = side ? spec.sides : spec.rear
    pivot.position.set(side ? x * side : x, y, z)
    pivot.rotation.y = side ? -side * .117 : -.239
    pivot.rotation.x = side ? -.081 : .033
    // The Clio already includes full door mirror shells. A shallow lip
    // supports the live glass inside the 1905 mm span of those shells.
    const depth = side && spec.id !== 'clio' ? .042 : .013
    const [glass, casing] = surface(width, height, side, depth)
    const screen = new THREE.Mesh(glass, silver)
    screen.name = side ? 'Mirror_' + (side < 0 ? 'L' : 'R') : 'Mirror_Centre'
    screen.userData.side = side
    // Three's node renderer samples render targets top-down on *both*
    // backends. Canvas textures and the classic WebGLRenderer stay upright.
    let flipped = false
    screen.onBeforeRender = renderer => {
      const needsFlip = !!renderer.isWebGPURenderer && !!screen.material.map?.isRenderTargetTexture
      if (flipped === needsFlip) return
      const uv = glass.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
      uv.needsUpdate = true
      flipped = needsFlip
    }
    // The exported Clio includes its centre mirror shell and stem.
    if (side || spec.id !== 'clio') pivot.add(new THREE.Mesh(casing, frame))
    pivot.add(screen)
    body.add(pivot)
    resources.push(glass, casing)
    if (!side && spec.id !== 'clio') {
      const bottom = new V(x, y + height * .54, z - .012)
      const top = new V(...spec.header)
      top.x -= .063
      const direction = top.clone().sub(bottom)
      const support = new THREE.CylinderGeometry(.009, .008, direction.length(), 10)
      const stalk = new THREE.Mesh(support, frame)
      stalk.position.lerpVectors(bottom, top, .5)
      stalk.quaternion.setFromUnitVectors(UP, direction.normalize())
      body.add(stalk)
      resources.push(support)
    }
    return screen
  })
  return {
    mirrors,
    setMirrorTexture(texture) {
      // Keep the render target bound to the cockpit material while the
      // silver exterior finish is in use. Switching lenses needs no new
      // program, texture allocation or material version.
      if (texture && live.map !== texture) {
        live.map = texture
        live.needsUpdate = true
      }
      for (const mirror of mirrors) mirror.material = texture ? live : silver
    },
  }
}
