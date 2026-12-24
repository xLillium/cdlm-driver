import {inspect,validateDistDir,attachPageMonitors,buildQaUrl} from './session.mjs'
import {collectFrameTimes} from './frame-times.mjs'
import {execFileSync} from 'node:child_process'
import {existsSync,lstatSync,readFileSync,readlinkSync,realpathSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {basename,dirname,join,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'

export const DEFAULT_VIEWS='at1180raincockpit at335 at520nightrain at520rainphoto at850 at1207cockpitnightrain at1345nightrain at1466 at1466dusk thiersnightrain cinema mairie motte mottewalk'.split(' ')

const VIEW_NAME_RE=/^[a-zA-Z0-9_-]+$/
const IMAGE_PATH_RE=/(?:[/\\]|\.(?:webp|png|jpe?g)$)/i
const DIR_PATH_RE=/[/\\]/
const DEFAULT_CAMERA_SHOT='at1466'
const DEFAULT_CAMERA_FRAMES=14
const DEFAULT_CROP_SIZE=512
const DEFAULT_MAX_SAMPLED_TEXTURES=16
const DEFAULT_WEBGL_WIDTH=960
const DEFAULT_WEBGL_HEIGHT=540
const MIN_NATIVE_HERO_WIDTH=1920
const MIN_NATIVE_HERO_HEIGHT=1080
const WGSL_INT_LIT='(?:0[xX][0-9a-fA-F]+|\\d+)[iu]?'
export const WGSL_SAMPLED_TEX_RE=new RegExp(
  `(?:@binding\\s*\\(\\s*${WGSL_INT_LIT}\\s*,?\\s*\\)\\s*@group\\s*\\(\\s*${WGSL_INT_LIT}\\s*,?\\s*\\)|@group\\s*\\(\\s*${WGSL_INT_LIT}\\s*,?\\s*\\)\\s*@binding\\s*\\(\\s*${WGSL_INT_LIT}\\s*,?\\s*\\))\\s*var\\s+([A-Za-z_]\\w*)\\s*:\\s*(texture_(?!storage_)[A-Za-z0-9_]+)`,
  'g'
)
const AUDIT_FLAGS=['--check-bindings','--max-bindings','--check-webgl']
const isAuditFlag=arg=>AUDIT_FLAGS.some(f=>arg===f||arg.startsWith(f+'='))

function parseCommaList(raw,flag){
  const str=String(raw??'')
  assert.ok(str.trim()!=='',`Missing value for ${flag}`)
  const items=[]
  const seen=new Set()
  for(const part of str.split(',')){
    const name=part.trim()
    assert.ok(name!=='',`Empty entry in ${flag}: ${raw}`)
    assert.match(name,VIEW_NAME_RE,`Invalid name "${name}" in ${flag}`)
    if(!seen.has(name)){
      seen.add(name)
      items.push(name)
    }
  }
  assert.ok(items.length>0,`Missing value for ${flag}`)
  return items
}

export function hasWebglParam(params='',rawUrl=''){
  const clean=String(params||'').replace(/^[?&]+/,'').replace(/&+$/,'')
  if(clean&&new URLSearchParams(clean).has('webgl'))return true
  if(rawUrl){
    try{
      if(new URL(rawUrl).searchParams.has('webgl'))return true
    }catch{}
  }
  return false
}

export function buildWebglCheckUrl(baseUrl,params=''){
  const clean=String(params||'').replace(/^[?&]+/,'').replace(/&+$/,'')
  return buildQaUrl(baseUrl,clean?`${clean}&webgl`:'webgl')
}

export function stripWgslComments(source){
  if(typeof source!=='string'||!source)return ''
  let out='',depth=0,inLine=false
  for(let i=0;i<source.length;i++){
    const c=source[i],next=source[i+1]
    if(inLine){
      if(c==='\n'||c==='\r'||c==='\u000b'||c==='\u000c'||c==='\u0085'||c==='\u2028'||c==='\u2029'){
        inLine=false
        out+=c
      }
      continue
    }
    if(depth>0){
      if(c==='/'&&next==='*'){depth++;i++}
      else if(c==='*'&&next==='/'){depth--;i++;if(depth===0)out+=' '}
      continue
    }
    if(c==='/'&&next==='/'){inLine=true;i++;out+=' '}
    else if(c==='/'&&next==='*'){depth=1;i++}
    else out+=c
  }
  return out
}

export function extractWgslSampledTextures(fragmentShader){
  if(typeof fragmentShader!=='string'||!fragmentShader)return []
  const stripped=stripWgslComments(fragmentShader)
  const found=[]
  WGSL_SAMPLED_TEX_RE.lastIndex=0
  let match
  while((match=WGSL_SAMPLED_TEX_RE.exec(stripped))!==null){
    found.push({name:match[1],type:match[2]})
  }
  return found
}

export function countWgslSampledTextures(fragmentShader){
  let total=0
  for(const {type} of extractWgslSampledTextures(fragmentShader)){
    total+=type==='texture_external'?4:1
  }
  return total
}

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

function parseVec3(raw,label){
  const parts=Array.isArray(raw)?raw:String(raw).split(',')
  assert.equal(parts.length,3,`Invalid ${label} (expected x,y,z): ${raw}`)
  const nums=parts.map(v=>{
    const s=typeof v==='number'?v:String(v).trim()
    assert.ok(s!=='',`Invalid ${label}: empty component`)
    const n=Number(s)
    assert.ok(Number.isFinite(n),`Invalid ${label}: non-finite number ${v}`)
    return n
  })
  return nums
}

function normalizeCropSpecs(rawCrops,cameraName){
  if(rawCrops===undefined||rawCrops===null)return null
  assert.ok(Array.isArray(rawCrops)&&rawCrops.length>0,`Camera ${cameraName}: crops must be a non-empty array`)
  const seenLabels=new Set()
  return rawCrops.map((entry,idx)=>{
    let label=`box${idx+1}`
    let box=entry
    if(entry&&!Array.isArray(entry)&&typeof entry==='object'){
      if(entry.label!==undefined){
        assert.ok(typeof entry.label==='string'&&VIEW_NAME_RE.test(entry.label),
          `Camera ${cameraName}: invalid crop label "${entry.label}"`)
        label=entry.label
      }
      box=entry.box
    }
    assert.ok(Array.isArray(box)&&box.length===4,`Camera ${cameraName}: crop ${label} must be [x,y,w,h]`)
    const [x,y,w,h]=box.map(n=>Number(n))
    assert.ok(
      Number.isInteger(x)&&Number.isInteger(y)&&Number.isInteger(w)&&Number.isInteger(h)&&x>=0&&y>=0&&w>0&&h>0,
      `Camera ${cameraName}: crop ${label} must have non-negative integer x,y and positive integer w,h (got ${JSON.stringify(box)})`
    )
    assert.ok(!seenLabels.has(label),`Camera ${cameraName}: duplicate crop label "${label}"`)
    seenLabels.add(label)
    return {label,box:[x,y,w,h]}
  })
}

export function normalizeCameraSpec(raw){
  assert.ok(raw&&typeof raw==='object'&&!Array.isArray(raw),'Camera spec must be an object')
  assert.ok(typeof raw.name==='string'&&VIEW_NAME_RE.test(raw.name),`Invalid camera name: ${raw.name}`)
  const shot=raw.shot===undefined||raw.shot===''?DEFAULT_CAMERA_SHOT:String(raw.shot)
  assert.match(shot,VIEW_NAME_RE,`Invalid camera base shot for ${raw.name}: ${shot}`)
  const eye=parseVec3(raw.eye,`camera ${raw.name} eye`)
  const target=parseVec3(raw.target,`camera ${raw.name} target`)
  const range=Math.hypot(eye[0]-target[0],eye[1]-target[1],eye[2]-target[2])
  assert.ok(range>1e-4,`Camera ${raw.name}: eye and target must be distinct`)
  let fov=null
  if(raw.fov!==undefined&&raw.fov!==null&&raw.fov!==''){
    const n=Number(raw.fov)
    assert.ok(Number.isFinite(n)&&n>5&&n<150,`Camera ${raw.name}: invalid fov ${raw.fov} (expected 5 < fov < 150)`)
    fov=n
  }
  let frames=DEFAULT_CAMERA_FRAMES
  if(raw.frames!==undefined&&raw.frames!==null&&raw.frames!==''){
    const n=Number(raw.frames)
    assert.ok(Number.isInteger(n)&&n>=1&&n<=120,`Camera ${raw.name}: invalid frames ${raw.frames} (expected integer 1..120)`)
    frames=n
  }
  const crops=normalizeCropSpecs(raw.crops,raw.name)
  const spec={name:raw.name,shot,eye,target,frames,range:+range.toFixed(3)}
  if(fov!==null)spec.fov=fov
  if(crops)spec.crops=crops
  return spec
}

export function parseCameraFlag(raw){
  const s=String(raw||'')
  const eq=s.indexOf('=')
  assert.ok(eq>0,`Invalid --camera spec (expected name=shot:ex,ey,ez:tx,ty,tz[:fov[:frames]]): ${raw}`)
  const name=s.slice(0,eq)
  const rest=s.slice(eq+1).split(':')
  assert.ok(rest.length>=3&&rest.length<=5,
    `Invalid --camera spec for ${name} (expected name=shot:ex,ey,ez:tx,ty,tz[:fov[:frames]]): ${raw}`)
  const [shot,eyeRaw,targetRaw,fovRaw,framesRaw]=rest
  assert.ok(shot,`Missing base shot in --camera spec for ${name}: ${raw}`)
  return normalizeCameraSpec({
    name,
    shot,
    eye:eyeRaw,
    target:targetRaw,
    fov:fovRaw!==undefined&&fovRaw!==''?fovRaw:undefined,
    frames:framesRaw!==undefined&&framesRaw!==''?framesRaw:undefined,
  })
}

export function loadCamerasFile(filePath){
  const abs=resolve(filePath)
  assert.ok(existsSync(abs)&&statSync(abs).isFile(),`Cameras JSON file not found: ${abs}`)
  let parsed
  try{
    parsed=JSON.parse(readFileSync(abs,'utf8'))
  }catch(err){
    assert.fail(`Invalid JSON in cameras file ${abs}: ${err.message}`)
  }
  if(Array.isArray(parsed)){
    assert.ok(parsed.length>0,`Cameras JSON file is empty: ${abs}`)
    return parsed.map(entry=>normalizeCameraSpec(entry))
  }
  assert.ok(parsed&&typeof parsed==='object',`Cameras JSON file must contain an array or object map: ${abs}`)
  const entries=Object.entries(parsed)
  assert.ok(entries.length>0,`Cameras JSON file is empty: ${abs}`)
  return entries.map(([name,cfg])=>{
    if(Array.isArray(cfg)&&cfg.length===2){
      return normalizeCameraSpec({name,eye:cfg[0],target:cfg[1]})
    }
    assert.ok(cfg&&typeof cfg==='object'&&!Array.isArray(cfg),`Invalid camera entry "${name}" in ${abs}`)
    return normalizeCameraSpec({...cfg,name:cfg.name??name})
  })
}

export function resolveCropBoxes(width,height,{cropSize=DEFAULT_CROP_SIZE,isCustomCamera=false,customCrops=null}={}){
  if(customCrops&&customCrops.length){
    return customCrops.map(({label,box})=>{
      const [x,y,w,h]=box
      assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height,
        `Crop box ${label} [${box.join(',')}] is out of bounds for ${width}x${height} capture`)
      return {label,box:[x,y,w,h]}
    })
  }
  const cw=Math.min(cropSize,width)
  const ch=Math.min(cropSize,height)
  if(isCustomCamera){
    return [{
      label:'center',
      box:[Math.max(0,Math.floor((width-cw)/2)),Math.max(0,Math.floor((height-ch)/2)),cw,ch]
    }]
  }
  const rawSpecs=[
    ['upper_left',[Math.floor(width*0.12),Math.floor(height*0.08),cw,ch]],
    ['center',[Math.max(0,Math.floor((width-cw)/2)),Math.max(0,Math.floor((height-ch)/2)),cw,ch]],
    ['lower_center',[Math.max(0,Math.floor((width-cw)/2)),Math.max(0,height-ch-Math.floor(height*0.04)),cw,ch]],
    ['mid_right',[Math.max(0,width-cw-Math.floor(width*0.08)),Math.max(0,Math.floor(height*0.28)),cw,ch]],
  ]
  return rawSpecs.map(([label,[x,y,rw,rh]])=>({
    label,
    box:[Math.max(0,Math.min(x,width-rw)),Math.max(0,Math.min(y,height-rh)),rw,rh]
  }))
}

export function parseReferenceArgs(argv,env=process.env){
  if(argv.includes('--diff')){
    const badAudit=argv.find(arg=>isAuditFlag(arg))
    assert.ok(!badAudit,`${badAudit?.split('=')[0]} cannot be combined with --diff`)
    assert.equal(argv[0],'--diff','Usage: node qa/reference-views.mjs --diff <before> <after>')
    const [,before,after,...rest]=argv
    assert.ok(before&&after&&!before.startsWith('-')&&!after.startsWith('-')&&rest.length===0,
      'Usage: node qa/reference-views.mjs --diff <before> <after>')
    return {mode:'diff',before,after}
  }
  const presetNames=[]
  const cameras=[]
  const cameraFiles=[]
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
    }else if(arg==='--camera'){
      cameras.push(parseCameraFlag(takeValue(i,'--camera')));i++
    }else if(arg.startsWith('--camera=')){
      cameras.push(parseCameraFlag(arg.slice('--camera='.length)))
    }else if(arg==='--cameras'){
      const file=takeValue(i,'--cameras');i++
      cameraFiles.push(resolve(file))
      cameras.push(...loadCamerasFile(file))
    }else if(arg.startsWith('--cameras=')){
      const file=arg.slice('--cameras='.length)
      assert.ok(file,'Missing value for --cameras')
      cameraFiles.push(resolve(file))
      cameras.push(...loadCamerasFile(file))
    }else if(arg==='--hero'){
      const next=argv[i+1]
      if(next&&!next.startsWith('-')&&DIR_PATH_RE.test(next)){
        extra.hero=next;i++
      }else{
        extra.hero=true
      }
    }else if(arg.startsWith('--hero=')){
      extra.hero=arg.slice('--hero='.length)
      assert.ok(extra.hero,'Missing value for --hero')
    }else if(arg==='--crops'){
      const next=argv[i+1]
      if(next&&!next.startsWith('-')&&DIR_PATH_RE.test(next)){
        extra.crops=next;i++
      }else{
        extra.crops=true
      }
    }else if(arg.startsWith('--crops=')){
      extra.crops=arg.slice('--crops='.length)
      assert.ok(extra.crops,'Missing value for --crops')
    }else if(arg==='--crop-size'){
      extra.cropSize=parsePositiveInt(takeValue(i,'--crop-size'),'--crop-size');i++
    }else if(arg.startsWith('--crop-size=')){
      extra.cropSize=parsePositiveInt(arg.slice('--crop-size='.length),'--crop-size')
    }else if(arg==='--crop-lossless'){
      extra.cropLossless=true
    }else if(arg==='--check-bindings'){
      extra.checkBindings=true
    }else if(arg.startsWith('--check-bindings=')){
      extra.checkBindings=parseCommaList(arg.slice('--check-bindings='.length),'--check-bindings')
    }else if(arg==='--max-bindings'){
      extra.maxBindings=parsePositiveInt(takeValue(i,'--max-bindings'),'--max-bindings');i++
    }else if(arg.startsWith('--max-bindings=')){
      extra.maxBindings=parsePositiveInt(arg.slice('--max-bindings='.length),'--max-bindings')
    }else if(arg==='--check-webgl'){
      extra.checkWebgl=true
    }else if(arg.startsWith('--check-webgl=')){
      extra.checkWebgl=parseCommaList(arg.slice('--check-webgl='.length),'--check-webgl')
    }else if(arg.startsWith('-')){
      assert.fail('Unknown option: '+arg)
    }else{
      presetNames.push(arg)
    }
  }
  const resolvedPresets=presetNames.length||cameras.length?presetNames:DEFAULT_VIEWS
  for(const name of resolvedPresets)assert.match(name,VIEW_NAME_RE)
  const seenNames=new Set()
  const resolvedViews=[...resolvedPresets,...cameras.map(c=>c.name)]
  for(const name of resolvedViews){
    assert.ok(!seenNames.has(name),`Duplicate view name "${name}"; pass distinct view/camera names`)
    seenNames.add(name)
  }
  if(extra.maxBindings!==undefined){
    assert.ok(extra.checkBindings,'--max-bindings requires --check-bindings')
  }
  const effParams=extra.params!==undefined?extra.params:(env.QA_PARAM||'')
  const effUrl=!extra.dist?(env.QA_URL||''):''
  if(extra.checkBindings){
    assert.ok(!hasWebglParam(effParams,effUrl),
      '--check-bindings requires WebGPU (cannot combine with --param webgl or webgl QA_URL)')
    if(extra.maxBindings===undefined)extra.maxBindings=DEFAULT_MAX_SAMPLED_TEXTURES
  }
  if(extra.checkWebgl){
    assert.ok(!hasWebglParam(effParams,effUrl),
      '--check-webgl is redundant when --param or QA_URL already includes webgl')
    if(extra.checkWebgl===true){
      const defaultShots=resolvedPresets.length
        ?resolvedPresets.slice(0,2)
        :[...new Set(cameras.map(c=>c.shot))].slice(0,2)
      assert.ok(defaultShots.length>0,'--check-webgl requires at least one preset or camera base shot')
      extra.checkWebgl=defaultShots
    }
  }
  let resolvedFrames=null
  if(withFrames){
    resolvedFrames=frameStates&&frameStates.length?frameStates:resolvedPresets
    assert.ok(resolvedFrames.length>0,
      '--frames requires at least one preset shot name or explicit --frames=state1,state2')
    for(const state of resolvedFrames)assert.match(state,VIEW_NAME_RE)
    if(env.QA_SHOTS)extra.frameShots=true
  }
  if(cameras.length){
    extra.presetNames=resolvedPresets
    extra.cameras=cameras
  }
  if(cameraFiles.length){
    extra.cameraFiles=cameraFiles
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
from concurrent.futures import ThreadPoolExecutor
import io, json, math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps

out_path, cols_s, tile_w_s, max_kb_s = sys.argv[1:5]
cols = int(cols_s)
tile_w = int(tile_w_s)
max_kb = int(max_kb_s)
tiles = json.loads(sys.argv[5]) if len(sys.argv) > 5 else json.loads(sys.stdin.buffer.read().decode("utf-8"))
if not tiles:
    raise SystemExit("contact_sheet: no input images")

cols = max(1, min(cols, len(tiles)))
rows = math.ceil(len(tiles) / cols)
pad, header_h = 8, 24
workers = max(1, min(os.cpu_count() or 4, 8))

def load_tile(item):
    p = item["path"]
    label = item["label"]
    with Image.open(p) as raw:
        im = ImageOps.exif_transpose(raw).convert("RGB")
    th = max(1, round(im.height * (tile_w / im.width)))
    im = im.resize((tile_w, th), Image.Resampling.LANCZOS)
    return label, im

if len(tiles) > 1 and workers > 1:
    with ThreadPoolExecutor(max_workers=min(len(tiles), workers)) as ex:
        loaded = list(ex.map(load_tile, tiles))
else:
    loaded = [load_tile(item) for item in tiles]

max_h = max(im.height for _, im in loaded)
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

def encode_canvas(im_obj, q):
    buf = io.BytesIO()
    kw = {"format": fmt}
    if fmt == "WEBP":
        kw.update({"quality": q, "method": 6})
    elif fmt == "JPEG":
        kw.update({"quality": q, "optimize": True})
    else:
        kw.update({"optimize": True})
    im_obj.save(buf, **kw)
    return buf.getvalue()

cur = canvas
data, final_size, final_q = b"", cur.size, qualities[-1]
for _ in range(8):
    hit = False
    if max_bytes > 0 and len(qualities) > 1 and workers > 2:
        def encode_q(q):
            return q, encode_canvas(cur.copy(), q)
        with ThreadPoolExecutor(max_workers=min(len(qualities), workers)) as ex:
            encoded = list(ex.map(encode_q, qualities))
        for q, candidate in encoded:
            data, final_size, final_q = candidate, cur.size, q
            if len(candidate) <= max_bytes:
                hit = True
                break
    else:
        for q in qualities:
            data = encode_canvas(cur, q)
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

export function normalizeComparePath(p,platform=process.platform,depth=0){
  const abs=resolve(p)
  const parts=[]
  let cur=abs
  while(!existsSync(cur)){
    if(depth<40){
      try{
        const lst=lstatSync(cur)
        if(lst.isSymbolicLink()){
          const target=resolve(dirname(cur),readlinkSync(cur))
          const resolvedTarget=parts.length?join(target,...parts):target
          return normalizeComparePath(resolvedTarget,platform,depth+1)
        }
      }catch{}
    }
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

function pathKeys(targetPath,platform){
  return [...new Set([
    normalizeComparePath(targetPath,platform),
    linkNormalizedPath(targetPath,platform),
  ])]
}

function assertPathCanBeDirectory(dirPath,label){
  if(existsSync(dirPath)){
    assert.ok(statSync(dirPath).isDirectory(),`${label} (${dirPath}) must be a directory, not an existing file`)
    return
  }
  let cur=dirname(dirPath)
  while(true){
    if(existsSync(cur)){
      assert.ok(statSync(cur).isDirectory(),`${label} (${dirPath}) cannot be created under existing file (${cur})`)
      return
    }
    const parent=dirname(cur)
    if(parent===cur)return
    cur=parent
  }
}

function assertPathCanBeFile(filePath,label){
  if(existsSync(filePath)){
    assert.ok(!statSync(filePath).isDirectory(),`${label} (${filePath}) cannot be an existing directory`)
    return
  }
  let cur=dirname(filePath)
  while(true){
    if(existsSync(cur)){
      assert.ok(statSync(cur).isDirectory(),`${label} (${filePath}) cannot be created under existing file (${cur})`)
      return
    }
    const parent=dirname(cur)
    if(parent===cur)return
    cur=parent
  }
}

const EVIDENCE_PY=`
from concurrent.futures import ThreadPoolExecutor
import io, json, os, sys
from PIL import Image, ImageOps

def atomic_write(abs_out, data, job_idx):
    tmp = f"{abs_out}.{os.getpid()}.{job_idx}.tmp"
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

spec = json.loads(sys.argv[1]) if len(sys.argv) > 1 else json.loads(sys.stdin.buffer.read().decode("utf-8"))
min_w = int(spec.get("minWidth", 1920))
min_h = int(spec.get("minHeight", 1080))
quality = max(82, min(100, int(spec.get("quality", 90))))
lossless_crops = bool(spec.get("cropLossless", False))
webp_method = max(0, min(6, int(spec.get("method", 4))))
items = spec["items"]
workers = max(1, min(os.cpu_count() or 4, 8))

for item in items:
    src = item["path"]
    if not os.path.isfile(src):
        raise SystemExit(f"visual_evidence: input not found: {src}")

def load_item(item):
    with Image.open(item["path"]) as raw:
        return ImageOps.exif_transpose(raw).convert("RGB")

if len(items) > 1 and workers > 1:
    with ThreadPoolExecutor(max_workers=min(len(items), workers)) as ex:
        loaded_imgs = list(ex.map(load_item, items))
else:
    loaded_imgs = [load_item(item) for item in items]

jobs = []
parent_dirs = set()
seen_out = set()
for item, im in zip(items, loaded_imgs):
    w, h = im.size
    if (min_w and w < min_w) or (min_h and h < min_h):
        raise SystemExit(f"visual_evidence: refusing low-res source {w}x{h} (minimum {min_w}x{min_h})")
    crop_entries = []
    for crop in item.get("crops") or []:
        x, y, rw, rh = crop["box"]
        if x < 0 or y < 0 or rw <= 0 or rh <= 0 or x + rw > w or y + rh > h:
            raise SystemExit(f"visual_evidence: crop box {crop['box']} out of bounds for {w}x{h}")
        abs_crop = os.path.abspath(crop["path"])
        norm_crop = os.path.normcase(os.path.realpath(abs_crop))
        if norm_crop in seen_out:
            raise SystemExit(f"visual_evidence: duplicate output path: {abs_crop}")
        seen_out.add(norm_crop)
        crop_entries.append((crop, im.crop((x, y, x + rw, y + rh)), abs_crop, [x, y, rw, rh]))
    hero_path = item.get("heroPath")
    if hero_path:
        abs_hero = os.path.abspath(hero_path)
        norm_hero = os.path.normcase(os.path.realpath(abs_hero))
        if norm_hero in seen_out:
            raise SystemExit(f"visual_evidence: duplicate output path: {abs_hero}")
        seen_out.add(norm_hero)
        parent_dirs.add(os.path.dirname(abs_hero))
        jobs.append(("hero", len(jobs), im, abs_hero, {
            "name": item["name"],
            "path": abs_hero,
            "width": w,
            "height": h,
        }))
    for crop, cut, abs_crop, box in crop_entries:
        parent_dirs.add(os.path.dirname(abs_crop))
        jobs.append(("crop", len(jobs), cut, abs_crop, {
            "name": item["name"],
            "label": crop["label"],
            "path": abs_crop,
            "box": box,
        }))

for d in sorted(parent_dirs):
    os.makedirs(d, exist_ok=True)

def run_job(job):
    kind, job_idx, img, abs_out, meta = job
    buf = io.BytesIO()
    if kind == "hero":
        img.save(buf, format="WEBP", quality=quality, method=webp_method)
    elif lossless_crops:
        img.save(buf, format="WEBP", lossless=True, method=webp_method)
    else:
        img.save(buf, format="WEBP", quality=quality, method=webp_method)
    data = buf.getvalue()
    atomic_write(abs_out, data, job_idx)
    return kind, {**meta, "bytes": len(data)}

if len(jobs) > 1 and workers > 1:
    with ThreadPoolExecutor(max_workers=min(len(jobs), workers)) as ex:
        results = list(ex.map(run_job, jobs))
else:
    results = [run_job(job) for job in jobs]

heroes_out = []
crops_out = []
for kind, record in results:
    if kind == "hero":
        heroes_out.append(record)
    else:
        crops_out.append(record)

print(json.dumps({"heroes": heroes_out, "crops": crops_out}))
`

export function validateCapturePaths({
  names,out,baseline=null,sheet=null,framesOut=null,frameStates=null,frameShots=false,
  hero=null,crops=null,cropSize=DEFAULT_CROP_SIZE,
  cameras=[],cameraFiles=[],width=MIN_NATIVE_HERO_WIDTH,height=MIN_NATIVE_HERO_HEIGHT,
  platform=process.platform
}){
  assert.ok(typeof out==='string'&&out.trim(),'Expected a non-empty output directory path')
  const outDir=resolve(out)
  const framesDir=framesOut?resolve(framesOut):null
  const sheetPath=sheet?(sheet===true?join(outDir,'sheet.webp'):resolve(sheet)):null
  const heroDir=hero?(hero===true?outDir:resolve(hero)):null
  const cropsDir=crops?(crops===true?join(outDir,'crops'):resolve(crops)):null
  const baselineDir=baseline?resolve(baseline):null

  if(heroDir||cropsDir){
    assert.ok(width>=MIN_NATIVE_HERO_WIDTH&&height>=MIN_NATIVE_HERO_HEIGHT,
      `${heroDir?'--hero':'--crops'} requires native >=${MIN_NATIVE_HERO_WIDTH}x${MIN_NATIVE_HERO_HEIGHT} capture (got ${width}x${height}); pass --size 1920x1080`)
  }

  const requiredDirs=[
    {path:outDir,label:'Output directory'},
  ]
  if(framesDir)requiredDirs.push({path:framesDir,label:'Frame timing directory'})
  if(heroDir)requiredDirs.push({path:heroDir,label:'Hero output directory'})
  if(cropsDir)requiredDirs.push({path:cropsDir,label:'Crops output directory'})
  if(sheetPath)requiredDirs.push({path:dirname(sheetPath),label:'Contact sheet directory'})
  for(const dir of requiredDirs){
    dir.keys=pathKeys(dir.path,platform)
  }

  const cameraByName=new Map(cameras.map(c=>[c.name,c]))
  const heroPaths=[]
  const cropPlans=[]
  const outputTargets=[
    ...names.map(name=>({path:join(outDir,name+'.png'),label:`Output capture ${name}.png`})),
    {path:join(outDir,'report.json'),label:'Report path'},
  ]
  if(framesDir){
    outputTargets.push({path:join(framesDir,'frames.json'),label:'Frame timing report path'})
    if(frameShots){
      const states=Array.isArray(frameStates)&&frameStates.length?frameStates:names
      for(const state of new Set(states)){
        outputTargets.push({path:join(framesDir,`${state}.jpg`),label:`Frame screenshot ${state}.jpg`})
      }
    }
  }
  if(sheetPath)outputTargets.push({path:sheetPath,label:'Contact sheet path'})
  if(heroDir){
    for(const name of names){
      const p=join(heroDir,`hero-${name}.webp`)
      heroPaths.push({name,path:p})
      outputTargets.push({path:p,label:`Hero output hero-${name}.webp`})
    }
  }
  if(cropsDir){
    for(const name of names){
      const cam=cameraByName.get(name)
      const boxes=resolveCropBoxes(width,height,{
        cropSize,
        isCustomCamera:Boolean(cam),
        customCrops:cam?.crops||null,
      })
      const planned=boxes.map(({label,box},idx)=>{
        const p=join(cropsDir,`${name}_crop${idx+1}_${label}.webp`)
        outputTargets.push({path:p,label:`Crop output ${name}_crop${idx+1}_${label}.webp`})
        return {label,box,path:p}
      })
      cropPlans.push({name,crops:planned})
    }
  }
  for(const target of outputTargets){
    target.keys=pathKeys(target.path,platform)
  }

  // Reject any collision where a planned output file equals or is an ancestor of a required output directory.
  for(const target of outputTargets){
    for(const dir of requiredDirs){
      for(const tk of target.keys){
        for(const dk of dir.keys){
          if(tk===dk){
            if(target.label==='Contact sheet path'&&dir.label!=='Contact sheet directory'){
              assert.fail(`${target.label} (${target.path}) cannot be the ${dir.label.toLowerCase()} (${dir.path})`)
            }
            assert.fail(`${dir.label} (${dir.path}) collides with ${target.label} (${target.path}); pass distinct output paths`)
          }
          if(isSameOrInside(dk,tk)){
            assert.fail(`${dir.label} (${dir.path}) cannot be placed inside ${target.label} (${target.path}); pass distinct output paths`)
          }
        }
      }
    }
  }

  // Reject any collision or ancestor/descendant overlap between planned output files.
  for(let i=0;i<outputTargets.length;i++){
    const prev=outputTargets[i]
    for(let j=i+1;j<outputTargets.length;j++){
      const target=outputTargets[j]
      for(const ka of prev.keys){
        for(const kb of target.keys){
          if(ka===kb||isSameOrInside(ka,kb)||isSameOrInside(kb,ka)){
            assert.fail(`${target.label} (${target.path}) collides with ${prev.label} (${prev.path}); pass distinct output paths`)
          }
        }
      }
    }
  }

  // Reject filesystem type conflicts for required directories and planned output files.
  for(const dir of requiredDirs){
    assertPathCanBeDirectory(dir.path,dir.label)
  }
  for(const target of outputTargets){
    assertPathCanBeFile(target.path,target.label)
  }

  const checkInputFileAgainstOutputs=(inputPath,inputLabel)=>{
    const absInput=resolve(inputPath)
    const inKeys=pathKeys(absInput,platform)
    for(const target of outputTargets){
      for(const ik of inKeys){
        for(const ok of target.keys){
          if(ik===ok||isSameOrInside(ok,ik)||isSameOrInside(ik,ok)){
            assert.fail(`${target.label} (${target.path}) collides with ${inputLabel} (${absInput}); pass a separate output path`)
          }
        }
      }
    }
    for(const dir of requiredDirs){
      for(const ik of inKeys){
        for(const dk of dir.keys){
          if(isSameOrInside(dk,ik)){
            assert.fail(`${dir.label} (${dir.path}) collides with ${inputLabel} (${absInput}); pass a separate output path`)
          }
        }
      }
    }
  }

  for(const camFile of cameraFiles){
    checkInputFileAgainstOutputs(camFile,'cameras input file')
  }

  if(!baselineDir)return {outDir,baselineDir:null,sheetPath,heroDir,cropsDir,heroPaths,cropPlans}

  const baseKeys=pathKeys(baselineDir,platform)
  const checkDirNotInBaseline=(dirPath,label,hint)=>{
    for(const dk of pathKeys(dirPath,platform)){
      for(const bk of baseKeys){
        assert.ok(!isSameOrInside(dk,bk),
          `${label} (${dirPath}) overlaps baseline directory (${baselineDir}); ${hint}`)
      }
    }
  }
  checkDirNotInBaseline(outDir,'Output directory','pass a separate --out directory')
  if(framesDir)checkDirNotInBaseline(framesDir,'Frame timing directory','pass a separate directory')
  if(heroDir)checkDirNotInBaseline(heroDir,'Hero output directory','pass a separate --hero directory')
  if(cropsDir)checkDirNotInBaseline(cropsDir,'Crops output directory','pass a separate --crops directory')

  for(const target of outputTargets){
    for(const tk of target.keys){
      for(const bk of baseKeys){
        assert.ok(!isSameOrInside(tk,bk)&&!isSameOrInside(bk,tk),
          `${target.label} (${target.path}) overlaps baseline directory (${baselineDir}); pass a separate path`)
      }
    }
  }

  assert.ok(existsSync(baselineDir)&&statSync(baselineDir).isDirectory(),`Baseline directory not found: ${baselineDir}`)
  for(const name of names){
    const basePng=join(baselineDir,name+'.png')
    assert.ok(existsSync(basePng)&&statSync(basePng).isFile(),`Baseline capture missing: ${basePng}`)
    checkInputFileAgainstOutputs(basePng,`baseline capture ${name}.png`)
  }
  return {outDir,baselineDir,sheetPath,heroDir,cropsDir,heroPaths,cropPlans}
}

export function prepareCaptureOutput(opts){
  const paths=validateCapturePaths(opts)
  if(paths.sheetPath&&existsSync(paths.sheetPath)){
    unlinkSync(paths.sheetPath)
  }
  for(const {path} of paths.heroPaths||[]){
    if(existsSync(path))unlinkSync(path)
  }
  for(const entry of paths.cropPlans||[]){
    for(const {path} of entry.crops){
      if(existsSync(path))unlinkSync(path)
    }
  }
  return paths
}

const PYTHON_MAX_BUFFER=64*1024*1024

export function buildVisualEvidence(items,{
  minWidth=MIN_NATIVE_HERO_WIDTH,minHeight=MIN_NATIVE_HERO_HEIGHT,
  quality=90,cropLossless=false,method=4,
  pythonBin=process.env.QA_PYTHON||'python',runner=execFileSync
}={}){
  assert.ok(Array.isArray(items)&&items.length>0,'Expected at least one capture item for visual evidence')
  assert.ok(Number.isInteger(method)&&method>=0&&method<=6,`Invalid WebP method: ${method} (expected integer 0..6)`)
  for(const item of items){
    assert.ok(existsSync(item.path)&&statSync(item.path).isFile(),`Visual evidence input missing: ${item.path}`)
  }
  const payload=JSON.stringify({minWidth,minHeight,quality,cropLossless,method,items})
  const raw=String(runner(pythonBin,['-c',EVIDENCE_PY],{
    input:payload,
    encoding:'utf8',
    stdio:['pipe','pipe','pipe'],
    maxBuffer:PYTHON_MAX_BUFFER,
  })).trim()
  const parsed=JSON.parse(raw)
  for(const item of items){
    if(item.heroPath){
      assert.ok(existsSync(item.heroPath)&&statSync(item.heroPath).isFile(),`Hero output missing: ${item.heroPath}`)
      assert.ok(statSync(item.heroPath).size>0,`Hero output empty: ${item.heroPath}`)
    }
    for(const crop of item.crops||[]){
      assert.ok(existsSync(crop.path)&&statSync(crop.path).isFile(),`Crop output missing: ${crop.path}`)
      assert.ok(statSync(crop.path).size>0,`Crop output empty: ${crop.path}`)
    }
  }
  return parsed
}

export function buildContactSheet(tiles,outPath,{
  cols=2,tileWidth=640,maxKb=390,pythonBin=process.env.QA_PYTHON||'python',runner=execFileSync
}={}){
  assert.ok(Array.isArray(tiles)&&tiles.length>0,'Expected at least one tile for contact sheet')
  for(const t of tiles){
    assert.ok(existsSync(t.path)&&statSync(t.path).isFile(),`Contact sheet input missing: ${t.path}`)
  }
  const args=['-c',SHEET_PY,outPath,String(cols),String(tileWidth),String(maxKb)]
  const summary=String(runner(pythonBin,args,{
    input:JSON.stringify(tiles),
    encoding:'utf8',
    stdio:['pipe','pipe','pipe'],
    maxBuffer:PYTHON_MAX_BUFFER,
  })).trim()
  assert.ok(existsSync(outPath)&&statSync(outPath).isFile(),`Contact sheet output missing: ${outPath}`)
  const bytes=statSync(outPath).size
  assert.ok(maxKb<=0||bytes<=maxKb*1024,`Contact sheet exceeded ${maxKb} KB (${bytes} bytes)`)
  return {path:outPath,bytes,tiles:tiles.length,summary}
}

export async function captureCustomCameraInPage({
  eye,target,fov,frames,game,raf,createCanvas
}){
  const g=game??window.langeais
  const {stage}=g
  const {canvas,camera}=stage
  g.hold=true
  stage.time=0
  stage.wind.speed.value=0
  stage.optics.atmosphere.progress=-1
  stage.coach.last=-Infinity
  const prevPos=camera.position.clone()
  const prevQuat=camera.quaternion.clone()
  const prevFov=camera.fov
  const Vec=camera.position.constructor
  const eyeVec=new Vec(eye[0],eye[1],eye[2])
  const nextFrame=raf??(cb=>requestAnimationFrame(cb))
  const makeCanvas=createCanvas??(()=>document.createElement('canvas'))
  try{
    camera.position.copy(eyeVec)
    camera.lookAt(target[0],target[1],target[2])
    if(fov!=null){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld(true)
    stage.update(0,eyeVec,g.weather,true,true)
    stage.optics.taa?.reset()
    const fb=makeCanvas()
    fb.width=canvas.width;fb.height=canvas.height
    const ctx=fb.getContext('2d')
    for(let j=0;j<frames;j++){
      await new Promise(resolve=>nextFrame(resolve))
      stage.draw()
    }
    ctx.drawImage(canvas,0,0)
    return fb.toDataURL('image/png').split(',')[1]
  }finally{
    camera.position.copy(prevPos)
    camera.quaternion.copy(prevQuat)
    camera.fov=prevFov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
}

export function installBindingProbeInPage(options){
  'use strict'
  const {requested,pattern,game}=options??{}
  const g=game??window.langeais
  const stage=g?.stage
  const mats=stage?.mats
  if(!mats||typeof mats!=='object')throw Error('stage.mats is unavailable for --check-bindings')
  const allKeys=Object.keys(mats).filter(k=>mats[k]&&typeof mats[k]==='object')
  let targetKeys=allKeys
  if(Array.isArray(requested)){
    const unknown=requested.filter(k=>!Object.prototype.hasOwnProperty.call(mats,k)||!mats[k]||typeof mats[k]!=='object')
    if(unknown.length)throw Error(`Unknown material key(s) in --check-bindings: ${unknown.join(', ')}`)
    targetKeys=requested
  }
  const matToKeys=new Map()
  for(const k of targetKeys){
    const m=mats[k]
    if(!matToKeys.has(m))matToKeys.set(m,[])
    matToKeys.get(m).push(k)
  }
  const counts={}
  const shaderCountCache=new Map()
  if(typeof pattern!=='string'||!pattern)throw Error('Missing WGSL pattern for --check-bindings')
  const re=new RegExp(pattern,'g')
  const stripComments=src=>{
    let out='',depth=0,inLine=false
    for(let i=0;i<src.length;i++){
      const c=src[i],next=src[i+1]
      if(inLine){
        if(c==='\n'||c==='\r'||c==='\u000b'||c==='\u000c'||c==='\u0085'||c==='\u2028'||c==='\u2029'){
          inLine=false
          out+=c
        }
        continue
      }
      if(depth>0){
        if(c==='/'&&next==='*'){depth++;i++}
        else if(c==='*'&&next==='/'){depth--;i++;if(depth===0)out+=' '}
        continue
      }
      if(c==='/'&&next==='/'){inLine=true;i++;out+=' '}
      else if(c==='/'&&next==='*'){depth=1;i++}
      else out+=c
    }
    return out
  }
  const countSource=src=>{
    if(typeof src!=='string'||!src)return 0
    if(shaderCountCache.has(src))return shaderCountCache.get(src)
    const stripped=stripComments(src)
    re.lastIndex=0
    let n=0,m
    while((m=re.exec(stripped))!==null){
      n+=m[2]==='texture_external'?4:1
    }
    shaderCountCache.set(src,n)
    return n
  }
  const recordRenderObject=ro=>{
    if(!ro||!ro.material)return
    const keys=matToKeys.get(ro.material)
    if(!keys)return
    let state
    try{
      state=ro.getNodeBuilderState?.()
    }catch{
      return
    }
    const shader=state?.fragmentShader
    if(typeof shader!=='string'||!shader)return
    const n=countSource(shader)
    for(const k of keys){
      if(counts[k]===undefined||n>counts[k])counts[k]=n
    }
  }
  const renderer=stage.renderer
  const hooks=[]
  const restoreHooks=()=>{
    for(let i=hooks.length-1;i>=0;i--){
      const [obj,method,orig,hadOwn]=hooks[i]
      try{
        if(hadOwn)Reflect.set(obj,method,orig)
        else Reflect.deleteProperty(obj,method)
      }catch{}
    }
    hooks.length=0
  }
  try{
    for(const [obj,method] of [
      [renderer?.backend,'draw'],
      [renderer?._nodes,'getNodeFrameForRender'],
      [renderer?._bindings,'updateSharedForRender'],
      [renderer?._bindings,'updateForRender'],
    ]){
      if(!obj||typeof obj[method]!=='function')continue
      const orig=obj[method]
      const hadOwn=Object.prototype.hasOwnProperty.call(obj,method)
      const wrapped=function(ro,...rest){
        recordRenderObject(ro)
        return orig.call(this,ro,...rest)
      }
      if(!Reflect.set(obj,method,wrapped)){
        throw new TypeError(`Failed to install --check-bindings hook on ${method}`)
      }
      hooks.push([obj,method,orig,hadOwn])
    }
    const probe={requested,targetKeys,matToKeys,counts,hooks,countSource}
    if(!Reflect.set(g,'__qaBindingProbe',probe)){
      throw new TypeError('Failed to register __qaBindingProbe on game object')
    }
  }catch(err){
    restoreHooks()
    try{Reflect.deleteProperty(g,'__qaBindingProbe')}catch{}
    throw err
  }
  return {targetKeys:targetKeys.length,hooked:hooks.length}
}

export async function collectBindingAuditInPage(options){
  'use strict'
  const {maxBindings=16,uninstallOnly=false,game}=options??{}
  const g=game??window.langeais
  const probe=g?.__qaBindingProbe
  if(!probe)return null
  try{
    if(uninstallOnly)return null
    const {stage}=g
    const {requested,targetKeys,counts,countSource}=probe
    if(Array.isArray(requested)&&stage?.scene&&stage?.renderer?.debug?.getShaderAsync){
      const missingBefore=targetKeys.filter(k=>counts[k]===undefined||counts[k]===0)
      if(missingBefore.length){
        const wantMats=new Map()
        for(const k of missingBefore){
          const m=stage.mats[k]
          if(!wantMats.has(m))wantMats.set(m,[])
          wantMats.get(m).push(k)
        }
        const meshesByKey=new Map()
        const visit=obj=>{
          if(!obj)return
          const m=obj.material
          const matsList=Array.isArray(m)?m:(m?[m]:[])
          for(const mat of matsList){
            const keys=wantMats.get(mat)
            if(keys){
              for(const k of keys){
                if(!meshesByKey.has(k))meshesByKey.set(k,obj)
              }
            }
          }
          if(Array.isArray(obj.children)){
            for(const child of obj.children)visit(child)
          }
        }
        if(typeof stage.scene.traverse==='function')stage.scene.traverse(visit)
        else visit(stage.scene)
        for(const k of missingBefore){
          const mesh=meshesByKey.get(k)
          if(!mesh)continue
          const compiled=await stage.renderer.debug.getShaderAsync(stage.scene,stage.camera,mesh)
          if(typeof compiled?.fragmentShader==='string'&&compiled.fragmentShader){
            const n=countSource(compiled.fragmentShader)
            if(counts[k]===undefined||n>counts[k])counts[k]=n
          }
        }
      }
    }
    const sortedCounts={}
    let maxCount=0
    const overLimit=[]
    for(const k of Object.keys(counts).sort()){
      const n=counts[k]
      sortedCounts[k]=n
      if(n>maxCount)maxCount=n
      if(n>maxBindings)overLimit.push({material:k,count:n,limit:maxBindings})
    }
    const missing=Array.isArray(requested)?targetKeys.filter(k=>sortedCounts[k]===undefined):[]
    return {
      limit:maxBindings,
      counts:sortedCounts,
      maxCount,
      observed:Object.keys(sortedCounts).length,
      overLimit,
      missing,
    }
  }finally{
    for(let i=probe.hooks.length-1;i>=0;i--){
      const [obj,method,orig,hadOwn]=probe.hooks[i]
      try{
        if(hadOwn===false)Reflect.deleteProperty(obj,method)
        else Reflect.set(obj,method,orig)
      }catch{}
    }
    try{Reflect.deleteProperty(g,'__qaBindingProbe')}catch{}
  }
}

export async function runWebglFallbackCheck(browser,url,shots,{
  width=DEFAULT_WEBGL_WIDTH,height=DEFAULT_WEBGL_HEIGHT,timeoutMs=160000,log=null
}={}){
  assert.ok(Array.isArray(shots)&&shots.length>0,'Expected at least one shot for --check-webgl')
  assert.ok(Number.isFinite(timeoutMs)&&timeoutMs>0,`Invalid WebGL2 check timeoutMs: ${timeoutMs}`)
  const glErrors=[],glWarnings=[]
  const deadline=Date.now()+timeoutMs
  const remainingMs=()=>Math.max(1,deadline-Date.now())
  const timeoutError=()=>Error(`WebGL2 fallback check timed out after ${timeoutMs} ms`)
  let glPage=null
  let closing=false
  let closePromise=null
  const startClosePage=()=>{
    closing=true
    if(!glPage)return null
    if(!closePromise){
      try{
        closePromise=Promise.resolve(glPage.close())
      }catch(e){
        closePromise=Promise.reject(e)
      }
      closePromise.catch(()=>{})
    }
    return closePromise
  }
  let timedOut=false
  let rejectDeadline=null
  const deadlinePromise=new Promise((_,reject)=>{rejectDeadline=reject})
  deadlinePromise.catch(()=>{})
  const timer=setTimeout(()=>{
    timedOut=true
    rejectDeadline(timeoutError())
    startClosePage()
  },timeoutMs)
  const withDeadline=p=>{
    Promise.resolve(p).catch(()=>{})
    if(timedOut||Date.now()>=deadline){
      timedOut=true
      startClosePage()
      return Promise.reject(timeoutError())
    }
    return Promise.race([p,deadlinePromise])
  }
  let caughtErr=null
  try{
    const pagePromise=browser.newPage({viewport:{width,height}})
    pagePromise.then(p=>{
      if(closing&&p&&p!==glPage){
        try{Promise.resolve(p.close()).catch(()=>{})}catch{}
      }
    },()=>{})
    glPage=await withDeadline(pagePromise)
    attachPageMonitors(glPage,glErrors,glWarnings)
    await withDeadline(glPage.goto(url,{waitUntil:'domcontentloaded',timeout:remainingMs()}))
    await withDeadline(glPage.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:remainingMs()}))
    const loadError=await withDeadline(glPage.evaluate(()=>window.loadError))
    if(loadError)throw Error(`WebGL2 load error: ${loadError}`)
    const diag=await withDeadline(glPage.evaluate(()=>window.langeais.diagnostics()))
    const rendered=[]
    for(const name of shots){
      await withDeadline(glPage.evaluate(async s=>{
        const g=window.langeais,{stage}=g
        g.hold=true
        await g.setShot(s)
        stage.wind.speed.value=0
        for(let j=0;j<2;j++){
          await new Promise(resolve=>requestAnimationFrame(resolve))
          stage.draw()
        }
      },name))
      rendered.push(name)
    }
    const fx=await withDeadline(glPage.evaluate(()=>Boolean(window.langeais.stage.optics.fx)))
    const result={
      backend:diag.backend,
      depth:diag.depth,
      loadMs:Math.round(diag.loadMs||0),
      width,
      height,
      fx,
      shots:rendered,
      errors:glErrors,
      warnings:glWarnings,
    }
    if(log)log.webgl=result
    assert.equal(diag.backend,'WebGL2',`Expected WebGL2 backend during --check-webgl, got ${diag.backend}`)
    assert.ok(fx,'WebGL2 fallback lost post-processing (stage.optics.fx=false)')
    assert.deepEqual(glErrors,[],`WebGL2 fallback reported errors: ${glErrors.slice(0,3).join(' | ')}`)
    return result
  }catch(err){
    caughtErr=err
    if(log&&!log.webgl){
      const errMsg=String(err?.message||err)
      const recorded=glErrors.slice()
      if(errMsg&&!recorded.includes(errMsg))recorded.push(errMsg)
      log.webgl={
        backend:null,
        width,
        height,
        shots,
        errors:recorded,
        warnings:glWarnings,
      }
    }
    throw err
  }finally{
    clearTimeout(timer)
    const cp=startClosePage()
    if(cp){
      const rem=deadline-Date.now()
      const waitMs=rem>0?rem:Math.min(250,timeoutMs)
      let closeTimedOut=false
      let closeTimer=null
      try{
        await Promise.race([
          cp,
          new Promise(resolve=>{
            closeTimer=setTimeout(()=>{closeTimedOut=true;resolve()},waitMs)
          })
        ])
      }catch{
      }finally{
        if(closeTimer!==null)clearTimeout(closeTimer)
      }
      if(closeTimedOut&&!caughtErr){
        const err=timeoutError()
        if(log){
          const recorded=log.webgl?.errors?log.webgl.errors.slice():glErrors.slice()
          if(!recorded.includes(err.message))recorded.push(err.message)
          log.webgl={...(log.webgl||{backend:null,width,height,shots,warnings:glWarnings}),errors:recorded}
        }
        throw err
      }
    }
  }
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
    const {
      names,presetNames,cameras=[],cameraFiles=[],frameStates,frameShots=false,dist,out:optOut,width:optW,height:optH,
      params:optParams,baseline,sheet,sheetCols,sheetWidth,sheetMaxKb,stats,
      hero,crops,cropSize=DEFAULT_CROP_SIZE,cropLossless=false,
      checkBindings=false,maxBindings=DEFAULT_MAX_SAMPLED_TEXTURES,checkWebgl=false
    }=parsed
    const presets=presetNames??names
    const effW=+(optW||process.env.QA_W||MIN_NATIVE_HERO_WIDTH)
    const effH=+(optH||process.env.QA_H||MIN_NATIVE_HERO_HEIGHT)
    // Validate dist, camera specs, native dimensions, and baseline/output paths up front so errors fail in ms before any unlink or GPU boot.
    if(dist)validateDistDir(dist)
    const targetOut=optOut||process.env.QA_OUT||'qa/tmp/compare'
    const framesOut=frameStates?(process.env.QA_FRAMES_OUT||targetOut):null
    const {outDir,baselineDir,sheetPath,heroPaths,cropPlans}=prepareCaptureOutput({
      names,out:targetOut,baseline,sheet,framesOut,frameStates,frameShots,
      hero,crops,cropSize,cameras,cameraFiles,width:effW,height:effH
    })
    const inspectOptions={out:outDir}
    if(dist)inspectOptions.dist=dist
    if(optW)inspectOptions.width=optW
    if(optH)inspectOptions.height=optH
    if(optParams!==undefined)inspectOptions.params=optParams
    const runEnv=optParams!==undefined?{...process.env,QA_PARAM:optParams}:process.env
    const wantStats=Boolean(stats||baselineDir)
    let resolvedOut=outDir
    await inspect('compare',async({shot,page,log,out,width,height,browser,baseUrl})=>{
      resolvedOut=out
      log.names=names
      if(cameras.length)log.cameras=cameras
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
      const recordCapture=(name,b64)=>{
        const buf=Buffer.from(b64,'base64')
        writeFileSync(join(out,name+'.png'),buf)
        if(wantStats){
          const curPng=PNG.sync.read(buf)
          const basePng=baselineDir?PNG.sync.read(readFileSync(join(baselineDir,name+'.png'))):null
          const metrics=computePhotometry(curPng,basePng)
          log.photometry[name]=metrics
          console.log(formatPhotometryLine(name,metrics))
        }
      }
      if(checkBindings){
        assert.equal(log.backend,'WebGPU',`--check-bindings requires WebGPU backend, got ${log.backend}`)
        await page.evaluate(installBindingProbeInPage,{
          requested:checkBindings,
          pattern:WGSL_SAMPLED_TEX_RE.source,
        })
      }
      let bindingAudit=null
      try{
        let activeShot=null
        for(const name of presets){
          await shot(name)
          activeShot=name
          const result=await page.evaluate(async()=>{
            const g=window.langeais,{stage}=g,{canvas}=stage
            stage.wind.speed.value=0
            const fb=document.createElement('canvas')
            fb.width=canvas.width;fb.height=canvas.height
            const ctx=fb.getContext('2d')
            for(let j=0;j<3;j++){
              await new Promise(resolve=>requestAnimationFrame(resolve))
              stage.draw()
            }
            ctx.drawImage(canvas,0,0)
            return fb.toDataURL('image/png').split(',')[1]
          })
          recordCapture(name,result)
        }
        for(const cam of cameras){
          if(activeShot!==cam.shot){
            await shot(cam.shot)
            activeShot=cam.shot
          }
          const result=await page.evaluate(captureCustomCameraInPage,cam)
          recordCapture(cam.name,result)
        }
        console.log('Recorded',names.length)
        if(checkBindings){
          bindingAudit=await page.evaluate(collectBindingAuditInPage,{maxBindings})
        }
      }finally{
        if(checkBindings&&!bindingAudit){
          try{await page.evaluate(collectBindingAuditInPage,{uninstallOnly:true})}catch{}
        }
      }
      if(checkBindings){
        log.bindings=bindingAudit
        const summary=Object.entries(bindingAudit.counts).map(([k,v])=>`${k}=${v}`).join(', ')
        console.log(`WGSL sampled textures (limit ${bindingAudit.limit}): ${summary||'(none)'} (max ${bindingAudit.maxCount}/${bindingAudit.limit})`)
        assert.equal(bindingAudit.missing.length,0,
          `Requested material(s) not compiled/observed during --check-bindings: ${bindingAudit.missing.join(', ')}`)
        assert.ok(bindingAudit.observed>0,'No WebGPU fragment shaders were observed during --check-bindings')
        assert.equal(bindingAudit.overLimit.length,0,
          `WebGPU sampled-texture limit (${bindingAudit.limit}) exceeded: ${bindingAudit.overLimit.map(e=>`${e.material}=${e.count}`).join(', ')}`)
      }
      if(frameStates){
        await collectCombinedFrames(page,frameStates,{
          savedWind,width,height,out,browserVersion:browser.version(),env:runEnv,log
        })
      }
      if(checkWebgl){
        await page.evaluate(()=>{window.langeais.hold=true})
        const webglUrl=buildWebglCheckUrl(baseUrl,runEnv.QA_PARAM||'')
        const webglRes=await runWebglFallbackCheck(browser,webglUrl,checkWebgl,{log})
        console.log(`WebGL2 fallback OK (${webglRes.shots.join(', ')}, ${webglRes.width}x${webglRes.height}, ${webglRes.loadMs} ms, 0 errors, ${webglRes.warnings.length} warnings)`)
      }
    },inspectOptions)
    const reportPath=join(resolvedOut,'report.json')
    let reportUpdated=false
    const report=existsSync(reportPath)?JSON.parse(readFileSync(reportPath,'utf8')):null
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
      if(report){
        report.sheet={path:resolve(sheetPath),bytes:info.bytes,tiles:info.tiles}
        reportUpdated=true
      }
    }
    if(heroPaths.length||cropPlans.length){
      const heroMap=new Map(heroPaths.map(h=>[h.name,h.path]))
      const cropMap=new Map(cropPlans.map(c=>[c.name,c.crops]))
      const evidenceItems=names.map(name=>({
        name,
        path:join(resolvedOut,name+'.png'),
        heroPath:heroMap.get(name)||null,
        crops:cropMap.get(name)||[],
      }))
      const ev=buildVisualEvidence(evidenceItems,{
        minWidth:MIN_NATIVE_HERO_WIDTH,
        minHeight:MIN_NATIVE_HERO_HEIGHT,
        cropLossless,
      })
      if(ev.heroes.length){
        const totalKb=(ev.heroes.reduce((s,h)=>s+h.bytes,0)/1024).toFixed(1)
        console.log(`Wrote ${ev.heroes.length} native hero WebP(s) (${totalKb} KB total, q=90)`)
        if(report){report.heroes=ev.heroes;reportUpdated=true}
      }
      if(ev.crops.length){
        const totalKb=(ev.crops.reduce((s,c)=>s+c.bytes,0)/1024).toFixed(1)
        console.log(`Wrote ${ev.crops.length} 1:1 native crop WebP(s) (${totalKb} KB total, ${cropLossless?'lossless':'q=90'})`)
        if(report){report.crops=ev.crops;reportUpdated=true}
      }
    }
    if(report&&reportUpdated){
      writeFileSync(reportPath,JSON.stringify(report,null,2))
    }
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await main()
}
