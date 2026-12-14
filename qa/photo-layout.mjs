import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Frame the actual bodywork and tyre vertices behind the live controls.
// Check touch sizes and the longest dial text independently of screenshots.
const sizes=[[1920,1080],[1366,768],[822,625],[412,892],[844,390],[360,680],[320,568],[740,360]]
await inspect('photo-layout',async({page,out,shot,log})=>{
  await shot('at1466photo')
  log.layout=[]
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    const row=await page.evaluate(async()=>{
      const g=window.langeais,{stage,model,observation:o}=g
      const {camera}=stage
      stage.resize()
      const input={lookX:0,lookY:0,steer:0,gas:0,brake:0}
      for(let j=0;j<4;j++){
        g.render(.016,input)
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      const buttons=[...document.querySelectorAll('#photoStrip button,#photoStrip input')].filter(b=>b.offsetWidth>0)
      const bounds=()=>buttons.map(b=>b.getBoundingClientRect())
      const rects=bounds()
      const errors=[]
      for(const [i,r] of rects.entries()){
        const label=buttons[i].getAttribute('aria-label')||buttons[i].innerText
        if(r.left<-.2||r.top<-.2||r.right>innerWidth+.2||r.bottom>innerHeight+.2)errors.push([label,'offscreen',r.toJSON()])
        if(r.width<43.95||r.height<43.95)errors.push([label,'too small',r.toJSON()])
        for(const q of rects.slice(i+1)){
          if(Math.min(r.right,q.right)>Math.max(r.left,q.left)+.2&&Math.min(r.bottom,q.bottom)>Math.max(r.top,q.top)+.2)
            errors.push([label,'touch targets overlap'])
        }
      }
      const v=camera.position.clone()
      let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity
      model.root.updateMatrixWorld(true)
      model.native.traverseVisible(obj=>{
        const position=obj.geometry?.getAttribute('position')
        if(!obj.isMesh||!position||obj.isSkinnedMesh||!obj.layers.test(camera.layers))return
        for(let i=0;i<position.count;i++){
          v.fromBufferAttribute(position,i).applyMatrix4(obj.matrixWorld).project(camera)
          l=Math.min(l,v.x);r=Math.max(r,v.x);t=Math.max(t,v.y);b=Math.min(b,v.y)
        }
      })
      const left=(1+l)*.5*innerWidth,right=(1+r)*.5*innerWidth,top=(1-t)*.5*innerHeight,bottom=(1-b)*.5*innerHeight
      const fromHead=top-document.querySelector('#stillHead button').getBoundingClientRect().bottom
      const fromDials=document.querySelector('#dials small').getBoundingClientRect().top-bottom
      const body=[left,innerWidth-right,fromHead,fromDials].map(Math.round)
      if(!body.every(Number.isFinite))errors.push(['RIVE geometry missing'])
      const values={...o.still}
      Object.assign(o.still,{stop:9,mm:180,roll:-44.5,ev:-1.9,kelvin:8400,focus:173.6})
      o.viewfinder.values()
      for(const el of document.querySelectorAll('#dials button')){
        if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)errors.push([el.innerText,'clipped text'])
      }
      Object.assign(o.still,values)
      o.viewfinder.values()
      return {body,width:innerWidth,height:innerHeight,targets:buttons.length,errors}
    })
    log.layout.push(row)
    console.log(width,height,row.body,row.errors)
    await page.screenshot({path:out+'/'+width+'.jpg',quality:94})
  }
  for(const row of log.layout){
    assert.deepEqual(row.errors,[])
    assert.ok(Math.min(...row.body)>=0,row.width+' x '+row.height+' default framing intersects the controls or the screen edge')
  }
})
