import { Euler, Quaternion, Vector3, MathUtils } from 'three'

const { clamp, lerp, smoothstep } = MathUtils

// The GLB is in its native frame. The lever moves towards -X for the
// upper row of the H gate and +Z for the driver's side of the console.
const gate = {
  '-1': [.259, .192], 0: [0, 0],
  1: [.136, .192], 2: [.136, -.156],
  3: [0, .192], 4: [0, -.156], 5: [-.136, .192],
}

// Grip centres measured on the knob and the ratchet handle in the GLB.
// The driver's coordinate frame faces -Z, the native coachwork faces -X.
function handle(part, x, y, pitch) {
  const rest = new Vector3(x, y, 0).sub(part.pivot)
  const palm = new Quaternion().setFromEuler(new Euler(pitch, 0, 0))
  const point = new Vector3()
  return {
    position: new Vector3(), rotation: new Quaternion(),
    update() {
      point.copy(rest).applyQuaternion(part.angle).add(part.pivot)
      this.position.set(-point.z, point.y, point.x)
      const q = part.angle
      this.rotation.set(-q.z, q.y, q.x, q.w).multiply(palm)
    },
  }
}

// The parked blade is curved to the backlight. Rotate about the motor,
// then preserve each vertex's distance from the glass along its normal.
// h is distance up the hatch and w is squared distance from the centre.
function hatchBlade({ pivot, axis, coefficients, sweep }) {
  const centre = new Vector3(...pivot), normal = new Vector3(...axis)
  const up = new Vector3(-normal.y, normal.x, 0)
  const [a,b,c,d,e,f,g] = coefficients
  const height = v => {
    const h = v.dot(up), w = v.z * v.z
    return h * (a + h * (b + c * h)) + w * (d + h * (e + f * h) + g * w)
  }
  let elapsed = 0, last = 0
  const duration = 1.48
  return {
    pivot: centre, lift: 0, angle: new Quaternion(),
    follow(point) {
      const start = height(point)
      point.applyQuaternion(this.angle)
      point.addScaledVector(normal, height(point) - start)
    },
    update(input, dt) {
      // Intermittent wipe with an uninterrupted return when the rain stops.
      const wet = input.rain > .025 && !input.parked
      const delay = lerp(4.4, 1.2, clamp(input.rain || 0, 0, 1))
      if (wet || elapsed > 0) elapsed += dt
      if (elapsed >= duration && !wet) elapsed = 0
      else if (elapsed >= duration + delay) elapsed %= duration + delay
      const phase = Math.min(1, elapsed / duration)
      const angle = sweep * (.5 - .5 * Math.cos(phase * 2 * Math.PI))
      this.changed = angle !== last
      if (this.changed) this.angle.setFromAxisAngle(normal, angle)
      last = angle
    },
  }
}

