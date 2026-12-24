import {inspect,validateDistDir} from './session.mjs'
import {collectFrameTimes} from './frame-times.mjs'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,realpathSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {basename,dirname,join,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'

export const DEFAULT_VIEWS='at1180raincockpit at335 at520nightrain at520rainphoto at850 at1207cockpitnightrain at1345nightrain at1466 at1466dusk thiersnightrain cinema mairie motte mottewalk'.split(' ')

const IMAGE_PATH_RE=/(?:[/\\]|\.(?:webp|png|jpe?g)$)/i

function parsePositiveInt(raw,flag){
  assert.match(String(raw),/^\d+$/,`Invalid ${flag}: ${raw}`)
  const n=Number(raw)
  assert.ok(Number.isSafeInteger(n)&&n>0,`Invalid ${flag}: ${raw}`)
  return n
}

function parseSize(raw){
  const m=/^(\d+)x(\d+)$/i.exec(String(raw))
  assert.ok(m,`Invalid --size (expected WxH, e.g. 1280x720): ${raw}`)
  const width=Number(m[1]),height=Number(m[2])
  assert.ok(width>0&&height>0,`Invalid --size: ${raw}`)
  return {width,height}
}

export function parseReferenceArgs(argv,env=process.env){
  if(argv[0]==='--diff'){
    const [,before,after]=argv
    assert.ok(before&&after,'Usage: node qa/reference-views.mjs --diff <before> <after>')
    return {mode:'diff',before,after}
  }
  const names=[]
  let frameStates=null
  let withFrames=false
  const extra={}
  const envFrames=(env.QA_WITH_FRAMES||'').trim()
  if(envFrames&&envFrames!=='0'){
    withFrames=true
    if(envFrames!=='1')frameStates=envFrames.split(',').map(s=>s.trim()).filter(Boolean)
  }
  const takeValue=(i,flag)=>{
    const val=argv[i+1]
    assert.ok(val!==undefined&&val!==''&&!val.startsWith('-'),`Missing value for ${flag}`)
    return val
  }
  for(let i=0;i<argv.length;i++){
    const arg=argv[i]
    if(arg==='--frames'){
      withFrames=true
    }else if(arg.startsWith('--frames=')){
      withFrames=true
      frameStates=arg.slice('--frames='.length).split(',').map(s=>s.trim()).filter(Boolean)
    }else if(arg==='--dist'){
      extra.dist=takeValue(i,'--dist');i++
    }else if(arg.startsWith('--dist=')){
      extra.dist=arg.slice('--dist='.length)
      assert.ok(extra.dist,'Missing value for --dist')
    }else if(arg==='--out'){
      extra.out=takeValue(i,'--out');i++
    }else if(arg.startsWith('--out=')){
      extra.out=arg.slice('--out='.length)
      assert.ok(extra.out,'Missing value for --out')
    }else if(arg==='--size'){
      Object.assign(extra,parseSize(takeValue(i,'--size')));i++
    }else if(arg.startsWith('--size=')){
      Object.assign(extra,parseSize(arg.slice('--size='.length)))
    }else if(arg==='--param'){
      extra.params=takeValue(i,'--param');i++
    }else if(arg.startsWith('--param=')){
      extra.params=arg.slice('--param='.length)
    }else if(arg==='--baseline'){
      extra.baseline=takeValue(i,'--baseline');i++
    }else if(arg.startsWith('--baseline=')){
      extra.baseline=arg.slice('--baseline='.length)
      assert.ok(extra.baseline,'Missing value for --baseline')
    }else if(arg==='--sheet'){
      const next=argv[i+1]
      if(next&&!next.startsWith('-')&&IMAGE_PATH_RE.test(next)){
        extra.sheet=next;i++
      }else{
        extra.sheet=true
      }
    }else if(arg.startsWith('--sheet=')){
      extra.sheet=arg.slice('--sheet='.length)
      assert.ok(extra.sheet,'Missing value for --sheet')
    }else if(arg==='--cols'){
      extra.sheetCols=parsePositiveInt(takeValue(i,'--cols'),'--cols');i++
    }else if(arg.startsWith('--cols=')){
      extra.sheetCols=parsePositiveInt(arg.slice('--cols='.length),'--cols')
    }else if(arg==='--sheet-width'){
      extra.sheetWidth=parsePositiveInt(takeValue(i,'--sheet-width'),'--sheet-width');i++
    }else if(arg.startsWith('--sheet-width=')){
      extra.sheetWidth=parsePositiveInt(arg.slice('--sheet-width='.length),'--sheet-width')
    }else if(arg==='--max-kb'){
      extra.sheetMaxKb=parsePositiveInt(takeValue(i,'--max-kb'),'--max-kb');i++
    }else if(arg.startsWith('--max-kb=')){
      extra.sheetMaxKb=parsePositiveInt(arg.slice('--max-kb='.length),'--max-kb')
    }else if(arg==='--stats'){
      extra.stats=true
    }else if(arg.startsWith('-')){
      assert.fail('Unknown option: '+arg)
    }else{
      names.push(arg)
    }
  }
  const resolvedViews=names.length?names:DEFAULT_VIEWS
  for(const name of resolvedViews)assert.match(name,/^[a-zA-Z0-9_-]+$/)
  const resolvedFrames=withFrames?(frameStates&&frameStates.length?frameStates:resolvedViews):null
  if(resolvedFrames){
    for(const state of resolvedFrames)assert.match(state,/^[a-zA-Z0-9_-]+$/)
  }
  return {mode:'capture',names:resolvedViews,frameStates:resolvedFrames,...extra}
}

export function computePhotometry(png,baselinePng=null){
  const pixels=png.width*png.height
  assert.ok(pixels>0,'Expected non-empty PNG')
  const bins=new Uint32Array(2560)
  const data=png.data
  let sumY=0,maxY=0,w245=0,w250=0,maxCh250=0,b8=0
  for(let i=0;i<pixels*4;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2]
    const y=0.2126*r+0.7152*g+0.0722*b
    sumY+=y
    if(y>maxY)maxY=y
    if(y>=245)w245++
    if(y>=250)w250++
    if(r>=250||g>=250||b>=250)maxCh250++
    if(y<=8)b8++
    const bin=Math.min(2559,Math.round(y*10))
    bins[bin]++
  }
  const pct=p=>{
    const target=Math.floor((pixels-1)*p)
    let acc=0
    for(let b=0;b<bins.length;b++){
      acc+=bins[b]
      if(acc>target)return +(b/10).toFixed(1)
    }
    return 255
  }
  const round2=x=>+x.toFixed(2)
  const result={
    mean:round2(sumY/pixels),
    p1:pct(0.01),p5:pct(0.05),p25:pct(0.25),p50:pct(0.5),
    p75:pct(0.75),p95:pct(0.95),p99:pct(0.99),p999:pct(0.999),
    max:round2(maxY),
    white245Pct:round2(w245*100/pixels),
    white250Pct:round2(w250*100/pixels),
    maxCh250Pct:round2(maxCh250*100/pixels),
    black8Pct:round2(b8*100/pixels),
  }
  if(baselinePng){
    assert.deepEqual([png.width,png.height],[baselinePng.width,baselinePng.height],
      `Baseline dimensions ${baselinePng.width}x${baselinePng.height} do not match capture ${png.width}x${png.height}`)
    const base=baselinePng.data
    let changed=0,over3=0,sumDiff=0,peak=0
    for(let i=0;i<pixels*4;i+=4){
      const d=Math.max(
        Math.abs(data[i]-base[i]),
        Math.abs(data[i+1]-base[i+1]),
        Math.abs(data[i+2]-base[i+2]),
      )
      if(d>0)changed++
      if(d>3)over3++
      sumDiff+=d
      if(d>peak)peak=d
    }
    result.diff={
      changedPct:round2(changed*100/pixels),
      over3Pct:round2(over3*100/pixels),
      meanPeakDiff:round2(sumDiff/pixels),
      peak,
    }
  }
  return result
}

