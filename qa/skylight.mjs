import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const root='public/map/',layer='skyfield.bin.gz'
const manifest=JSON.parse(file('artifacts/map-release.json'))[layer]
const bytes=file(root+layer)
assert.equal(bytes.length,manifest.bytes)
assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256)
const hash=createHash('sha256')
for(const part of ['ground.bin','world.json','houses.bin'])hash.update(file(root+part+'.gz'))
const anchors=file('src/landmarks.json')
hash.update(anchors)
const world=JSON.parse(gunzipSync(file(root+'world.json.gz')))
for(const site of [...JSON.parse(anchors),...world.quarters]){
  if(!site.requires||world[site.requires])hash.update(file('public/assets/landmark_'+site.asset+'.glb'))
}
assert.equal(hash.digest('hex'),manifest.inputs,'Rebuild the lighting volume with python scripts/skyfield.py')
const raw=gunzipSync(bytes)
assert.equal(raw.toString('ascii',0,4),'LPR1')
const w=raw.readUInt32LE(4),h=raw.readUInt32LE(8),d=raw.readUInt32LE(12)
const x0=raw.readFloatLE(16),z0=raw.readFloatLE(20),step=raw.readFloatLE(24)
assert.equal(raw.length,40+w*h*d*4)
assert.equal(manifest.probes,w*h*d)
const sample=(x,z,level)=>{
  const offset=40+4*((level*h+Math.round((z-z0)/step))*w+Math.round((x-x0)/step))
  return Array.from(raw.subarray(offset,offset+4))
}
assert.deepEqual(sample(x0,z0,0),[255,128,128,0])
const tower=sample(30,-16,1),above=sample(30,-16,d-1),open=sample(100,-900,1)
assert.ok(tower[0]<145&&above[0]>220&&open[0]>220)
assert.ok(Math.abs(tower[1]-128)>30)
assert.ok(sample(100,1020,0)[3]>75)
console.log(manifest.probes,'sky probes, surveyed obstruction, canopy response and open boundaries verified')
