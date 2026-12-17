import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {landmarkDelivery} from '../pipeline/landmarks.mjs'
import {url} from '../src/asset-url.js'

test('a map update invalidates every changed file, even for newly surveyed districts',t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-assets-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const plugin=landmarkDelivery()
  const revisions=()=>JSON.parse(plugin.config({root},{command:'build'}).define.__STREET_ASSETS__)
  const write=(file,value)=>writeFileSync(join(root,'public',file),value)
  for(const name of ['map','assets','textures'])mkdirSync(join(root,'public',name),{recursive:true})
  const world='map/world.json.gz',houses='map/houses.bin.gz',lamp='map/lamplight.bin.gz'
  const pool='assets/landmark_piscine.glb',lod='assets/landmark_piscine_lod.glb'
  const same=[lamp,'textures/logis.webp','textures/nuages.bin.gz','assets/vehicle_clio_chipie.glb']
  for(const f of [world,houses,...same])write(f,f)
  const before=revisions()
  write(world,'new quarter')
  write(houses,'without placeholder')
  write(pool,'new model')
  write(lod,'distant model')
  const after=revisions()
  for(const f of same){
    assert.equal(after[f],createHash('sha256').update(f).digest('hex').slice(0,16))
    assert.equal(after[f],before[f])
  }
  for(const f of [world,houses,pool,lod]){
    assert.match(after[f],/^[0-9a-f]{16}$/)
    assert.notEqual(after[f],before[f])
  }
  assert.equal(plugin.config({root},{command:'serve'}),undefined)
  assert.equal(url(world),'./map/world.json.gz')
})
