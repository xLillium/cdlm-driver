// Compare clean, repeated drives. A faster run contributes more frames,
// so calculate the percentile per session, then take the median across
// sessions. Every late interval still counts, including the first one.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,basename} from 'node:path'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const [before,after,...folders]=process.argv.slice(2)
const split=folders.indexOf('--')
assert.ok(before&&after&&before!==after,'Pass distinct build labels')
assert.ok(split>0&&folders.length===split*2+1,'Pass two versions and equally sized groups of directories separated by --')
const versions=[before,after]
const byAPI=new Map()
const runs=[],seen=new Set()
const out=process.env.QA_OUT||'qa/tmp/comparison'
const sample=(v,p)=>v.sort((a,b)=>a-b)[Math.floor((v.length-1)*p)]
const median=v=>sample(v,.5)
const round=n=>+n.toFixed(2)
let reference
for(const [i,folder] of folders.entries()){
  if(i===split)continue
  const side=i<split?0:1
  const drive=JSON.parse(readFileSync(join(folder,'drive.json'),'utf8'))
  const {config:c,stats,records,output,browser,start,end,fields,budget}=drive
  assert.ok(drive.finished&&!drive.errors.length&&!drive.warnings.length)
  assert.ok(!c.measure&&!c.trace&&!c.traceWindow&&!c.isolate&&!drive.card&&!drive.eager&&!drive.sampling&&!drive.prior)
  assert.ok(!start.collisions&&!end.collisions&&end.audio==='running')
  assert.ok(c.from<c.to&&drive.progress>=c.to)
  assert.equal(stats.frames,records.length)
  assert.ok(Number.isFinite(drive.firstMs)&&!seen.has(drive.firstMs),'The same drive was counted twice')
  seen.add(drive.firstMs)
  const api=start.backend
  assert.equal(end.backend,api)
  assert.ok(api==='WebGPU'||api==='WebGL2')
  const params=new URLSearchParams(drive.params)
  params.delete('webgl')
  const conditions={config:c,params:params.toString(),output,browser,quality:start.quality,
    car:start.car,from:start.street,to:end.street,budget,fields}
  reference??=conditions
  assert.deepEqual(conditions,reference)
  if(!byAPI.has(api))byAPI.set(api,[[],[]])
  const gaps=[],times=[],late=[]
  const n=Math.ceil((c.to-c.from)/10)
  const buckets=Array.from({length:n},()=>[])
  let previous
  const ms=fields.indexOf('ms'),cpu=fields.indexOf('cpu'),place=fields.indexOf('metres'),frame=fields.indexOf('frame')
  for(const [j,row] of records.entries()){
    if(previous)assert.equal(row[frame],previous[frame]+1)
    gaps.push(row[ms]);times.push(row[cpu])
    const offset=row[place]-c.from
    buckets[Math.max(0,Math.min(n-1,Math.floor(offset/10)))].push(row[cpu])
    if(row[ms]>budget)late.push({frame:j+1,metres:round(offset),ms:row[ms],previousCPU:previous?.[cpu]??null})
    previous=row
  }
  assert.equal(late.length,stats.late)
  assert.equal(sample(times,.95),stats.cpu95)
  assert.equal(sample(gaps,.99),stats.p99)
  assert.ok(buckets.every(b=>b.length))
  const run={name:basename(folder),version:versions[side],api,...stats,lateFrames:late,
    per10m:buckets.map(b=>sample(b,.95))}
  byAPI.get(api)[side].push(run)
  runs.push(run)
}
function summarise(rows){
  const total=k=>rows.reduce((s,r)=>s+r[k],0)
  const middle=k=>median(rows.map(r=>r[k]))
  assert.ok(rows.length%2===1,'Use an odd number of runs per build and API')
  return {version:rows[0].version,repeats:rows.length,frames:total('frames'),late:total('late'),
    overTwo:total('overTwo'),worst:Math.max(...rows.map(r=>r.worst)),
    cpuMax:Math.max(...rows.map(r=>r.cpuMax)),cpu50:middle('cpu50'),cpu95:middle('cpu95'),
    p99:middle('p99'),avgFps:middle('avgFps'),
    per10m:rows[0].per10m.map((_,i)=>median(rows.map(v=>v.per10m[i])))}
}
const summary=['WebGPU','WebGL2'].filter(api=>byAPI.has(api)).map(api=>{
  const [a,b]=byAPI.get(api).map(summarise)
  assert.equal(a.repeats,b.repeats)
  const cpuChange=round(100*(b.cpu95/a.cpu95-1))
  console.log(api,a.cpu95,'to',b.cpu95,'ms',cpuChange+'%',b.late,'late of',b.frames,'worst',b.worst)
  return {api,before:a,after:b,cpuChange}
})
mkdirSync(out,{recursive:true})
const method='Median per-session CPU and frame percentiles. Misses are counts across all sessions. The worst interval includes every sample. Route bins are 10 m except the last, which ends at the destination.'
writeFileSync(join(out,'comparison.json'),JSON.stringify({reference,method,summary,runs},null,2)+'\n')

