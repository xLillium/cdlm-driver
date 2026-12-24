import {chromium} from 'playwright'
import http from 'node:http'
import {pipeline} from 'node:stream'
import {createReadStream,existsSync,mkdirSync,realpathSync,statSync,writeFileSync} from 'node:fs'
import {extname,join,resolve,sep} from 'node:path'
import assert from 'node:assert/strict'

const MIME={
  '.html':'text/html; charset=utf-8',
  '.js':'application/javascript; charset=utf-8',
  '.mjs':'application/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.png':'image/png',
  '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg',
  '.webp':'image/webp',
  '.svg':'image/svg+xml',
  '.glb':'model/gltf-binary',
  '.gz':'application/octet-stream',
  '.bin':'application/octet-stream',
  '.wasm':'application/wasm',
  '.woff2':'font/woff2',
  '.ico':'image/x-icon',
  '.txt':'text/plain; charset=utf-8',
}

export function validateDistDir(dir){
  assert.ok(typeof dir==='string'&&dir.trim(),'Expected a non-empty dist directory path')
  const rootAbs=resolve(dir)
  assert.ok(existsSync(rootAbs)&&statSync(rootAbs).isDirectory(),`Dist directory not found: ${rootAbs}`)
  const indexPath=join(rootAbs,'index.html')
  assert.ok(existsSync(indexPath)&&statSync(indexPath).isFile(),`Dist directory missing index.html: ${indexPath} (run npm run build first)`)
  return realpathSync(rootAbs)
}

export async function serveDist(dir,{openReadStream=createReadStream}={}){
  const rootReal=validateDistDir(dir)
  const rootPrefix=rootReal.endsWith(sep)?rootReal:rootReal+sep
  const activeStreams=new Set()
  const server=http.createServer((req,res)=>{
    if(req.method!=='GET'&&req.method!=='HEAD'){
      res.writeHead(405,{'Allow':'GET, HEAD','Cache-Control':'no-store'})
      res.end('Method Not Allowed')
      return
    }
    const rawPath=(req.url||'/').split('?')[0]
    let decoded
    try{
      decoded=decodeURIComponent(rawPath)
    }catch{
      res.writeHead(400,{'Cache-Control':'no-store'})
      res.end('Bad Request')
      return
    }
    if(decoded.includes('\0')){
      res.writeHead(400,{'Cache-Control':'no-store'})
      res.end('Bad Request')
      return
    }
    const rel=(decoded==='/'?'/index.html':decoded).replace(/^\/+/,'')
    const candidate=resolve(rootReal,rel)
    if(candidate!==rootReal&&!candidate.startsWith(rootPrefix)){
      res.writeHead(403,{'Cache-Control':'no-store'})
      res.end('Forbidden')
      return
    }
    let st
    try{
      st=statSync(candidate)
    }catch{
      res.writeHead(404,{'Cache-Control':'no-store'})
      res.end('Not Found')
      return
    }
    if(!st.isFile()){
      res.writeHead(404,{'Cache-Control':'no-store'})
      res.end('Not Found')
      return
    }
    let fileReal
    try{
      fileReal=realpathSync(candidate)
    }catch{
      res.writeHead(404,{'Cache-Control':'no-store'})
      res.end('Not Found')
      return
    }
    if(fileReal!==rootReal&&!fileReal.startsWith(rootPrefix)){
      res.writeHead(403,{'Cache-Control':'no-store'})
      res.end('Forbidden')
      return
    }
    const mime=MIME[extname(fileReal).toLowerCase()]||'application/octet-stream'
    res.writeHead(200,{
      'Content-Type':mime,
      'Content-Length':st.size,
      'Cache-Control':'no-store',
    })
    if(req.method==='HEAD'){
      res.end()
      return
    }
    const stream=openReadStream(fileReal)
    activeStreams.add(stream)
    const cleanup=()=>{
      activeStreams.delete(stream)
      if(!stream.destroyed)stream.destroy()
    }
    stream.once('close',()=>activeStreams.delete(stream))
    if(res.destroyed){
      cleanup()
      return
    }
    res.once('close',cleanup)
    pipeline(stream,res,err=>{
      if(err&&!res.destroyed)res.destroy()
      cleanup()
    })
  })
  await new Promise((ok,fail)=>{
    server.once('error',fail)
    server.listen(0,'127.0.0.1',ok)
  })
  const addr=server.address()
  const port=typeof addr==='object'&&addr?addr.port:0
  let closed=false
  const close=()=>new Promise(ok=>{
    if(closed)return ok()
    closed=true
    for(const stream of activeStreams){
      if(!stream.destroyed)stream.destroy()
    }
    activeStreams.clear()
    server.closeAllConnections?.()
    server.close(()=>ok())
  })
  return {url:`http://127.0.0.1:${port}/`,port,root:rootReal,close}
}

