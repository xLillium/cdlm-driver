// Refresh from a production preview after changing the world shaders.
// Only this capture page wraps the device. The game never replaces a
// submitted shader, layout, binding, or pipeline with archived data.
import {chromium} from 'playwright'
import {gzipSync,gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {REVISION} from 'three'
import {expandWGSL} from '../src/webgpu-warmup.js'

function capture(){
  const descriptors=new WeakMap()
  const copy=value=>JSON.parse(JSON.stringify(value,(key,v)=>key==='label'?undefined:descriptors.get(v)??v))
  const device=GPUDevice.prototype
  for(const name of ['createShaderModule','createBindGroupLayout','createPipelineLayout']){
    const create=device[name]
    device[name]=function(options){
      const resource=create.call(this,options)
      // Three reuses and resets descriptors immediately after creation.
      descriptors.set(resource,copy(options))
      return resource
    }
  }
  const pipelines=window.warmupPipelines=[]
  const create=device.createRenderPipelineAsync
  device.createRenderPipelineAsync=function(options){
    if(options.label?.startsWith('renderPipeline_')&&options.depthStencil?.format==='depth32float'&&
       descriptors.get(options.fragment?.module)?.code.length>20000)pipelines.push(copy(options))
    return create.call(this,options)
  }
}

// Keep repeated lighting code once, including whitespace. Reconstruct
// byte-identical source even for shaders larger than a DEFLATE window.
const lines=[],dictionary=new Map()
function encode(source){
  assert.ok(!source.includes('$'))
  const ids=[]
  const normalized=source.replace(/(node(?:Var|Uniform|Const|Varying|Attribute))(\d+)/g,(_,name,id)=>{
    ids.push(Number(id))
    return name+'$'
  })
  const code=normalized.split('\n').map(line=>{
    if(!dictionary.has(line)){dictionary.set(line,lines.length);lines.push(line)}
    return dictionary.get(line)
  })
  assert.equal(expandWGSL({code,ids},lines),source)
  return {code,ids}
}
// Asynchronous model loads can change submission order and dictionary
// indices. Compare the complete expanded descriptors including duplicate
// occurrences. A hash of the compressed file would reject valid captures.
function descriptors({pipelines,lines}){
  return pipelines.map(row=>{
    const text=JSON.stringify(row,(_,value)=>{
      if(!value?.ids||!value.code)return value
      const {ids,code,...options}=value
      return {...options,code:expandWGSL({ids,code},lines)}
    })
    return createHash('sha256').update(text).digest('hex')
  }).sort()
}
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding'
]})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text())})
  await page.addInitScript(capture)
  // Ignore any previous archive, so recording never records itself.
  await page.route('**/webgpu-warmup*.gz',r=>r.fulfill({body:'{}'}))
  const url=new URL('?qa&quality=native',process.env.QA_URL||'http://127.0.0.1:5188/')
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:180000})
  assert.equal(await page.evaluate(()=>window.langeais?.stage.backend),'WebGPU')
  assert.deepEqual(errors,[])
  const count=await page.evaluate(()=>window.warmupPipelines.length)
  const pipelines=[]
  for(let i=0;i<count;i+=16){
    const rows=await page.evaluate(i=>window.warmupPipelines.slice(i,i+16),i)
    for(const row of rows){
      assert.ok(row.layout.bindGroupLayouts.every(group=>Array.isArray(group.entries)))
      for(const module of [row.vertex.module,row.fragment.module]){
        Object.assign(module,encode(module.code))
      }
      pipelines.push(row)
    }
  }
  const main=pipelines.filter(d=>d.fragment.targets.length===2)
  assert.ok(main.length&&main.length<pipelines.length,'Expected both driving and reflection shaders')
  const check=process.argv[2]==='--check'
  const path=process.argv[check?3:2]||'src/webgpu-warmup.gz'
  if(check){
    const archive=JSON.parse(gunzipSync(readFileSync(path)))
    assert.equal(archive.revision,REVISION)
    assert.deepEqual(descriptors(archive),descriptors({lines,pipelines}))
    console.log(path,count,'matching pipeline descriptors')
  }else{
    const data=gzipSync(JSON.stringify({revision:REVISION,lines,pipelines}))
    writeFileSync(path,data)
    console.log(path,data.length,'bytes,',main.length,'driving,',count-main.length,'reflections')
  }
}finally{await browser.close()}
