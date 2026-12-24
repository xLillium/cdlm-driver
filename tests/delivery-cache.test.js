import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,isAbsolute,join,relative,resolve} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {build as viteBuild} from 'vite'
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

test('preserves emptyOutDir:false and .git in managed outDir, and rejects unsafe/redirected outDirs before cleanup or writes',async t=>{
  const baseTmp=mkdtempSync(join(tmpdir(),'langeais-safety-'))
  const root=join(baseTmp,'project')
  const externalOut=join(baseTmp,'external-out')
  const victimDir=join(baseTmp,'victim')
  const cache=mkdtempSync(join(tmpdir(),'langeais-safety-cache-'))
  t.after(()=>{
    rmSync(baseTmp,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)
  mkdirSync(externalOut,{recursive:true})
  mkdirSync(victimDir,{recursive:true})
  writeFileSync(join(victimDir,'keep.txt'),'victim-intact')
  writeFileSync(join(root,'src','sentinel.js'),'export const sentinel = true\n')

  const linkType=process.platform==='win32'?'junction':'dir'

  // 1a. Explicit build.emptyOutDir:false on a safe outDir must NEVER prune unmanaged files or .git/HEAD.
  const distNoEmpty=join(root,'dist-no-empty')
  mkdirSync(join(distNoEmpty,'.git'),{recursive:true})
  writeFileSync(join(distNoEmpty,'.git','HEAD'),'ref: refs/heads/main\n')
  writeFileSync(join(distNoEmpty,'unrelated.txt'),'keep-me')
  {
    const logs=[]
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    const cfg=plugin.config({root,publicDir:join(root,'public'),build:{outDir:'dist-no-empty',emptyOutDir:false}},{command:'build'})
    assert.equal(cfg.build.emptyOutDir,undefined)
    plugin.configResolved({root,publicDir:join(root,'public'),build:{outDir:'dist-no-empty',emptyOutDir:false}})
    plugin.buildStart()
    await plugin.writeBundle.call({info:msg=>logs.push(msg)},{dir:distNoEmpty})
    assert.match(logs.at(-1),/0 pruned/)
  }
  assert.equal(readFileSync(join(distNoEmpty,'unrelated.txt'),'utf8'),'keep-me')
  assert.equal(readFileSync(join(distNoEmpty,'.git','HEAD'),'utf8'),'ref: refs/heads/main\n')
  assert.ok(existsSync(join(distNoEmpty,'textures','sample.webp')))

  // 1b. Managed outDir inside root DOES prune stale build files while still protecting .git/HEAD.
  const distManaged=join(root,'dist-managed')
  mkdirSync(join(distManaged,'.git'),{recursive:true})
  writeFileSync(join(distManaged,'.git','HEAD'),'ref: refs/heads/managed\n')
  writeFileSync(join(distManaged,'stale.txt'),'delete-me')
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    plugin.config({root,publicDir:join(root,'public'),build:{outDir:'dist-managed'}},{command:'build'})
    plugin.configResolved({root,publicDir:join(root,'public'),build:{outDir:'dist-managed'}})
    plugin.buildStart()
    await plugin.writeBundle.call({info(){}},{dir:distManaged})
  }
  assert.ok(!existsSync(join(distManaged,'stale.txt')),'stale file in managed outDir should be pruned')
  assert.equal(readFileSync(join(distManaged,'.git','HEAD'),'utf8'),'ref: refs/heads/managed\n')

  // 1c. Unsafe destinations (.git, public, project root, ancestor, external) are rejected in config() BEFORE cleanup/writes.
  mkdirSync(join(root,'.git'),{recursive:true})
  writeFileSync(join(root,'.git','HEAD'),'ref: refs/heads/root\n')
  writeFileSync(join(externalOut,'unrelated.txt'),'external-keep')
  for(const [label,outDirVal,pattern] of [
    ['external',externalOut,/outside project root/i],
    ['project root','.',/outside project root/i],
    ['ancestor','..',/outside project root/i],
    ['.git','.git',/unsafe \.git outDir/i],
    ['public','public',/overlapping publicDir/i],
  ]){
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    assert.throws(
      ()=>plugin.config({root,publicDir:join(root,'public'),build:{outDir:outDirVal}},{command:'build'}),
      pattern,
      `config() must reject unsafe outDir (${label}) before Vite cleanup`
    )
  }

  // 1d. Escaping AND internal redirecting symlinks/junctions as outDir are rejected in config()/buildStart()/writeBundle().
  const outEscapeLink=join(root,'dist-escape-link')
  symlinkSync(victimDir,outEscapeLink,linkType)
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    assert.throws(
      ()=>plugin.config({root,publicDir:join(root,'public'),build:{outDir:'dist-escape-link'}},{command:'build'}),
      /symlinked or junctioned outDir/i
    )
  }
  const outInternalSrcLink=join(root,'dist-src-link')
  symlinkSync(join(root,'src'),outInternalSrcLink,linkType)
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    assert.throws(
      ()=>plugin.config({root,publicDir:join(root,'public'),build:{outDir:'dist-src-link'}},{command:'build'}),
      /symlinked or junctioned outDir/i
    )
    // Even if invoked directly at writeBundle() without config() seeing the link, writeBundle() rejects it before pruning.
    const latePlugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    latePlugin.config({root,publicDir:join(root,'public'),build:{outDir:'dist-managed'}},{command:'build'})
    latePlugin.configResolved({root,publicDir:join(root,'public'),build:{outDir:'dist-managed'}})
    await assert.rejects(
      ()=>latePlugin.writeBundle.call({info(){}},{dir:outInternalSrcLink}),
      /symlinked or junctioned outDir/i
    )
  }
  assert.equal(readFileSync(join(root,'src','sentinel.js'),'utf8'),'export const sentinel = true\n')
  assert.equal(readFileSync(join(victimDir,'keep.txt'),'utf8'),'victim-intact')
  assert.ok(!existsSync(join(victimDir,'textures')))

  // 1e. Escaping directory symlink/junction inside outDir along a write path is rejected in config() (even with emptyOutDir:false).
  const distSubLink=join(root,'dist-sub-link')
  mkdirSync(distSubLink,{recursive:true})
  symlinkSync(victimDir,join(distSubLink,'textures'),linkType)
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    assert.throws(
      ()=>plugin.config({root,publicDir:join(root,'public'),build:{outDir:'dist-sub-link',emptyOutDir:false}},{command:'build'}),
      /escaping symlink or junction/i
    )
  }
  assert.equal(readFileSync(join(victimDir,'keep.txt'),'utf8'),'victim-intact')
  assert.ok(!existsSync(join(victimDir,'sample.webp')))

  // 1f. Escaping directory symlink/junction anywhere in a managed outDir is rejected in config() before cleanup/writes.
  const distPruneLink=join(root,'dist-prune-link')
  mkdirSync(distPruneLink,{recursive:true})
  symlinkSync(victimDir,join(distPruneLink,'orphan-escape'),linkType)
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    assert.throws(
      ()=>plugin.config({root,publicDir:join(root,'public'),build:{outDir:'dist-prune-link'}},{command:'build'}),
      /escaping symlink or junction/i
    )
  }
  assert.equal(readFileSync(join(victimDir,'keep.txt'),'utf8'),'victim-intact')
})

