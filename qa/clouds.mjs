import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Select a clear or cloudy column on the same weather field, then
// compare the same view with and without attenuation of the direct beam.
await inspect('clouds',async({page,out,log,shot})=>{
  log.rows=[]
  for(const name of ['at335','at520dusk','at1466','motte','at335night','at335rain']){
    await shot(name)
    const result=await page.evaluate(async name=>{
      const g=window.langeais,{stage}=g,{camera,canvas,daylight}=stage
      const {atmosphere}=stage.optics,{clouds}=atmosphere
      const {paths,offset,weight}=clouds,{count,cell,map}=paths
      const {width:n,data}=map.image
      const j=Math.round((daylight.utc-paths.start)/paths.step)
      const origin=clouds.origin.clone()
      stage.time=0
      const eye=camera.position
      const pattern=y=>{
        const u=(y*offset.value.z+offset.value.x)*n
        const v=(y*offset.value.w+offset.value.y)*n
        return [u,v]
      }
      // Move the weather along both axes to centre a deep column over
      // the car. Search for a broad shadow with room for the entire view.
      clouds.update(stage,0,1)
      const sample=(x,z)=>data[(j*n+((z+n)%n))*n+((x+n)%n)]
      let best=-1,px=0,pz=0
      for(let z=0;z<n;z+=2)for(let x=0;x<n;x+=2){
        let s=0
        for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++)s+=sample(x+u,z+v)
        if(s>best){best=s;px=x;pz=z}
      }
      const [x0,z0]=pattern(eye.y)
      clouds.origin.x+=(px+.5-x0)*cell-eye.x
      clouds.origin.y+=(pz+.5-z0)*cell-eye.z
      atmosphere.progress=-1
      stage.update(0,stage.focus,g.weather)
      const paper=document.createElement('canvas')
      const w=paper.width=canvas.width,h=paper.height=canvas.height
      const ctx=paper.getContext('2d',{willReadFrequently:true})
      const read=async(active)=>{
        clouds.enabled=active;clouds.update(stage,0,1)
        if(stage.coach)stage.coach.last=-Infinity
        stage.water.image.frame=-500
        await new Promise(resolve=>requestAnimationFrame(resolve))
        stage.draw()
        ctx.drawImage(canvas,0,0)
        return {image:paper.toDataURL('image/jpeg',.92).split(',')[1],pixels:ctx.getImageData(0,0,w,h).data}
      }
      const a=await read(false),b=await read(true)
      clouds.origin.copy(origin)
      atmosphere.progress=-1
      let loss=0,total=0,dark=0,brighter=0,top=0
      for(let i=0;i<a.pixels.length;i+=4){
        const d=a.pixels[i+1]-b.pixels[i+1]
        loss+=d;total+=a.pixels[i+1]
        if(d>3)dark++
        if(d< -3)brighter++
        if(i<w*h*.4&&Math.abs(d)>3)top++
      }
      return {images:[a.image,b.image],strength:weight.value.y,change:loss/total,dark,brighter,top,index:j,count}
    },name)
    const {images,...row}=result
    for(const [i,image] of images.entries())writeFileSync(out+'/'+name+'-'+i+'.jpg',Buffer.from(image,'base64'))
    console.log(name,+row.strength.toFixed(3),+row.change.toFixed(3),row.dark,row.brighter)
    log.rows.push({name,...row})
    assert.ok(row.index>=0&&row.index<row.count)
    if(name.includes('rain')){
      assert.equal(row.strength,0)
      assert.equal(row.dark,0)
    }else{
      assert.ok(row.change>0&&row.dark>500,'Projected weather did not affect the scene')
      assert.ok(row.dark>row.brighter*4)
    }
  }
})