export function formatPhotometryLine(name,s){
  const base=`${name}: mean=${s.mean} p50=${Math.round(s.p50)} p95=${Math.round(s.p95)} p99=${Math.round(s.p99)} p99.9=${Math.round(s.p999)} max=${Math.round(s.max)} w>=250=${s.white250Pct}% w>=245=${s.white245Pct}% maxch>=250=${s.maxCh250Pct}% b<=8=${s.black8Pct}%`
  if(!s.diff)return base
  return `${base} [diff: chg=${s.diff.changedPct}% >3=${s.diff.over3Pct}% mean=${s.diff.meanPeakDiff} peak=${s.diff.peak}]`
}

const SHEET_PY=`
import io, json, math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps

out_path, cols_s, tile_w_s, max_kb_s, tiles_json = sys.argv[1:6]
cols = int(cols_s)
tile_w = int(tile_w_s)
max_kb = int(max_kb_s)
tiles = json.loads(tiles_json)
if not tiles:
    raise SystemExit("contact_sheet: no input images")

cols = max(1, min(cols, len(tiles)))
rows = math.ceil(len(tiles) / cols)
pad, header_h = 8, 24

loaded = []
max_h = 0
for item in tiles:
    p = item["path"]
    label = item["label"]
    im = ImageOps.exif_transpose(Image.open(p)).convert("RGB")
    th = max(1, round(im.height * (tile_w / im.width)))
    im = im.resize((tile_w, th), Image.Resampling.LANCZOS)
    max_h = max(max_h, th)
    loaded.append((label, im))

cell_w = tile_w
cell_h = header_h + max_h
canvas = Image.new("RGB", (pad + cols * (cell_w + pad), pad + rows * (cell_h + pad)), (20, 22, 26))
draw = ImageDraw.Draw(canvas)
font = ImageFont.load_default()
for idx, (label, im) in enumerate(loaded):
    r, c = divmod(idx, cols)
    x = pad + c * (cell_w + pad)
    y = pad + r * (cell_h + pad)
    draw.rectangle([x, y, x + cell_w, y + header_h], fill=(38, 42, 50))
    draw.text((x + 6, y + 6), f"[{idx + 1}] {label}"[:72], fill=(235, 240, 248), font=font)
    canvas.paste(im, (x, y + header_h))

ext = os.path.splitext(out_path)[1].lower()
fmt = "JPEG" if ext in (".jpg", ".jpeg") else ("PNG" if ext == ".png" else "WEBP")
max_bytes = max_kb * 1024 if max_kb > 0 else 0
qualities = [84, 74, 64, 54, 44, 34, 24] if fmt in ("WEBP", "JPEG") else [None]
cur = canvas
data, final_size, final_q = b"", cur.size, qualities[-1]
for _ in range(8):
    hit = False
    for q in qualities:
        buf = io.BytesIO()
        kw = {"format": fmt}
        if fmt == "WEBP":
            kw.update({"quality": q, "method": 6})
        elif fmt == "JPEG":
            kw.update({"quality": q, "optimize": True})
        else:
            kw.update({"optimize": True})
        cur.save(buf, **kw)
        data = buf.getvalue()
        final_size, final_q = cur.size, q
        if max_bytes <= 0 or len(data) <= max_bytes:
            hit = True
            break
    if hit:
        break
    nw, nh = max(160, round(cur.width * 0.85)), max(120, round(cur.height * 0.85))
    if (nw, nh) == cur.size:
        break
    cur = cur.resize((nw, nh), Image.Resampling.LANCZOS)

if max_bytes > 0 and len(data) > max_bytes:
    raise SystemExit(f"contact_sheet: could not fit within {max_kb} KB (got {len(data)/1024:.1f} KB)")

abs_out = os.path.abspath(out_path)
os.makedirs(os.path.dirname(abs_out), exist_ok=True)
tmp = f"{abs_out}.{os.getpid()}.tmp"
try:
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, abs_out)
except Exception:
    try:
        os.unlink(tmp)
    except OSError:
        pass
    raise

q_str = f"q={final_q}" if final_q is not None else "lossless"
print(f"Wrote {out_path} ({final_size[0]}x{final_size[1]}, {len(loaded)} tiles, {cols}x{rows}, {len(data)/1024:.1f} KB, {fmt} {q_str})")
`

