// The Blender exports remain entirely self-contained in public/assets.
// At the delivery boundary, emit a lossless meshopt stream for each accessor
// and reference shared material maps by their content digest.
import {createHash} from 'node:crypto'
import {constants,existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,rmdirSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {copyFile,rename,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {basename,dirname,join,relative,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gzipSync,gunzipSync} from 'node:zlib'
import {MeshoptEncoder} from 'meshoptimizer'
import {surveyFiles} from '../src/survey-codec.js'
import {packWorld} from './world.mjs'
import {packSurvey} from './survey.mjs'
import {fieldFiles} from '../src/field-codec.js'
import {packField} from './fields.mjs'
import {fittingRevision} from './fittings.mjs'

export {packSurvey}

const HERE=dirname(fileURLToPath(import.meta.url))
const COPY_CONCURRENCY=8
const USE_FICLONE=process.platform!=='win32'
export const CODEC_FILES=[
  ['pipeline/landmarks.mjs',join(HERE,'landmarks.mjs')],
  ['pipeline/world.mjs',join(HERE,'world.mjs')],
  ['pipeline/survey.mjs',join(HERE,'survey.mjs')],
  ['pipeline/fields.mjs',join(HERE,'fields.mjs')],
  ['src/survey-codec.js',join(HERE,'..','src','survey-codec.js')],
  ['src/contact.js',join(HERE,'..','src','contact.js')],
  ['src/field-codec.js',join(HERE,'..','src','field-codec.js')],
]
const MESHOPT_PKG=join(dirname(fileURLToPath(import.meta.resolve('meshoptimizer'))),'package.json')
let cachedCodecKey
export function deliveryCodecKey(codecFiles=CODEC_FILES,meshoptPkg=MESHOPT_PKG){
  const useDefault=codecFiles===CODEC_FILES&&meshoptPkg===MESHOPT_PKG
  if(useDefault&&cachedCodecKey)return cachedCodecKey
  const h=createHash('sha256').update('delivery-cache-v3\n')
  for(const [label,file] of codecFiles){
    h.update(label+'\0').update(readFileSync(file,'utf8').replaceAll('\r\n','\n'))
  }
  const pkg=JSON.parse(readFileSync(meshoptPkg,'utf8'))
  if(typeof pkg.version!=='string'||!pkg.version)throw Error('Missing meshoptimizer version in '+meshoptPkg)
  h.update('meshoptimizer@'+pkg.version)
  const key=h.digest('hex').slice(0,16)
  if(useDefault)cachedCodecKey=key
  return key
}
function resolveCacheDir(option){
  const raw=option!==undefined?option:process.env.LANGEAIS_DELIVERY_CACHE
  if(raw===false||raw==='0'||raw==='false'||raw==='off')return null
  const base=typeof raw==='string'&&raw.trim()?raw.trim():join(tmpdir(),'langeais-delivery-cache')
  return join(base,deliveryCodecKey())
}
function sha256(bytes){
  return createHash('sha256').update(bytes).digest('hex')
}
function nowWallNs(){
  return BigInt(Date.now())*1_000_000n
}
function statMeta(st){
  return {
    dev:String(st.dev),
    ino:String(st.ino),
    size:String(st.size),
    mtimeNs:String(st.mtimeNs),
    ctimeNs:String(st.ctimeNs),
  }
}
function statMatches(st,rec){
  return Boolean(
    rec&&st.isFile()&&
    String(st.dev)===rec.dev&&
    String(st.ino)===rec.ino&&
    String(st.size)===rec.size&&
    String(st.mtimeNs)===rec.mtimeNs&&
    String(st.ctimeNs)===rec.ctimeNs
  )
}
function isSettled(st,nowNs,racyNs){
  if(racyNs<=0n)return true
  return (nowNs-st.mtimeNs)>=racyNs&&(nowNs-st.ctimeNs)>=racyNs
}
function loadManifest(filePath){
  if(!filePath||!existsSync(filePath))return {}
  try{
    const parsed=JSON.parse(readFileSync(filePath,'utf8'))
    if(parsed&&parsed.version===1&&parsed.files&&typeof parsed.files==='object'&&!Array.isArray(parsed.files)){
      return parsed.files
    }
  }catch{}
  return {}
}
let tempSeq=0
function tempSibling(dest){
  return `${dest}.${process.pid}.${++tempSeq}.${Math.random().toString(36).slice(2)}.tmp`
}
function writeCacheAtomic(dest,data){
  mkdirSync(dirname(dest),{recursive:true})
  const tmp=tempSibling(dest)
  try{
    writeFileSync(tmp,data)
  }catch(err){
    try{unlinkSync(tmp)}catch{}
    throw err
  }
  try{
    renameSync(tmp,dest)
  }catch(err){
    try{unlinkSync(tmp)}catch{}
    if(!existsSync(dest))throw err
  }
}
function writeManifestAtomic(dest,files){
  mkdirSync(dirname(dest),{recursive:true})
  const tmp=tempSibling(dest)
  const payload=JSON.stringify({version:1,files})
  try{
    writeFileSync(tmp,payload)
    renameSync(tmp,dest)
  }catch{
    try{unlinkSync(tmp)}catch{}
    // Fail closed so a subsequent build never trusts a stale manifest.
    try{unlinkSync(dest)}catch{}
  }
}
function ensureDirCached(dir,ensured){
  if(ensured.has(dir))return
  mkdirSync(dir,{recursive:true})
  ensured.add(dir)
}
function removeIfNotFile(dest){
  try{
    const st=lstatSync(dest)
    if(st.isDirectory())rmSync(dest,{recursive:true,force:true})
    else if(st.isSymbolicLink())unlinkSync(dest)
  }catch{}
}
function writeOut(dest,data,ensured){
  if(ensured)ensureDirCached(dirname(dest),ensured)
  else mkdirSync(dirname(dest),{recursive:true})
  removeIfNotFile(dest)
  const tmp=tempSibling(dest)
  try{
    writeFileSync(tmp,data)
    renameSync(tmp,dest)
  }catch(err){
    try{unlinkSync(tmp)}catch{}
    throw err
  }
}
async function copyOutAsync(src,dest,ensured){
  ensureDirCached(dirname(dest),ensured)
  removeIfNotFile(dest)
  const tmp=tempSibling(dest)
  try{
    if(USE_FICLONE){
      try{
        await copyFile(src,tmp,constants.COPYFILE_FICLONE)
      }catch{
        await copyFile(src,tmp)
      }
    }else{
      await copyFile(src,tmp)
    }
    await rename(tmp,dest)
  }catch(err){
    try{await unlink(tmp)}catch{}
    throw err
  }
}
async function runPool(items,concurrency,worker){
  if(!items.length)return
  let idx=0
  const n=Math.min(concurrency,items.length)
  await Promise.all(Array.from({length:n},async()=>{
    while(idx<items.length){
      const item=items[idx++]
      await worker(item)
    }
  }))
}
function hashSourceFile(filePath,srcHashCache,nowNs,racyNs){
  const abs=resolve(filePath)
  const st=statSync(abs,{bigint:true})
  if(srcHashCache&&st.isFile()&&isSettled(st,nowNs,racyNs)){
    const cached=srcHashCache[abs]
    if(cached&&typeof cached.sha256==='string'&&statMatches(st,cached)){
      return {hash:cached.sha256,size:Number(st.size),bytes:null}
    }
  }
  const bytes=readFileSync(abs)
  const hash=sha256(bytes)
  if(srcHashCache&&st.isFile()&&isSettled(st,nowNs,racyNs)){
    srcHashCache[abs]={...statMeta(st),sha256:hash}
  }
  return {hash,size:bytes.length,bytes}
}
function isDestUpToDate(destPath,rel,sourceKey,prevFiles,nowNs,racyNs){
  if(!prevFiles||!sourceKey)return null
  const prev=prevFiles[rel]
  if(!prev||prev.sourceKey!==sourceKey)return null
  let dst
  try{
    dst=lstatSync(destPath,{bigint:true})
  }catch{
    return null
  }
  if(!statMatches(dst,prev)||!isSettled(dst,nowNs,racyNs))return null
  return {size:Number(dst.size),record:prev}
}
function recordDest(destPath,sourceKey){
  const st=lstatSync(destPath,{bigint:true})
  return {...statMeta(st),sourceKey}
}
function collectPublicFiles(srcDir,rootDir,skip,out=[]){
  for(const ent of readdirSync(srcDir,{withFileTypes:true})){
    const srcPath=join(srcDir,ent.name)
    if(ent.isDirectory()){
      collectPublicFiles(srcPath,rootDir,skip,out)
    }else if(!skip(srcPath)){
      const rel=relative(rootDir,srcPath).replaceAll('\\','/')
      out.push({srcPath,rel})
    }
  }
  return out
}
function isPathInsideOrEqual(parent,child){
  const p=parent.endsWith(sep)?parent:parent+sep
  return child===parent||child.startsWith(p)
}
function pruneUnexpected(outRoot,expectedFiles,keepDirs=new Set()){
  let pruned=0
  function walk(dir){
    for(const ent of readdirSync(dir,{withFileTypes:true})){
      const full=join(dir,ent.name)
      const st=lstatSync(full)
      const rel=relative(outRoot,full).replaceAll('\\','/')
      if(!st.isSymbolicLink()&&st.isDirectory()){
        walk(full)
        if(!keepDirs.has(rel)){
          try{
            if(readdirSync(full).length===0)rmdirSync(full)
          }catch{}
        }
      }else{
        if(!expectedFiles.has(rel)){
          unlinkSync(full)
          pruned++
        }
      }
    }
  }
  walk(outRoot)
  return pruned
}

const magic=0x46546c67,JSON_CHUNK=0x4e4f534a,BIN_CHUNK=0x004e4942
const compression='EXT_meshopt_compression'
const align=n=>(n+3)&~3
const suffix={'image/jpeg':'jpg','image/png':'png'}
const model=/^(?:landmark_[a-z0-9_]+|market|escale)\.glb$/
export function parseGlb(bytes){
  const n=bytes.readUInt32LE(12)
  if(bytes.readUInt32LE(0)!==magic||bytes.readUInt32LE(4)!==2||
    bytes.readUInt32LE(8)!==bytes.length||bytes.readUInt32LE(16)!==JSON_CHUNK||
    bytes.readUInt32LE(24+n)!==BIN_CHUNK)throw Error('Expected binary glTF 2.0')
  return {doc:JSON.parse(bytes.toString('utf8',20,20+n)),bin:bytes.subarray(n+28)}
}
function container(doc,parts,length){
  const json=Buffer.from(JSON.stringify(doc)),n=align(json.length)
  const out=Buffer.alloc(28+n+length)
  const header=[magic,2,out.length,n,JSON_CHUNK]
  header.forEach((value,i)=>out.writeUInt32LE(value,4*i))
  json.copy(out,20)
  out.fill(32,20+json.length,20+n)
  out.writeUInt32LE(length,20+n)
  out.writeUInt32LE(BIN_CHUNK,24+n)
  let offset=28+n
  for(const a of parts){
    out.set(a,offset)
    offset+=align(a.byteLength)
  }
  return out
}

export function packLandmark(bytes,images,wire=false){
  const {doc,bin}=parseGlb(bytes)
  const extract=v=>bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)
  if(doc.buffers.length!==1||doc.extensionsRequired?.length)throw Error('Expected an uncompressed landmark export')
  for(const img of doc.images??[]){
    const data=extract(doc.bufferViews[img.bufferView])
    const ext=suffix[img.mimeType]
    if(!ext)throw Error('Unsupported map format '+img.mimeType)
    const key=createHash('sha256').update(data).digest('hex').slice(0,32)
    img.uri='maps/'+key+'.'+ext
    delete img.bufferView
    if(!images.has(img.uri))images.set(img.uri,Buffer.from(data))
  }
  const parts=[],views=[]
  // The standalone models favour a compact binary. Inside a gzip stream
  // repeated normals, UVs and paint compress better in their original
  // form. Keep meshopt for the long position and index sequences. glTF
  // permits both encodings in the same model.
  const positions=new Set()
  if(wire)for(const mesh of doc.meshes)for(const p of mesh.primitives)positions.add(doc.accessors[p.attributes.POSITION])
  let length=0,raw=0
  for(const a of doc.accessors){
    const src=doc.bufferViews[a.bufferView]
    const stride=src.byteLength/a.count
    if(a.byteOffset||a.sparse||src.byteStride||!Number.isInteger(stride))throw Error('Expected a dense accessor')
    // INDICES also preserves the first vertex of each triangle. The more
    // compact triangle codec may cyclically rotate the three indices.
    const mode=src.target===34963?'INDICES':'ATTRIBUTES'
    if(wire&&mode==='ATTRIBUTES'&&!positions.has(a)){
      parts.push(extract(src))
      a.bufferView=views.length
      views.push({...src,buffer:0,byteOffset:length})
      length+=align(src.byteLength)
      continue
    }
    const coded=MeshoptEncoder.encodeGltfBuffer(extract(src),a.count,stride,mode)
    a.bufferView=views.length
    views.push({...src,buffer:1,byteOffset:raw,extensions:{
      [compression]:{buffer:0,byteOffset:length,byteLength:coded.byteLength,byteStride:stride,count:a.count,mode}
    }})
    raw+=align(src.byteLength)
    length+=align(coded.byteLength)
    parts.push(coded)
  }
  doc.bufferViews=views
  doc.buffers=[{byteLength:length},{byteLength:raw,extensions:{[compression]:{fallback:true}}}]
  doc.extensionsUsed=[...new Set([...(doc.extensionsUsed??[]),compression])]
  doc.extensionsRequired=[compression]
  return container(doc,parts,length)
}

export function landmarkDelivery(options={}){
  let source,publicRoot
  const racyNs=BigInt(Math.max(0,options.racyWindowMs??2000))*1_000_000n
  const srcHashManifestPath=(cacheDir,pubDir)=>{
    if(!cacheDir||!pubDir)return null
    let keyRoot=resolve(pubDir)
    try{keyRoot=realpathSync(keyRoot)}catch{}
    return join(cacheDir,'src-hashes',sha256(keyRoot)+'.json')
  }
  return {
    name:'langeais-landmarks',
    config(config,{command}){
      if(command!=='build')return
      // The world manifest chooses which models to request. A cached manifest
      // can silently remove whole districts even if the new models are live.
      // Version each input independently so unchanged files stay reusable.
      // Shared Blender images already carry their own digest in the filename.
      const root=resolve(config.root??'.',config.publicDir??'public')
      publicRoot=root
      const cacheDir=resolveCacheDir(options.cacheDir)
      const hashManifestPath=srcHashManifestPath(cacheDir,root)
      const srcHashCache=hashManifestPath?loadManifest(hashManifestPath):null
      const nowNs=nowWallNs()
      const revisions={}
      for(const dir of ['map','assets','textures']){
        for(const name of readdirSync(join(root,dir)).sort()){
          if(!/\.(?:gz|glb|webp|png)$/.test(name))continue
          const rel=dir+'/'+name
          const {hash}=hashSourceFile(join(root,rel),srcHashCache,nowNs,racyNs)
          revisions[rel]=hash.slice(0,16)
        }
      }
      if(hashManifestPath&&srcHashCache)writeManifestAtomic(hashManifestPath,srcHashCache)
      const buildCfg={copyPublicDir:false}
      if(cacheDir&&config.build?.emptyOutDir===undefined)buildCfg.emptyOutDir=false
      return {
        build:buildCfg,
        define:{__STREET_ASSETS__:JSON.stringify(revisions),
          __FITTING_REVISION__:JSON.stringify(fittingRevision(config.root??'.'))}
      }
    },
    configResolved(config){
      publicRoot=config.publicDir
      source=join(config.publicDir,'assets')
    },
    async configureServer(server){
      await MeshoptEncoder.ready
      const images=new Map(),assets=new Map()
      server.middlewares.use((req,res,next)=>{
        if(req.method!=='GET'&&req.method!=='HEAD')return next()
        const route=req.url?.split('?')[0]
        if(!route?.startsWith('/assets/'))return next()
        const file=route.slice('/assets/'.length)
        let bytes=images.get(file),type
        if(bytes){
          type=file.endsWith('.jpg')?'image/jpeg':'image/png'
        }else if(model.test(file)){
          const path=join(source,file)
          const stat=statSync(path,{throwIfNoEntry:false})
          if(!stat?.isFile())return next()
          const prior=assets.get(file)
          if(prior?.time===stat.mtimeMs&&prior.size===stat.size)bytes=prior.bytes
          else{
            bytes=packLandmark(readFileSync(path),images)
            assets.set(file,{time:stat.mtimeMs,size:stat.size,bytes})
          }
          type='model/gltf-binary'
        }else return next()
        res.setHeader('Content-Type',type)
        res.setHeader('Content-Length',bytes.length)
        res.setHeader('Cache-Control',type==='model/gltf-binary'?'no-cache':'public, max-age=31536000, immutable')
        res.end(req.method==='HEAD'?undefined:bytes)
      })
    },
    async writeBundle({dir},bundle){
      if(!dir)return
      const outDir=resolve(dir)
      const dest=resolve(outDir,'assets')
      if(dest===resolve(source))throw Error('Refusing to overwrite Blender exports')
      mkdirSync(outDir,{recursive:true})
      const outReal=realpathSync(outDir)
      const cacheDir=resolveCacheDir(options.cacheDir)
      const outManifestPath=cacheDir?join(cacheDir,'outdirs',sha256(outReal)+'.json'):null
      const prevManifest=outManifestPath?loadManifest(outManifestPath):null
      const nextManifest={}
      const hashManifestPath=srcHashManifestPath(cacheDir,publicRoot)
      const srcHashCache=hashManifestPath?loadManifest(hashManifestPath):null
      const nowNs=nowWallNs()
      const ensuredDirs=new Set()
      const expectedFiles=new Set()
      const copyTasks=[]
      let reused=0,written=0

      if(bundle&&typeof bundle==='object'){
        for(const name of Object.keys(bundle)){
          expectedFiles.add(name.replaceAll('\\','/').replace(/^\.\//,'').replace(/^\/+/,''))
        }
      }

      const scheduleCopy=(src,destPath,rel,sourceKey)=>{
        expectedFiles.add(rel)
        const hit=isDestUpToDate(destPath,rel,sourceKey,prevManifest,nowNs,racyNs)
        if(hit){
          nextManifest[rel]=hit.record
          reused++
          return hit.size
        }
        copyTasks.push({src,dest:destPath,rel,sourceKey})
        return null
      }
      const emitBuffer=(destPath,rel,data,sourceKey)=>{
        expectedFiles.add(rel)
        const hit=isDestUpToDate(destPath,rel,sourceKey,prevManifest,nowNs,racyNs)
        if(hit){
          nextManifest[rel]=hit.record
          reused++
          return
        }
        writeOut(destPath,data,ensuredDirs)
        if(sourceKey)nextManifest[rel]=recordDest(destPath,sourceKey)
        written++
      }

      // Mirror public/ while skipping top-level assets/*.glb: landmark GLBs
      // are replaced with meshopt-packed delivery versions and raw GLBs are
      // written directly from the exact source buffer hashed below.
      if(publicRoot&&existsSync(publicRoot)){
        const srcAssets=resolve(source)
        const skip=p=>resolve(dirname(p))===srcAssets&&basename(p).endsWith('.glb')
        for(const {srcPath,rel} of collectPublicFiles(publicRoot,publicRoot,skip)){
          const destPath=join(outDir,rel)
          const lst=lstatSync(srcPath,{bigint:true})
          const sourceKey=lst.isFile()&&isSettled(lst,nowNs,racyNs)
            ?`pub:${lst.dev}:${lst.ino}:${lst.size}:${lst.mtimeNs}:${lst.ctimeNs}`
            :null
          scheduleCopy(srcPath,destPath,rel,sourceKey)
        }
      }

      let meshoptReady=false
      const ensureMeshopt=async()=>{
        if(!meshoptReady){await MeshoptEncoder.ready;meshoptReady=true}
      }
      const seenMaps=new Set()
      let original=0,delivered=0,count=0,raw=0,wire=0,hits=0,misses=0
      ensureDirCached(join(dest,'maps'),ensuredDirs)
      const glbFiles=readdirSync(source).filter(s=>s.endsWith('.glb')).sort()
      for(const file of glbFiles){
        const srcPath=join(source,file)
        const {hash:h,size:origLen,bytes:maybeBytes}=hashSourceFile(srcPath,srcHashCache,nowNs,racyNs)
        if(model.test(file)){
          const metaPath=cacheDir&&join(cacheDir,'glb',h+'.json')
          const glbCache=cacheDir&&join(cacheDir,'glb',h+'.glb')
          const gzCache=cacheDir&&join(cacheDir,'glb',h+'.glb.gz')
          let hit=false
          if(cacheDir&&existsSync(metaPath)&&existsSync(glbCache)&&existsSync(gzCache)){
            try{
              const meta=JSON.parse(readFileSync(metaPath,'utf8'))
              const validMeta=meta&&typeof meta.packedLen==='number'&&
                typeof meta.wireRawLen==='number'&&typeof meta.wireGzLen==='number'&&
                Array.isArray(meta.maps)&&
                meta.maps.every(u=>typeof u==='string'&&u.startsWith('maps/')&&!u.includes('..')&&existsSync(join(cacheDir,u)))
              if(validMeta){
                let mapBytes=0
                const pendingMaps=[]
                for(const uri of meta.maps){
                  if(seenMaps.has(uri))continue
                  const mapSrc=join(cacheDir,uri)
                  const mapSize=statSync(mapSrc).size
                  pendingMaps.push({uri,mapSrc,mapDest:join(dest,uri),mapSize})
                  mapBytes+=mapSize
                }
                scheduleCopy(glbCache,join(dest,file),'assets/'+file,`glb:${h}:${meta.packedLen}`)
                scheduleCopy(gzCache,join(dest,file+'.gz'),'assets/'+file+'.gz',`glbgz:${h}:${meta.wireGzLen}`)
                for(const {uri,mapSrc,mapDest,mapSize} of pendingMaps){
                  scheduleCopy(mapSrc,mapDest,'assets/'+uri,`map:${uri}:${mapSize}`)
                  seenMaps.add(uri)
                }
                count++
                original+=origLen
                delivered+=meta.packedLen+mapBytes
                raw+=meta.wireRawLen
                wire+=meta.wireGzLen
                hits++
                hit=true
              }
            }catch{}
          }
          if(!hit){
            await ensureMeshopt()
            const input=maybeBytes??readFileSync(srcPath)
            const fileMaps=new Map()
            const packed=packLandmark(input,fileMaps,false)
            const wireBytes=packLandmark(input,fileMaps,true)
            const wireGz=gzipSync(wireBytes,{level:6})
            emitBuffer(join(dest,file),'assets/'+file,packed,`glb:${h}:${packed.length}`)
            emitBuffer(join(dest,file+'.gz'),'assets/'+file+'.gz',wireGz,`glbgz:${h}:${wireGz.length}`)
            const mapUris=[...fileMaps.keys()].sort()
            for(const uri of mapUris){
              const data=fileMaps.get(uri)
              if(cacheDir&&!existsSync(join(cacheDir,uri)))writeCacheAtomic(join(cacheDir,uri),data)
              if(seenMaps.has(uri))continue
              seenMaps.add(uri)
              emitBuffer(join(dest,uri),'assets/'+uri,data,`map:${uri}:${data.length}`)
              delivered+=data.length
            }
            if(cacheDir){
              writeCacheAtomic(glbCache,packed)
              writeCacheAtomic(gzCache,wireGz)
              writeCacheAtomic(metaPath,JSON.stringify({
                original:input.length,packedLen:packed.length,
                wireRawLen:wireBytes.length,wireGzLen:wireGz.length,maps:mapUris
              }))
            }
            count++
            original+=input.length
            delivered+=packed.length
            raw+=wireBytes.length
            wire+=wireGz.length
            misses++
          }
        }else{
          const gzCache=cacheDir&&join(cacheDir,'rawglb',h+'.glb.gz')
          if(maybeBytes){
            emitBuffer(join(dest,file),'assets/'+file,maybeBytes,`raw:${h}:${origLen}`)
          }else{
            scheduleCopy(srcPath,join(dest,file),'assets/'+file,`raw:${h}:${origLen}`)
          }
          let hit=false
          if(cacheDir&&existsSync(gzCache)){
            try{
              const gzSize=statSync(gzCache).size
              scheduleCopy(gzCache,join(dest,file+'.gz'),'assets/'+file+'.gz',`rawgz:${h}:${gzSize}`)
              raw+=origLen
              wire+=gzSize
              hits++
              hit=true
            }catch{}
          }
          if(!hit){
            const bytes=maybeBytes??readFileSync(srcPath)
            const archive=gzipSync(bytes,{level:6})
            emitBuffer(join(dest,file+'.gz'),'assets/'+file+'.gz',archive,`rawgz:${h}:${archive.length}`)
            if(cacheDir)writeCacheAtomic(gzCache,archive)
            raw+=bytes.length
            wire+=archive.length
            misses++
          }
        }
      }
      const mb=n=>(n/1e6).toFixed(1)+' MB'
      this.info(count+' landmark GLBs and '+seenMaps.size+' shared maps. '+mb(original)+' to '+mb(delivered)+
        (cacheDir?` (${hits} cached, ${misses} built)`:''))
      this.info('GLB transfers (all vehicles and sites): '+mb(raw)+' to '+mb(wire))
      // Use a new URL for the planar survey codec so a cached mesh-only
      // archive cannot be mistaken for the new layout.
      const map=resolve(outDir,'map')
      const srcMap=publicRoot?join(publicRoot,'map'):map
      raw=wire=0
      for(const name of surveyFiles){
        const srcGz=join(srcMap,name+'.bin.gz')
        const outPath=join(map,name+'.bin.tiles.gz')
        const rel='map/'+name+'.bin.tiles.gz'
        const {hash:h,size:origLen,bytes:maybeBytes}=hashSourceFile(srcGz,srcHashCache,nowNs,racyNs)
        const cached=cacheDir&&join(cacheDir,'survey',h+'.tiles.gz')
        let hit=false
        if(cacheDir&&existsSync(cached)){
          try{
            const gzSize=statSync(cached).size
            scheduleCopy(cached,outPath,rel,`survey:${h}:${gzSize}`)
            raw+=origLen
            wire+=gzSize
            hit=true
          }catch{}
        }
        if(!hit){
          await ensureMeshopt()
          const origBytes=maybeBytes??readFileSync(srcGz)
          const archive=gzipSync(packSurvey(gunzipSync(origBytes)),{level:6})
          emitBuffer(outPath,rel,archive,`survey:${h}:${archive.length}`)
          if(cacheDir)writeCacheAtomic(cached,archive)
          raw+=origBytes.length
          wire+=archive.length
        }
      }
      this.info('Survey transfers: '+mb(raw)+' to '+mb(wire))
      const worldSrc=join(srcMap,'world.json.gz')
      const {hash:worldHash,bytes:worldMaybeBytes}=hashSourceFile(worldSrc,srcHashCache,nowNs,racyNs)
      const worldCache=cacheDir&&join(cacheDir,'world',worldHash+'.trees.gz')
      const worldMeta=cacheDir&&join(cacheDir,'world',worldHash+'.json')
      let extent
      if(cacheDir&&existsSync(worldCache)&&existsSync(worldMeta)){
        try{
          const parsedMeta=JSON.parse(readFileSync(worldMeta,'utf8'))
          if(Array.isArray(parsedMeta?.extent)&&parsedMeta.extent.length>=4&&parsedMeta.extent.every(Number.isFinite)){
            const gzSize=statSync(worldCache).size
            scheduleCopy(worldCache,join(map,'world.trees.gz'),'map/world.trees.gz',`world:${worldHash}:${gzSize}`)
            extent=parsedMeta.extent
          }
        }catch{extent=null}
      }
      if(!extent){
        const worldGzBytes=worldMaybeBytes??readFileSync(worldSrc)
        const world=gunzipSync(worldGzBytes)
        const parsed=JSON.parse(world)
        extent=parsed.extent
        const archive=gzipSync(packWorld(world,parsed.trees),{level:6})
        emitBuffer(join(map,'world.trees.gz'),'map/world.trees.gz',archive,`world:${worldHash}:${archive.length}`)
        if(cacheDir){
          writeCacheAtomic(worldCache,archive)
          writeCacheAtomic(worldMeta,JSON.stringify({extent}))
        }
      }
      raw=wire=0
      for(const name of fieldFiles){
        const srcGz=join(srcMap,name+'.bin.gz')
        const outPath=join(map,name+'.bin.grid.gz')
        const rel='map/'+name+'.bin.grid.gz'
        const width=name==='ground'?(extent[2]-extent[0])/2:0
        const {hash:h,size:origLen,bytes:maybeBytes}=hashSourceFile(srcGz,srcHashCache,nowNs,racyNs)
        const cached=cacheDir&&join(cacheDir,'field',`${h}_${width}.grid.gz`)
        let hit=false
        if(cacheDir&&existsSync(cached)){
          try{
            const gzSize=statSync(cached).size
            scheduleCopy(cached,outPath,rel,`field:${h}:${width}:${gzSize}`)
            raw+=origLen
            wire+=gzSize
            hit=true
          }catch{}
        }
        if(!hit){
          const origBytes=maybeBytes??readFileSync(srcGz)
          const archive=gzipSync(packField(gunzipSync(origBytes),width),{level:6})
          emitBuffer(outPath,rel,archive,`field:${h}:${width}:${archive.length}`)
          if(cacheDir)writeCacheAtomic(cached,archive)
          raw+=origBytes.length
          wire+=archive.length
        }
      }
      this.info('Terrain and light transfers: '+mb(raw)+' to '+mb(wire))

      await runPool(copyTasks,COPY_CONCURRENCY,async task=>{
        await copyOutAsync(task.src,task.dest,ensuredDirs)
        if(task.sourceKey)nextManifest[task.rel]=recordDest(task.dest,task.sourceKey)
        written++
      })

      let pruned=0
      const pubReal=publicRoot&&existsSync(publicRoot)?realpathSync(publicRoot):null
      const cacheReal=cacheDir&&existsSync(cacheDir)?realpathSync(cacheDir):null
      const safeToPrune=(!pubReal||!isPathInsideOrEqual(outReal,pubReal))&&(!cacheReal||!isPathInsideOrEqual(outReal,cacheReal))
      if(safeToPrune)pruned=pruneUnexpected(outReal,expectedFiles,new Set(['assets/maps']))

      if(outManifestPath)writeManifestAtomic(outManifestPath,nextManifest)
      if(hashManifestPath&&srcHashCache)writeManifestAtomic(hashManifestPath,srcHashCache)
      if(cacheDir)this.info(`Delivery sync: ${reused} reused, ${written} written, ${pruned} pruned`)
    }
  }
}
