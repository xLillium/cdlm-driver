// Compare the finished view with and without water rejection. Render the
// very same frozen pose twice so changes in vegetation and traffic do not
// mask a missing reflection. Save any changed pairs for inspection.
import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

await inspect('river',async ({page,out,log,shot})=>{
  const shots=process.argv.slice(2)
  const standard=shots.length===0
  if(standard){
    shots.push('at0','at195','at335','at481','at615','at710','at920','at1010','gare','bus','mairie')
    for(let i=1040;i<=1330;i+=8)shots.push('at'+i)
    for(let i=1434;i<=1492;i+=2)shots.push('at'+i)
    for(let i=1185;i<=1245;i+=3)shots.push('at'+i+'cockpit')
    for(let i=715;i<=1150;i+=9)shots.push('at'+i+'hood')
    shots.push('at1200cockpitrain','at1210nightraincockpit','at1215duskcockpit',
      'at1010cockpit','at520nightrain','at710photo','at335cockpit','at920photo','at1448night')
  }
  const results=log.rows=[]
  for(const name of shots){
    await shot(name)
    const row=await page.evaluate(async ()=>{
      const {stage}=window.langeais,{water,canvas}=stage
      const {width:w,height:h}=canvas
      async function render(){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        water.image.frame=-500
        stage.draw()
        return water.image.strength.value>0
      }
      function read(){
        const frame=document.createElement('canvas')
        frame.width=w;frame.height=h
        const ctx=frame.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(canvas,0,0)
        return {image:ctx.getImageData(0,0,w,h).data,frame}
      }
      const used=await render()
      const row={used,h:water.level.value.x}
      if(used)return row
      const visible=water.view.visible,b=read()
      try{
        water.view.visible=()=>true
        if(!await render())return row
        const a=read()
        let changed=0,peak=0,total=0
        for(let i=0;i<a.image.length;i+=4){
          const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]))
          total+=a.image[i+1]
          if(d>peak)peak=d
          if(d>3)changed++
        }
        if(total<w*h)throw Error('Empty frame')
        Object.assign(row,{rejected:true,changed,peak})
        if(changed>12)row.images=[a.frame.toDataURL(),b.frame.toDataURL()]
        return row
      }finally{water.view.visible=visible}
    })
    if(row.images){
      console.log('Inspect',name,row.changed,row.peak)
      for(const [i,image] of row.images.entries()){
        writeFileSync(out+'/'+name+(i?'-after.png':'-before.png'),Buffer.from(image.split(',')[1],'base64'))
      }
      delete row.images
    }
    results.push({name,...row})
  }
  const rejected=results.filter(s=>s.rejected)
  console.log(results.length,'views,',results.filter(r=>r.used).length,'with planar reflections,',
    rejected.length,'hidden views saved,',rejected.reduce((v,r)=>v+r.changed,0),'pixels over 3 levels')
  writeFileSync(out+'/results.json',JSON.stringify({results,errors:log.errors},null,2))
  if(standard){
    assert.ok(rejected.length>=20,'The rivers should be hidden by the levee or out of view in town')
    for(const name of ['at195','at335','at481','at1448']){
      assert.ok(results.find(s=>s.name===name)?.used,name+' should see a reflection')
    }
    for(const name of ['at1010','at1200cockpit','at1206cockpit','at1215cockpit']){
      assert.ok(results.find(s=>s.name===name)?.rejected,name+' should be screened by the embankment')
    }
  }
  assert.ok(rejected.every(s=>s.changed<=12),'A visible reflection was culled')
})
