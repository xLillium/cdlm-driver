/** Offline visual QA. Chromium receives only module/GLB bytes from this tree.
 * No server, downloads, browser profile or external scene assets are needed.
 * node qa/vehicle/render.mjs --webgpu rive_front rive_cockpit hatch_side
 */
import { chromium } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const local = path.dirname(fileURLToPath(import.meta.url))
const project = path.resolve(local, '../..')
const output = process.env.QA_OUT || local
await mkdir(output, { recursive: true })
const gpu = process.argv.includes('--webgpu') || process.argv.includes('--fallback')
const fallback = process.argv.includes('--fallback')
const batched = gpu && !process.argv.includes('--original')
const explore = process.argv.includes('--explore')
const contact = process.argv.includes('--contact')
const views = process.argv.slice(2).filter(s => !s.startsWith('-'))
if (!views.length && !contact) views.push('rive_front', 'rive_rear', 'rive_cockpit', ...(explore ? [] : ['hatch_cockpit', 'super_cockpit']))
const origin = 'http://127.0.0.1:39137'
const browser = await chromium.launch({
  channel: 'chromium', headless: true,
  args: ['--enable-unsafe-webgpu', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', e => { errors.push(String(e)); console.error(e) })
page.on('console', m => {
  if (m.type() === 'error') errors.push(m.text())
  if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 1000))
})
const map = {
  three: '/node_modules/three/build/three.module.js',
  'three/tsl': '/node_modules/three/build/three.tsl.js',
  'three/webgpu': '/node_modules/three/build/three.webgpu.js',
  'three/addons/': '/node_modules/three/examples/jsm/',
}
const html = '<!doctype html><meta charset="utf-8"><style>*{margin:0;display:block}script,head{display:none}</style>'
  + '<script type="importmap">' + JSON.stringify({ imports: map }) + '</script>'
await page.route('**/*', async route => {
  const request = new URL(route.request().url())
  if (request.origin !== origin) return route.abort()
  const file = request.pathname.slice(1)
  if (!file) return route.fulfill({ contentType: 'text/html', body: html })
  if (file === 'favicon.ico') return route.fulfill({ status: 204 })
  if (contact && /^map\/(ground\.bin|land\.bin|world\.json)\.gz$/.test(file))
    return route.fulfill({ contentType: 'application/octet-stream', body: await readFile(path.join(project,'public',file)) })
  if (!/^(src\/(vehicle\w*|asset-url|archive|shadows|camera|math|driving|network|contact|priority)\.js|node_modules\/three\/.+\.js|assets\/(vehicle_\w+|Rive37)\.glb)$/.test(file))
    return route.fulfill({ status: 404 })
  const asset = file.endsWith('.glb')
  const body = await readFile(path.join(project, asset ? 'public' : '', file))
  return route.fulfill({ contentType: asset ? 'model/gltf-binary' : 'text/javascript', body })
})
try {
  await page.goto(origin)
  const backend = await page.evaluate(async ({ gpu, fallback, explore, batched }) => {
    const THREE = await import(gpu ? 'three/webgpu' : 'three')
    const { loadVehicles } = await import('/src/vehicles.js')
    const { CameraRig } = await import('/src/camera.js')
    const { loadWalker } = await import('/src/vehicle_walker.js')
    const make = await loadVehicles({ explore })
    window.contactCheck = async () => {
      const { RoadNetwork } = await import('/src/network.js')
      const { SurfaceIndex, geometryParts } = await import('/src/contact.js')
      const { Driver, STEP } = await import('/src/driving.js')
      const load = async name => {
        const body = (await fetch('/map/' + name + '.gz')).body.pipeThrough(new DecompressionStream('gzip'))
        return new Response(body).arrayBuffer()
      }
      const [world, terrain, land] = await Promise.all(['world.json','ground.bin','land.bin'].map(load))
      const net = new RoadNetwork(JSON.parse(new TextDecoder().decode(world)), terrain)
      net.contact = new SurfaceIndex(geometryParts(land))
      const road = net.getIntro(true)
      const car = make()
      if (batched) car.batchFinishes()
      const driver = new Driver(net)
      const samples = [], errors = [], before = []
      const worst = []
      let limited = 0, curb = 0, span = 0
      // Sample the real route with the runtime driver's normal load, grade,
      // independent spring state and steering. This is a geometric sweep,
      // separate from the human-input route test in the full game.
      for (let s = 0; s < road.length; s += .39) {
        const pose = road.at(s)
        driver.place(pose)
        driver.steer = Math.sin(.035 * s) * .34
        driver.ax = Math.sin(.071 * s) * 4.3
        driver.ay = Math.cos(.083 * s) * 5.2
        driver.speed = 9.75
        for (let k = 0; k < 15; k++) driver.suspension(STEP)
        car.root.position.set(driver.x,driver.y + .006,driver.z)
        car.root.rotation.set(driver.roadPitch,driver.yaw,driver.roadRoll,'YXZ')
        car.update(driver, .04)
        const start = performance.now()
        const rows = car.ground(net, true)
        samples.push(performance.now()-start)
        for (const [i,r] of rows.entries()) {
          if (driver.wheels[i].bridge) span++
          if (driver.wheels[i].curb) curb++
          if (r.limited) limited++
          errors.push(Math.abs(r.residual) * 1000)
          before.push(Math.abs(r.before) * 1000)
          if (Math.abs(r.residual) > .001) worst.push({ s, ...r })
        }
      }
      const stats = list => {
        list.sort((a,b) => a - b)
        return { median:list[Math.floor(list.length * .5)], p99:list[Math.floor(list.length*.99)],
          max:list.at(-1), mean:list.reduce((a,b) => a+b, 0) / list.length }
      }
      car.dispose()
      return { distance:road.length, poses:samples.length, contacts:errors.length, bridge:span, curb, limited,
        beforeMM:stats(before), residualMM:stats(errors), correctionMs:stats(samples),
        overOneMM:worst.length, outliers:worst.sort((a,b) => Math.abs(b.residual)-Math.abs(a.residual)).slice(0,5) }
    }
    const renderer = gpu ? new THREE.WebGPURenderer({ antialias: true, forceWebGL: fallback, logarithmicDepthBuffer: true })
      : new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    if (gpu) await renderer.init()
    renderer.setSize(1280, 720)
    renderer.info.autoReset = false
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.03
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    document.body.append(renderer.domElement)
    const scene = new THREE.Scene()
    const cam = new THREE.PerspectiveCamera(36, 16 / 9, .023, 300)
    const rig = new CameraRig(cam, null)
    // Synthetic softbox environment. No imported bitmaps or HDR maps.
    const width = 512, height = 256
    const lightMap = new Float32Array(width * height * 4)
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
      const o = 4 * (j * width + i)
      const u = i/width, v = j/height
      const sky = v < .5 ? .155 : .78
      const bright = v > .59 && v < .75 && Math.sin(u*19) > .016 ? 3.8 : 0
      lightMap[o] = sky*.87 + bright
      lightMap[o + 1] = sky*.97 + bright
      lightMap[o + 2] = sky*1.17 + bright
      lightMap[o + 3] = 1
    }
    const environment = new THREE.DataTexture(lightMap, width, height, THREE.RGBAFormat, THREE.FloatType)
    environment.mapping = THREE.EquirectangularReflectionMapping
    environment.needsUpdate = true
    scene.environment = environment
    scene.background = new THREE.Color(0x9bb7ce)
    scene.environmentIntensity = .9
    const sun = new THREE.DirectionalLight(0xfff0d7, 2.45)
    sun.position.set(-5, 6, 3)
    sun.castShadow = true
    const { SUN_LAYER } = await import('/src/shadows.js')
    sun.shadow.camera.layers.enable(SUN_LAYER)
    sun.shadow.mapSize.set(1536, 1536)
    sun.shadow.normalBias = .002
    sun.shadow.bias = -.00015
    Object.assign(sun.shadow.camera, { near: .1, far: 32, left: -3.4, right: 3.4, top: 3.4, bottom: -3.4 })
    scene.add(sun)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: 0x585d63, roughness: .8 }))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)
    const road = new THREE.Group()
    for (let i = -10; i < 10; i++) for (const sign of [-1, 1]) {
      const marker = new THREE.Mesh(new THREE.PlaneGeometry(.14, 3.1),
        new THREE.MeshBasicMaterial({ color: 0xfffdf3 }))
      marker.position.set(sign*3, .01, i*5.7)
      marker.rotation.x = -Math.PI/2
      road.add(marker)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.13, .14, 5, 8),
        new THREE.MeshStandardMaterial({ color: 0x535f68 }))
      post.position.set(sign*5, 2.5, i*7)
      road.add(post)
    }
    scene.add(road)
    const mirror = new THREE.RenderTarget(512, 156)
    const back = new THREE.PerspectiveCamera(36, 512/156, .04, 135)
    back.position.set(0,1.3,1.8)
    back.lookAt(0,1,25)
    const cars = new Map()
    let people = null, furniture = null
    async function motion(shot, car) {
      const wheels = shot === 'wheels'
      const cols = wheels ? 4 : 3
      const rows = wheels ? 2 : 1
      const width = Math.floor(1280 / cols), height = 720 / rows
      car.root.visible = true
      road.visible = !wheels
      sun.position.set(-5, 6, 3)
      cam.aspect = width / height
      cam.fov = wheels ? 28 : 79
      cam.updateProjectionMatrix()
      renderer.info.reset()
      renderer.autoClear = false
      renderer.clear()
      renderer.setScissorTest(true)
      for (let i=0; i<rows*cols; i++) {
        const x = i % cols * width, y = Math.floor(i / cols) * height
        renderer.setViewport(x,y,width,height)
        renderer.setScissor(x,y,width,height)
        if (wheels) {
          // A tracking camera for each tyre. Rows are one 64 ms interval
          // apart while the car enters a left turn at walking speed.
          if (i % 4 === 0) car.update({ steer: .305, speed: 1.28, omega: .154, v: .204 }, i ? .064 : 0)
          car.root.updateMatrixWorld(true)
          const hub = car.wheels[i % 4].wheel.getWorldPosition(new THREE.Vector3())
          cam.position.copy(hub).add(new THREE.Vector3((i % 2 ? 1 : -1) * 1.96, .161, -.041))
          cam.lookAt(hub)
        } else {
          car.update({ steer: (i-1)*.64, speed: 0, gear: 1, cockpit: true }, .2)
          cam.position.copy(car.cockpit)
          cam.lookAt(new THREE.Vector3(...car.spec.wheel).add(new THREE.Vector3(0,.106,0)))
        }
        renderer.render(scene,cam)
      }
      renderer.setScissorTest(false)
      renderer.setViewport(0,0,1280,720)
      renderer.autoClear = true
      cam.aspect = 16/9
      await new Promise(resolve => requestAnimationFrame(resolve))
      return { shot, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls,
        triangles: renderer.info.render.triangles }
    }
    let parked = null
    async function parking(shot) {
      if (!parked) {
        parked = make.parked(['city', 'van', 'estate', 'traffic'].map((id, i) => ({
          id, x:(i-1.5)*2.65, y:0, z:0, yaw:.37,
          rack:[false,'ladder','box','bars'][i], paint:[0x942825, 0xddd8c9, 0x354557, 0x365450][i],
        })))
        scene.add(parked.root)
      }
      const rear = shot.includes('rear')
      const far = shot.includes('far')
      const distant = shot.includes('street')
      road.visible = false
      sun.position.set(rear ? 3.4 : -3.4, 5.3, rear ? 6.3 : -6.3)
      cam.fov = 34
      cam.near = .023
      cam.position.set(distant ? -14 : -.54, distant ? 2 : 3.6, (rear ? 1 : -1) * (distant ? 59 : 12))
      cam.lookAt(0, .88, 0)
      cam.updateProjectionMatrix()
      parked.update(cam.position, 135, far || distant ? 0 : 62)
      renderer.render(scene, cam)
      await new Promise(resolve => requestAnimationFrame(resolve))
      renderer.info.reset()
      renderer.render(scene, cam)
      return { shot, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls,
        triangles: renderer.info.render.triangles }
    }
    async function walkers(shot) {
      if (!people) {
        const player = await loadWalker()
        people = [player, ...[0,1,2,3,4,5].map(i => player.createLocal(i))]
        for (const actor of people) scene.add(actor.root)
      }
      const locals = shot.startsWith('locals')
      const face = shot.startsWith('face') || shot.startsWith('blink')
      const individual = shot.startsWith('civil') || shot.startsWith('seat') || shot.startsWith('cafe') || face
      const bench = shot.startsWith('seat') || shot.startsWith('cafe')
      if (bench) {
        if (!furniture) {
          furniture = new THREE.Group()
          const wood = new THREE.MeshStandardMaterial({ color:0x9d6943, roughness:.74 })
          const iron = new THREE.MeshStandardMaterial({ color:0x35403c, roughness:.42 })
          function box(x,y,z,w,h,d,m) {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m)
            mesh.position.set(x,y,z)
            mesh.castShadow = mesh.receiveShadow = true
            furniture.add(mesh)
            return mesh
          }
          box(0,.436,0,.79,.048,.436,wood)
          for (const x of [-.32,.32]) for(const z of [-.16,.16]) box(x,.214,z,.045,.428,.045,iron)
          furniture.userData.top=box(0,.725,-.67,1.015,.03,.69,wood)
          furniture.userData.post=box(0,.355,-.67,.08,.71,.08,iron)
          scene.add(furniture)
        }
        furniture.visible = true
        furniture.userData.top.visible = furniture.userData.post.visible = shot.startsWith('cafe')
      }
      const fit = Number(shot.replace(/[^0-9]/g, '')) || 0
      const running = shot.startsWith('run')
      const idle = face || bench || ['idle','front','rear','portrait'].includes(shot)
      const rear = shot.includes('rear')
      const side = shot.includes('side')
      road.visible = false
      sun.position.set(rear ? 3.4 : -3.4, 5.3, rear ? 6.3 : -6.3)
      for (let i = 0; i < people.length; i++) {
        const actor = people[i]
        actor.root.visible = locals ? i > 0 : i === (individual ? 1 + fit : 0)
        actor.root.position.set(locals ? (i-3.5)*.738 : 0, 0, 0)
        actor.root.rotation.y = locals ? (i%2 ? .29 : -.34) : 0
        if (!actor.root.visible) continue
        const n = idle ? 52 : 70 + fit
        for (let f = 0; f < n; f++) {
          actor.update({ speed: idle ? 0 : running ? 5.2 : 1.52, turn: 0,
            pose:bench ? 'seated' : 'standing', tableHeight:shot.startsWith('cafe') ? .74 : undefined,
            blink:shot.startsWith('blink') ? 1 : face ? 0 : undefined }, 1 / 60)
        }
      }
      cam.fov = 34
      cam.near = .023
      if (locals) cam.position.set(0, 1.04, rear ? 4.52 : shot.includes('far') ? -26 : -4.52)
      else if (face) {
        const height = 1.596 * people[fit+1].scale
        cam.position.set(side ? -.69 : -.237,height+.018,side ? -.356 : -.697)
        cam.lookAt(0,height,-.027)
      }
      else if (bench) cam.position.set(side ? -2.63 : -1.32,.96,side ? -.03 : -2.54)
      else if (side) cam.position.set(-3.43, 1.05, -.13)
      else if (shot==='portrait') cam.position.set(-.52, 1.574, -1.02)
      else cam.position.set(rear ? 1.1 : -1.16, 1.16, rear ? 3.13 : -3.13)
      if (!face) cam.lookAt(0, shot==='portrait' ? 1.5 : bench ? .646 : .887, bench ? -.147 : 0)
      cam.updateProjectionMatrix()
      renderer.render(scene, cam)
      await new Promise(resolve => requestAnimationFrame(resolve))
      renderer.info.reset()
      renderer.render(scene, cam)
      return { shot, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls,
        triangles: renderer.info.render.triangles }
    }
    let train, tracks
    async function railway(shot) {
      if (!train) {
        train = await (await import('/src/vehicle_train.js')).loadTrain()
        tracks = new THREE.Group()
        tracks.add(train.root)
        scene.add(tracks)
        const rail = new THREE.BoxGeometry(.064, .14, 180)
        const steel = new THREE.MeshStandardMaterial({ color:0x939594, roughness:.32, metalness:.7 })
        for (const sign of [-1,1]) {
          const beam = new THREE.Mesh(rail, steel)
          beam.position.set(.751 * sign,-.07,0)
          tracks.add(beam)
        }
        const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(2.59,.102,.26),
          new THREE.MeshStandardMaterial({ color:0x64605a }), 240)
        for (let i=0; i<240; i++) ties.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0,-.191, (i-120)*.615))
        tracks.add(ties)
      }
      tracks.visible = true
      road.visible = false
      ground.position.y = -.233
      const night = shot === 'dark' || shot === 'tail'
      const station = shot === 'station' || shot === 'dark'
      const cfg = {
        front: [7.6,2.52,-45.2,0,1.926,-34.53,31],
        cab: [2.4,1.809,-45.8,0,1.893,-38.7,38],
        side: [-22.3,3.54,-28,0,1.67,-26,39],
        station: [6.8,2.17,-30.9,0,1.91,-29.3,35],
        dark: [-6.6,2.04,-6.32,0,1.918,-3.22,34],
        tail: [-7.8,2.419,48.2,0,1.955,33.6,32],
        air: [49.3,23.47,-38,0,2.18,-10,42],
        trailer: [14.21,6.821,1.6,0,2.508,0,39],
      }[shot]
      const [x,y,z,tx,ty,tz,fov] = cfg
      cam.fov = fov
      cam.near = .06
      cam.position.set(x,y,z)
      cam.lookAt(tx,ty,tz)
      cam.updateProjectionMatrix()
      sun.intensity = night ? .153 : 2.45
      scene.environmentIntensity = night ? .061 : .9
      scene.background.setHex(night ? 0x141d2e : 0x9bb7ce)
      sun.position.set(x < 0 ? -22 : 22,38,(z < 0 ? -30 : 30)+tz)
      sun.target.position.set(tx,ty,tz)
      scene.add(sun.target)
      Object.assign(sun.shadow.camera, { near:.1, far:125, left:-16, right:16, top:16, bottom:-16 })
      sun.shadow.camera.updateProjectionMatrix()
      train.update({ destination:'Saumur', night: night ? 1 : 0 }, 2)
      train.update({ destination:'Saumur', night: night ? 1 : 0,
        doors:station, platformSide:x > 0 ? 1 : -1 }, 2)
      renderer.render(scene,cam)
      await new Promise(resolve => requestAnimationFrame(resolve))
      renderer.info.reset()
      renderer.render(scene,cam)
      await new Promise(resolve => requestAnimationFrame(resolve))
      return { shot, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls,
        triangles: renderer.info.render.triangles }
    }
    window.drawCar = async label => {
      const [id, shot] = label.split('_')
      for (const c of cars.values()) c.root.visible = false
      if (parked) parked.root.visible = false
      if (people) for (const actor of people) actor.root.visible = false
      if (furniture) furniture.visible = false
      if (id === 'train') return railway(shot)
      if (tracks?.visible) {
        tracks.visible = false
        ground.position.y = 0
        sun.intensity = 2.45
        scene.environmentIntensity = .9
        scene.background.setHex(0x9bb7ce)
        sun.target.position.set(0,0,0)
        Object.assign(sun.shadow.camera, { near: .1, far: 32, left: -3.4, right: 3.4, top: 3.4, bottom: -3.4 })
        sun.shadow.camera.updateProjectionMatrix()
      }
      if (id === 'walk') return walkers(shot)
      if (id === 'park') {
        if (parked) parked.root.visible = true
        return parking(shot)
      }
      const low = shot === 'lod'
      const key = id + low
      if (!cars.has(key)) {
        const c = make(id, low)
        if (batched) c.batchFinishes()
        scene.add(c.root)
        cars.set(key, c)
      }
      for (const c of cars.values()) c.root.visible = false
      const car = cars.get(key)
      if (shot === 'wheels' || shot === 'hands') return motion(shot, car)
      const inside = ['cockpit','lock','hood','wet','wipe'].includes(shot)
      road.visible = inside
      if (inside) {
        renderer.setRenderTarget(mirror)
        renderer.render(scene, back)
        renderer.setRenderTarget(null)
        car.setMirrorTexture(mirror.texture)
      }
      car.root.visible = true
      const cockpit = inside && shot !== 'hood'
      const d = {
        speed: 29, steer: shot === 'lock' ? .37 : shot === 'front' ? -.195 : 0,
        rpm: 5460, gear: 3, lights: true, brake: shot === 'rear' ? 1 : 0,
        cockpit, parked: shot === 'parked', pitch: 0, roll: 0, roadPitch: 0, roadRoll: 0,
        damagePulse: 0, rough: 0, elapsed: 3.0, slip: 0,
      }
      car.update(d, .25)
      if (shot === 'wet' || shot === 'wipe') {
        d.rain = 1
        for (let k = 0; k < (shot === 'wet' ? 91 : 78); k++) car.update(d, 1/60)
      }
      if (inside) {
        rig.reset()
        rig.mode = cockpit ? 2 : 1
        rig.driving(1/60,{ yaw:0, x:0, y:0, z:0 },d,car)
      } else {
        const views = {
          front: [-4.18, 1.69, -5.77], rear: [-4.05, 1.62, 5.94],
          side: [-7.19, 1.28, .04], lod: [4.1, 1.72, 6.11],
          chase: [0,2.24,6.63], cabin: [-1.6,1.2,.51], parked: [-1.6,1.2,.51],
        }
        const cabin = ['cabin', 'parked'].includes(shot)
        cam.fov = shot === 'chase' ? 54 : cabin ? 47 : 28
        cam.near = .023
        cam.position.fromArray(views[shot])
        cam.lookAt(0, cabin ? .934 : shot === 'chase' ? 1.502 : .69,
          shot === 'chase' ? -4.35 : 0)
        cam.updateProjectionMatrix()
      }
      renderer.render(scene, cam)
      await new Promise(resolve => requestAnimationFrame(resolve))
      renderer.info.reset()
      renderer.render(scene, cam)
      const stats = { shot: label, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls,
        triangles: renderer.info.render.triangles }
      await new Promise(resolve => requestAnimationFrame(resolve))
      return stats
    }
    return renderer.backend?.isWebGPUBackend ? 'webgpu' : gpu ? 'fallback' : 'webgl'
  }, { gpu, fallback, explore, batched })
  if (explore) {
    const files = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(e => e.name.endsWith('.glb')).map(e => new URL(e.name).pathname))
    if (files.length !== 7 || files.some(url => /super|hatch|rive_lod/.test(url)))
      throw new Error('Unexpected exploration vehicle set ' + files.join(', '))
  }
  const results = []
  if (contact) {
    const report = await page.evaluate(() => window.contactCheck())
    console.log(backend, report)
    await writeFile(path.join(output, backend + '_contact.json'), JSON.stringify({ backend, report, errors }, null, 2)+'\n')
    if (report.residualMM.p99 > 1 || report.contacts < 2000) process.exitCode = 1
  }
  for (const name of views) {
    const data = await page.evaluate(name => window.drawCar(name), name)
    const file = path.join(output, backend + '_' + name + '.png')
    await page.screenshot({ path: file })
    results.push({ ...data, shot:name })
    console.log(backend, data)
  }
  if (views.length) await writeFile(path.join(output, backend + '_views.json'), JSON.stringify({ backend, results, errors }, null, 2)+'\n')
  if (errors.length) process.exitCode = 1
} finally {
  await browser.close()
}