export function normalizeComparePath(p,platform=process.platform){
  const abs=resolve(p)
  const parts=[]
  let cur=abs
  while(!existsSync(cur)){
    const parent=dirname(cur)
    if(parent===cur)break
    parts.unshift(basename(cur))
    cur=parent
  }
  const base=existsSync(cur)?realpathSync(cur):cur
  const full=parts.length?join(base,...parts):base
  return platform==='win32'?full.toLowerCase():full
}

function isSameOrInside(candidate,dir){
  if(candidate===dir)return true
  const prefix=dir.endsWith(sep)?dir:dir+sep
  return candidate.startsWith(prefix)
}

function linkNormalizedPath(targetPath,platform){
  const absTarget=resolve(targetPath)
  const parentNorm=normalizeComparePath(dirname(absTarget),platform)
  const leaf=platform==='win32'?basename(absTarget).toLowerCase():basename(absTarget)
  return join(parentNorm,leaf)
}

export function validateCapturePaths({names,out,baseline=null,sheet=null,framesOut=null,platform=process.platform}){
  assert.ok(typeof out==='string'&&out.trim(),'Expected a non-empty output directory path')
  const outDir=resolve(out)
  const framesDir=framesOut?resolve(framesOut):null
  const sheetPath=sheet?(sheet===true?join(outDir,'sheet.webp'):resolve(sheet)):null
  const baselineDir=baseline?resolve(baseline):null

  const outNorm=normalizeComparePath(outDir,platform)
  const framesDirNorm=framesDir?normalizeComparePath(framesDir,platform):null

  if(sheetPath){
    const sheetNorm=normalizeComparePath(sheetPath,platform)
    const sheetLinkNorm=linkNormalizedPath(sheetPath,platform)
    assert.ok(
      sheetNorm!==outNorm&&sheetLinkNorm!==outNorm,
      `Contact sheet path (${sheetPath}) cannot be the output directory (${outDir})`
    )
    if(framesDirNorm){
      assert.ok(
        sheetNorm!==framesDirNorm&&sheetLinkNorm!==framesDirNorm,
        `Contact sheet path (${sheetPath}) cannot be the frame timing directory (${framesDir})`
      )
    }
    if(existsSync(sheetPath)&&statSync(sheetPath).isDirectory()){
      assert.fail(`Contact sheet path (${sheetPath}) cannot be an existing directory`)
    }
  }

  const outputTargets=[
    ...names.map(name=>({path:join(outDir,name+'.png'),label:`Output capture ${name}.png`})),
    {path:join(outDir,'report.json'),label:'Report path'},
  ]
  if(framesDir)outputTargets.push({path:join(framesDir,'frames.json'),label:'Frame timing report path'})
  if(sheetPath)outputTargets.push({path:sheetPath,label:'Contact sheet path'})

  const seenDestinations=new Map()
  for(const target of outputTargets){
    const keys=new Set([
      normalizeComparePath(target.path,platform),
      linkNormalizedPath(target.path,platform),
    ])
    for(const key of keys){
      const prev=seenDestinations.get(key)
      assert.ok(!prev,`${target.label} (${target.path}) collides with ${prev?.label} (${prev?.path}); pass distinct output paths`)
    }
    for(const key of keys)seenDestinations.set(key,target)
  }

  if(!baselineDir)return {outDir,baselineDir:null,sheetPath}

  const baseNorm=normalizeComparePath(baselineDir,platform)
  assert.ok(!isSameOrInside(outNorm,baseNorm),
    `Output directory (${outDir}) overlaps baseline directory (${baselineDir}); pass a separate --out directory`)

  const checkNotInBaseline=(targetPath,label)=>{
    const norm=normalizeComparePath(targetPath,platform)
    assert.ok(!isSameOrInside(norm,baseNorm),
      `${label} (${targetPath}) overlaps baseline directory (${baselineDir}); pass a separate path`)
    const linkNorm=linkNormalizedPath(targetPath,platform)
    assert.ok(!isSameOrInside(linkNorm,baseNorm),
      `${label} (${targetPath}) overlaps baseline directory (${baselineDir}); pass a separate path`)
  }

  for(const target of outputTargets){
    checkNotInBaseline(target.path,target.label)
  }

  assert.ok(existsSync(baselineDir)&&statSync(baselineDir).isDirectory(),`Baseline directory not found: ${baselineDir}`)
  for(const name of names){
    const basePng=join(baselineDir,name+'.png')
    assert.ok(existsSync(basePng)&&statSync(basePng).isFile(),`Baseline capture missing: ${basePng}`)
  }
  return {outDir,baselineDir,sheetPath}
}

