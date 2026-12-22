// Build-side bookkeeping for the pipeline warm-up archives: what they were
// captured from, whether that still matches the tree, and how Ultra is split
// from the shared archive.
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {join,posix} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {REVISION} from 'three'
import {expandWGSL} from '../src/webgpu-warmup.js'

const ROOT=fileURLToPath(new URL('..',import.meta.url))
export const ARCHIVE='src/webgpu-warmup.gz'
export const ultraPath=path=>path.replace(/(\.gz)?$/,'-ultra.gz')
export const REGENERATE='npm run build, serve it with `npx vite preview --host 127.0.0.1 --port 4173`, then '+
  '`QA_URL=http://127.0.0.1:4173/ node qa/webgpu-warmup.mjs` (writes both archives)'

const hash=text=>createHash('sha256').update(text).digest('hex')
// Plain Three materials become node materials too, so their authors count.
const SHADERS=/['"]three\/(?:tsl|webgpu)['"]|wgsl|\w+Material\s*\(/i
const IMPORTS=/(?:\bfrom|\bimport)\s*\(?\s*['"](\.[^'"?]+)/g

// Every src module that touches shaders, plus whatever it imports: constants
// and vertex layouts reach WGSL through plain helpers. The loader is left out
// because editing it cannot change what a capture records.
export function shaderSources(root=ROOT){
  const text=new Map(readdirSync(join(root,'src'),{recursive:true})
    .map(f=>'src/'+f.replaceAll('\\','/')).filter(f=>/\.(?:m?js|json)$/.test(f))
    .map(f=>[f,readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n')]))
  const found=new Set([...text.keys()].filter(f=>SHADERS.test(text.get(f))))
  // A Set visits members added while it is being iterated.
  for(const file of found){
    for(const [,specifier] of text.get(file).matchAll(IMPORTS)){
      const next=posix.join(posix.dirname(file),specifier)
      if(text.has(next))found.add(next)
    }
  }
  found.delete('src/webgpu-warmup.js')
  return [...found].sort().map(f=>[f,text.get(f)])
}

export function fingerprint(root=ROOT,revision=REVISION){
  const config=readFileSync(join(root,'vite.config.js'),'utf8').replaceAll('\r\n','\n')
  return hash(JSON.stringify([revision,config,shaderSources(root)]))
}

export const readArchive=path=>JSON.parse(gunzipSync(readFileSync(path)))

// The reason the shipped archives need regenerating, or nothing.
export function staleness(root=ROOT){
  const current=fingerprint(root)
  let base
  for(const path of [ARCHIVE,ultraPath(ARCHIVE)]){
    let archive
    try{archive=readArchive(join(root,path))}catch(error){
      return path+(error.code==='ENOENT'?' is missing.':' cannot be read.')
    }
    if(archive.fingerprint!==current)return path+' was not captured from the current shader sources.'
    if(base&&archive.base!==base.id)return path+' belongs to a different capture of '+ARCHIVE+'.'
    base??=archive
  }
}

// One hash per expanded descriptor, so dictionary order does not matter.
export function descriptorHashes({pipelines,lines}){
  return pipelines.map(row=>hash(JSON.stringify(row,(_,value)=>{
    if(!value?.ids||!value.code)return value
    const {ids,code,...options}=value
    return {...options,code:expandWGSL({ids,code},lines)}
  })))
}

// Both captures index one dictionary, of which the shared archive holds the
// first part. Ultra stores only its own lines and descriptors, plus the order
// of its queue across the two lists, so it skips what only High requests.
export function splitUltra(base,ultra,lines){
  const at=new Map(descriptorHashes(base).map((key,i)=>[key,i]))
  const pipelines=[]
  const order=descriptorHashes({lines,pipelines:ultra}).map((key,i)=>{
    if(!at.has(key))at.set(key,base.pipelines.length+pipelines.push(ultra[i])-1)
    return at.get(key)
  })
  return {revision:base.revision,fingerprint:base.fingerprint,base:base.id,
    lines:lines.slice(base.lines.length),pipelines,order}
}
