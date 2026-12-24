import * as THREE from 'three'
import { renderGroup, uniform } from 'three/tsl'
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
  // The shader cuts the well around this disc and shades it. Print no fake
  // recess here. Static sunburst under the scale. Alternate faint radial cuts
  // with fine circular tool marks and a turned brass chapter ring.
  for (let i = 0; i < 540; i++) {
    const a = i * 2 * PI / 540
    const x = Math.cos(a), y = Math.sin(a)
    const sheen = (.5 + .5*Math.cos(2*a + .94)) ** 4
    c.globalAlpha = (.12 + .88*sheen) * (.066 + .054*Math.sin(i*137.5))
    line(c, x*9, y*9, x*96, y*96, 1, '#b9c4c6')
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
}

function dialFace(c, index, crafted = false) {
  c.save()
  c.translate(index * 208 + 104, 104)
  const [label, max, count, warn] = dials[index]
  const g = c.createRadialGradient(-23, -42, 0, 0, 0, 104)
  g.addColorStop(0, crafted ? '#262a2d' : '#24303a')
  g.addColorStop(1, crafted ? '#0d0f11' : '#080d10')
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

// Share of each scale swept by its needle, in the order of the dials.
function readings(state) {
  const on = state.ignition !== false
  return [
    Math.abs(state.speed) * 3.6 / 320, on ? state.rpm / 9000 : 0, 0,
    on ? (86 + state.rpm / 530 + 2.8 * state.throttle) / 140 : 0, on ? .77 : 0,
  ].map(v => clamp(v, 0, 1))
}

function needles(c, state, crafted) {
  const kph = Math.round(Math.abs(state.speed) * 3.6)
  const ignition = state.ignition !== false
  const gear = state.gear < 0 ? 'R' : state.gear === 0 ? 'N' : String(state.gear)
  const vals = readings(state)
  for (let i = 0; i < dials.length; i++) {
    c.save()
    c.translate(i * 208 + 104, 104)
    if (i !== 2) {
      // The dressed cluster draws its needles in relief, above the print.
      if (crafted) { c.restore(); continue }
      c.rotate(angle(vals[i]))
      line(c, -15, 2, 87, 2, 5, '#0008')
      line(c, -15, 0, 87, 0, 3.8, '#fe6b43')
      circle(c, 0, 0, 9, '#191f25')
      circle(c, 0, 0, 5, gold)
    } else {
      if (ignition) {
        text(c, gear, -32, 0, 67, state.rpm > 7750 ? danger : white)
        text(c, String(kph).padStart(3, '0') + '  km/h', -5, 61, 19, '#80e9d8')
      }
      circle(c, -74, 0, 5, state.lights ? '#63bafe' : '#2c3742')
      circle(c, 74, 0, 5, state.brake > .08 ? danger : '#362821')
      if (state.hazardBlink > .5) arrows(c, 0, -26, 51)
    }
    c.restore()
  }
}

function arrows(c, x, y, span) {
  for (const side of [-1, 1]) {
    const tip = x + span * side
    for (const dy of [-7, 7]) line(c, tip, y, tip - 8 * side, y + dy, 4, '#73fda8')
    line(c, tip, y, tip - 18 * side, y, 4, '#73fda8')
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

// Both the 300 x 104 mm binnacle and the clock use the original silkscreen
// embedded by blender_src/clio/dashboard.py. Reserve the right part of this
// same canvas for the clock so both surfaces cost a single draw.
const clioAtlas = { width: 1536, height: 448, clockX: 1392, clockY: 124, clockR: 112 }

function clioGeometry(spec) {
  const { width, height, clockX, clockY, clockR } = clioAtlas
  const p = [], uv = [], faces = [0, 1, 2, 0, 2, 3]
  function add(v, u, t) {
    p.push(...v)
    uv.push(u / width, 1 - t / height)
  }
  add([-.15, -.052, 0], 2, 438)
  add([.15, -.052, 0], 1262, 438)
  add([.15, .052, 0], 1262, 2)
  add([-.15, .052, 0], 2, 2)
  const centre = new V(spec.wheel[0], .908, -.338)
  const axis = new V(1, 0, 0)
  const tilt = .105, radius = .026
  function clockPoint(x, y) {
    // The stamped heater panel is tilted 0.105 radians. Float the live
    // hands 1.5 mm above its face, inside the original moulded clock ring.
    const point = new V(.1134 + x * radius,
      .659 + .0065 * Math.sin(tilt) + y * radius * Math.cos(tilt),
      -.329 + .0065 * Math.cos(tilt) - y * radius * Math.sin(tilt))
    point.sub(centre).applyAxisAngle(axis, Math.atan(spec.tilt))
    add(point.toArray(), clockX + clockR * x, clockY - clockR * y)
  }
  clockPoint(0, 0)
  for (let i = 0; i < 36; i++) {
    const a = i * PI / 18
    clockPoint(Math.cos(a), Math.sin(a))
    faces.push(4, 5 + i, 5 + (i + 1) % 36)
  }
  // The head and the counterweight live on the same instrument draw as
  // the printed scale. Only the eight vertices below move at road speed.
  const hubX = (360 - 632) * .30 / 1260, hubY = (220 - 246) * .104 / 436
  function disk(r, depth, u) {
    const start = p.length/3, n = 20
    add([hubX, hubY, depth], u, 300)
    for (let i=0; i<n; i++) {
      const t = i*2*PI/n
      add([hubX+r*Math.cos(t), hubY+r*Math.sin(t), depth], u, 300)
      faces.push(start,start+1+i,start+1+(i+1)%n)
    }
  }
  disk(.0049,.0026,1400)
  disk(.0026,.0029,1340)
  const first = p.length/3
  const blade = []
  function arm(depth, u, shift, width) {
    const i = p.length/3
    for (const [x,y] of [[-.006,-width],[.039,-width*.4],[.039,width*.4],[-.006,width]]) {
      add([hubX+x,hubY+y+shift,depth], u, 300)
      blade.push([x,y,shift,depth])
    }
    faces.push(i,i+1,i+2,i,i+2,i+3)
  }
  arm(.0006,1340,-.00095,.00136)
  arm(.002,1460,0,.00107)
  const geo = new THREE.BufferGeometry()
  geo.setIndex(faces)
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const position = geo.attributes.position
  position.setUsage(THREE.DynamicDrawUsage)
  let last = -1
  function speedometer(speed) {
    const fraction = Math.round(clamp(Math.abs(speed)*3.6/200,0,1)*2000)/2000
    if (fraction === last) return
    last = fraction
    const a = -(.81+1.086*fraction)*PI
    const sn = Math.sin(a), cs = Math.cos(a)
    for (let i=0; i<blade.length; i++) {
      const [x,y,shift,depth] = blade[i]
      position.setXYZ(first+i,hubX+x*cs-y*sn,hubY+x*sn+y*cs+shift,depth)
    }
    position.clearUpdateRanges()
    position.addUpdateRange(first*3,blade.length*3)
    position.needsUpdate = true
  }
  return { geometry:geo, speedometer }
}

// Convert the lower-left UV convention of the workshop to canvas coordinates.
function clioDecal(c, image, x, y, w, h, dx, dy, dw = w * 2, dh = h * 2) {
  c.drawImage(image, x * 2, (512 - y - h) * 2, w * 2, h * 2, dx, dy, dw, dh)
}

function clioFace(c, image) {
  const { clockX, clockY, clockR } = clioAtlas
  clioDecal(c, image, 2, 2, 630, 218, 2, 2)
  // Clean artwork under the parked needle and the ignition-test lamps.
  clioDecal(c, image, 816, 8, 100, 70, 202, 218)
  for (let i = 0; i < 5; i++) {
    clioDecal(c, image, 816 + 34 * i, 86, 30, 28, 526 + i * 68, 278)
  }
  clioDecal(c, image, 835, 449, 56, 56, clockX - clockR, clockY - clockR, 224, 224)
  // Swatches sampled by the moving needle and its raised hub.
  for (const [u, color] of [[1340,'#090a0d'],[1400,'#292a30'],[1460,white]]) {
    c.fillStyle = color
    c.fillRect(u-20,280,40,40)
  }
}

function clioReadings(c, state, image) {
  const odometer = String(Math.floor(state.odometer / 1000) % 1e6).padStart(6, '0')
  c.fillStyle = '#09090c'
  c.fillRect(288, 174, 144, 32)
  for (let i = 0; i < 6; i++) {
    c.fillStyle = '#191b22'
    c.fillRect(290 + i * 24, 176, 20, 28)
    text(c, odometer[i], 300 + i * 24, 190, 25, white, 500)
  }
  if (state.ignition !== false && state.hand > .05) clioDecal(c, image, 816, 120, 30, 28, 526, 278)
  if (state.lights) clioDecal(c, image, 918, 120, 30, 28, 730, 278)
  if (state.hazardBlink > .5) arrows(c, 656, 305, 46)
  const { clockX, clockY } = clioAtlas
  function pointer(fraction, length, stroke) {
    const angle = fraction * 2 * PI
    line(c, clockX, clockY, clockX + Math.sin(angle) * length,
      clockY - Math.cos(angle) * length, stroke, white)
  }
  pointer(state.localMinute / 720, 55, 8)
  pointer(state.localMinute / 60, 84, 5)
  circle(c, clockX, clockY, 8, '#b9b7ac')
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

export function instruments(body, id, spec, dialSheet) {
  const classic = id === 'rive'
  const clio = id === 'clio'
  const display = classic ? canvas(1040, 208)
    : clio ? canvas(clioAtlas.width, clioAtlas.height) : canvas(900, 260)
  const c = display.getContext('2d', { alpha: false })
  const staticLayer = (classic || clio) && canvas(display.width, display.height)
  if (clio) clioFace(staticLayer.getContext('2d'), dialSheet)
  if (classic) {
    const bg = staticLayer.getContext('2d', { alpha: false })
    for (let i = 0; i < dials.length; i++) dialFace(bg, i)
  }
  const texture = new THREE.CanvasTexture(display)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  const panel = clio ? clioGeometry(spec) : null
  const screen = new THREE.Mesh(
    classic ? clusterGeometry() : clio ? panel.geometry : new THREE.PlaneGeometry(.411, .1187),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  )
  if (clio) {
    screen.position.set(spec.wheel[0], .908, -.338)
    screen.rotation.x = -Math.atan(spec.tilt)
  } else if (!classic) {
    const [x, y, z] = spec.wheel
    screen.position.set(x, y + .068, z - .116)
    screen.rotation.x = -Math.atan(spec.tilt)
    screen.translateZ(.0184)
  }
  screen.name = 'Instruments'
  body.add(screen)
  let cooldown = 0
  let power, blink
  let signature = ''
  let crafted = false
  // Edge lighting of the cluster, shared with the leather, the gloves and
  // the windscreen around it. Needle angles run anticlockwise from +X.
  const glow = uniform(0).setGroup(renderGroup)
  const pointers = uniform(new THREE.Vector4()).setGroup(renderGroup)
  return {
    screen, glow,
    craft(stage) {
      if (!classic || crafted) return
      crafted = true
      const bg = staticLayer.getContext('2d')
      for (let i = 0; i < dials.length; i++) dialFace(bg, i, true)
      screen.material.dispose()
      screen.material = sapphireDials(texture, stage, { glow, pointers })
      signature = ''
      cooldown = 0
    },
    update(state, dt) {
      cooldown -= dt
      const lit = state.lights && state.ignition && !state.parked
      glow.value = lit ? .10 + .90 * state.night : 0
      if (crafted) {
        const [speed, revs, , oil, fuel] = readings(state)
        pointers.value.set(-angle(speed), -angle(revs), -angle(oil), -angle(fuel))
      }
      // The key and flash relay are live even at rest. Invalidate the
      // cached canvas on an edge, not on every frame of the lamp fade.
      if (power !== state.ignition || blink !== (state.hazardBlink > .5)) {
        power = state.ignition
        blink = state.hazardBlink > .5
        cooldown = 0
        signature = ''
      }
      if (cooldown > 0 && !(clio && dt === 0)) return
      cooldown = state.cockpit ? 1 / 36 : 1 / 6
      panel?.speedometer(state.speed)
      const value = clio
        ? (Math.floor(state.odometer / 1000) * 2048 + state.localMinute) * 4
          + (state.lights ? 2 : 0) + (state.hand > .05 ? 1 : 0)
        : (crafted ? state.rpm > 7750 : Math.round(state.rpm / 8))
          + '/' + Math.round(Math.abs(state.speed) * 3.6)
          + '/' + state.gear + '/' + state.lights + '/' + (state.brake > .05)
      if (clio) {
        // Warm incandescent light on the printed dials after dusk.
        const level = Math.round(state.night * 32) / 32
        screen.material.color.setRGB(1, 1 - level * (state.lights ? .43 : .15),
          1 - level * (state.lights ? .69 : .18))
        screen.material.color.multiplyScalar(1 - level * (state.lights && power !== false ? .20 : .65))
      }
      if (signature === value) return
      signature = value
      if (staticLayer) {
        c.drawImage(staticLayer, 0, 0)
        if (clio) clioReadings(c, state, dialSheet)
        else needles(c, state, crafted)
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
