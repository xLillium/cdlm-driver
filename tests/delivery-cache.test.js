import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,relative} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {CODEC_FILES,deliveryCodecKey,landmarkDelivery} from '../pipeline/landmarks.mjs'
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
  assert.equal(sub,deliveryCodecKey())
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

test('mutating delivered outputs never mutates public or shared cache, and reusing outDir cleanly replaces outputs',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-delivery-isolation-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-delivery-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)

  const texSrc=join(root,'public','textures','sample.webp')
  const vehSrc=join(root,'public','assets','vehicle_test.glb')
  const marketSrc=join(root,'public','assets','market.glb')
  const origTex=readFileSync(texSrc)
  const origVeh=readFileSync(vehSrc)
  const origMarket=readFileSync(marketSrc)

  const distA=join(root,'dist-a')
  const distB=join(root,'dist-b')
  const distC=join(root,'dist-c')

  await runPlugin(root,distA,cache)
  await runPlugin(root,distB,cache)
  const base=treeDigests(distA)
  assert.deepEqual(treeDigests(distB),base)

  // Mutate delivered texture, packed landmark GLB (+ shared map), raw GLB, and map archives in distB.
  writeFileSync(join(distB,'textures','sample.webp'),Buffer.from('CORRUPTED-TEX'))
  writeFileSync(join(distB,'assets','market.glb'),Buffer.from('CORRUPTED-PACKED-GLB'))
  writeFileSync(join(distB,'assets','market.glb.gz'),Buffer.from('CORRUPTED-PACKED-GZ'))
  writeFileSync(join(distB,'assets','vehicle_test.glb'),Buffer.from('CORRUPTED-RAW-GLB'))
  writeFileSync(join(distB,'assets','vehicle_test.glb.gz'),Buffer.from('CORRUPTED-RAW-GZ'))
  writeFileSync(join(distB,'map','world.trees.gz'),Buffer.from('CORRUPTED-WORLD'))
  writeFileSync(join(distB,'map',surveyFiles[0]+'.bin.tiles.gz'),Buffer.from('CORRUPTED-SURVEY'))
  writeFileSync(join(distB,'map','ground.bin.grid.gz'),Buffer.from('CORRUPTED-FIELD'))
  for(const mapFile of readdirSync(join(distB,'assets','maps'))){
    writeFileSync(join(distB,'assets','maps',mapFile),Buffer.from('CORRUPTED-SHARED-MAP'))
  }

  // Sources in public/ must remain untouched.
  assert.deepEqual(readFileSync(texSrc),origTex)
  assert.deepEqual(readFileSync(vehSrc),origVeh)
  assert.deepEqual(readFileSync(marketSrc),origMarket)

  // Subsequent warm cached build into a fresh directory must remain byte-for-byte uncorrupted.
  const logsC=await runPlugin(root,distC,cache)
  assert.match(logsC[0],/\(2 cached, 0 built\)/)
  assert.deepEqual(treeDigests(distC),base)

  // Reusing distB across a modify + restore cycle must always emit fresh matching bytes.
  const updatedVeh=Buffer.from('vehicle-v2-reused-outdir')
  writeFileSync(vehSrc,updatedVeh)
  await runPlugin(root,distB,cache)
  assert.deepEqual(readFileSync(join(distB,'assets','vehicle_test.glb')),updatedVeh)
  assert.deepEqual(gunzipSync(readFileSync(join(distB,'assets','vehicle_test.glb.gz'))),updatedVeh)

  writeFileSync(vehSrc,origVeh)
  await runPlugin(root,distB,cache)
  assert.deepEqual(readFileSync(join(distB,'assets','vehicle_test.glb')),origVeh)
  assert.deepEqual(gunzipSync(readFileSync(join(distB,'assets','vehicle_test.glb.gz'))),origVeh)
  assert.deepEqual(treeDigests(distB),base)
})

