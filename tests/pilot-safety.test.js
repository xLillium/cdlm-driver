import test from 'node:test'
import assert from 'node:assert/strict'
import {loadMap} from '../qa/map.mjs'
import {Driver, STEP} from '../src/driving.js'
import {Exploration} from '../src/navigation.js'
import {Traffic} from '../src/traffic.js'
import {pilot} from '../src/pilot.js'
import {Promenade} from '../src/promenade.js'

const net = loadMap()

function driveRoute(from, to, {pace = 0.69, car = 'rive', rain = 0, seed = 37130, pollEvery = 1, space = 20, maxSeconds = 220} = {}) {
  const d = new Driver(net, car)
  const nav = new Exploration(net, d)
  const origin = nav.places.find(p => p.id === from)
  const dest = nav.places.find(p => p.id === to)
  assert.ok(origin && dest, `Missing bookmark ${from} -> ${to}`)
  nav.travel(origin)
  assert.ok(nav.go(dest), `No route ${from} -> ${to}`)
  const route = nav.route
  d.place(route.at(0))
  const traffic = new Traffic(net, seed)
  traffic.makeSpace(d, space)
  const guide = pilot(route, d, pace)
  let con = null, maxOff = 0, reversed = false
  for (let i = 0; i < 120 * maxSeconds; i++) {
    traffic.step(d, rain)
    if (i % pollEvery === 0 || !con) con = guide(rain, traffic.near)
    d.step(con, rain, traffic.near)
    nav.step(STEP)
    if (con.off > maxOff) maxOff = con.off
    if (d.gear < 0) reversed = true
    if (!nav.route || con.s > route.length - 2) {
      return {arrived: true, hits: d.collisions, seconds: i / 120, maxOff, reversed}
    }
  }
  return {arrived: false, hits: d.collisions, seconds: maxSeconds, maxOff, reversed, s: con.s, length: route.length}
}

test('RIVE dry pilot clears acute Halles approaches without wall hits, traffic hits, reverse engage, or corner deadlocks', () => {
  for (const [from, to, seeds] of [
    ['bibliotheque', 'halles', [37130, 4]],
    ['camping', 'halles', [37130, 1, 2, 3]],
  ]) {
    for (const seed of seeds) {
      const r = driveRoute(from, to, {pace: 0.69, car: 'rive', rain: 0, seed})
      assert.equal(r.arrived, true, `${from}->${to} seed=${seed} stalled at s=${r.s}/${r.length}`)
      assert.equal(r.hits, 0, `${from}->${to} seed=${seed} had ${r.hits} collision(s)`)
      assert.equal(r.reversed, false, `${from}->${to} seed=${seed} accidentally engaged reverse`)
    }
  }
})

test('RIVE live-style 60 Hz polled Chateau -> Halles yields safely at uncontrolled junctions', () => {
  for (const seed of [37130, 1, 7, 11]) {
    const r = driveRoute('chateau', 'halles', {pace: 0.75, car: 'rive', rain: 0, seed, pollEvery: 2, space: 12})
    assert.equal(r.arrived, true, `chateau->halles seed=${seed} failed to arrive`)
    assert.equal(r.hits, 0, `chateau->halles seed=${seed} had ${r.hits} collision(s)`)
  }
})

test('Clio wet pilot retains zero-hit arrival on Halles approaches', () => {
  for (const from of ['bibliotheque', 'camping']) {
    const r = driveRoute(from, 'halles', {pace: 0.69, car: 'clio', rain: 1, seed: 37130})
    assert.equal(r.arrived, true, `Clio ${from}->halles failed to arrive`)
    assert.equal(r.hits, 0, `Clio ${from}->halles had ${r.hits} collision(s)`)
  }
})

test('Promenade guided soak completes a full lap with preserved pace and zero hits', () => {
  const tour = net.getIntro(true)
  const d = new Driver(net, 'rive')
  const prom = new Promenade(tour, d)
  prom.begin()
  const traffic = new Traffic(net, 37130)
  traffic.makeSpace(d, 20)
  let maxOff = 0, finishT = null
  for (let i = 0; i < 120 * 180; i++) {
    traffic.step(d, 0)
    const con = prom.drive(0, traffic.near)
    d.step(con, 0, traffic.near)
    if (con.off > maxOff) maxOff = con.off
    if (prom.over) { finishT = i / 120; break }
  }
  assert.ok(finishT !== null && finishT < 166, `Promenade dry lap time regressed: ${finishT}s`)
  assert.equal(d.collisions, 0, `Promenade dry recorded ${d.collisions} collision(s)`)
  assert.ok(maxOff < 1.35, `Promenade maxOff=${maxOff.toFixed(2)}`)
})
