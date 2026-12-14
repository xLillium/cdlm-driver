import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Sample the full drift of the title camera. Use the actual model and all
// four tyre outlines, since a generic box extends beyond the curved nose.
const sizes=[[1920,1080],[2112,891],[1366,768],[1270,956],[1180,828],[987,815],[968,629],[900,750],[899,702],
  [912,896],[820,1180],[768,1024],[570,640],[576,556],[412,892],[390,844],[320,568],
  [932,430],[844,390],[740,360],[667,375],[640,360],[568,320]]

await inspect('title',async({page,out,shot,log})=>{
  await shot('title')
  log.layout=[]
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    const row=await page.evaluate(async()=>{
      const g=window.langeais,{stage,model,cam}=g
      const {camera}=stage
      stage.resize()
      const input={lookX:0,lookY:0,steer:0,gas:0,brake:0}
      g.sceneTime=0
      for(let j=0;j<3;j++){
        g.render(.016,input)
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      const buttons=[...document.querySelectorAll('#welcome button,#utility button')].filter(b=>b.offsetWidth>0)
      const title=document.querySelector('#welcome .title').getBoundingClientRect()
      const rects=buttons.map(b=>b.getBoundingClientRect()),errors=[]
      const line=document.querySelector('#welcome .eyebrow')
      if(line.offsetHeight>parseFloat(getComputedStyle(line).lineHeight)*1.5)errors.push(['Wrapped location'])
      for(const [i,r] of rects.entries()){
        const label=buttons[i].getAttribute('aria-label')||buttons[i].innerText
        if(r.left<-.2||r.top<-.2||r.right>innerWidth+.2||r.bottom>innerHeight+.2)errors.push([label,'offscreen'])
        if(r.width<43.95||r.height<43.95)errors.push([label,'too small'])
        for(const q of rects.slice(i+1)){
          if(Math.min(r.right,q.right)>Math.max(r.left,q.left)+.2&&Math.min(r.bottom,q.bottom)>Math.max(r.top,q.top)+.2)
            errors.push([label,'touch targets overlap'])
        }
      }
      const v=camera.position.clone(),vp=camera.matrixWorld.clone(),proj=vp.clone()
      const car=[Infinity,-Infinity,Infinity,-Infinity]
      const points=[]
      model.native.traverseVisible(obj=>{
        const position=obj.geometry?.getAttribute('position')
        if(!obj.isMesh||!position||obj.isSkinnedMesh||!obj.layers.test(camera.layers))return
        points.push([position,obj.matrixWorld])
      })
      for(let u=0;u<16;u++){
        cam.beauty(model,u*7.5)
        camera.updateMatrixWorld()
        vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
        for(const [position,matrix] of points){
          proj.multiplyMatrices(vp,matrix)
          for(let i=0;i<position.count;i++){
            v.fromBufferAttribute(position,i).applyMatrix4(proj)
            car[0]=Math.min(car[0],v.x)
            car[1]=Math.max(car[1],v.x)
            car[2]=Math.min(car[2],v.y)
            car[3]=Math.max(car[3],v.y)
          }
        }
      }
      const [l,r,b,t]=car
      const left=(1+l)*.5*innerWidth,right=(1+r)*.5*innerWidth,top=(1-t)*.5*innerHeight,bottom=(1-b)*.5*innerHeight
      const side=Math.max(title.top-bottom,title.left-right)
      const head=document.querySelector('#welcome .brand').getBoundingClientRect().bottom
      const body=[left,innerWidth-right,top-head,innerHeight-bottom,side].map(Math.round)
      if(!body.every(Number.isFinite))errors.push(['RIVE geometry missing'])
      cam.beauty(model,0)
      camera.updateMatrixWorld()
      return {width:innerWidth,height:innerHeight,targets:buttons.length,body,errors,utc:stage.daylight.utc}
    })
    log.layout.push(row)
    console.log(width,height,row.body,row.errors.length?row.errors:'')
    await page.screenshot({path:out+'/'+width+'.jpg',quality:94})
  }
  await page.setViewportSize({width:1920,height:1080})
  const handoff=await page.evaluate(()=>{
    const g=window.langeais,{stage}=g
    g.action('accept')
    g.render(1/60,{lookX:0,lookY:0})
    return {utc:stage.daylight.utc,state:g.state,position:[g.car.x,g.car.z],clock:g.weather.utc}
  })
  log.handoff=handoff
  assert.equal(handoff.state,'play')
  assert.equal(handoff.clock,undefined)
  assert.ok(Math.abs(handoff.utc-(9+20/60))<.001,'Day does not begin in morning light')
  for(const row of log.layout){
    assert.ok(Math.abs(row.utc-17.05)<.001,'Title light changed')
    assert.deepEqual(row.errors,[])
    assert.ok(Math.min(...row.body)>=0,row.width+' x '+row.height+' default framing intersects the controls or the screen edge')
  }
})
