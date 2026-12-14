import { Vector3, MathUtils } from 'three'

const { clamp } = MathUtils

// Width at full radius, excluding the rounded shoulder and the tread grooves.
// A low traffic model keeps its wheel vertices in a combined skin.
function halfTread(w) {
  let width = 0
  w.wheel.traverse(mesh => {
    if (!mesh.isMesh || !/^(11|Rubber)/.test(mesh.material.name)) return
    const p = mesh.geometry.attributes.position
    for (let j = 0; j < p.count; j++) {
      if (Math.hypot(p.getX(j), p.getY(j)) >= w.radius - .00005)
        width = Math.max(width, Math.abs(p.getZ(j)))
    }
  })
  return width || w.radius * .205
}

function height(net, p, reference) {
  return net.height ? net.height(p.x, p.z, reference) : net.sample(p.x, p.z, reference).y
}

// Solve a final visual hub translation after the frame's interpolated body
// pose is known. The physics springs and all original wheel pivots keep their
// own state. The same call may be repeated by a diagnostic without drift.
export function tyreContact(wheels) {
  const hub = new Vector3(), base = new Vector3(), point = new Vector3()
  const up = new Vector3(), forward = new Vector3(), axle = new Vector3()
  const test = new Vector3(), moved = new Vector3()
  for (const w of wheels) {
    w.tread = halfTread(w)
    w.contact = new Vector3()
    w.gap = 0
  }
  return function ground(net, report = false) {
    const rows = report ? [] : undefined
    let frame = null
    for (const wheel of wheels) {
      const { link, radius, tread, steer, poseY } = wheel
      if (frame !== link.parent) {
        frame = link.parent
        frame.updateWorldMatrix(true, false)
        up.setFromMatrixColumn(frame.matrixWorld, 1).normalize()
      }
      link.position.y = poseY
      hub.copy(link.position).applyMatrix4(frame.matrixWorld)
      axle.set(0, 0, 1)
      if (steer) axle.applyQuaternion(steer.quaternion)
      axle.transformDirection(frame.matrixWorld)
      forward.crossVectors(up, axle).normalize()
      base.copy(hub).addScaledVector(up, -radius)
      const ref = base.y
      const step = .087
      const centre = height(net, base, ref)
      const f1 = height(net, test.copy(base).addScaledVector(forward, step), ref) - test.y
      const f2 = height(net, test.copy(base).addScaledVector(forward, -step), ref) - test.y
      const a1 = height(net, test.copy(base).addScaledVector(axle, tread), ref) - test.y
      const a2 = height(net, test.copy(base).addScaledVector(axle, -tread), ref) - test.y
      // Negative road clearance derivatives in wheel coordinates. Projection
      // onto the spring axis matters on ramps and on the banked bridge deck.
      const along = (f1 - f2) / (2 * step)
      const across = (a1 - a2) / (2 * tread)
      const centreGap = centre - ref
      const edge = Math.abs(f1 + f2 - 2 * centreGap) > .003 ||
        Math.abs(a1 + a2 - 2 * centreGap) > .003 || Math.max(Math.abs(along), Math.abs(across)) > .38
      let dy = clamp((1 + forward.y * along + axle.y * across) / Math.max(up.y, .5), .7, 1.4)
      let surfaceY = centre
      point.copy(base)
      if (!edge) {
        // Tangency on the rolling circle, then the low side of the tread.
        const norm = Math.hypot(along, dy)
        const side = Math.abs(across) < .0005 ? 0 : Math.sign(across) * tread
        point.copy(hub).addScaledVector(up, -radius * dy / norm)
          .addScaledVector(forward, radius * along / norm).addScaledVector(axle, side)
        surfaceY = height(net, point, ref)
      } else {
        // At a discontinuity the normal of a fitted plane is meaningless.
        // Test the footprint against the curb top, including the leading
        // arc of a rolling wheel. Refine the change in height near a step.
        dy = Math.max(.7, up.y)
        let best = centreGap
        if (a1 > best || a2 > best) {
          best = Math.max(a1, a2)
          point.addScaledVector(axle, a1 > a2 ? tread : -tread)
          surfaceY = point.y + best
        }
        for (const dir of [-1, 1]) {
          const end = (dir < 0 ? f2 : f1) - centreGap
          let lo = 0, hi = step
          const refine = end > .016
          for (let k = 0; k < (refine ? 6 : 1); k++) {
            const x = k === 0 ? hi : .5 * (lo + hi)
            test.copy(hub).addScaledVector(forward, dir * x)
              .addScaledVector(up, -Math.sqrt(radius * radius - x * x))
            const h = height(net, test, ref)
            if (h - test.y > best) {
              point.copy(test)
              surfaceY = h
              best = h - test.y
            }
            if (h - centre - forward.y * x * dir > end * .5) hi = x
            else lo = x
          }
        }
      }
      // Bump and droop stops are relative to the hub's *rest* position.
      // An extreme drop must leave the wheel airborne rather than detach it.
      const min = Math.max(-.146, radius - .118 - poseY)
      // Include a small allowance for tyre deflection on a raised curb.
      const max = Math.min(.146, radius + .136 - poseY)
      const before = point.y - surfaceY
      let correction = 0
      for (let j = 0; j < 3; j++) {
        const residual = point.y + correction * up.y - surfaceY
        if (Math.abs(residual) < .00002) break
        const next = clamp(correction - residual / dy, min, max)
        if (!Number.isFinite(next) || Math.abs(next - correction) < .000001) break
        correction = next
        moved.copy(point).addScaledVector(up, correction)
        // Vertical springs leave the sampling location unchanged.
        if (up.y > .99999999) break
        surfaceY = height(net, moved, ref)
      }
      link.position.y = poseY + correction
      wheel.contact.copy(point).addScaledVector(up, correction)
      wheel.gap = wheel.contact.y - surfaceY
      if (report) {
        point.addScaledVector(up, correction)
        hub.addScaledVector(up, correction)
        rows.push({ key: wheel.wheel.name.slice(-2), x: point.x, y: point.y, z: point.z,
          point: point.clone(), hub: hub.clone(), radius, surfaceY, residual: point.y - surfaceY,
          before, correction, travel: link.position.y - radius,
          limited: correction <= min + .000001 || correction >= max - .000001 })
      }
    }
    return rows
  }
}
