// The Blender exports remain entirely self-contained in public/assets.
// At the delivery boundary, emit a lossless meshopt stream for each accessor
// and reference shared material maps by their content digest.
import {createHash} from 'node:crypto'
import {constants,copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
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
  const h=createHash('sha256').update('delivery-cache-v2\n')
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
function writeOut(dest,data){
  mkdirSync(dirname(dest),{recursive:true})
  const tmp=tempSibling(dest)
  try{
    writeFileSync(tmp,data)
    renameSync(tmp,dest)
  }catch(err){
    try{unlinkSync(tmp)}catch{}
    throw err
  }
}
function copyOut(src,dest){
  mkdirSync(dirname(dest),{recursive:true})
  const tmp=tempSibling(dest)
  try{
    try{
      copyFileSync(src,tmp,constants.COPYFILE_FICLONE)
    }catch{
      copyFileSync(src,tmp)
    }
    renameSync(tmp,dest)
  }catch(err){
    try{unlinkSync(tmp)}catch{}
    throw err
  }
}
function mirrorPublic(srcDir,destDir,skip){
  mkdirSync(destDir,{recursive:true})
  for(const ent of readdirSync(srcDir,{withFileTypes:true})){
    const srcPath=join(srcDir,ent.name)
    const destPath=join(destDir,ent.name)
    if(ent.isDirectory()){
      mirrorPublic(srcPath,destPath,skip)
    }else if(!skip(srcPath)){
      copyOut(srcPath,destPath)
    }
  }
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
      const revisions={}
      for(const dir of ['map','assets','textures']){
        for(const name of readdirSync(join(root,dir)).sort()){
          if(!/\.(?:gz|glb|webp|png)$/.test(name))continue
          const path=dir+'/'+name
          revisions[path]=sha256(readFileSync(join(root,path))).slice(0,16)
        }
      }
      return {
        build:{copyPublicDir:false},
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
    async writeBundle({dir}){
      if(!dir)return
      const dest=resolve(dir,'assets')
      if(dest===resolve(source))throw Error('Refusing to overwrite Blender exports')
      // Mirror public/ while skipping top-level assets/*.glb: landmark GLBs
      // are replaced with meshopt-packed delivery versions and raw GLBs are
      // written directly from the exact source buffer hashed below.
      if(publicRoot&&existsSync(publicRoot)){
        const srcAssets=resolve(source)
        mirrorPublic(publicRoot,resolve(dir),p=>resolve(dirname(p))===srcAssets&&basename(p).endsWith('.glb'))
      }
      const cacheDir=resolveCacheDir(options.cacheDir)
      let meshoptReady=false
      const ensureMeshopt=async()=>{
        if(!meshoptReady){await MeshoptEncoder.ready;meshoptReady=true}
      }
      const seenMaps=new Set()
      let original=0,delivered=0,count=0,raw=0,wire=0,hits=0,misses=0
      mkdirSync(join(dest,'maps'),{recursive:true})
      const glbFiles=readdirSync(source).filter(s=>s.endsWith('.glb')).sort()
      for(const file of glbFiles){
        const srcPath=join(source,file)
        if(model.test(file)){
          const input=readFileSync(srcPath)
          const h=sha256(input)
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
                copyOut(glbCache,join(dest,file))
                copyOut(gzCache,join(dest,file+'.gz'))
                let mapBytes=0
                const addedMaps=[]
                for(const uri of meta.maps){
                  if(seenMaps.has(uri))continue
                  const mapSrc=join(cacheDir,uri)
                  const mapDest=join(dest,uri)
                  copyOut(mapSrc,mapDest)
                  addedMaps.push(uri)
                  mapBytes+=statSync(mapDest).size
                }
                for(const uri of addedMaps)seenMaps.add(uri)
                count++
                original+=input.length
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
            const fileMaps=new Map()
            const packed=packLandmark(input,fileMaps,false)
            const wireBytes=packLandmark(input,fileMaps,true)
            const wireGz=gzipSync(wireBytes,{level:6})
            writeOut(join(dest,file),packed)
            writeOut(join(dest,file+'.gz'),wireGz)
            const mapUris=[...fileMaps.keys()].sort()
            for(const uri of mapUris){
              const data=fileMaps.get(uri)
              if(cacheDir&&!existsSync(join(cacheDir,uri)))writeCacheAtomic(join(cacheDir,uri),data)
              if(seenMaps.has(uri))continue
              seenMaps.add(uri)
              writeOut(join(dest,uri),data)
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
          const bytes=readFileSync(srcPath)
          const h=sha256(bytes)
          const gzCache=cacheDir&&join(cacheDir,'rawglb',h+'.glb.gz')
          writeOut(join(dest,file),bytes)
          let hit=false
          if(cacheDir&&existsSync(gzCache)){
            try{
              const outGz=join(dest,file+'.gz')
              copyOut(gzCache,outGz)
              raw+=bytes.length
              wire+=statSync(outGz).size
              hits++
              hit=true
            }catch{}
          }
          if(!hit){
            const archive=gzipSync(bytes,{level:6})
            writeOut(join(dest,file+'.gz'),archive)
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
      const map=resolve(dir,'map')
      const srcMap=publicRoot?join(publicRoot,'map'):map
      raw=wire=0
      for(const name of surveyFiles){
        const srcGz=join(srcMap,name+'.bin.gz')
        const outPath=join(map,name+'.bin.tiles.gz')
        const origBytes=readFileSync(srcGz)
        const h=sha256(origBytes)
        const cached=cacheDir&&join(cacheDir,'survey',h+'.tiles.gz')
        let hit=false
        if(cacheDir&&existsSync(cached)){
          try{
            copyOut(cached,outPath)
            raw+=origBytes.length
            wire+=statSync(outPath).size
            hit=true
          }catch{}
        }
        if(!hit){
          await ensureMeshopt()
          const archive=gzipSync(packSurvey(gunzipSync(origBytes)),{level:6})
          writeOut(outPath,archive)
          if(cacheDir)writeCacheAtomic(cached,archive)
          raw+=origBytes.length
          wire+=archive.length
        }
      }
      this.info('Survey transfers: '+mb(raw)+' to '+mb(wire))
      const worldGzBytes=readFileSync(join(srcMap,'world.json.gz'))
      const worldHash=sha256(worldGzBytes)
      const worldCache=cacheDir&&join(cacheDir,'world',worldHash+'.trees.gz')
      const worldMeta=cacheDir&&join(cacheDir,'world',worldHash+'.json')
      let extent
      if(cacheDir&&existsSync(worldCache)&&existsSync(worldMeta)){
        try{
          const parsedMeta=JSON.parse(readFileSync(worldMeta,'utf8'))
          if(Array.isArray(parsedMeta?.extent)&&parsedMeta.extent.length>=4&&parsedMeta.extent.every(Number.isFinite)){
            copyOut(worldCache,join(map,'world.trees.gz'))
            extent=parsedMeta.extent
          }
        }catch{extent=null}
      }
      if(!extent){
        const world=gunzipSync(worldGzBytes)
        const parsed=JSON.parse(world)
        extent=parsed.extent
        const archive=gzipSync(packWorld(world,parsed.trees),{level:6})
        writeOut(join(map,'world.trees.gz'),archive)
        if(cacheDir){
          writeCacheAtomic(worldCache,archive)
          writeCacheAtomic(worldMeta,JSON.stringify({extent}))
        }
      }
      raw=wire=0
      for(const name of fieldFiles){
        const srcGz=join(srcMap,name+'.bin.gz')
        const outPath=join(map,name+'.bin.grid.gz')
        const width=name==='ground'?(extent[2]-extent[0])/2:0
        const origBytes=readFileSync(srcGz)
        const h=sha256(origBytes)
        const cached=cacheDir&&join(cacheDir,'field',`${h}_${width}.grid.gz`)
        let hit=false
        if(cacheDir&&existsSync(cached)){
          try{
            copyOut(cached,outPath)
            raw+=origBytes.length
            wire+=statSync(outPath).size
            hit=true
          }catch{}
        }
        if(!hit){
          const archive=gzipSync(packField(gunzipSync(origBytes),width),{level:6})
          writeOut(outPath,archive)
          if(cacheDir)writeCacheAtomic(cached,archive)
          raw+=origBytes.length
          wire+=archive.length
        }
      }
      this.info('Terrain and light transfers: '+mb(raw)+' to '+mb(wire))
    }
  }
}
