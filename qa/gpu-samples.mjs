import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'

// Optional, machine-wide diagnostics. Keep the sampler outside the page,
// and use the source timestamps because a pipe may deliver lines in bursts.
export function gpuSamples(){
  const columns='timestamp,index,temperature.gpu,clocks.gr,clocks.mem,utilization.gpu,power.draw,memory.used,utilization.memory'
  const child=spawn('nvidia-smi',['--query-gpu='+columns,'--format=csv,nounits,noheader','-lms','500'],
    {windowsHide:true,stdio:['ignore','pipe','pipe']})
  const values=[],messages=[]
  const stop=()=>{if(child.pid&&child.exitCode===null&&!child.killed)child.kill()}
  process.once('exit',stop)
  const closed=new Promise(resolve=>{
    child.once('error',e=>messages.push(e.message))
    child.once('close',resolve)
  })
  child.stderr.setEncoding('utf8')
  child.stderr.on('data',t=>messages.push(t.trim()))
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity})
  lines.on('line',line=>{
    const col=line.split(',').map(s=>s.trim())
    const epoch=Date.parse(col[0].replaceAll('/','-').replace(' ','T'))
    if(!Number.isFinite(epoch)||col.length!==9)return
    values.push([epoch,...col.slice(1).map(s=>Number.isFinite(+s)?+s:null)])
  })
  return async()=>{
    stop()
    await closed
    process.removeListener('exit',stop)
    return {columns:['ms','index','celsius','MHz','memoryMHz','utilization','watts','MiB','memoryUtilization'],values,messages}
  }
}

export function deviceReport(drive){
  const {card,firstMs,records,budget}=drive
  if(!card)return
  if(card.messages.length)console.log(card.messages.join(' '))
  const devices=new Set(card.values.map(r=>r[1]))
  if(!devices.size){console.log('No GPU telemetry samples');return}
  if(!records?.length||!Number.isFinite(firstMs))return
  const rows=[]
  let t=firstMs
  for(const [ms] of records){
    t+=ms
    rows.push({t,ms})
  }
  const summary=a=>{
    const p=a.filter(Number.isFinite).sort((a,b)=>a-b)
    return p.length?[p[0],p[Math.floor(p.length/2)],p.at(-1)].join('/'):'—'
  }
  for(const device of devices){
    const samples=card.values.filter(r=>r[1]===device&&r[0]>=firstMs&&r[0]<t)
    console.log('GPU',device,'whole-device min/median/max •',samples.length,'samples')
    for(let s=firstMs;s<t;s+=15000){
      const inBand=t=>t>=s&&t<s+15000
      const slice=rows.filter(v=>inBand(v.t)),a=samples.filter(r=>inBand(r[0]))
      if(!slice.length||!a.length)continue
      const time=((s-firstMs)/1000).toFixed(0)+'s'
      console.log(time,slice.filter(v=>v.ms>budget).length+'/'+slice.length,'late',
        ...[5,3,2,7].map(i=>card.columns[i]+' '+summary(a.map(r=>r[i]))))
    }
  }
}
