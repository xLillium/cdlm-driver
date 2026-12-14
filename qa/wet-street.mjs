import {PNG} from 'pngjs'
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'

// Compare the same finished frame with and without the negative film mask.
// The sky, RIVE and façades must not be changed away from ground pixels.
await inspect('wet-street',async({page,shot,log,out,width,height})=>{
  const draw=enabled=>page.evaluate(enabled=>{
    const {stage}=window.langeais
    stage.wetStreet.enabled.value=Number(enabled)
    stage.draw()
  },enabled)
  const frame=async label=>PNG.sync.read(await page.screenshot({path:out+'/'+label+'.png'})).data
  log.results=[]
  for(const name of ['at1466','at335nightrain','at400raincockpit','at1464nightrain',
        'at1488nightrainhood','at520rainphoto','thiersnightrain','at1498dusk']){
    await shot(name)
    await draw(false)
    const a=await frame(name+'-disabled')
    await draw(true)
    const b=await frame(name+'-reflected')
    let outside=0,changed=0,tail=0
    for(let i=0;i<a.length;i+=4){
      const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
      if(d<5)continue
      changed++
      const x=(i/4%width)/width,y=Math.floor(i/(4*width))/height
      if(y<.26)outside++
      if(y>.903&&Math.abs(x-.5)<.136&&b[i]-a[i]>14&&b[i]>b[i+1]*1.65)tail++
    }
    const row={name,changed,tail,outside}
    log.results.push(row)
    console.log(row)
  }
  for(const {name,changed,tail,outside} of log.results){
    assert.ok(outside<12,name+' reflected outside the street')
    if(!name.includes('rain'))assert.ok(changed<12,'Dry scene changed')
    else assert.ok(changed>width*height*.001,name+' missing wet surface')
    if(name==='at1464nightrain'||name==='at335nightrain')assert.ok(tail>width*height*.001,'Missing RIVE reflection')
    if(name==='at520rainphoto')assert.equal(tail,0,'Brake lights visible through the bonnet')
  }
})
