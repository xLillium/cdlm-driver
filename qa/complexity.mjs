// Profile the submissions from the existing Three.js renderer, including
// the solar and reflection passes. This module never runs in the game.
import {chromium} from 'playwright'
import fs from 'node:fs'
const env=process.env
const out=env.QA_OUT||'qa/tmp/complexity'
fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
page.on('pageerror',err=>errors.push(err.stack))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
  await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&'+(env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:85000})
  const fail=await page.evaluate(()=>window.loadError)
  if(fail)throw Error(fail)
  const list=process.argv.slice(2)
  for(const name of (list.length?list:['at0','at335','at618','at1466','motte'])){
    const result=await page.evaluate(async name=>{
      const g=window.langeais,{stage}=g,{renderer}=stage
      await g.setShot(name)
      const rows=[],backend=renderer.backend
      const draw=backend.draw
      try{
        backend.draw=function(ro,info,...args){
          const q=ro.object
          const a=info.render.triangles
          const value=draw.call(this,ro,info,...args)
          const b=info.render.triangles
          let top=q
          while(top.parent&&top.parent!==stage.scene&&top.parent!==stage.survey)top=top.parent
          const cam=ro.camera
          const pass=cam===stage.camera?'main':cam===stage.sun.shadow.camera?'sun':
            cam===stage.water?.image.eye?'water':cam.name||cam.type
          const landmark=stage.landmarks.find(l=>l.high===top||l.low===top)
          let group=top===g.model.root?'RIVE':landmark?landmark.name+(landmark.low===top?' LOD':''):
            top===q&&q.userData?.layer?q.name.split(' / ')[0]+' '+q.userData.layer:
            q.name.startsWith('Lisière')?'trees':q.name.startsWith('Langeais ·')?'hedges':top.name||q.name||top.type
          rows.push({pass,name:q.name,group,material:ro.material?.name||ro.material?.type,k:q.count||1,tris:b-a})
          return value
        }
        if(stage.water)stage.water.image.frame=-500
        stage.draw()
      }finally{backend.draw=draw}
      const by={}
      for(const row of rows){
        const {group,pass,tris}=row
        const d=by[pass]??={}
        const item=d[group]??={n:0,tris:0}
        item.n++;item.tris+=tris
      }
      return {device:stage.backend,rows,by,stats:stage.stats}
    },name)
    fs.writeFileSync(out+'/'+name+'.json',JSON.stringify(result,null,2))
    for(const [pass,q] of Object.entries(result.by)){
      const rows=Object.entries(q).sort((a,b)=>b[1].tris-a[1].tris)
      const t=rows.reduce((s,[,v])=>s+v.tris,0)
      const d=rows.reduce((s,[,v])=>s+v.n,0)
      if(t<400)continue
      console.log(name,pass,t+'t',d+'d',rows.slice(0,8).map(([k,v])=>k+' '+Math.round(v.tris/1000)+'k / '+v.n).join(' · '))
    }
  }
}finally{await browser.close()}
if(errors.length){console.log(errors.slice(0,3));process.exitCode=1}