export function prepareCaptureOutput(opts){
  const paths=validateCapturePaths(opts)
  if(paths.sheetPath&&existsSync(paths.sheetPath)){
    unlinkSync(paths.sheetPath)
  }
  return paths
}

export function buildContactSheet(tiles,outPath,{
  cols=2,tileWidth=640,maxKb=390,pythonBin=process.env.QA_PYTHON||'python',runner=execFileSync
}={}){
  assert.ok(Array.isArray(tiles)&&tiles.length>0,'Expected at least one tile for contact sheet')
  for(const t of tiles){
    assert.ok(existsSync(t.path)&&statSync(t.path).isFile(),`Contact sheet input missing: ${t.path}`)
  }
  const args=['-c',SHEET_PY,outPath,String(cols),String(tileWidth),String(maxKb),JSON.stringify(tiles)]
  const summary=String(runner(pythonBin,args,{
    encoding:'utf8',
    stdio:['ignore','pipe','pipe'],
  })).trim()
  assert.ok(existsSync(outPath)&&statSync(outPath).isFile(),`Contact sheet output missing: ${outPath}`)
  const bytes=statSync(outPath).size
  assert.ok(maxKb<=0||bytes<=maxKb*1024,`Contact sheet exceeded ${maxKb} KB (${bytes} bytes)`)
  return {path:outPath,bytes,tiles:tiles.length,summary}
}