// A follow-up may examine just one renderer. Keep its measurements
// separate from the original pair and omit the two-panel chart.
if(summary.length!==2)process.exit(0)

const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const width=1440,height=796
const base='#102229',front='#f3f4ea',green='#74e6c6',old='#aabec8',gold='#ffd08a'
const parts=[]
function label(x,y,txt,size=21,fill=front,weight=500,anchor='start'){
  parts.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(txt)}</text>`)
}
function rule(x,y,u,v,color,w=1){
  parts.push(`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" stroke-width="${w}"/>`)
}
const {config,browser,quality,output}=reference
const distance=config.to-config.from
label(54,52,'LANGEAIS     /     RIVE 37 GT      +      FRAME TIMES',20,green,700)
label(1386,52,before+'   →   '+after,22,old,600,'end')
label(52,119,reference.from+'   →   '+reference.to,45,front,640)
label(1385,117,distance+' m',32,front,500,'end')
label(55,164,'Game CPU time at the 95th percentile, by distance from the start',24,old)
for(const [i,v] of versions.entries()){
  const x=1060+178*i,col=i===0?old:green
  rule(x,156,x+46,156,col,4)
  label(x+58,164,v,22,col,600)
}
const max=Math.ceil(Math.max(17,...summary.flatMap(t=>[...t.before.per10m,...t.after.per10m]))/2)*2
for(const [j,{api,before:a,after:b,cpuChange}] of summary.entries()){
  const x0=54+j*691,x1=x0+641,left=x0+46
  const X=m=>left+(x1-left)*m/distance
  const Y=t=>543-t*237/max
  rule(x0,199,x1,199,'#3f5960',2)
  label(x0,252,api,38,front,670)
  label(x1,251,a.cpu95.toFixed(1)+'  →  '+b.cpu95.toFixed(1)+' ms   ('+(cpuChange>0?'+':'')+Math.round(cpuChange)+'%)',26,cpuChange>0?gold:green,650,'end')
  for(const t of [0,4,8,12,16,20,24,28,32].filter(t=>t<=max)){
    rule(left,Y(t),x1,Y(t),'#304850',1.5)
    label(left-12,Y(t)+7,t,19,old,500,'end')
  }
  label(x0,297,'ms',18,old,600)
  const budget=1000/60
  parts.push(`<path d="M${left} ${Y(budget)}H${x1}" stroke="${gold}" stroke-width="1.5" stroke-dasharray="6 6"/>`)
  label(x1, Y(budget)-12,'16.67 ms frame budget',18,gold,500,'end')
  for(const [k,r] of [a,b].entries()){
    const points=r.per10m.map((t,i)=>[X((10*i+Math.min(distance,10*i+10))/2),Y(t)].map(round).join(',')).join(' ')
    const col=k?green:old
    parts.push(`<polyline points="${points}" fill="none" stroke="${col}" stroke-width="${k?4.8:3.3}" stroke-linejoin="round" stroke-linecap="round"/>`)
  }
  const step=Math.ceil(distance/30)*10
  for(const m of [0,step,2*step,distance]){
    const anchor=m===0?'start':m===distance?'end':'middle'
    label(X(m),575,m+' m',19,old,500,anchor)
  }
  rule(x0,603,x1,603,'#3f5960',1.5)
  label(x0,641,'Late intervals',22,front,600)
  label(x1,641,a.late+' / '+a.frames.toLocaleString('en-US')+'    →    '+b.late+' / '+b.frames.toLocaleString('en-US'),23,front,600,'end')
  label(x0,679,'Longest interval',22,old,500)
  label(x1,679,a.worst.toFixed(1)+' ms    →    '+b.worst.toFixed(1)+' ms',22,old,500,'end')
}
rule(54,713,1386,713,'#3f5960',1.5)
label(54,758,(process.env.QA_CARD||'')+'   ·   Chromium '+browser.split('.')[0]+'   ·   '+output.join(' × ')+'   ·   '+quality.charAt(0).toUpperCase()+quality.slice(1),20,old)
label(1386,758,'CPU median over '+summary[0].before.repeats+' drives · All intervals counted',20,old,500,'end')
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Segoe UI,Arial,sans-serif"><rect width="100%" height="100%" fill="${base}"/>${parts.join('')}</svg>`
writeFileSync(join(out,'comparison.svg'),svg)
const chrome=await chromium.launch({channel:'chromium',headless:true})
try{
  const page=await chrome.newPage({viewport:{width,height},deviceScaleFactor:1.5})
  await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0}svg{display:block}</style>'+svg)
  await page.screenshot({path:join(out,'comparison.jpg'),quality:97})
}finally{await chrome.close()}
