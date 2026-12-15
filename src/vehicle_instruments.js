import * as THREE from 'three'
import { sapphireDials } from './rive-craft.js'

const V = THREE.Vector3
const PI = Math.PI
const clamp = THREE.MathUtils.clamp
const gold = '#e8b465', white = '#f6f1dc', danger = '#ff513b'
const face = (n, bold = 600) => bold + ' ' + n + 'px Bahnschrift, "Segoe UI", sans-serif'

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function line(c, x0, y0, x1, y1, width, color) {
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

function circle(c, x, y, radius, color) {
  c.beginPath()
  c.arc(x, y, radius, 0, PI * 2)
  c.fillStyle = color
  c.fill()
}

function text(c, str, x, y, size, color = white, weight = 600) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.font = face(size, weight)
  c.fillText(str, x, y)
}

function angle(f) { return (.766 + 1.468 * f) * PI }

const dials = [
  ['KM/H', 320, 8, .96],
  ['TR/MIN ×1000', 9, 9, .84],
  ['RIVE   37', 0, 7, .8],
  ['HUILE  °C', 140, 7, .83],
  ['ESSENCE', 1, 4, 1.1],
]

function engineTurning(c) {
  // Static sunburst under the printed scale. Alternate faint radial cuts
  // with fine circular tool marks and a turned brass chapter ring.
  for (let i = 0; i < 540; i++) {
    const a = i * 2 * PI / 540
    const x = Math.cos(a), y = Math.sin(a)
    const sheen = (.5 + .5*Math.cos(2*a + .94)) ** 4
    c.globalAlpha = (.12 + .88*sheen) * (.057 + .048*Math.sin(i*137.5))
    line(c, x*9, y*9, x*96, y*96, 1, '#9cc5d1')
  }
  c.globalAlpha = 1
  const ring = (radius, width, colour) => {
    c.beginPath()
    c.arc(0, 0, radius, 0, 2 * PI)
    c.lineWidth = width
    c.strokeStyle = colour
    c.stroke()
  }
  for (let r = 12; r < 94; r += 2) ring(r, .65, '#b7ccd015')
  ring(73, .9, '#c6995766')
  ring(95, 1.8, '#d3ac69')
  const recess = c.createRadialGradient(0, 3, 83, 0, 2, 102)
  recess.addColorStop(0, '#00000000')
  recess.addColorStop(1, '#000205f5')
  circle(c, 0, 0, 101, recess)
  ring(100, 1, '#858b87')
}

function dialFace(c, index, crafted = false) {
  c.save()
  c.translate(index * 208 + 104, 104)
  const [label, max, count, warn] = dials[index]
  const g = c.createRadialGradient(-23, -42, 0, 0, 0, 104)
  g.addColorStop(0, '#24303a')
  g.addColorStop(1, '#080d10')
  circle(c, 0, 0, 104, '#020304')
  circle(c, 0, 0, 99, '#575247')
  circle(c, 0, 0, 98, g)
  if (crafted) engineTurning(c)
  if (max) {
    for (let i = 0; i <= count * 5; i++) {
      const t = i / (count * 5)
      const a = angle(t)
      const major = i % 5 === 0
      const x = Math.cos(a), y = Math.sin(a)
      const r = major ? 76 : 84
      const color = (index === 4 ? t < .18 : t >= warn) ? danger : white
      line(c, x * r, y * r, x * 93, y * 93, major ? 3.9 : 1.4, color)
      if (major) {
        const value = index === 4 ? ['0', '¼', '½', '¾', '1'][i / 5] : String(Math.round(t * max))
        text(c, value, x * 62, y * 62, index === 1 ? 17 : 14, color)
      }
    }
    text(c, label, 0, 47, 11, gold)
  } else {
    text(c, label, -8, -57, 14, gold)
    line(c, -56, -42, 56, -42, 1, '#ac8c61')
    line(c, -56, 38, 56, 38, 1, '#ac8c61')
  }
  c.restore()
}

function needles(c, state, crafted) {
  const kph = Math.round(Math.abs(state.speed) * 3.6)
  const gear = state.gear < 0 ? 'R' : state.gear === 0 ? 'N' : String(state.gear)
  const vals = [
    kph / 320, state.rpm / 9000, 0, (86 + state.rpm / 530 + 2.8 * state.throttle) / 140, .77,
  ]
  for (let i = 0; i < dials.length; i++) {
    c.save()
    c.translate(i * 208 + 104, 104)
    if (i !== 2) {
      if (crafted) {
        c.save()
        c.translate(2.2, 3.6)
        c.rotate(angle(clamp(vals[i], 0, 1)))
        line(c, -14, 0, 87, 0, 7, '#01040966')
        circle(c, 0, 0, 10, '#01040999')
        c.restore()
      }
      c.rotate(angle(clamp(vals[i], 0, 1)))
      line(c, -15, 2, 87, 2, 5, '#0008')
      line(c, -15, 0, 87, 0, 3.8, '#fe6b43')
      if (crafted) line(c, 5, -1, 86, -1, 1, '#ffce91')
      circle(c, 0, 0, 9, '#191f25')
      circle(c, 0, 0, 5, gold)
    } else {
      text(c, gear, -32, 0, 67, state.rpm > 7750 ? danger : white)
      text(c, String(kph).padStart(3, '0') + '  km/h', -5, 61, 19, '#80e9d8')
      circle(c, -74, 0, 5, state.lights ? '#63bafe' : '#2c3742')
      circle(c, 74, 0, 5, state.brake > .08 ? danger : '#362821')
    }
    c.restore()
  }
}