// The original positions remain available on the prototype for every pose.
// Only the short prefix of each affected material stream needs an upload.
export function clioControls(native, resources) {
  const lever = new Vector3(-.090, .340, 0)
  const parkingPivot = new Vector3(.293, .321, 0)
  const pedal = new Vector3(-.626, .421, 0)
  const parts = {}
  for (const [name, pivot] of Object.entries({
    selector: lever, collar: lever, gaiter: lever, parking: parkingPivot,
    clutch: pedal, brake: pedal, accelerator: pedal,
  })) parts[name] = { pivot, angle: new Quaternion() }
  const batches = []
  native.getObjectByName('Chassis').traverse(mesh => {
    const source = mesh.geometry
    const controls = source?.userData.clioControls
    if (!controls) return
    const geometry = mesh.geometry = source.clone()
    resources.push(geometry)
    const ranges = []
    for (const [name, [start, count]] of Object.entries(controls)) {
      if (name === 'aerial') {
        // Replicate the Extended shape key once on the instance. Leave
        // the source at the measured roof height for other consumers.
        const mast = source.userData.mast
        const base = new Vector3(...mast.base)
        const axis = new Vector3(Math.cos(mast.tilt), Math.sin(mast.tilt), 0)
        const up = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), mast.lift)
        const { position, normal, tangent } = geometry.attributes
        const point = new Vector3()
        for (let i = start; i < start + count; i++) {
          point.fromBufferAttribute(position, i).sub(base)
          const t = clamp((point.dot(axis) - mast.root) / mast.range, 0, 1)
          point.addScaledVector(axis, mast.extension * t).applyQuaternion(up).add(base)
          position.setXYZ(i, point.x, point.y, point.z)
          point.fromBufferAttribute(normal, i).applyQuaternion(up)
          normal.setXYZ(i, point.x, point.y, point.z)
          point.fromBufferAttribute(tangent, i).applyQuaternion(up)
          tangent.setXYZ(i, point.x, point.y, point.z)
        }
        geometry.computeBoundingBox()
        geometry.computeBoundingSphere()
        continue
      }
      if (name === 'rearWiper') parts.rearWiper = hatchBlade(source.userData.hatchGlass)
      ranges.push({ part: parts[name], start, stop: start + count })
    }
    batches.push({ ranges, rest: source.attributes, pose: geometry.attributes })
  })
  const angles = new Euler(0, 0, 0, 'ZXY')
  const p = new Vector3(), n = new Vector3(), restPoint = new Vector3()
  function rotate(part, x, z, lift = 0) {
    part.changed = part.x !== x || part.z !== z || part.lift !== lift
    if (!part.changed) return
    part.x = x
    part.z = z
    part.lift = lift
    part.angle.setFromEuler(angles.set(x, 0, z))
  }
  function apply({ ranges, rest, pose }) {
    let begin = Infinity, end = 0
    for (const { part, start, stop } of ranges) {
      if (!part.changed) continue
      begin = Math.min(begin, start)
      end = Math.max(end, stop)
      for (let i = start; i < stop; i++) {
        restPoint.fromBufferAttribute(rest.position, i)
        p.copy(restPoint).sub(part.pivot)
        p.y += part.lift
        if (part.follow) part.follow(p)
        else p.applyQuaternion(part.angle)
        p.add(part.pivot)
        n.fromBufferAttribute(rest.normal, i).applyQuaternion(part.angle)
        let weight = 1
        if (part === parts.gaiter) {
          // Leave the bottom fold attached to the fixed, rectangular bezel.
          weight = smoothstep(restPoint.y, .341, .434)
          p.lerpVectors(restPoint, p, weight)
          n.lerp(restPoint.fromBufferAttribute(rest.normal, i), 1 - weight).normalize()
        }
        pose.position.setXYZ(i, p.x, p.y, p.z)
        pose.normal.setXYZ(i, n.x, n.y, n.z)
        if (rest.tangent) {
          restPoint.fromBufferAttribute(rest.tangent, i)
          n.copy(restPoint).applyQuaternion(part.angle)
          if (weight !== 1) n.lerp(restPoint, 1 - weight).normalize()
          pose.tangent.setXYZ(i, n.x, n.y, n.z)
        }
      }
    }
    if (end > begin) {
      for (const attribute of [pose.position, pose.normal, pose.tangent]) {
        if (!attribute) continue
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(begin * attribute.itemSize, (end - begin) * attribute.itemSize)
        attribute.needsUpdate = true
      }
    }
  }

  const knob = handle(parts.selector, -.066, .542, -.66)
  const grip = handle(parts.parking, .121, .383, -1.425)
  const hand = { reach: 0, brake: 0, position: new Vector3(), rotation: new Quaternion() }
  let previous = 1, current = 1, progress = 1, parked = false, wheels
  let reach = 0, transfer = 0, ratchet = 0, pull = 0, linger = 0, holdClutch = 0
  const approach = (a, b, step) => a + clamp(b - a, -step, step)
  const travel = input => Math.round(clamp(input || 0, 0, 1) * 128) / 128
  return (input, dt) => {
    const selected = input.parked ? 0 : (input.gear ?? 1)
    const demand = clamp(input.hand || 0, 0, 1)
    // The drivetrain responds immediately. The visible gate waits for a
    // grip, including on an unanticipated downshift or a quick brake tap.
    // A held photo uses dt=0 and must preserve a reach partway through.
    // Driver.place replaces the four contact records on travel and reset.
    // A previous intersection's unfinished shift must not follow the car.
    if (input.wheels !== wheels || input.parked || parked ||
        (dt === 0 && !reach && (selected !== current || demand !== ratchet))) {
      previous = current = selected
      progress = 1
      reach = transfer = pull = linger = holdClutch = 0
      ratchet = input.parked ? 1 : demand
    }
    wheels = input.wheels
    parked = !!input.parked
    if (!parked && dt > 0) {
      linger = Math.max(0, linger - dt)
      // Take up the slack just before the limiter, or while the driver
      // holds the brake for reverse. Do not shift on prediction alone.
      const ready = input.reverseTimer > .02 || (selected < 0 && input.brake > .1) ||
        (selected > 1 && input.brake > .15 && input.rpm < 2900) ||
        (selected > 0 && selected < 5 && input.rpm > 5200 && input.throttle > .4)
      if (ready) linger = .12
      if (demand > .045) pull = Math.max(pull, demand)
      const braking = pull > 0 || ratchet > 0
      const shifting = selected !== current || progress < 1
      const target = braking || shifting || linger > 0 ? 1 : 0
      // A direct transfer between controls clears the console without
      // taking a detour via the steering wheel.
      if (target) {
        const next = braking ? 1 : 0
        transfer = reach === 0 ? next : approach(transfer, next, dt / .155)
      }
      reach = approach(reach, target, dt / (target ? (braking ? .205 : .177) : .265))
      if (reach === 1 && transfer === 1) {
        ratchet = approach(ratchet, Math.max(pull, demand > .045 ? demand : 0), dt / .102)
        if (ratchet >= pull) pull = 0
      }
    }
    const engaged = reach === 1 && transfer === 0
    if (engaged && progress === 1 && selected !== current) {
      previous = current
      current = selected
      progress = 0
    }
    if (progress < 1) {
      progress = Math.min(1, progress + dt / .135)
      linger = .091
    }
    const a = gate[previous] || gate[0], b = gate[current] || gate[0]
    const x = lerp(a[0], b[0], smoothstep(progress, .30, .70))
    const z = a[1] * (1 - smoothstep(progress, 0, .37)) + b[1] * smoothstep(progress, .63, 1)
    rotate(parts.selector, x, z)
    const collar = current < 0 ? smoothstep(progress, 0, .28)
      : previous < 0 ? 1 - smoothstep(progress, .44, .77) : 0
    rotate(parts.collar, x, z, collar * .008)
    rotate(parts.gaiter, x, z)
    rotate(parts.parking, 0, -.31 * travel(ratchet))
    // On a surprise downshift the torque cut can end before the hand
    // reaches the knob. Maintain one continuous press through neutral.
    const changing = (transfer === 0 && selected !== current) || progress < .63
    holdClutch = approach(holdClutch, changing ? 1 : 0, dt / (changing ? .065 : .105))
    const clutch = Math.max(input.clutch ?? (input.shift || 0) * 13, holdClutch)
    rotate(parts.clutch, 0, -.356 * travel(clutch))
    rotate(parts.brake, 0, -.238 * travel(input.pedalBrake ?? input.brake))
    rotate(parts.accelerator, 0, -.272 * travel(input.throttle))
    parts.rearWiper.update(input, dt)
    for (const batch of batches) apply(batch)
    hand.reach = smoothstep(reach, 0, 1)
    hand.brake = smoothstep(transfer, 0, 1)
    if (hand.reach) {
      knob.update()
      grip.update()
      hand.position.lerpVectors(knob.position, grip.position, hand.brake)
      hand.position.y += .054 * 4 * hand.brake * (1 - hand.brake)
      hand.rotation.slerpQuaternions(knob.rotation, grip.rotation, hand.brake)
    }
    return hand
  }
}