test('mutating inputs between config() and writeBundle() never poisons the shared cache',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-delivery-toctou-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-delivery-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)

  const vehSrc=join(root,'public','assets','vehicle_test.glb')
  const surveySrc=join(root,'public','map',surveyFiles[0]+'.bin.gz')
  const worldSrc=join(root,'public','map','world.json.gz')
  const origVeh=readFileSync(vehSrc)
  const origSurvey=readFileSync(surveySrc)
  const origWorld=readFileSync(worldSrc)

  const uncachedDir=join(root,'dist-uncached')
  const midDir=join(root,'dist-mid')
  const restoredDir=join(root,'dist-restored')
  await runPlugin(root,uncachedDir,false)
  const base=treeDigests(uncachedDir)

  // Run config() on original inputs, then mutate inputs before writeBundle().
  const plugin=landmarkDelivery({cacheDir:cache})
  plugin.config({root,publicDir:join(root,'public')},{command:'build'})
  plugin.configResolved({publicDir:join(root,'public')})

  const mutatedVeh=Buffer.from('mutated-between-config-and-writeBundle')
  writeFileSync(vehSrc,mutatedVeh)
  writeFileSync(surveySrc,tinySurvey(99))
  writeFileSync(worldSrc,gzipSync(Buffer.from(JSON.stringify({extent:[0,0,4,4],trees:[[5,6,7,0,1,0]]}))))

  await plugin.writeBundle.call({info(){}},{dir:midDir})
  assert.deepEqual(readFileSync(join(midDir,'assets','vehicle_test.glb')),mutatedVeh)
  assert.deepEqual(gunzipSync(readFileSync(join(midDir,'assets','vehicle_test.glb.gz'))),mutatedVeh)
  assert.notEqual(treeDigests(midDir)['map/'+surveyFiles[0]+'.bin.tiles.gz'],base['map/'+surveyFiles[0]+'.bin.tiles.gz'])
  assert.notEqual(treeDigests(midDir)['map/world.trees.gz'],base['map/world.trees.gz'])

  // Restore original inputs and rebuild with the same shared cache: must emit clean original bytes.
  writeFileSync(vehSrc,origVeh)
  writeFileSync(surveySrc,origSurvey)
  writeFileSync(worldSrc,origWorld)
  await runPlugin(root,restoredDir,cache)
  assert.deepEqual(readFileSync(join(restoredDir,'assets','vehicle_test.glb')),origVeh)
  assert.deepEqual(gunzipSync(readFileSync(join(restoredDir,'assets','vehicle_test.glb.gz'))),origVeh)
  assert.deepEqual(treeDigests(restoredDir),base)
})

test('deliveryCodecKey tracks src/contact.js and fails loudly on missing codec files or meshoptimizer metadata',t=>{
  const tmp=mkdtempSync(join(tmpdir(),'langeais-codec-key-'))
  t.after(()=>rmSync(tmp,{recursive:true,force:true}))

  assert.ok(CODEC_FILES.some(([label])=>label==='src/contact.js'))
  const baseKey=deliveryCodecKey()
  assert.match(baseKey,/^[0-9a-f]{16}$/)

  const contactEntry=CODEC_FILES.find(([label])=>label==='src/contact.js')
  const altContact=join(tmp,'contact.js')
  writeFileSync(altContact,readFileSync(contactEntry[1],'utf8')+'\n// codec change\n')
  const mutatedFiles=CODEC_FILES.map(([label,file])=>label==='src/contact.js'?[label,altContact]:[label,file])
  assert.notEqual(deliveryCodecKey(mutatedFiles),baseKey)

  const missingFiles=CODEC_FILES.map(([label,file])=>label==='src/contact.js'?[label,join(tmp,'missing-contact.js')]:[label,file])
  assert.throws(()=>deliveryCodecKey(missingFiles),{code:'ENOENT'})

  assert.throws(()=>deliveryCodecKey(CODEC_FILES,join(tmp,'missing-meshopt-package.json')),{code:'ENOENT'})
})