test('Vite build lifecycle rejects unsafe outDirs, escaping links, and internal dist->src junctions BEFORE Vite cleanup or bundle writes',async t=>{
  const baseTmp=mkdtempSync(join(tmpdir(),'langeais-vite-lifecycle-'))
  const root=join(baseTmp,'project')
  const externalOut=join(baseTmp,'external-out')
  const victimDir=join(baseTmp,'victim')
  const cache=mkdtempSync(join(tmpdir(),'langeais-vite-lifecycle-cache-'))
  t.after(()=>{
    rmSync(baseTmp,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)
  writeFileSync(join(root,'index.html'),'<!doctype html><script type="module" src="/src/main.js"></script>\n')
  writeFileSync(join(root,'src','main.js'),'console.log("ok")\n')
  writeFileSync(join(root,'src','sentinel.js'),'export const sentinel = "keep-source"\n')
  mkdirSync(join(root,'.git'),{recursive:true})
  writeFileSync(join(root,'.git','HEAD'),'ref: refs/heads/main\n')
  mkdirSync(externalOut,{recursive:true})
  writeFileSync(join(externalOut,'keep.txt'),'external-intact')
  mkdirSync(victimDir,{recursive:true})
  writeFileSync(join(victimDir,'keep.txt'),'victim-intact')

  const linkType=process.platform==='win32'?'junction':'dir'
  symlinkSync(victimDir,join(root,'dist-escape-link'),linkType)
  symlinkSync(join(root,'src'),join(root,'dist-src-link'),linkType)

  const runVite=(buildOpts,extraPlugins=[])=>viteBuild({
    root,
    configFile:false,
    logLevel:'silent',
    plugins:[landmarkDelivery({cacheDir:cache,racyWindowMs:0}),...extraPlugins],
    build:buildOpts,
  })

  // Unsafe destinations must fail BEFORE Vite pre-bundle cleanup (emptyOutDir) or Rollup writes.
  await assert.rejects(()=>runVite({outDir:'.git'}),/unsafe \.git outDir/i)
  assert.equal(readFileSync(join(root,'.git','HEAD'),'utf8'),'ref: refs/heads/main\n')

  await assert.rejects(()=>runVite({outDir:'public'}),/overlapping publicDir/i)
  assert.deepEqual(readFileSync(join(root,'public','textures','sample.webp')),Buffer.from('fake-webp'))
  assert.deepEqual(readFileSync(join(root,'public','assets','market.glb')),marketGlb)

  await assert.rejects(()=>runVite({outDir:'.'}),/outside project root/i)
  await assert.rejects(()=>runVite({outDir:'..'}),/outside project root/i)
  await assert.rejects(()=>runVite({outDir:externalOut,emptyOutDir:true}),/outside project root/i)
  assert.equal(readFileSync(join(externalOut,'keep.txt'),'utf8'),'external-intact')

  // External escaping junction must fail BEFORE Vite cleanup and leave victim untouched.
  await assert.rejects(()=>runVite({outDir:'dist-escape-link'}),/symlinked or junctioned outDir/i)
  assert.equal(readFileSync(join(victimDir,'keep.txt'),'utf8'),'victim-intact')
  assert.deepEqual(readdirSync(victimDir),['keep.txt'])

  // Internal junction dist -> project/src must fail BEFORE Vite cleanup or pruning and leave src/ untouched.
  await assert.rejects(()=>runVite({outDir:'dist-src-link'}),/symlinked or junctioned outDir/i)
  assert.equal(readFileSync(join(root,'src','sentinel.js'),'utf8'),'export const sentinel = "keep-source"\n')
  assert.equal(readFileSync(join(root,'src','main.js'),'utf8'),'console.log("ok")\n')

  // A later plugin mutating outDir to .git after our config() hook is still caught in configResolved() BEFORE Vite cleanup.
  await assert.rejects(
    ()=>runVite({outDir:'dist-safe'},[{name:'late-unsafe-outdir',config(){return {build:{outDir:'.git'}}}}]),
    /unsafe \.git outDir/i
  )
  assert.equal(readFileSync(join(root,'.git','HEAD'),'utf8'),'ref: refs/heads/main\n')

  // A junction created after configResolved() (before buildStart()) is caught in buildStart() BEFORE Vite cleanup.
  const lateLinkPath=join(root,'dist-late-src-link')
  await assert.rejects(
    ()=>runVite({outDir:'dist-late-src-link'},[{
      name:'create-late-junction',
      enforce:'pre',
      buildStart(){
        if(!existsSync(lateLinkPath))symlinkSync(join(root,'src'),lateLinkPath,linkType)
      }
    }]),
    /symlinked or junctioned outDir/i
  )
  assert.equal(readFileSync(join(root,'src','sentinel.js'),'utf8'),'export const sentinel = "keep-source"\n')

  // A safe in-root real outDir succeeds end-to-end under Vite build.
  await runVite({outDir:'dist-ok'})
  assert.ok(existsSync(join(root,'dist-ok','index.html')))
  assert.deepEqual(readFileSync(join(root,'dist-ok','textures','sample.webp')),Buffer.from('fake-webp'))
})

test('Vite build with emptyOutDir:false rejects escaping file symlink (dist/index.html -> src/keep.js) before Rollup writes',async t=>{
  const baseTmp=mkdtempSync(join(tmpdir(),'langeais-empty-false-sym-'))
  const root=join(baseTmp,'project')
  const cache=mkdtempSync(join(tmpdir(),'langeais-empty-false-cache-'))
  t.after(()=>{
    rmSync(baseTmp,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)
  writeFileSync(join(root,'index.html'),'<!doctype html><script type="module" src="/src/main.js"></script>\n')
  writeFileSync(join(root,'src','main.js'),'console.log("ok")\n')
  const keepFile=join(root,'src','keep.js')
  const keepContent='export const keep = "untouched"\n'
  writeFileSync(keepFile,keepContent)

  const outDir=join(root,'dist-no-empty-escape')
  mkdirSync(outDir,{recursive:true})
  symlinkSync(keepFile,join(outDir,'index.html'),'file')

  await assert.rejects(
    ()=>viteBuild({
      root,
      configFile:false,
      logLevel:'silent',
      plugins:[landmarkDelivery({cacheDir:cache,racyWindowMs:0})],
      build:{outDir:'dist-no-empty-escape',emptyOutDir:false},
    }),
    /escaping symlink or junction/i
  )
  assert.equal(readFileSync(keepFile,'utf8'),keepContent,'src/keep.js must remain untouched')
  assert.ok(!existsSync(join(outDir,'assets')),'Rollup must not write bundle assets after rejection')
})

test('relative rollupOptions.output.dir resolves consistently with Rollup when cwd !== projectRoot',async t=>{
  const baseTmp=mkdtempSync(join(tmpdir(),'langeais-rollup-rel-dir-'))
  const root=join(baseTmp,'project')
  const cache=mkdtempSync(join(tmpdir(),'langeais-rollup-rel-cache-'))
  t.after(()=>{
    rmSync(baseTmp,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)
  writeFileSync(join(root,'index.html'),'<!doctype html><script type="module" src="/src/main.js"></script>\n')
  writeFileSync(join(root,'src','main.js'),'console.log("ok")\n')

  assert.notEqual(resolve(process.cwd()),resolve(root),'test requires cwd !== projectRoot')

  // A relative output.dir that Rollup would resolve outside projectRoot MUST be rejected before writing.
  // Keep the target inside the uniquely allocated baseTmp fixture so cleanup can never touch process.cwd().
  const outsideResolved=join(baseTmp,'dist-rollup-cwd-escape-probe')
  const outsideRelName=relative(process.cwd(),outsideResolved)
  if(!isAbsolute(outsideRelName)){
    await assert.rejects(
      ()=>viteBuild({
        root,
        configFile:false,
        logLevel:'silent',
        plugins:[landmarkDelivery({cacheDir:cache,racyWindowMs:0})],
        build:{rollupOptions:{output:{dir:outsideRelName}}},
      }),
      /outside project root/i
    )
    assert.ok(!existsSync(outsideResolved),'unsafe cwd-relative output.dir must not be created')
  }

  // A relative output.dir resolving from process.cwd() into a safe directory inside projectRoot must succeed and write to that exact path.
  const safeTarget=join(root,'dist-rollup-rel-ok')
  const relToSafe=relative(process.cwd(),safeTarget)
  if(!isAbsolute(relToSafe)){
    await viteBuild({
      root,
      configFile:false,
      logLevel:'silent',
      plugins:[landmarkDelivery({cacheDir:cache,racyWindowMs:0})],
      build:{rollupOptions:{output:{dir:relToSafe}}},
    })
    assert.ok(existsSync(join(safeTarget,'index.html')),'Rollup output must land at the validated cwd-resolved path')
    assert.deepEqual(readFileSync(join(safeTarget,'textures','sample.webp')),Buffer.from('fake-webp'))
  }
})

test('concurrent raw GLB mutation during writeBundle never emits mismatched raw vs gz or poisons manifest/cache',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-rawglb-race-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-rawglb-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)

  const vehSrc=join(root,'public','assets','vehicle_test.glb')
  const bytesA=Buffer.from('AAAA')
  const bytesB=Buffer.from('BBBB')
  writeFileSync(vehSrc,bytesA)

  const distSeed=join(root,'dist-seed')
  const distRace=join(root,'dist-race')

  // Seed src-hashes and rawglb cache with AAAA.
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    plugin.config({root,publicDir:join(root,'public')},{command:'build'})
    plugin.configResolved({root,publicDir:join(root,'public')})
    await plugin.writeBundle.call({info(){}},{dir:distSeed})
  }

  // During writeBundle into distRace, mutate vehicle_test.glb from AAAA -> BBBB
  // right after the GLB loop logs (before copyTasks runPool executes).
  let mutated=false
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    plugin.config({root,publicDir:join(root,'public')},{command:'build'})
    plugin.configResolved({root,publicDir:join(root,'public')})
    await plugin.writeBundle.call({
      info(msg){
        if(!mutated&&msg.includes('GLB transfers')){
          mutated=true
          writeFileSync(vehSrc,bytesB)
        }
      }
    },{dir:distRace})
  }
  assert.ok(mutated,'expected concurrent mutation hook to run')

  const emittedRaw=readFileSync(join(distRace,'assets','vehicle_test.glb'))
  const emittedGzRaw=gunzipSync(readFileSync(join(distRace,'assets','vehicle_test.glb.gz')))
  assert.deepEqual(emittedRaw,bytesA,'raw GLB must match the exact in-memory buffer hashed at writeBundle time')
  assert.deepEqual(emittedGzRaw,emittedRaw,'raw GLB and .glb.gz must never mismatch')

  // Restore AAAA and rebuild into distRace: must stay AAAA + gzip(AAAA) (no persistent BBBB).
  writeFileSync(vehSrc,bytesA)
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    plugin.config({root,publicDir:join(root,'public')},{command:'build'})
    plugin.configResolved({root,publicDir:join(root,'public')})
    await plugin.writeBundle.call({info(){}},{dir:distRace})
  }
  assert.deepEqual(readFileSync(join(distRace,'assets','vehicle_test.glb')),bytesA)
  assert.deepEqual(gunzipSync(readFileSync(join(distRace,'assets','vehicle_test.glb.gz'))),bytesA)

  // Now delete the cached rawglb/.gz and mutate to BBBB before a fresh writeBundle with stale src-hashes:
  // cache miss must recompute actualHash from the read buffer rather than poisoning AAAA's cache key.
  const sub=readdirSync(cache)[0]
  const rawGzDir=join(cache,sub,'rawglb')
  for(const f of readdirSync(rawGzDir))unlinkSync(join(rawGzDir,f))
  const hashA=createHash('sha256').update(bytesA).digest('hex')
  const hashB=createHash('sha256').update(bytesB).digest('hex')
  const srcHashDir=join(cache,sub,'src-hashes')
  const hashFile=join(srcHashDir,readdirSync(srcHashDir)[0])
  writeFileSync(vehSrc,bytesB)
  // Force src-hashes to claim current BBBB stat still has hashA (simulating same-stat race).
  const srcManifest=JSON.parse(readFileSync(hashFile,'utf8'))
  const absVeh=resolve(vehSrc)
  const stB=lstatSync(absVeh,{bigint:true})
  srcManifest.files[absVeh]={
    dev:String(stB.dev),ino:String(stB.ino),size:String(stB.size),
    mtimeNs:String(stB.mtimeNs),ctimeNs:String(stB.ctimeNs),sha256:hashA
  }
  writeFileSync(hashFile,JSON.stringify(srcManifest))

  const distB=join(root,'dist-b-race')
  {
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    plugin.configResolved({root,publicDir:join(root,'public')})
    await plugin.writeBundle.call({info(){}},{dir:distB})
  }
  assert.deepEqual(readFileSync(join(distB,'assets','vehicle_test.glb')),bytesB)
  assert.deepEqual(gunzipSync(readFileSync(join(distB,'assets','vehicle_test.glb.gz'))),bytesB)
  assert.ok(!existsSync(join(rawGzDir,hashA+'.glb.gz')),'stale hashA cache entry must NOT be poisoned with BBBB')
  assert.ok(existsSync(join(rawGzDir,hashB+'.glb.gz')),'BBBB gzip must be cached under hashB')
})

test('case-only renames preserve newly written files and exact on-disk casing',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-case-rename-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-case-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)

  mkdirSync(join(root,'public','Icons'),{recursive:true})
  writeFileSync(join(root,'public','Icons','item.webp'),Buffer.from('icon-v1'))
  writeFileSync(join(root,'public','Icons','stale.webp'),Buffer.from('stale-icon'))
  writeFileSync(join(root,'public','textures','CaseFile.webp'),Buffer.from('case-file-v1'))

  const outDir=join(root,'dist')
  const runBuild=async ()=>{
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    plugin.config({root,publicDir:join(root,'public')},{command:'build'})
    plugin.configResolved({root,publicDir:join(root,'public')})
    await plugin.writeBundle.call({info(){}},{dir:outDir})
  }

  await runBuild()
  assert.ok(readdirSync(outDir).includes('Icons'))
  assert.deepEqual(readFileSync(join(outDir,'Icons','item.webp')),Buffer.from('icon-v1'))

  // Perform case-only directory rename Icons -> icons, remove stale.webp, and case-only file rename CaseFile.webp -> casefile.webp.
  unlinkSync(join(root,'public','Icons','stale.webp'))
  renameSync(join(root,'public','Icons'),join(root,'public','icons'))
  writeFileSync(join(root,'public','icons','item.webp'),Buffer.from('icon-v2'))
  renameSync(join(root,'public','textures','CaseFile.webp'),join(root,'public','textures','casefile.webp'))

  await runBuild()
  const rootEntries=readdirSync(outDir)
  assert.ok(rootEntries.includes('icons'),'directory casing on disk must be updated to icons')
  assert.ok(!rootEntries.includes('Icons'),'old Icons casing must not remain on disk')
  assert.deepEqual(readFileSync(join(outDir,'icons','item.webp')),Buffer.from('icon-v2'),'newly written icons/item.webp must NOT be pruned')
  assert.ok(!existsSync(join(outDir,'icons','stale.webp')),'removed sibling file must still be pruned')
  const texEntries=readdirSync(join(outDir,'textures'))
  assert.ok(texEntries.includes('casefile.webp'),'file casing on disk must be updated to casefile.webp')
  assert.deepEqual(readFileSync(join(outDir,'textures','casefile.webp')),Buffer.from('case-file-v1'))
})

