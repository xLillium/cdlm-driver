import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshoptEncoder } from 'meshoptimizer'
import { parseGlb, packLandmark } from '../pipeline/landmarks.mjs'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const readJson = (...parts) => JSON.parse(readFileSync(join(root, ...parts), 'utf8'))

function signedArea2D(ring) {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[(i + 1) % ring.length]
    s += x0 * y1 - x1 * y0
  }
  return 0.5 * s
}

function pointSegDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-12) return (px - ax) ** 2 + (pz - az) ** 2
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2))
  const cx = ax + t * dx, cz = az + t * dz
  return (px - cx) ** 2 + (pz - cz) ** 2
}

function pointInRing(px, pz, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) {
      inside = !inside
    }
  }
  return inside
}

function polyPolylineDistance(ring, pts) {
  let best = Infinity
  for (const [px, pz] of pts) {
    if (pointInRing(px, pz, ring)) return 0
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i]
      const [bx, bz] = ring[(i + 1) % ring.length]
      best = Math.min(best, pointSegDistSq(px, pz, ax, az, bx, bz))
    }
  }
  for (const [rx, rz] of ring) {
    for (let i = 0; i + 1 < pts.length; i++) {
      best = Math.min(best, pointSegDistSq(rx, rz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))
    }
  }
  return Math.sqrt(best)
}

test('quartier_fourchine.json schema, BD TOPO IDs, ceilings and non-overlap', () => {
  const site = readJson('blender_src', 'quartier_fourchine.json')
  const world = JSON.parse(gunzipSync(readFileSync(join(root, 'public', 'map', 'world.json.gz'))))
  const footprints = new Set(world.buildings.map(b => b.id))

  assert.equal(site.asset, 'fourchine')
  assert.deepEqual(site.position, [1482.0, 41.0, -826.0])
  assert.ok(site.range >= 250 && site.range <= 450, `range=${site.range}`)
  assert.deepEqual(
    [...site.buildings].sort((a, b) => a - b),
    [
      329282, 329285, 329286, 329294,
      329359, 329361, 329362, 329363, 329364, 329365, 329366, 329367,
      20062944, 21602285, 21602287,
    ],
  )
  for (const id of site.buildings) {
    assert.ok(footprints.has('batiment.' + id), `Missing BD TOPO footprint ${id} in world.json.gz`)
  }

  // Ensure zero building ID overlap with any other quartier_*.json
  const otherFiles = readdirSync(join(root, 'blender_src'))
    .filter(f => /^quartier_.*\.json$/.test(f) && f !== 'quartier_fourchine.json')
  const ours = new Set(site.buildings)
  for (const file of otherFiles) {
    const other = readJson('blender_src', file)
    for (const id of other.buildings ?? []) {
      assert.ok(!ours.has(id), `Building ${id} overlaps ${file}`)
    }
  }

  // Solids valid and clear of all world.json driving lanes & parking aisles
  assert.ok(site.solids.length >= 20)
  const localWays = world.ways.filter(way =>
    way.p?.some(([x, z]) => x >= 1340 && x <= 1620 && z >= -960 && z <= -700),
  )
  assert.ok(localWays.length >= 8, 'Expected Rue Carnot and parking aisles in world.json.gz')
  for (const solid of site.solids) {
    assert.ok(solid.ring.length >= 3 && Math.abs(signedArea2D(solid.ring)) > 1e-4, solid.name)
    assert.ok(solid.base < solid.top, `Invalid solid elevation for ${solid.name}`)
    for (const way of localWays) {
      const dist = polyPolylineDistance(solid.ring, way.p)
      const halfWidth = (way.width ?? 3.5) * 0.5
      assert.ok(
        dist >= halfWidth,
        `Solid "${solid.name}" encroaches way ${way.id} (${way.name || 'aisle'}) dist=${dist.toFixed(2)}m < ${halfWidth}m`,
      )
    }
  }

  // Floors valid
  assert.ok(site.floors.length >= 3)
  for (const floor of site.floors) {
    assert.ok(floor.ring.length >= 3 && Math.abs(signedArea2D(floor.ring)) > 1e-4, floor.name)
    assert.equal(floor.plane.length, 3)
    const [a, b, c] = floor.plane
    for (const [x, z] of floor.ring) {
      const y = a * x + b * z + c
      assert.ok(y > 39 && y < 44, `Floor ${floor.name} y=${y}`)
    }
  }

  // Ceilings: 4 points in XZ with positive signed area and realistic walk/drive clearance
  assert.ok(Array.isArray(site.ceilings) && site.ceilings.length >= 8)
  for (const cover of site.ceilings) {
    assert.equal(cover.ring.length, 4, `Ceiling ${cover.name} must have 4 XZ points`)
    const area = signedArea2D(cover.ring)
    assert.ok(area > 1.0, `Ceiling ${cover.name} must have positive XZ signed area, got ${area}`)
    assert.ok(cover.ceiling >= 43.4 && cover.ceiling <= 47.5, `Ceiling ${cover.name} NGF=${cover.ceiling}`)
  }
  const fuelCanopy = site.ceilings.find(c => /station/i.test(c.name))
  assert.ok(fuelCanopy && fuelCanopy.ceiling >= 45.0, 'Fuel canopy must give >4m drive-under clearance')

  // Clear rings valid and must not clear Rue Carnot northern tree belt (z < -885)
  assert.ok(site.clear.length >= 5)
  for (const ring of site.clear) {
    assert.ok(ring.length >= 3 && Math.abs(signedArea2D(ring)) > 1e-4)
  }
  const northRoadTrees = world.trees.filter(([x, z]) => x >= 1420 && x <= 1520 && z <= -895 && z >= -940)
  for (const [tx, tz] of northRoadTrees) {
    for (const ring of site.clear) {
      assert.ok(!pointInRing(tx, tz, ring), `Clear ring must not remove Rue Carnot tree at (${tx}, ${tz})`)
    }
  }
})