export function buildQaUrl(rawBase,params=''){
  const url=new URL(rawBase)
  const existing=url.search.replace(/^\?/,'').replace(/&+$/,'')
  const extra=String(params||'').replace(/^[?&]+/,'').replace(/&+$/,'')
  const existingParams=new URLSearchParams(existing)
  const extraParams=new URLSearchParams(extra)
  const parts=[]
  if(!existingParams.has('qa')&&!extraParams.has('qa'))parts.push('qa')
  if(existing)parts.push(existing)
  if(extra)parts.push(extra)
  url.search=parts.length?'?'+parts.join('&'):''
  return url.toString()
}

export function attachPageMonitors(page,errors,warnings){
  page.on('pageerror',err=>errors.push(err.stack))
  page.on('response',response=>{
    if(response.status()>=400)errors.push([response.status(),response.url()])
  })
  page.on('console',message=>{
    if(message.type()==='error')errors.push(message.text())
    else if(message.type()==='warning')warnings.push(message.text())
  })
}

// Use the same hardware backend and viewport for matched in-game captures.
// Timing tests separately measure presentation intervals without screenshots.
export async function inspect(name,check,options={}) {
  const env=process.env
  const out=options.out||env.QA_OUT||'qa/tmp/'+name
  mkdirSync(out,{recursive:true})
  const distDir=options.dist||(!options.url&&!env.QA_URL?env.QA_DIST:null)
  const staticServer=distDir?await serveDist(distDir):null
  const rawBase=staticServer?staticServer.url:(options.url||env.QA_URL||'http://127.0.0.1:5188/')
  const width=+(options.width||env.QA_W||1920),height=+(options.height||env.QA_H||1080)
  const errors=[],warnings=[],params=options.params??env.QA_PARAM??''
  const targetUrl=buildQaUrl(rawBase,params)
  const log={width,height,params,errors,warnings}
  if(staticServer)log.dist=staticServer.root
  let browser=null
  try{
    browser=await chromium.launch({channel:'chromium',headless:true,args:[
      '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
    const page=await browser.newPage({viewport:{width,height},hasTouch:env.QA_TOUCH==='1'})
    attachPageMonitors(page,errors,warnings)
    await page.goto(targetUrl,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
    const error=await page.evaluate(()=>window.loadError)
    if(error)throw Error(error)
    const start=await page.evaluate(()=>window.langeais.diagnostics())
    log.backend=start.backend
    log.depth=start.depth
    console.log(start.backend,start.depth,width+'x'+height,Math.round(start.loadMs)+' ms to start')
    if(new URL(targetUrl).searchParams.has('webgl'))assert.equal(start.backend,'WebGL2')
    const shot=async n=>page.evaluate(n=>window.langeais.setShot(n),n)
    await check({page,start,shot,log,out,width,height,browser,baseUrl:rawBase,url:targetUrl})
    const fx=await page.evaluate(()=>window.langeais.stage.optics.fx)
    assert.ok(fx,'Post-processing fell back to the basic renderer')
    assert.deepEqual(errors,[])
  }finally{
    if(browser){
      try{await browser.close()}catch{}
    }
    if(staticServer){
      try{await staticServer.close()}catch{}
    }
    if(errors.length||warnings.length)console.log(errors.slice(0,3),warnings.slice(0,3))
    writeFileSync(join(out,'report.json'),JSON.stringify(log,null,2))
  }
}
