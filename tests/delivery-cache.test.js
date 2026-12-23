import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,relative} from 'node:path'
import {gzipSync} from 'node:zlib'
import {landmarkDelivery} from '../pipeline/landmarks.mjs'
import {fittingSources} from '../pipeline/fittings.mjs'
import {surveyFiles} from '../src/survey-codec.js'

const marketGlb=readFileSync(new URL('../public/assets/market.glb',import.meta.url))

function tinySurvey(seed){
  const rows=[{o:0,v:3,i:3,m:'ground'}]
  const json=JSON.stringify(rows)
  const prefix=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4))
  const raw=Buffer.alloc(4+prefix.length+3*28+6)
  raw.writeUInt32LE(prefix.length)
  prefix.copy(raw,4)
  raw.writeFloatLE(seed,4+prefix.length)
  raw.writeUInt16LE(0,4+prefix.length+3*28)
  raw.writeUInt16LE(1,4+prefix.length+3*28+2)
  raw.writeUInt16LE(2,4+prefix.length+3*28+4)
  return gzipSync(raw)
}

function tinyLight(sky){
  const header=sky?[0x3152504c,2,2,1]:[0x314d4c4c,1,1,1,2,2,1,1]
  const bytes=Buffer.alloc((sky?40:52+4)+2*2*1*4)
  new Uint32Array(bytes.buffer,0,header.length).set(header)
  for(let i=header.length*4;i<bytes.length;i++)bytes[i]=(i*17)&255
  return gzipSync(bytes)
}

function makeFixture(root){
  mkdirSync(join(root,'src'),{recursive:true})
  for(const name of fittingSources)writeFileSync(join(root,'src',name),name+'\n')
  for(const dir of ['assets','map','textures'])mkdirSync(join(root,'public',dir),{recursive:true})
  writeFileSync(join(root,'public','assets','market.glb'),marketGlb)
  writeFileSync(join(root,'public','assets','vehicle_test.glb'),Buffer.from('fake-vehicle-glb-bytes'))
  writeFileSync(join(root,'public','textures','sample.webp'),Buffer.from('fake-webp'))
  for(const [i,name] of surveyFiles.entries()){
    writeFileSync(join(root,'public','map',name+'.bin.gz'),tinySurvey(i+1))
  }
  const world=JSON.stringify({extent:[0,0,4,4],trees:[[1,2,3,0,1,0],[2,3,4,0,2,1]]})
  writeFileSync(join(root,'public','map','world.json.gz'),gzipSync(Buffer.from(world)))
  const ground=Buffer.alloc(16)
  new Int16Array(ground.buffer,0,4).set([10,20,30,40])
  writeFileSync(join(root,'public','map','ground.bin.gz'),gzipSync(ground))
  writeFileSync(join(root,'public','map','skyfield.bin.gz'),tinyLight(true))
  writeFileSync(join(root,'public','map','lamplight.bin.gz'),tinyLight(false))
}

function treeDigests(root){
  const out={}
  function walk(dir){
    for(const ent of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      const p=join(dir,ent.name)
      if(ent.isDirectory())walk(p)
      else out[relative(root,p).replaceAll('\\','/')]=createHash('sha256').update(readFileSync(p)).digest('hex')
    }
  }
  walk(root)
  return out
}

async function runPlugin(root,outDir,cacheDir){
  const logs=[]
  const plugin=landmarkDelivery({cacheDir})
  const cfg=plugin.config({root,publicDir:join(root,'public')},{command:'build'})
  assert.equal(cfg.build.copyPublicDir,false)
  plugin.configResolved({publicDir:join(root,'public')})
  await plugin.writeBundle.call({info:msg=>logs.push(msg)},{dir:outDir})
  return logs
}

test('delivery cache emits byte-for-byte identical outputs, hits on rebuild, and invalidates on edits or corruption',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-delivery-test-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-delivery-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)

  const uncachedDir=join(root,'dist-uncached')
  const coldDir=join(root,'dist-cold')
  const warmDir=join(root,'dist-warm')
  const editedDir=join(root,'dist-edited')
  const recoveredDir=join(root,'dist-recovered')

  await runPlugin(root,uncachedDir,false)
  const coldLogs=await runPlugin(root,coldDir,cache)
  assert.match(coldLogs[0],/\(0 cached, 2 built\)/)
  const base=treeDigests(uncachedDir)
  assert.deepEqual(treeDigests(coldDir),base)

  const warmLogs=await runPlugin(root,warmDir,cache)
  assert.match(warmLogs[0],/\(2 cached, 0 built\)/)
  assert.deepEqual(treeDigests(warmDir),base)

  // Editing one non-landmark asset invalidates only that entry.
  writeFileSync(join(root,'public','assets','vehicle_test.glb'),Buffer.from('updated-vehicle-glb-bytes'))
  const editLogs=await runPlugin(root,editedDir,cache)
  assert.match(editLogs[0],/\(1 cached, 1 built\)/)
  const edited=treeDigests(editedDir)
  assert.notEqual(edited['assets/vehicle_test.glb.gz'],base['assets/vehicle_test.glb.gz'])
  assert.equal(edited['assets/market.glb.gz'],base['assets/market.glb.gz'])

  // Corrupting a cached manifest safely falls back to rebuilding.
  const sub=readdirSync(cache)[0]
  const glbDir=join(cache,sub,'glb')
  for(const f of readdirSync(glbDir)){
    if(f.endsWith('.json'))writeFileSync(join(glbDir,f),'{corrupt-json')
    if(f.endsWith('.glb.gz'))unlinkSync(join(glbDir,f))
  }
  const recLogs=await runPlugin(root,recoveredDir,cache)
  assert.match(recLogs[0],/\(1 cached, 1 built\)/)
  assert.deepEqual(treeDigests(recoveredDir),edited)
  assert.ok(existsSync(join(recoveredDir,'textures','sample.webp')))
})
