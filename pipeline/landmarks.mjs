// The Blender exports remain entirely self-contained in public/assets.
// At the delivery boundary, emit a lossless meshopt stream for each accessor
// and reference shared material maps by their content digest.
import {createHash} from 'node:crypto'
import {constants,existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,rmdirSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {copyFile,rename,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {basename,dirname,isAbsolute,join,relative,resolve,sep} from 'node:path'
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
const IS_WIN=process.platform==='win32'
const SHA256_HEX=/^[0-9a-f]{64}$/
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
function loadHashCache(filePath){
  const files=loadManifest(filePath)
  for(const [k,rec] of Object.entries(files)){
    if(!rec||typeof rec.sha256!=='string'||!SHA256_HEX.test(rec.sha256)){
      delete files[k]
    }
  }
  return files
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
function relKey(rel){
  return IS_WIN?rel.toLowerCase():rel
}
function normFsPath(p){
  const r=resolve(p)
  return IS_WIN?r.toLowerCase():r
}
function isPathInsideOrEqual(parent,child){
  const p=normFsPath(parent)
  const c=normFsPath(child)
  if(c===p)return true
  const prefix=p.endsWith(sep)?p:p+sep
  return c.startsWith(prefix)
}
function isPathStrictlyInside(parent,child){
  const p=normFsPath(parent)
  const c=normFsPath(child)
  if(c===p)return false
  const prefix=p.endsWith(sep)?p:p+sep
  return c.startsWith(prefix)
}
function hasGitSegment(rel){
  return rel.split(/[\\/]+/).some(seg=>seg.toLowerCase()==='.git')
}
function collectConfiguredOutDirs(rootDir,buildCfg){
  const dirs=new Set()
  const baseOut=resolve(rootDir,buildCfg?.outDir??'dist')
  const ro=buildCfg?.rollupOptions?.output
  if(ro){
    const list=Array.isArray(ro)?ro:[ro]
    for(const item of list){
      // Rollup resolves relative output.dir/output.file against process.cwd(), not projectRoot.
      if(item?.dir)dirs.add(resolve(item.dir))
      else if(item?.file)dirs.add(dirname(resolve(item.file)))
      else dirs.add(baseOut)
    }
  }
  if(!dirs.size)dirs.add(baseOut)
  return [...dirs]
}
function normalizeRollupOutputDirs(buildCfg){
  const ro=buildCfg?.rollupOptions?.output
  if(!ro)return
  for(const item of Array.isArray(ro)?ro:[ro]){
    if(item?.dir)item.dir=resolve(item.dir)
  }
}
function assertSafeOutDir(rootDir,outDir,pubDir,cacheDir){
  if(!rootDir)throw Error('Cannot validate outDir without project root: '+outDir)
  if(!isPathStrictlyInside(rootDir,outDir)){
    throw Error('Refusing unsafe outDir outside project root: '+outDir)
  }
  const rel=relative(rootDir,outDir)
  if(hasGitSegment(rel)){
    throw Error('Refusing unsafe .git outDir: '+outDir)
  }
  if(pubDir&&(isPathInsideOrEqual(outDir,pubDir)||isPathInsideOrEqual(pubDir,outDir))){
    throw Error('Refusing unsafe outDir overlapping publicDir: '+outDir)
  }
  if(cacheDir&&(isPathInsideOrEqual(outDir,cacheDir)||isPathInsideOrEqual(cacheDir,outDir))){
    throw Error('Refusing unsafe outDir overlapping cacheDir: '+outDir)
  }
  const parts=rel.split(/[\\/]+/).filter(Boolean)
  let cur=rootDir
  for(const seg of parts){
    cur=join(cur,seg)
    let st
    try{st=lstatSync(cur)}catch(err){if(err.code==='ENOENT')break;throw err}
    if(st.isSymbolicLink()){
      throw Error('Refusing symlinked or junctioned outDir: '+cur)
    }
    if(!st.isDirectory()){
      throw Error('Refusing non-directory path in outDir: '+cur)
    }
  }
  if(existsSync(rootDir)){
    const rootReal=realpathSync(rootDir)
    if(existsSync(outDir)){
      const outReal=realpathSync(outDir)
      const expectedReal=resolve(rootReal,rel)
      if(normFsPath(outReal)!==normFsPath(expectedReal)){
        throw Error('Refusing redirected outDir: '+outDir)
      }
      if(!isPathStrictlyInside(rootReal,outReal)){
        throw Error('Refusing unsafe outDir outside project root: '+outDir)
      }
      if(hasGitSegment(relative(rootReal,outReal))){
        throw Error('Refusing unsafe .git outDir: '+outDir)
      }
      const pubReal=pubDir&&existsSync(pubDir)?realpathSync(pubDir):null
      const cacheReal=cacheDir&&existsSync(cacheDir)?realpathSync(cacheDir):null
      if(pubReal&&(isPathInsideOrEqual(outReal,pubReal)||isPathInsideOrEqual(pubReal,outReal))){
        throw Error('Refusing unsafe outDir overlapping publicDir: '+outDir)
      }
      if(cacheReal&&(isPathInsideOrEqual(outReal,cacheReal)||isPathInsideOrEqual(cacheReal,outReal))){
        throw Error('Refusing unsafe outDir overlapping cacheDir: '+outDir)
      }
    }
  }
}
function isAuthorizedOutDir(rootDir,outDir,outReal,pubDir,cacheDir,userEmpty){
  if(userEmpty===false)return false
  if(!rootDir||!existsSync(rootDir))return false
  try{
    assertSafeOutDir(rootDir,outDir,pubDir,cacheDir)
  }catch{
    return false
  }
  const rootReal=realpathSync(rootDir)
  const expectedReal=resolve(rootReal,relative(rootDir,outDir))
  return normFsPath(outReal)===normFsPath(expectedReal)
}
function validateExistingOutDir(outDir,pubDir,sourceDir){
  if(!existsSync(outDir))return
  const outReal=realpathSync(outDir)
  assertNoEscapingSymlinksInTree(outReal)
  assertPathNotEscapingSymlink(outDir,outReal,join(resolve(outDir,'assets'),'maps'))
  assertPathNotEscapingSymlink(outDir,outReal,resolve(outDir,'map'))
  if(pubDir&&existsSync(pubDir)){
    const srcAssets=sourceDir?resolve(sourceDir):resolve(pubDir,'assets')
    const skip=p=>normFsPath(dirname(p))===normFsPath(srcAssets)&&basename(p).endsWith('.glb')
    for(const entry of collectPublicFiles(pubDir,pubDir,skip)){
      assertPathNotEscapingSymlink(outDir,outReal,join(outDir,entry.rel))
    }
  }
}
function assertNoEscapingSymlinksInTree(outReal){
  function walk(dir){
    for(const ent of readdirSync(dir,{withFileTypes:true})){
      if(ent.name.toLowerCase()==='.git')continue
      const full=join(dir,ent.name)
      if(ent.isSymbolicLink()){
        let targetReal=null
        try{targetReal=realpathSync(full)}catch{}
        if(!targetReal||!isPathInsideOrEqual(outReal,targetReal)){
          throw Error('Refusing to traverse escaping symlink or junction: '+full)
        }
      }else if(ent.isDirectory()){
        walk(full)
      }
    }
  }
  walk(outReal)
}
function assertPathNotEscapingSymlink(outDir,outReal,destPath){
  const rel=relative(outDir,destPath)
  if(!rel||rel==='.')return
  if(rel.startsWith('..')||isAbsolute(rel))throw Error('Output path escapes outDir: '+destPath)
  const parts=rel.split(/[\\/]+/).filter(Boolean)
  let cur=outReal
  for(let i=0;i<parts.length;i++){
    cur=join(cur,parts[i])
    let st
    try{st=lstatSync(cur)}catch(err){if(err.code==='ENOENT')return;throw err}
    if(st.isSymbolicLink()){
      let targetReal=null
      try{targetReal=realpathSync(cur)}catch{}
      const isLast=i===parts.length-1
      if(!isLast||!targetReal||!isPathInsideOrEqual(outReal,targetReal)){
        throw Error('Refusing to traverse escaping symlink or junction: '+cur)
      }
    }else if(!st.isDirectory()){
      return
    }
  }
}
function assertSafeToRemoveDir(outReal,dirPath){
  if(!isPathStrictlyInside(outReal,dirPath))throw Error('Refusing to remove directory outside outDir: '+dirPath)
  function walk(dir){
    for(const ent of readdirSync(dir,{withFileTypes:true})){
      if(ent.name.toLowerCase()==='.git')throw Error('Refusing to remove .git inside '+dirPath)
      const full=join(dir,ent.name)
      if(ent.isSymbolicLink()){
        let targetReal=null
        try{targetReal=realpathSync(full)}catch{}
        if(!targetReal||!isPathInsideOrEqual(outReal,targetReal)){
          throw Error('Refusing to remove directory containing escaping symlink or junction: '+full)
        }
      }else if(ent.isDirectory()){
        walk(full)
      }
    }
  }
  walk(dirPath)
}
function ensureManagedDir(targetDir,outCtx){
  const {outDir,outReal,ensured,allowTypeReplace}=outCtx
  const rel=relative(outDir,targetDir)
  if(rel===''||rel==='.')return
  if(rel.startsWith('..')||isAbsolute(rel))throw Error('Output directory escapes outDir: '+targetDir)
  const realTarget=resolve(outReal,rel)
  if(ensured.has(realTarget))return
  const parts=rel.split(/[\\/]+/).filter(Boolean)
  let cur=outReal
  for(const seg of parts){
    if(seg.toLowerCase()==='.git')throw Error('Refusing to write inside .git: '+join(cur,seg))
    const parent=cur
    cur=join(parent,seg)
    if(!isPathStrictlyInside(outReal,cur))throw Error('Output directory escapes outDir: '+cur)
    let st
    try{
      st=lstatSync(cur)
    }catch(err){
      if(err.code==='ENOENT'){
        mkdirSync(cur)
        continue
      }
      throw err
    }
    if(st.isSymbolicLink()){
      throw Error('Refusing to traverse escaping symlink or junction: '+cur)
    }
    if(st.isDirectory()){
      if(IS_WIN){
        const actual=readdirSync(parent).find(e=>e.toLowerCase()===seg.toLowerCase())
        if(actual&&actual!==seg){
          const actualPath=join(parent,actual)
          try{
            renameSync(actualPath,cur)
          }catch{
            const tmp=tempSibling(cur)
            try{
              renameSync(actualPath,tmp)
              renameSync(tmp,cur)
            }catch{}
          }
        }
      }
      continue
    }
    if(!allowTypeReplace){
      throw Object.assign(Error('Blocking file prevents creating directory: '+cur),{code:'EEXIST'})
    }
    unlinkSync(cur)
    mkdirSync(cur)
  }
  ensured.add(realTarget)
}
function prepareFileDest(destPath,outCtx){
  const {outDir,outReal,ensured,allowTypeReplace}=outCtx
  const rel=relative(outDir,destPath)
  if(!rel||rel==='.'||rel.startsWith('..')||isAbsolute(rel)){
    throw Error('Output file escapes outDir: '+destPath)
  }
  if(hasGitSegment(rel))throw Error('Refusing to write inside .git: '+destPath)
  const realDest=resolve(outReal,rel)
  if(!isPathStrictlyInside(outReal,realDest))throw Error('Output file escapes outDir: '+destPath)
  let st
  try{
    st=lstatSync(realDest)
  }catch(err){
    if(err.code==='ENOENT')return realDest
    throw err
  }
  if(st.isSymbolicLink()){
    let targetReal=null
    try{targetReal=realpathSync(realDest)}catch{}
    if(!targetReal||!isPathInsideOrEqual(outReal,targetReal)){
      throw Error('Refusing to overwrite escaping symlink or junction: '+realDest)
    }
    unlinkSync(realDest)
    return realDest
  }
  if(st.isDirectory()){
    if(!allowTypeReplace){
      throw Object.assign(Error('Blocking directory prevents writing file: '+realDest),{code:'EISDIR'})
    }
    assertSafeToRemoveDir(outReal,realDest)
    rmSync(realDest,{recursive:true,force:true})
    for(const d of [...ensured]){
      if(isPathInsideOrEqual(realDest,d))ensured.delete(d)
    }
  }
  return realDest
}
function writeOut(dest,data,outCtx){
  ensureManagedDir(dirname(dest),outCtx)
  const realDest=prepareFileDest(dest,outCtx)
  const tmp=tempSibling(realDest)
  try{
    writeFileSync(tmp,data)
    renameSync(tmp,realDest)
  }catch(err){
    try{unlinkSync(tmp)}catch{}
    throw err
  }
  return realDest
}
async function copyOutAsync(src,dest,outCtx){
  ensureManagedDir(dirname(dest),outCtx)
  const realDest=prepareFileDest(dest,outCtx)
  const tmp=tempSibling(realDest)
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
    await rename(tmp,realDest)
  }catch(err){
    try{await unlink(tmp)}catch{}
    throw err
  }
  return realDest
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
  if(srcHashCache&&st.isFile()){
    const cached=srcHashCache[abs]
    if(cached&&!(typeof cached.sha256==='string'&&SHA256_HEX.test(cached.sha256))){
      delete srcHashCache[abs]
    }else if(cached&&isSettled(st,nowNs,racyNs)&&statMatches(st,cached)){
      return {hash:cached.sha256,size:Number(st.size),bytes:null}
    }
  }
  const bytes=readFileSync(abs)
  const hash=sha256(bytes)
  if(srcHashCache&&st.isFile()&&isSettled(st,nowNs,racyNs)){
    try{
      const stAfter=statSync(abs,{bigint:true})
      const meta=statMeta(st)
      if(statMatches(stAfter,meta)&&bytes.length===Number(stAfter.size)){
        srcHashCache[abs]={...meta,sha256:hash}
      }
    }catch{}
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
function pruneUnexpected(outRoot,expectedFiles,keepDirs=new Set()){
  let pruned=0
  function walk(dir){
    for(const ent of readdirSync(dir,{withFileTypes:true})){
      if(ent.name.toLowerCase()==='.git')continue
      const full=join(dir,ent.name)
      const st=lstatSync(full)
      const rel=relative(outRoot,full).replaceAll('\\','/')
      const key=relKey(rel)
      if(st.isSymbolicLink()){
        let targetReal=null
        try{targetReal=realpathSync(full)}catch{}
        if(!targetReal||!isPathInsideOrEqual(outRoot,targetReal)){
          throw Error('Refusing to traverse escaping symlink or junction: '+full)
        }
        if(!expectedFiles.has(key)){
          unlinkSync(full)
          pruned++
        }
      }else if(st.isDirectory()){
        walk(full)
        if(!keepDirs.has(key)){
          try{
            if(readdirSync(full).length===0)rmdirSync(full)
          }catch{}
        }
      }else{
        if(!expectedFiles.has(key)){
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
  let source,publicRoot,projectRoot,userEmptyOutDir,overrodeEmptyOutDir=false,isBuild=false,resolvedOutDirs=[]
  const racyNs=BigInt(Math.max(0,options.racyWindowMs??2000))*1_000_000n
  const srcHashManifestPath=(cacheDir,pubDir)=>{
    if(!cacheDir||!pubDir)return null
    let keyRoot=resolve(pubDir)
    try{keyRoot=realpathSync(keyRoot)}catch{}
    return join(cacheDir,'src-hashes',sha256(keyRoot)+'.json')
  }
  const validateConfiguredOutDirs=(dirs)=>{
    const cacheDir=resolveCacheDir(options.cacheDir)
    for(const outDir of dirs){
      assertSafeOutDir(projectRoot,outDir,publicRoot,cacheDir)
      validateExistingOutDir(outDir,publicRoot,source)
    }
  }
  return {
    name:'langeais-landmarks',
    config(config,{command}){
      if(command!=='build')return
      // The world manifest chooses which models to request. A cached manifest
      // can silently remove whole districts even if the new models are live.
      // Version each input independently so unchanged files stay reusable.
      // Shared Blender images already carry their own digest in the filename.
      isBuild=true
      projectRoot=resolve(config.root??'.')
      const root=resolve(projectRoot,config.publicDir??'public')
      publicRoot=root
      source=join(root,'assets')
      userEmptyOutDir=config.build?.emptyOutDir
      overrodeEmptyOutDir=false
      const cacheDir=resolveCacheDir(options.cacheDir)
      resolvedOutDirs=collectConfiguredOutDirs(projectRoot,config.build)
      // Validate unsafe or symlinked/junctioned output targets BEFORE Vite
      // schedules emptyOutDir cleanup or bundle writes.
      validateConfiguredOutDirs(resolvedOutDirs)
      const hashManifestPath=srcHashManifestPath(cacheDir,root)
      const srcHashCache=hashManifestPath?loadHashCache(hashManifestPath):null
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
      if(cacheDir&&config.build?.emptyOutDir===undefined){
        buildCfg.emptyOutDir=false
        overrodeEmptyOutDir=true
      }
      return {
        build:buildCfg,
        define:{__STREET_ASSETS__:JSON.stringify(revisions),
          __FITTING_REVISION__:JSON.stringify(fittingRevision(config.root??'.'))}
      }
    },
    configResolved(config){
      if(config.command!==undefined)isBuild=config.command==='build'
      if(config.root)projectRoot=resolve(config.root)
      if(config.publicDir)publicRoot=resolve(config.publicDir)
      source=join(publicRoot,'assets')
      if(config.build?.emptyOutDir===true){
        userEmptyOutDir=true
      }else if(!overrodeEmptyOutDir&&config.build?.emptyOutDir!==undefined){
        userEmptyOutDir=config.build.emptyOutDir
      }
      if(isBuild&&projectRoot){
        resolvedOutDirs=collectConfiguredOutDirs(projectRoot,config.build)
        validateConfiguredOutDirs(resolvedOutDirs)
        normalizeRollupOutputDirs(config.build)
      }
    },
    buildStart(){
      if(isBuild&&projectRoot&&resolvedOutDirs.length){
        validateConfiguredOutDirs(resolvedOutDirs)
      }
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
      if(normFsPath(dest)===normFsPath(source))throw Error('Refusing to overwrite Blender exports')
      const cacheDir=resolveCacheDir(options.cacheDir)
      assertSafeOutDir(projectRoot,outDir,publicRoot,cacheDir)
      mkdirSync(outDir,{recursive:true})
      const outReal=realpathSync(outDir)
      const authorizedOutDir=isAuthorizedOutDir(projectRoot,outDir,outReal,publicRoot,cacheDir,userEmptyOutDir)
      assertNoEscapingSymlinksInTree(outReal)
      const outManifestPath=cacheDir&&authorizedOutDir?join(cacheDir,'outdirs',sha256(outReal)+'.json'):null
      const prevManifest=outManifestPath?loadManifest(outManifestPath):null
      const nextManifest={}
      const hashManifestPath=srcHashManifestPath(cacheDir,publicRoot)
      const srcHashCache=hashManifestPath?loadHashCache(hashManifestPath):null
      const nowNs=nowWallNs()
      const outCtx={outDir,outReal,ensured:new Set(),allowTypeReplace:authorizedOutDir}
      const expectedFiles=new Set()
      const copyTasks=[]
      let reused=0,written=0

      assertPathNotEscapingSymlink(outDir,outReal,join(dest,'maps'))
      assertPathNotEscapingSymlink(outDir,outReal,resolve(outDir,'map'))

      const publicEntries=[]
      if(publicRoot&&existsSync(publicRoot)){
        const srcAssets=resolve(source)
        const skip=p=>normFsPath(dirname(p))===normFsPath(srcAssets)&&basename(p).endsWith('.glb')
        for(const entry of collectPublicFiles(publicRoot,publicRoot,skip)){
          assertPathNotEscapingSymlink(outDir,outReal,join(outDir,entry.rel))
          publicEntries.push(entry)
        }
      }

      if(bundle&&typeof bundle==='object'){
        for(const name of Object.keys(bundle)){
          expectedFiles.add(relKey(name.replaceAll('\\','/').replace(/^\.\//,'').replace(/^\/+/,'')))
        }
      }

      const scheduleCopy=(src,destPath,rel,sourceKey,srcMeta=null)=>{
        expectedFiles.add(relKey(rel))
        const hit=isDestUpToDate(destPath,rel,sourceKey,prevManifest,nowNs,racyNs)
        if(hit){
          nextManifest[rel]=hit.record
          reused++
          return hit.size
        }
        copyTasks.push({src,dest:destPath,rel,sourceKey,srcMeta})
        return null
      }
      const emitBuffer=(destPath,rel,data,sourceKey)=>{
        expectedFiles.add(relKey(rel))
        const hit=isDestUpToDate(destPath,rel,sourceKey,prevManifest,nowNs,racyNs)
        if(hit){
          nextManifest[rel]=hit.record
          reused++
          return
        }
        const realDest=writeOut(destPath,data,outCtx)
        if(sourceKey)nextManifest[rel]=recordDest(realDest,sourceKey)
        written++
      }

      // Mirror public/ while skipping top-level assets/*.glb: landmark GLBs
      // are replaced with meshopt-packed delivery versions and raw GLBs are
      // written directly from the exact source buffer hashed below.
      for(const {srcPath,rel} of publicEntries){
        const destPath=join(outDir,rel)
        const lst=lstatSync(srcPath,{bigint:true})
        const settled=lst.isFile()&&isSettled(lst,nowNs,racyNs)
        const sourceKey=settled
          ?`pub:${lst.dev}:${lst.ino}:${lst.size}:${lst.mtimeNs}:${lst.ctimeNs}`
          :null
        scheduleCopy(srcPath,destPath,rel,sourceKey,settled?statMeta(lst):null)
      }

      let meshoptReady=false
      const ensureMeshopt=async()=>{
        if(!meshoptReady){await MeshoptEncoder.ready;meshoptReady=true}
      }
      const seenMaps=new Set()
      let original=0,delivered=0,count=0,raw=0,wire=0,hits=0,misses=0
      ensureManagedDir(join(dest,'maps'),outCtx)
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
            const actualHash=maybeBytes?h:sha256(input)
            if(actualHash!==h&&srcHashCache)delete srcHashCache[resolve(srcPath)]
            const fileMaps=new Map()
            const packed=packLandmark(input,fileMaps,false)
            const wireBytes=packLandmark(input,fileMaps,true)
            const wireGz=gzipSync(wireBytes,{level:6})
            emitBuffer(join(dest,file),'assets/'+file,packed,`glb:${actualHash}:${packed.length}`)
            emitBuffer(join(dest,file+'.gz'),'assets/'+file+'.gz',wireGz,`glbgz:${actualHash}:${wireGz.length}`)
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
              writeCacheAtomic(join(cacheDir,'glb',actualHash+'.glb'),packed)
              writeCacheAtomic(join(cacheDir,'glb',actualHash+'.glb.gz'),wireGz)
              writeCacheAtomic(join(cacheDir,'glb',actualHash+'.json'),JSON.stringify({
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
          const rawRel='assets/'+file
          const gzRel='assets/'+file+'.gz'
          const rawDest=join(dest,file)
          const gzDest=join(dest,file+'.gz')
          const rawKey=`raw:${h}:${origLen}`
          const gzCache=cacheDir&&join(cacheDir,'rawglb',h+'.glb.gz')
          const rawHit=isDestUpToDate(rawDest,rawRel,rawKey,prevManifest,nowNs,racyNs)
          let cachedGzSize=null
          if(rawHit&&cacheDir&&existsSync(gzCache)){
            try{cachedGzSize=statSync(gzCache).size}catch{cachedGzSize=null}
          }
          if(rawHit&&cachedGzSize!==null){
            expectedFiles.add(relKey(rawRel))
            nextManifest[rawRel]=rawHit.record
            reused++
            scheduleCopy(gzCache,gzDest,gzRel,`rawgz:${h}:${cachedGzSize}`)
            raw+=origLen
            wire+=cachedGzSize
            hits++
          }else{
            const bytes=maybeBytes??readFileSync(srcPath)
            const actualHash=maybeBytes?h:sha256(bytes)
            if(actualHash!==h&&srcHashCache)delete srcHashCache[resolve(srcPath)]
            emitBuffer(rawDest,rawRel,bytes,`raw:${actualHash}:${bytes.length}`)
            const actualGzCache=cacheDir&&join(cacheDir,'rawglb',actualHash+'.glb.gz')
            let hit=false
            if(actualGzCache&&existsSync(actualGzCache)){
              try{
                const gzSize=statSync(actualGzCache).size
                scheduleCopy(actualGzCache,gzDest,gzRel,`rawgz:${actualHash}:${gzSize}`)
                raw+=bytes.length
                wire+=gzSize
                hits++
                hit=true
              }catch{}
            }
            if(!hit){
              const archive=gzipSync(bytes,{level:6})
              emitBuffer(gzDest,gzRel,archive,`rawgz:${actualHash}:${archive.length}`)
              if(actualGzCache)writeCacheAtomic(actualGzCache,archive)
              raw+=bytes.length
              wire+=archive.length
              misses++
            }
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
          const actualHash=maybeBytes?h:sha256(origBytes)
          if(actualHash!==h&&srcHashCache)delete srcHashCache[resolve(srcGz)]
          const archive=gzipSync(packSurvey(gunzipSync(origBytes)),{level:6})
          emitBuffer(outPath,rel,archive,`survey:${actualHash}:${archive.length}`)
          if(cacheDir)writeCacheAtomic(join(cacheDir,'survey',actualHash+'.tiles.gz'),archive)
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
        const actualWorldHash=worldMaybeBytes?worldHash:sha256(worldGzBytes)
        if(actualWorldHash!==worldHash&&srcHashCache)delete srcHashCache[resolve(worldSrc)]
        const world=gunzipSync(worldGzBytes)
        const parsed=JSON.parse(world)
        extent=parsed.extent
        const archive=gzipSync(packWorld(world,parsed.trees),{level:6})
        emitBuffer(join(map,'world.trees.gz'),'map/world.trees.gz',archive,`world:${actualWorldHash}:${archive.length}`)
        if(cacheDir){
          writeCacheAtomic(join(cacheDir,'world',actualWorldHash+'.trees.gz'),archive)
          writeCacheAtomic(join(cacheDir,'world',actualWorldHash+'.json'),JSON.stringify({extent}))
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
          const actualHash=maybeBytes?h:sha256(origBytes)
          if(actualHash!==h&&srcHashCache)delete srcHashCache[resolve(srcGz)]
          const archive=gzipSync(packField(gunzipSync(origBytes),width),{level:6})
          emitBuffer(outPath,rel,archive,`field:${actualHash}:${width}:${archive.length}`)
          if(cacheDir)writeCacheAtomic(join(cacheDir,'field',`${actualHash}_${width}.grid.gz`),archive)
          raw+=origBytes.length
          wire+=archive.length
        }
      }
      this.info('Terrain and light transfers: '+mb(raw)+' to '+mb(wire))

      await runPool(copyTasks,COPY_CONCURRENCY,async task=>{
        const realDest=await copyOutAsync(task.src,task.dest,outCtx)
        if(task.sourceKey){
          let recordable=true
          if(task.srcMeta){
            try{
              recordable=statMatches(lstatSync(task.src,{bigint:true}),task.srcMeta)
            }catch{
              recordable=false
            }
          }
          if(recordable)nextManifest[task.rel]=recordDest(realDest,task.sourceKey)
        }
        written++
      })

      let pruned=0
      if(authorizedOutDir){
        assertNoEscapingSymlinksInTree(outReal)
        pruned=pruneUnexpected(outReal,expectedFiles,new Set([relKey('assets/maps')]))
      }

      if(outManifestPath)writeManifestAtomic(outManifestPath,nextManifest)
      if(hashManifestPath&&srcHashCache)writeManifestAtomic(hashManifestPath,srcHashCache)
      if(cacheDir)this.info(`Delivery sync: ${reused} reused, ${written} written, ${pruned} pruned`)
    }
  }
}
