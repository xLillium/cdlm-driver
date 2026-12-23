// The Blender exports remain entirely self-contained in public/assets.
// At the delivery boundary, emit a lossless meshopt stream for each accessor
// and reference shared material maps by their content digest.
import {createHash} from 'node:crypto'
import {copyFileSync,existsSync,linkSync,mkdirSync,readFileSync,readdirSync,renameSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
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
const CODEC_FILES=[
  ['pipeline/landmarks.mjs',join(HERE,'landmarks.mjs')],
  ['pipeline/world.mjs',join(HERE,'world.mjs')],
  ['pipeline/survey.mjs',join(HERE,'survey.mjs')],
  ['pipeline/fields.mjs',join(HERE,'fields.mjs')],
  ['src/survey-codec.js',join(HERE,'..','src','survey-codec.js')],
  ['src/field-codec.js',join(HERE,'..','src','field-codec.js')],
]
let cachedCodecKey
function deliveryCodecKey(){
  if(cachedCodecKey)return cachedCodecKey
  const h=createHash('sha256').update('delivery-cache-v1\n')
  for(const [label,file] of CODEC_FILES){
    try{h.update(label+'\0').update(readFileSync(file,'utf8').replaceAll('\r\n','\n'))}catch{}
  }
  try{
    const pkg=JSON.parse(readFileSync(join(HERE,'..','node_modules','meshoptimizer','package.json'),'utf8'))
    h.update('meshoptimizer@'+(pkg.version||''))
  }catch{}
  cachedCodecKey=h.digest('hex').slice(0,16)
  return cachedCodecKey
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
function writeAtomic(dest,data){
  mkdirSync(dirname(dest),{recursive:true})
  const tmp=`${dest}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
  writeFileSync(tmp,data)
  try{
    renameSync(tmp,dest)
  }catch(err){
    try{unlinkSync(tmp)}catch{}
    if(!existsSync(dest))throw err
  }
}
function copyOut(src,dest){
  mkdirSync(dirname(dest),{recursive:true})
  try{
    if(existsSync(dest))unlinkSync(dest)
    linkSync(src,dest)
  }catch{
    copyFileSync(src,dest)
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
  const fullHashes=new Map()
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
      fullHashes.clear()
      const revisions={}
      for(const dir of ['map','assets','textures']){
        for(const name of readdirSync(join(root,dir)).sort()){
          if(!/\.(?:gz|glb|webp|png)$/.test(name))continue
          const path=dir+'/'+name
          const digest=sha256(readFileSync(join(root,path)))
          fullHashes.set(path,digest)
          revisions[path]=digest.slice(0,16)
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
      // Mirror public/ while skipping raw landmark GLBs (626 MB) that we
      // immediately replace with meshopt-packed delivery versions below.
      if(publicRoot&&existsSync(publicRoot)){
        const srcAssets=resolve(source)
        mirrorPublic(publicRoot,resolve(dir),p=>resolve(dirname(p))===srcAssets&&model.test(basename(p)))
      }
      const cacheDir=resolveCacheDir(options.cacheDir)
      let meshoptReady=false
      const ensureMeshopt=async()=>{
        if(!meshoptReady){await MeshoptEncoder.ready;meshoptReady=true}
      }
      const hashFor=(relPath,absPath)=>{
        let h=fullHashes.get(relPath)
        if(!h){h=sha256(readFileSync(absPath));fullHashes.set(relPath,h)}
        return h
      }
      const seenMaps=new Set()
      let original=0,delivered=0,count=0,raw=0,wire=0,hits=0,misses=0
      mkdirSync(join(dest,'maps'),{recursive:true})
      const glbFiles=readdirSync(source).filter(s=>s.endsWith('.glb')).sort()
      for(const file of glbFiles){
        const srcPath=join(source,file)
        if(model.test(file)){
          const h=hashFor('assets/'+file,srcPath)
          const metaPath=cacheDir&&join(cacheDir,'glb',h+'.json')
          const glbCache=cacheDir&&join(cacheDir,'glb',h+'.glb')
          const gzCache=cacheDir&&join(cacheDir,'glb',h+'.glb.gz')
          let hit=false
          if(cacheDir&&existsSync(metaPath)&&existsSync(glbCache)&&existsSync(gzCache)){
            try{
              const meta=JSON.parse(readFileSync(metaPath,'utf8'))
              if(Array.isArray(meta.maps)&&meta.maps.every(u=>existsSync(join(cacheDir,u)))){
                copyOut(glbCache,join(dest,file))
                copyOut(gzCache,join(dest,file+'.gz'))
                for(const uri of meta.maps){
                  if(seenMaps.has(uri))continue
                  seenMaps.add(uri)
                  const mapSrc=join(cacheDir,uri)
                  copyOut(mapSrc,join(dest,uri))
                  delivered+=statSync(mapSrc).size
                }
                count++
                original+=meta.original
                delivered+=meta.packedLen
                raw+=meta.wireRawLen
                wire+=meta.wireGzLen
                hits++
                hit=true
              }
            }catch{}
          }
          if(!hit){
            await ensureMeshopt()
            const input=readFileSync(srcPath)
            const fileMaps=new Map()
            const packed=packLandmark(input,fileMaps,false)
            const wireBytes=packLandmark(input,fileMaps,true)
            const wireGz=gzipSync(wireBytes,{level:6})
            writeFileSync(join(dest,file),packed)
            writeFileSync(join(dest,file+'.gz'),wireGz)
            const mapUris=[...fileMaps.keys()].sort()
            for(const uri of mapUris){
              const data=fileMaps.get(uri)
              if(cacheDir&&!existsSync(join(cacheDir,uri)))writeAtomic(join(cacheDir,uri),data)
              if(seenMaps.has(uri))continue
              seenMaps.add(uri)
              writeFileSync(join(dest,uri),data)
              delivered+=data.length
            }
            if(cacheDir){
              writeAtomic(glbCache,packed)
              writeAtomic(gzCache,wireGz)
              writeAtomic(metaPath,JSON.stringify({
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
          const filePath=existsSync(join(dest,file))?join(dest,file):srcPath
          const h=hashFor('assets/'+file,filePath)
          const gzCache=cacheDir&&join(cacheDir,'rawglb',h+'.glb.gz')
          if(cacheDir&&existsSync(gzCache)){
            copyOut(gzCache,join(dest,file+'.gz'))
            raw+=statSync(filePath).size
            wire+=statSync(gzCache).size
            hits++
          }else{
            const bytes=readFileSync(filePath)
            const archive=gzipSync(bytes,{level:6})
            writeFileSync(join(dest,file+'.gz'),archive)
            if(cacheDir)writeAtomic(gzCache,archive)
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
      raw=wire=0
      for(const name of surveyFiles){
        const path=join(resolve(dir,'map'),name+'.bin')
        const srcGz=path+'.gz'
        const h=hashFor('map/'+name+'.bin.gz',srcGz)
        const cached=cacheDir&&join(cacheDir,'survey',h+'.tiles.gz')
        if(cacheDir&&existsSync(cached)){
          copyOut(cached,path+'.tiles.gz')
          raw+=statSync(srcGz).size
          wire+=statSync(cached).size
        }else{
          await ensureMeshopt()
          const origBytes=readFileSync(srcGz)
          const archive=gzipSync(packSurvey(gunzipSync(origBytes)),{level:6})
          writeFileSync(path+'.tiles.gz',archive)
          if(cacheDir)writeAtomic(cached,archive)
          raw+=origBytes.length
          wire+=archive.length
        }
      }
      this.info('Survey transfers: '+mb(raw)+' to '+mb(wire))
      const map=resolve(dir,'map')
      const worldGz=join(map,'world.json.gz')
      const worldHash=hashFor('map/world.json.gz',worldGz)
      const worldCache=cacheDir&&join(cacheDir,'world',worldHash+'.trees.gz')
      const worldMeta=cacheDir&&join(cacheDir,'world',worldHash+'.json')
      let extent
      if(cacheDir&&existsSync(worldCache)&&existsSync(worldMeta)){
        try{
          extent=JSON.parse(readFileSync(worldMeta,'utf8')).extent
          if(Array.isArray(extent)&&extent.length>=4)copyOut(worldCache,join(map,'world.trees.gz'))
          else extent=null
        }catch{extent=null}
      }
      if(!extent){
        const world=gunzipSync(readFileSync(worldGz))
        const parsed=JSON.parse(world)
        extent=parsed.extent
        const archive=gzipSync(packWorld(world,parsed.trees),{level:6})
        writeFileSync(join(map,'world.trees.gz'),archive)
        if(cacheDir){
          writeAtomic(worldCache,archive)
          writeAtomic(worldMeta,JSON.stringify({extent}))
        }
      }
      raw=wire=0
      for(const name of fieldFiles){
        const path=join(map,name+'.bin')
        const srcGz=path+'.gz'
        const width=name==='ground'?(extent[2]-extent[0])/2:0
        const h=hashFor('map/'+name+'.bin.gz',srcGz)
        const cached=cacheDir&&join(cacheDir,'field',`${h}_${width}.grid.gz`)
        if(cacheDir&&existsSync(cached)){
          copyOut(cached,path+'.grid.gz')
          raw+=statSync(srcGz).size
          wire+=statSync(cached).size
        }else{
          const origBytes=readFileSync(srcGz)
          const archive=gzipSync(packField(gunzipSync(origBytes),width),{level:6})
          writeFileSync(path+'.grid.gz',archive)
          if(cacheDir)writeAtomic(cached,archive)
          raw+=origBytes.length
          wire+=archive.length
        }
      }
      this.info('Terrain and light transfers: '+mb(raw)+' to '+mb(wire))
    }
  }
}