test('file-to-directory and directory-to-file transitions in public/ succeed without EEXIST or EISDIR',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-type-switch-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-type-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)

  const outDir=join(root,'dist')
  const runBuild=async ()=>{
    const plugin=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
    plugin.config({root,publicDir:join(root,'public')},{command:'build'})
    plugin.configResolved({root,publicDir:join(root,'public')})
    await plugin.writeBundle.call({info(){}},{dir:outDir})
  }

  // Step 1: public/morph is a regular file.
  writeFileSync(join(root,'public','morph'),Buffer.from('morph-as-file'))
  await runBuild()
  assert.ok(lstatSync(join(outDir,'morph')).isFile())
  assert.deepEqual(readFileSync(join(outDir,'morph')),Buffer.from('morph-as-file'))

  // Step 2: Transition file -> nested directory (public/morph/sub/leaf.webp).
  unlinkSync(join(root,'public','morph'))
  mkdirSync(join(root,'public','morph','sub'),{recursive:true})
  writeFileSync(join(root,'public','morph','sub','leaf.webp'),Buffer.from('morph-as-dir-leaf'))
  await runBuild()
  assert.ok(lstatSync(join(outDir,'morph')).isDirectory())
  assert.deepEqual(readFileSync(join(outDir,'morph','sub','leaf.webp')),Buffer.from('morph-as-dir-leaf'))

  // Step 3: Transition directory -> regular file (public/morph).
  rmSync(join(root,'public','morph'),{recursive:true,force:true})
  writeFileSync(join(root,'public','morph'),Buffer.from('morph-back-to-file'))
  await runBuild()
  assert.ok(lstatSync(join(outDir,'morph')).isFile())
  assert.deepEqual(readFileSync(join(outDir,'morph')),Buffer.from('morph-back-to-file'))
})

