import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {beginCapture, finishCapture} from './capture-audio.mjs'

await inspect('audio', async ({page, log, out}) => {
  const key = name => page.keyboard.press(name)
  const wait = f => page.waitForFunction(f, null, {timeout: 5500})
  const on = () => wait(() => {
    const s = window.langeais.sound
    return s.playing && s.ctx?.state === 'running' && s.frame?.rpm > 0
  })
  const off = () => wait(() => {
    const s = window.langeais.sound
    return !s.playing && s.ctx.state === 'suspended'
  })
  await off()
  await page.evaluate(() => {
    const g = window.langeais, s = g.sound
    window.voice = s.source
    window.contacts = []
    const hit = s.hit.bind(s)
    s.hit = (kind, power, pan) => {
      window.contacts.push([kind, power, pan])
      return hit(kind, power, pan)
    }
    const a = s.ana = s.ctx.createAnalyser()
    s.mix.output.connect(a)
  })
  await key('Enter')
  await on()
  await wait(() => {
    const a = window.langeais.sound.ana, pcm = new Float32Array(a.fftSize)
    a.getFloatTimeDomainData(pcm)
    return pcm.some(x => Math.abs(x) > .005)
  })
  await key('Escape')
  await off()
  await page.locator('#menu [data-do=audio]').click()
  await key('ArrowLeft')
  await key('ArrowDown')
  await key('ArrowLeft')
  await page.locator('#vol-tyres').fill('87')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('langeais-rive37-v1')).audio)
  assert.deepEqual(saved,{master:85,motor:95,tyres:87,world:100})
  await page.screenshot({path:out+'/levels.png'})
  await page.locator('#vol-tyres').fill('95')
  await page.locator('#vol-master').fill('90')
  await page.locator('#vol-motor').fill('100')
  await key('Escape')
  await key('Escape')
  await on()
  for (const k of ['v','m','o']) {
    await key(k)
    await off()
    await key(k)
    await on()
  }
  await key('f')
  await wait(() => window.langeais.sound.frame.park)
  await page.keyboard.down('w')
  await wait(() => window.contacts.filter(h => ['heel','gravel','grass','splash'].includes(h[0])).length >= 3)
  await page.keyboard.up('w')
  await key('r')
  await on()
  await key('c')
  await key('c')
  await key('g')
  await wait(() => window.contacts.some(h=>h[0]==='wiper'))
  log.runtime = await page.evaluate(() => {
    const s = window.langeais.sound
    return {sameProcessor:s.source === window.voice, active:s.playing, state:s.ctx.state,
      rate:s.ctx.sampleRate, fault:s.fault, mix:s.settings.audio, frame:{...s.frame}, events:window.contacts}
  })
  assert.ok(log.runtime.sameProcessor && log.runtime.active && !log.runtime.fault)
  assert.equal(log.runtime.frame.cabin,1)
  assert.ok(log.runtime.frame.rain > .1)
  assert.ok(log.runtime.events.some(e=>e[0]==='door'))
  console.log(log.runtime.rate,'Hz',log.runtime.events.map(e=>e[0]).join(' '),'verified audio controls, pause and resume')
  await key('g')
  if (process.env.QA_CAPTURE==='1') {
    await page.evaluate(async () => {
      const g = window.langeais
      await g.setShot('at286')
      g.hold=false;g.last=performance.now()
    })
    await beginCapture(page)
    await page.waitForTimeout(1400)
    await page.keyboard.down('w')
    await page.waitForTimeout(4760)
    await page.keyboard.up('w')
    await page.keyboard.down('s')
    await page.waitForTimeout(1980)
    await page.keyboard.up('s')
    await key('c')
    await key('c')
    await key('g')
    await page.waitForTimeout(4100)
    log.audio = await finishCapture(page,out+'/drive.wav')
    assert.ok(log.audio.frames > log.audio.rate * 10)
    assert.ok(log.audio.left.peak < -1 && log.audio.right.peak < -1)
    assert.ok(log.audio.silentMs < 8)
    console.log(log.audio)
  }
  await key('v')
  await off()
})
