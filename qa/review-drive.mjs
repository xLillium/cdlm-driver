import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {deviceReport} from './gpu-samples.mjs'

const read=file=>JSON.parse(readFileSync(file,'utf8'))
const ms=x=>x.toFixed(1)+'ms'
function timeline(file){
  if(!existsSync(file))return ()=>[]
  const {records}=read(file)
  const threads=new Map(),ends=new Map(),tasks=[]
  for(const item of records){
    if(item.name==='thread_name')threads.set(item.tid,item.args.name)
    if(item.name.startsWith('drive:'))ends.set(+item.name.slice(6),item.ts)
    if(item.dur>5000)tasks.push(item)
  }
  return (frame,interval)=>{
    const end=ends.get(frame)
    if(!end)return []
    const begin=end-interval*1000
    // Use overlaps as evidence. These tasks may run concurrently.
    return tasks.filter(r=>r.ts<end&&r.ts+r.dur>begin)
      .sort((a,b)=>b.dur-a.dur).slice(0,3).map(r=>{
        const origin=r.args.src_func||r.name
        return (threads.get(r.tid)||r.tid)+' '+origin+' '+ms(r.dur*.001)
      })
  }
}
function review(dir){
  const drive=read(join(dir,'drive.json'))
  const {fields,records,stats,output,end,budget,eager,prior}=drive
  const inspect=timeline(join(dir,'timeline.json'))
  const ix=k=>fields.indexOf(k)
  const slow=[]
  let t=0,submitted=0,delayed=0
  for(const [i,row] of records.entries()){
    const interval=row[ix('ms')]
    t+=interval
    if(interval<=budget)continue
    const before=records[i-1]
    const cost=before?.[ix('cpu')]??0
    const gap=row[ix('betweenLoops')]
    if(cost>budget)submitted++
    if(gap>budget)delayed++
    slow.push({interval,cost,gap,t,time:row[ix('cpu')],frame:row[ix('frame')],metres:row[ix('metres')],calls:before?.[ix('draws')]})
  }
  console.log(dir,end.backend,output.join('×'),end.quality,eager?'diagnostic GPU startup':prior?'second load':'first load')
  console.log(stats.frames+' frames, '+stats.avgFps+' fps, '+stats.late+' late. Previous callback above budget in '+submitted+', idle gap above budget in '+delayed+'.')
  deviceReport(drive)
  const rows=slow.sort((a,b)=>b.interval-a.interval).slice(0,Number(process.env.QA_TOP||10))
  for(const {interval,cost,gap,time,t,frame,metres,calls} of rows){
    const tasks=inspect(frame,Math.max(interval,cost+gap)+time)
    console.log((t/1000).toFixed(2)+'s',metres+'m',ms(interval),'previous '+ms(cost),'gap '+ms(gap),calls+' draws',tasks.join(' / '))
  }
}
const dirs=process.argv.slice(2)
for(const dir of dirs.length?dirs:['qa/tmp/drive'])review(dir)