export async function collectCombinedFrames(page,frameStates,{
  savedWind,width,height,out,browserVersion='',env=process.env,log
}){
  const fx=await page.evaluate(()=>window.langeais.stage.optics.fx)
  assert.ok(fx,'Post-processing fell back to the basic renderer')
  await page.evaluate(windSpeed=>{
    const g=window.langeais,{stage}=g
    stage.wind.speed.value=windSpeed
  },savedWind)
  const evidence=await collectFrameTimes(page,frameStates,{
    width,height,params:env.QA_PARAM||'',out:env.QA_FRAMES_OUT||out,
    browserVersion,
    isolate:env.QA_ISOLATE||'',count:+(env.QA_FRAMES||96),warm:+(env.QA_WARM||32),
    shots:!!env.QA_SHOTS,strict:env.QA_STRICT==='1',
    errors:log.errors,warnings:log.warnings
  })
  log.frames=evidence.states.map(({state,avgFps,medianMs,p95Ms,worstMs,overBudget,count})=>({
    state,avgFps,medianMs,p95Ms,worstMs,overBudget,count
  }))
  return evidence
}

async function main(){
  const parsed=parseReferenceArgs(process.argv.slice(2),process.env)
  if(parsed.mode==='diff'){
    const {before,after}=parsed
    const report=key=>JSON.parse(readFileSync(join(key,'report.json'),'utf8'))
    const a=report(before),b=report(after)
    assert.equal(a.backend,b.backend)
    assert.ok(a.names.length)
    assert.deepEqual(a.names,b.names)
    const shots=[]
    for(const name of a.names){
      const read=dir=>PNG.sync.read(readFileSync(join(dir,name+'.png')))
      const s=read(before),t=read(after),pixels=s.width*s.height
      assert.deepEqual([s.width,s.height],[t.width,t.height])
      let peak=0,overThreeLevels=0,overOneLevel=0,sum=0,changed=0
      for(let i=0;i<4*pixels;i+=4){
        const diff=Math.max(Math.abs(s.data[i]-t.data[i]),
          Math.abs(s.data[i+1]-t.data[i+1]),Math.abs(s.data[i+2]-t.data[i+2]))
        if(diff)changed++
        sum+=diff
        if(diff>1)overOneLevel++
        if(diff>3)overThreeLevels++
        peak=Math.max(peak,diff)
      }
      shots.push({name,pixels,changed,overOneLevel,overThreeLevels,peak,sum})
    }
    const total=k=>shots.reduce((n,r)=>n+r[k],0)
    const data={renderer:a.backend,views:shots.length,pixels:total('pixels'),changed:total('changed'),
      pixelsOverOneLevel:total('overOneLevel'),pixelsOverThreeLevels:total('overThreeLevels'),
      meanPeakChannelDifference:total('sum')/total('pixels'),peak:Math.max(...shots.map(s=>s.peak))}
    console.log(data)
    writeFileSync(join(after,'differences.json'),JSON.stringify({...data,shots},null,2)+'\n')
    if(process.env.QA_MAX_DELTA)assert.ok(data.peak<=Number(process.env.QA_MAX_DELTA))
  }else{
    const {names,frameStates,dist,out:optOut,width:optW,height:optH,params:optParams,baseline,sheet,sheetCols,sheetWidth,sheetMaxKb,stats}=parsed
    // Validate dist and baseline/output paths up front so missing or overlapping paths fail in milliseconds before any unlink or GPU boot.
    if(dist)validateDistDir(dist)
    const targetOut=optOut||process.env.QA_OUT||'qa/tmp/compare'
    const framesOut=frameStates?(process.env.QA_FRAMES_OUT||targetOut):null
    const {outDir,baselineDir,sheetPath}=prepareCaptureOutput({
      names,out:targetOut,baseline,sheet,framesOut
    })
    const inspectOptions={out:outDir}
    if(dist)inspectOptions.dist=dist
    if(optW)inspectOptions.width=optW
    if(optH)inspectOptions.height=optH
    if(optParams!==undefined)inspectOptions.params=optParams
    const runEnv=optParams!==undefined?{...process.env,QA_PARAM:optParams}:process.env
    const wantStats=Boolean(stats||baselineDir)
    let resolvedOut=outDir
    await inspect('compare',async({shot,page,log,out,width,height,browser})=>{
      resolvedOut=out
      log.names=names
      if(baselineDir)log.baseline=baselineDir
      const savedWind=await page.evaluate(()=>{
        const g=window.langeais,{stage}=g
        const windSpeed=stage.wind.speed.value
        g.hold=true;stage.time=0;stage.wind.speed.value=0
        stage.optics.atmosphere.progress=-1
        stage.coach.last=-Infinity
        return windSpeed
      })
      if(wantStats)log.photometry={}
      for(const name of names){
        await shot(name)
        const result=await page.evaluate(async name=>{
          const g=window.langeais,{stage}=g,{canvas}=stage
          const fb=document.createElement('canvas')
          fb.width=canvas.width;fb.height=canvas.height
          const ctx=fb.getContext('2d')
          for(let j=0;j<3;j++){
            await new Promise(resolve=>requestAnimationFrame(resolve))
            stage.draw()
          }
          ctx.drawImage(canvas,0,0)
          return fb.toDataURL('image/png').split(',')[1]
        },name)
        const buf=Buffer.from(result,'base64')
        writeFileSync(join(out,name+'.png'),buf)
        if(wantStats){
          const curPng=PNG.sync.read(buf)
          const basePng=baselineDir?PNG.sync.read(readFileSync(join(baselineDir,name+'.png'))):null
          const metrics=computePhotometry(curPng,basePng)
          log.photometry[name]=metrics
          console.log(formatPhotometryLine(name,metrics))
        }
      }
      console.log('Recorded',names.length)
      if(frameStates){
        await collectCombinedFrames(page,frameStates,{
          savedWind,width,height,out,browserVersion:browser.version(),env:runEnv,log
        })
      }
    },inspectOptions)
    if(sheetPath){
      const tiles=[]
      if(baselineDir){
        for(const name of names){
          tiles.push({path:join(baselineDir,name+'.png'),label:`BASE ${name}`})
          tiles.push({path:join(resolvedOut,name+'.png'),label:`NEW ${name}`})
        }
      }else{
        for(const name of names){
          tiles.push({path:join(resolvedOut,name+'.png'),label:name})
        }
      }
      const cols=sheetCols??(baselineDir?2:(tiles.length<=4?2:3))
      const tileWidth=sheetWidth??(baselineDir?760:640)
      const maxKb=sheetMaxKb??390
      const info=buildContactSheet(tiles,sheetPath,{cols,tileWidth,maxKb})
      console.log(info.summary)
      const reportPath=join(resolvedOut,'report.json')
      if(existsSync(reportPath)){
        const report=JSON.parse(readFileSync(reportPath,'utf8'))
        report.sheet={path:resolve(sheetPath),bytes:info.bytes,tiles:info.tiles}
        writeFileSync(reportPath,JSON.stringify(report,null,2))
      }
    }
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await main()
}