test('malformed non-64-hex cached digests in src-hashes trigger rehash instead of being trusted',async t=>{
  const root=mkdtempSync(join(tmpdir(),'langeais-bad-digest-'))
  const cache=mkdtempSync(join(tmpdir(),'langeais-bad-digest-cache-'))
  t.after(()=>{
    rmSync(root,{recursive:true,force:true})
    rmSync(cache,{recursive:true,force:true})
  })
  makeFixture(root)

  const outDir=join(root,'dist')
  const plugin1=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
  const cfg1=plugin1.config({root,publicDir:join(root,'public')},{command:'build'})
  plugin1.configResolved({root,publicDir:join(root,'public')})
  await plugin1.writeBundle.call({info(){}},{dir:outDir})
  const expectedAssets=JSON.parse(cfg1.define.__STREET_ASSETS__)
  const expectedDigests=treeDigests(outDir)

  // Tamper every cached digest in src-hashes with malformed values ("invalid", path traversal, uppercase, short hex).
  const sub=readdirSync(cache)[0]
  const srcHashDir=join(cache,sub,'src-hashes')
  const hashFiles=readdirSync(srcHashDir)
  assert.equal(hashFiles.length,1)
  const hashFile=join(srcHashDir,hashFiles[0])
  const badValues=['invalid','../../escape','A'.repeat(64),'deadbeef','']
  const corrupt=JSON.parse(readFileSync(hashFile,'utf8'))
  const keys=Object.keys(corrupt.files)
  assert.ok(keys.length>=4)
  keys.forEach((k,i)=>{corrupt.files[k].sha256=badValues[i%badValues.length]})
  writeFileSync(hashFile,JSON.stringify(corrupt))

  // Rebuild: config() must ignore malformed digests, rehash from disk, and repair src-hashes.
  const outDir2=join(root,'dist-rehashed')
  const plugin2=landmarkDelivery({cacheDir:cache,racyWindowMs:0})
  const cfg2=plugin2.config({root,publicDir:join(root,'public')},{command:'build'})
  assert.deepEqual(JSON.parse(cfg2.define.__STREET_ASSETS__),expectedAssets)

  // Tamper src-hashes again right before writeBundle() to verify writeBundle() also rejects malformed digests.
  writeFileSync(hashFile,JSON.stringify(corrupt))
  plugin2.configResolved({root,publicDir:join(root,'public')})
  await plugin2.writeBundle.call({info(){}},{dir:outDir2})
  assert.deepEqual(treeDigests(outDir2),expectedDigests)

  const repaired=JSON.parse(readFileSync(hashFile,'utf8'))
  for(const rec of Object.values(repaired.files)){
    assert.match(rec.sha256,/^[0-9a-f]{64}$/,'repaired src-hashes must contain only valid 64-hex SHA-256 digests')
  }
})
