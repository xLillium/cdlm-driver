// Chart the two uninterrupted tours. Each bar is the slowest callback in
// five metres, including the first one. The total counts every interval.
// Use the raw CSVs in the release ZIP or the original qa/drivetime outputs.
import assert from 'node:assert/strict'
import {join,basename} from 'node:path'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright'

const read=f=>JSON.parse(readFileSync(f,'utf8'))
const out=process.env.QA_OUT||'qa/tmp/night-chart'
const [first,second]=process.argv.slice(2)
const budget=1000/60,step=5,origin=134,end=1580
const bins=Math.ceil((end-origin)/step)
const fmt=n=>n.toLocaleString('en-US')
function run(name){
  assert.ok(name,'Pass the WebGPU and WebGL2 tour folder paths or the two CSV files')
  if(name.endsWith('.csv')){
    // The exported timing tables contain numeric data and a header.
    const [fields,...rows]=readFileSync(name,'utf8').trim().split(/\r?\n/).map(s=>s.split(','))
    const report=read(join(name,'..','..','checks.json'))
    const record=report.driving.find(d=>d.timingFile==='timings/'+basename(name))
    assert.ok(record?.completed&&!record.errors&&!record.warnings&&!record.collisions)
    return {records:rows.map(r=>r.map(Number)),fields,stats:record,backend:record.renderer,
      output:record.resolution,config:record.config,browser:record.browser,quality:record.quality}
  }
  const j=read(join(name,'drive.json'))
  assert.ok(j.finished&&!j.errors.length&&!j.warnings.length&&!j.end.collisions)
  assert.ok(j.end.audio==='running'&&!j.card&&!j.eager&&!j.prior&&!j.sampling)
  return {...j,quality:j.start.quality,backend:j.start.backend}
}
function series(d){
  const {config:c,stats,records,fields}=d
  assert.ok(c.guided&&c.traffic&&!c.trace&&!c.traceWindow&&!c.measure&&!c.isolate)
  assert.equal(c.weather,'nightrain')
  assert.equal(records.length,stats.frames)
  const key=k=>{const i=fields.indexOf(k);assert.ok(i>=0,k);return i}
  const dt=key('ms'),m=key('metres'),index=key('frame')
  assert.ok(Math.abs(records[0][m]-origin)<1&&Math.abs(records.at(-1)[m]-end)<2)
  const bars=new Array(bins).fill(0)
  let late=0,worst=0
  for(const [i,row] of records.entries()){
    if(i>0)assert.equal(row[index],records[i-1][index]+1,'Incomplete sequence')
    assert.ok(row[m]>=origin-.2&&row[m]<=end&&row[dt]>0)
    if(row[dt]>budget)late++
    worst=Math.max(worst,row[dt])
    const cell=Math.floor((row[m]-origin)/step)
    bars[cell]=Math.max(bars[cell],row[dt])
  }
  assert.equal(late,stats.late)
  assert.equal(worst,stats.worst)
  return {bars,stats,backend:d.backend}
}
const sources=[run(first),run(second)]
const {browser,output,quality}=sources[0]
for(const key of ['browser','quality','output'])assert.deepEqual(sources[0][key],sources[1][key])
assert.deepEqual(sources.map(r=>r.backend),['WebGPU','WebGL2'])
const data=sources.map(series)
const width=1440,height=808,parts=[]
const ivory='#f7f4e7',sub='#b3c9cc',water='#59dbcc',ember='#ff965f',line='#355360'
const left=108,right=1388
const x=m=>left+(right-left)*(m-origin)/(end-origin)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const text=(x,y,s,size=21,fill=sub,w=500,align='start')=>parts.push(
  `<text x="${x}" y="${y}" text-anchor="${align}" fill="${fill}" font-weight="${w}" font-size="${size}">${esc(s)}</text>`)
const stroke=(x,y,a,b,color,w=1,extra='')=>parts.push(
  `<path d="M${x.toFixed(2)},${y.toFixed(2)}L${a.toFixed(2)},${b.toFixed(2)}" stroke="${color}" stroke-width="${w}" ${extra}/>`)
const rightText=(y,s,size,c,w)=>text(right,y,s,size,c,w,'end')
const spots=[
  [134,'South bank'],[402,'Pont suspendu'],[779,'D 952'],[937,'Railway'],
  [1189,'Rue Falloux'],[1438,'Gambetta'],[1579,'Château']
]
const cap=50,clipped=data.some(x=>x.stats.worst>cap)
text(52,67,'The night drive to the château',45,ivory,650)
rightText(63,'LANGEAIS     /     23:30     /     RAIN',21,water,650)
text(54,111,'Longest frame interval every 5 m (ms)',24)
stroke(923,104,952,104,water,6)
text(964,111,'Within budget',21,ivory)
stroke(1154,104,1183,104,ember,6)
text(1195,111,'Over 16.67 ms',21,ivory)
for(const [m,title] of spots){
  text(x(m),177,title,21,ivory,600,m===134?'start':m>=1438?'end':'middle')
  stroke(x(m),191,x(m),204,line,2)
}
for(const [i,d] of data.entries()){
  const base=444+261*i,y=t=>base-Math.min(t,cap)*3.35
  text(52,base-196,d.backend,28,ivory,650)
  rightText(base-198,fmt(d.stats.late)+' late out of '+fmt(d.stats.frames)+'     /     Peak '+d.stats.worst.toFixed(1)+' ms',23,ivory,600)
  for(const [m] of spots)stroke(x(m),y(cap),x(m),base,line,1.25)
  for(const ms of [0,budget,budget*2,cap]){
    stroke(left,y(ms),right,y(ms),line,1.3)
    const s=ms===0?'0':ms===cap?(d.stats.worst>cap?'50+':'50'):ms===budget?'16.67':'33.33'
    text(left-16,y(ms)+6,s,19,ms===budget?ivory:sub,500,'end')
  }
  const wide=(right-left)/bins
  for(const [i,ms] of d.bars.entries()){
    const x0=left+wide*(i+.5)
    stroke(x0,base,x0,y(ms),ms>budget?ember:water,wide-.65)
    if(ms>cap)parts.push(`<path d="M${x0-6},${y(cap)+1}l6,-9l6,9z" fill="${ember}"/>`)
  }
  stroke(left,y(budget),right,y(budget),ivory,1.6,'stroke-dasharray="6 6"')
}
stroke(52,740,right,740,line,1.6)
text(52,782,output.join(' × ')+'   ·   '+quality.charAt(0).toUpperCase()+quality.slice(1)+'   ·   Chromium '+browser.split('.')[0],20)
rightText(782,clipped?'Peaks above 50 ms touch the top line. All intervals counted.':'All intervals counted, including camera changes.',20)
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Segoe UI,Arial,sans-serif"><rect width="100%" height="100%" fill="#0b202b"/>${parts.join('')}</svg>`
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'tour.svg'),svg)
const chrome=await chromium.launch({channel:'chromium',headless:true,args:['--disable-gpu']})
try{
  const page=await chrome.newPage({viewport:{width,height},deviceScaleFactor:1.5})
  await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0}svg{display:block}</style>'+svg)
  await page.screenshot({path:join(out,'tour.png')})
}finally{await chrome.close()}
console.log(data.map(s=>[s.backend,s.stats.late,s.stats.frames,s.stats.worst]))