function digital(c, state, hatch) {
  const kph = Math.round(Math.abs(state.speed) * 3.6)
  const gear = state.gear < 0 ? 'R' : state.gear === 0 ? 'N' : String(state.gear)
  const accent = hatch ? '#64b0ff' : '#ff8847'
  c.fillStyle = '#090e14'
  c.fillRect(0, 0, 900, 260)
  for (let i = 0; i < 45; i++) {
    const x = 28 + i * 18.9
    c.fillStyle = state.rpm / 200 >= i ? i >= 37 ? danger : i >= 30 ? gold : accent : '#1e282f'
    c.fillRect(x, 17, 15, 20)
    if (i % 5 === 0) text(c, String(i / 5), x + 7, 54, 19, white)
  }
  text(c, '9', 876, 54, 19)
  line(c, 279, 76, 279, 218, 2, '#54616d')
  line(c, 584, 76, 584, 218, 2, '#54616d')
  text(c, gear, 160, 148, 112, state.rpm > 7750 ? danger : accent)
  text(c, 'RAPPORT', 160, 219, 17)
  text(c, kph, 433, 148, 114, white, 700)
  text(c, 'KM/H', 433, 219, 17, accent)
  text(c, hatch ? 'SILEX    R2' : 'SILLAGE    V10', 728, 95, 25, accent)
  text(c, Math.round(state.rpm) + '  TR/MIN', 728, 148, 29)
  text(c, (state.lights ? 'PHARES' : 'AUTO') + '    •    ' + (state.brake > .05 ? 'FREIN' : 'SPORT'),
    728, 201, 22, state.brake > .05 ? danger : white)
}

function clusterGeometry() {
  const indices = [], vertices = [], uv = []
  const normal = new V(0, .37, 1).normalize()
  const across = new V(1, 0, 0)
  const up = new V().crossVectors(normal, across)
  const centers = [-.47, -.334, -.201, .02, .128]
  for (let dial = 0; dial < centers.length; dial++) {
    // Gauge trim already exists in Rive37.glb. Mount the lit dials inside it.
    const center = new V(centers[dial], .769, -.1345).addScaledVector(normal, .002)
    const start = vertices.length / 3
    vertices.push(...center.toArray())
    uv.push((dial + .5) / 5, .5)
    for (let j = 0; j < 40; j++) {
      const x = Math.cos(j * 2 * PI / 40), y = Math.sin(j * 2 * PI / 40)
      const pos = center.clone().addScaledVector(across, x * .0515).addScaledVector(up, y * .0515)
      vertices.push(...pos.toArray())
      uv.push((dial + .5 + x * .499) / 5, .5 + y * .499)
      indices.push(start, start + 1 + j, start + 1 + (j + 1) % 40)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  return geo
}

export function instruments(body, id, spec) {
  const classic = id === 'rive'
  const display = classic ? canvas(1040, 208) : canvas(900, 260)
  const c = display.getContext('2d', { alpha: false })
  const staticLayer = classic && canvas(display.width, display.height)
  if (classic) {
    const bg = staticLayer.getContext('2d', { alpha: false })
    for (let i = 0; i < dials.length; i++) dialFace(bg, i)
  }
  const texture = new THREE.CanvasTexture(display)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  const screen = new THREE.Mesh(
    classic ? clusterGeometry() : new THREE.PlaneGeometry(.411, .1187),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  )
  if (!classic) {
    const [x, y, z] = spec.wheel
    screen.position.set(x, y + .068, z - .116)
    screen.rotation.x = -Math.atan(spec.tilt)
    screen.translateZ(.0184)
  }
  screen.name = 'Instruments'
  body.add(screen)
  let cooldown = 0
  let signature = ''
  let crafted = false
  return {
    screen,
    craft(stage) {
      if (!classic || crafted) return
      crafted = true
      const bg = staticLayer.getContext('2d')
      for (let i = 0; i < dials.length; i++) dialFace(bg, i, true)
      screen.material.dispose()
      screen.material = sapphireDials(texture, stage)
      signature = ''
      cooldown = 0
    },
    update(state, dt) {
      cooldown -= dt
      if (cooldown > 0) return
      cooldown = state.cockpit ? 1 / 36 : 1 / 6
      const value = Math.round(state.rpm / 8) + '/' + Math.round(Math.abs(state.speed) * 3.6)
        + '/' + state.gear + '/' + state.lights + '/' + (state.brake > .05)
      if (signature === value) return
      signature = value
      if (classic) {
        c.drawImage(staticLayer, 0, 0)
        needles(c, state, crafted)
      } else digital(c, state, id === 'hatch')
      texture.needsUpdate = true
    },
    dispose() {
      texture.dispose()
      screen.geometry.dispose()
      screen.material.dispose()
    },
  }
}
