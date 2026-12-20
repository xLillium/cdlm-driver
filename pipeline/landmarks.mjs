// The Blender exports remain entirely self-contained in public/assets.
// At the delivery boundary, emit a lossless meshopt stream for each accessor
// and reference shared material maps by their content digest.
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,statSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {MeshoptEncoder} from 'meshoptimizer'
import {surveyFiles} from '../src/survey-codec.js'
import {packWorld} from './world.mjs'
import {packSurvey} from './survey.mjs'
import {fieldFiles} from '../src/field-codec.js'
import {packField} from './fields.mjs'
import {fittingRevision} from './fittings.mjs'

export {packSurvey}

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

export function landmarkDelivery(){
  let source
  return {
    name:'langeais-landmarks',
    config(config,{command}){
      if(command!=='build')return
      // The world manifest chooses which models to request. A cached manifest
      // can silently remove whole districts even if the new models are live.
      // Version each input independently so unchanged files stay reusable.
      // Shared Blender images already carry their own digest in the filename.
      const root=resolve(config.root??'.',config.publicDir??'public')
      const revisions={}
      for(const dir of ['map','assets','textures']){
        for(const name of readdirSync(join(root,dir)).sort()){
          if(!/\.(?:gz|glb|webp|png)$/.test(name))continue
          const path=dir+'/'+name
          revisions[path]=createHash('sha256').update(readFileSync(join(root,path))).digest('hex').slice(0,16)
        }
      }
      return {define:{__STREET_ASSETS__:JSON.stringify(revisions),
        __FITTING_REVISION__:JSON.stringify(fittingRevision(config.root??'.'))}}
    },
    configResolved(config){source=join(config.publicDir,'assets')},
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
      await MeshoptEncoder.ready
      const images=new Map()
      let original=0,delivered=0,count=0
      mkdirSync(join(dest,'maps'),{recursive:true})
      for(const file of readdirSync(source).filter(s=>model.test(s)).sort()){
        const input=readFileSync(join(source,file))
        const packed=packLandmark(input,images)
        writeFileSync(join(dest,file),packed)
        count++
        original+=input.length
        delivered+=packed.length
      }
      for(const [key,data] of images){
        writeFileSync(join(dest,key),data)
        delivered+=data.length
      }
      const mb=n=>(n/1e6).toFixed(1)+' MB'
      this.info(count+' landmark GLBs and '+images.size+' shared maps. '+mb(original)+' to '+mb(delivered))
      // Meshopt deliberately leaves repeated runs for a general compressor.
      // Most static hosts do not negotiate compression for model/gltf-binary.
      // Keep the standalone GLBs for tooling and emit portable wire archives.
      let raw=0,wire=0
      for(const file of readdirSync(source).filter(s=>s.endsWith('.glb'))){
        const bytes=model.test(file)?packLandmark(readFileSync(join(source,file)),images,true):readFileSync(join(dest,file))
        const archive=gzipSync(bytes,{level:6})
        writeFileSync(join(dest,file+'.gz'),archive)
        raw+=bytes.length
        wire+=archive.length
      }
      this.info('GLB transfers (all vehicles and sites): '+mb(raw)+' to '+mb(wire))
      // Use a new URL for the planar survey codec so a cached mesh-only
      // archive cannot be mistaken for the new layout.
      raw=wire=0
      for(const name of surveyFiles){
        const path=join(resolve(dir,'map'),name+'.bin')
        const original=readFileSync(path+'.gz')
        const archive=gzipSync(packSurvey(gunzipSync(original)),{level:6})
        writeFileSync(path+'.tiles.gz',archive)
        raw+=original.length
        wire+=archive.length
      }
      this.info('Survey transfers: '+mb(raw)+' to '+mb(wire))
      const map=resolve(dir,'map')
      const world=gunzipSync(readFileSync(join(map,'world.json.gz')))
      const {extent,trees}=JSON.parse(world)
      writeFileSync(join(map,'world.trees.gz'),gzipSync(packWorld(world,trees),{level:6}))
      raw=wire=0
      for(const name of fieldFiles){
        const path=join(map,name+'.bin')
        const original=readFileSync(path+'.gz')
        const width=name==='ground'?(extent[2]-extent[0])/2:0
        const archive=gzipSync(packField(gunzipSync(original),width),{level:6})
        writeFileSync(path+'.grid.gz',archive)
        raw+=original.length
        wire+=archive.length
      }
      this.info('Terrain and light transfers: '+mb(raw)+' to '+mb(wire))
    }
  }
}