test('incremental dist sync reuses unchanged files, prunes stale chunks/assets, preserves bundle, and catches same-size racy mutations',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-incremental-sync-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-incremental-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)
  writeFileSync(join(root,'public','textures','removable.webp'),Buffer.from('will-be-removed'))

  const outDir=join(root,'dist')
  const runSync=async (bundle,opts={})=>{
    const logs=[]
    const plugin=landmarkDelivery({cacheDir:cache,...opts})
    const cfg=plugin.config({root,publicDir:join(root,'public'),build:opts.build},{command:'build'})
    plugin.configResolved({publicDir:join(root,'public')})
    mkdirSync(join(outDir,'assets'),{recursive:true})
    for(const [name,content] of Object.entries(bundle)){
      const target=join(outDir,name)
      mkdirSync(join(target,'..'),{recursive:true})
      writeFileSync(target,content)
    }
    await plugin.writeBundle.call({info:msg=>logs.push(msg)},{dir:outDir},bundle)
    return {logs,cfg}
  }

  // Config disables emptyOutDir by default when cache is active, but respects explicit emptyOutDir:true and cacheDir:false.
  const first=await runSync({'index.html':'<html>v1</html>','assets/index-OLD.js':'console.log(1)'},{racyWindowMs:0})
  assert.equal(first.cfg.build.emptyOutDir,false)
  assert.match(first.logs.at(-1),/Delivery sync: 0 reused, \d+ written, 0 pruned/)

  const explicitEmpty=landmarkDelivery({cacheDir:cache}).config({root,publicDir:join(root,'public'),build:{emptyOutDir:true}},{command:'build'})
  assert.equal(explicitEmpty.build.emptyOutDir,undefined)
  const uncachedCfg=landmarkDelivery({cacheDir:false}).config({root,publicDir:join(root,'public')},{command:'build'})
  assert.equal(uncachedCfg.build.emptyOutDir,undefined)

  // Drop a stale leftover file and nested empty directory, remove a public texture, and emit a new Vite chunk.
  mkdirSync(join(outDir,'stale-dir'),{recursive:true})
  writeFileSync(join(outDir,'stale-dir','orphan.txt'),'orphan')
  unlinkSync(join(root,'public','textures','removable.webp'))

  const second=await runSync({'index.html':'<html>v2</html>','assets/index-NEW.js':'console.log(2)'},{racyWindowMs:0})
  assert.match(second.logs.at(-1),/Delivery sync: \d+ reused, 0 written, 3 pruned/)
  assert.ok(!existsSync(join(outDir,'assets','index-OLD.js')),'stale Vite chunk must be pruned')
  assert.ok(!existsSync(join(outDir,'textures','removable.webp')),'deleted public asset must be pruned')
  assert.ok(!existsSync(join(outDir,'stale-dir')),'empty stale directory must be pruned')
  assert.equal(readFileSync(join(outDir,'assets','index-NEW.js'),'utf8'),'console.log(2)')
  assert.ok(existsSync(join(outDir,'assets','maps')),'assets/maps directory must be preserved')

  // Default 2000ms racy-clean guard catches an immediate same-size in-place corruption in dist/.
  const sampleOut=join(outDir,'textures','sample.webp')
  const origSample=readFileSync(sampleOut)
  const sameSizeCorrupt=Buffer.alloc(origSample.length,0x58)
  assert.notDeepEqual(sameSizeCorrupt,origSample)
  writeFileSync(sampleOut,sameSizeCorrupt)

  await runSync({'index.html':'<html>v2</html>','assets/index-NEW.js':'console.log(2)'})
  assert.deepEqual(readFileSync(sampleOut),origSample,'same-size racy mutation in dist/ must be repaired')

  // Corrupting both manifest JSON files in cacheDir fails closed without throwing.
  const sub=readdirSync(cache)[0]
  for(const folder of ['outdirs','src-hashes']){
    const dir=join(cache,sub,folder)
    for(const f of readdirSync(dir))writeFileSync(join(dir,f),'{corrupt-manifest')
  }
  const recovered=await runSync({'index.html':'<html>v2</html>','assets/index-NEW.js':'console.log(2)'},{racyWindowMs:0})
  assert.match(recovered.logs.at(-1),/Delivery sync: 0 reused, \d+ written, 0 pruned/)
  assert.deepEqual(readFileSync(sampleOut),origSample)
})