test('landmark_fourchine GLBs, LOD, metadata, .blend size and Meshopt packing', async () => {
  await MeshoptEncoder.ready
  const site = readJson('blender_src', 'quartier_fourchine.json')
  const blendSize = statSync(join(root, 'blender_out', 'landmark_fourchine.blend')).size
  assert.ok(blendSize > 50_000 && blendSize < 20_000_000, `.blend size=${blendSize}`)

  const images = new Map()
  let heroInfo, lodInfo
  for (const suffix of ['', '_lod']) {
    const base = 'landmark_fourchine' + suffix
    const glbPath = join(root, 'public', 'assets', base + '.glb')
    const raw = readFileSync(glbPath)
    const info = readJson('qa', 'landmarks', base + '.json')
    if (suffix) lodInfo = info
    else heroInfo = info

    assert.equal(raw.length, info.bytes, `${base} byte size mismatch`)
    assert.deepEqual(info.position, site.position)
    assert.deepEqual(info.buildings, site.buildings)
    assert.equal(info.zeroAreaTriangles, 0)

    const { doc } = parseGlb(raw)
    assert.equal(doc.meshes.length, 1)
    assert.equal(doc.meshes[0].primitives.length, info.draws)

    // Verify lossless Meshopt delivery packing succeeds
    const packed = packLandmark(raw, images)
    assert.ok(packed.length > 0 && packed.length < raw.length, `${base} failed to compress cleanly`)

    if (suffix) {
      assert.equal(info.draws, 1, 'LOD must be a single opaque draw')
      assert.equal(info.embeddedMaps, 0, 'LOD must embed zero textures')
    } else {
      assert.ok(info.draws <= 16, `Keep hero draw calls tight, got ${info.draws}`)
      assert.ok(info.embeddedMaps > 0 && info.embeddedMaps % 3 === 0)
      assert.equal(info.solids, site.solids.length)
      assert.equal(info.walkPlanes, site.floors.length)
      assert.equal(info.ceilings, site.ceilings.length)
      // Must wire ShopLights cleanly and never collide with generic | Type atlas overrides
      assert.ok(info.materials.some(m => / \| (Vitrine|Lampes|Nuit|Piece)$/.test(m)))
      assert.ok(!info.materials.some(m => / \| Type$/.test(m)), 'Avoid generic | Type override collision')
    }
  }
  assert.ok(lodInfo.triangles < heroInfo.triangles * 0.25, `LOD ratio=${lodInfo.triangles}/${heroInfo.triangles}`)
  assert.ok(images.size >= 18, `Expected shared packed PBR maps, got ${images.size}`)
})
