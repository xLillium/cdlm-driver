// Run against a fresh local production preview. Capture the same structured
// records the game saves, before any subsequent generator mutates them.
import {chromium} from 'playwright'
import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {fittingRevision} from '../pipeline/fittings.mjs'
import {unpackFittings} from '../src/fitting-archive.js'

const base=new URL(process.env.QA_URL||'http://127.0.0.1:4188/')
if(!['localhost','127.0.0.1'].includes(base.hostname))throw Error('Use a local production preview')
const revision=fittingRevision()
const {outputFiles}=await build({entryPoints:['src/fitting-archive.js'],bundle:true,write:false,globalName:'fittingArchive'})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  await page.addInitScript(()=>{
    window.surveys={}
    const write=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(value,key){
      if(this.transaction.db.name==='langeais-survey'){
        window.sourceRevision=value.source
        window.surveys[key]=structuredClone(value.data)
      }
      return write.apply(this,arguments)
    }
  })
  await page.goto(base+'?qa&surveyBake',{waitUntil:'domcontentloaded'})
  await page.addScriptTag({content:outputFiles[0].text})
  await page.waitForFunction(()=>window.loadError||window.surveys.houses&&window.surveys.plazas&&window.surveys.panels,null,{timeout:150000})
  const size=await page.evaluate(key=>{
    if(window.loadError)throw Error(window.loadError)
    if(window.sourceRevision!==key)throw Error('Rebuild the production preview before baking the town')
    const raw=fittingArchive.packFittings(window.surveys,key)
    window.packedTown=new Uint8Array(raw)
    return raw.byteLength
  },revision)
  const data=Buffer.alloc(size)
  for(let start=0;start<size;start+=512*1024){
    const base64=await page.evaluate(pos=>{
      const bytes=window.packedTown.subarray(pos,pos+512*1024)
      let s=''
      for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
      return btoa(s)
    },start)
    Buffer.from(base64,'base64').copy(data,start)
  }
  const {houses,plazas,panels}=unpackFittings(data.buffer,revision)
  if(!panels.length)throw Error('Missing façade finishes')
  const file=process.env.QA_BAKE||'public/map/fittings.bin.gz'
  const compressed=gzipSync(data,{level:9})
  console.log({revision,file,size,bytes:compressed.length,plazas:plazas.length,kits:houses.groups.size,
    vertices:panels.reduce((s,p)=>s+p.tags.length/4,0),stats:houses.stats})
  writeFileSync(file,compressed)
}finally{await browser.close()}
