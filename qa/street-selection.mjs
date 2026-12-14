import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Both selectors see the same renderer frustum, live LOD owners, wall cones
// and immutable index buffers. Check the sort origin as well as every range.
await inspect('street-selection',async({page,log})=>{
  log.result=await page.evaluate(async()=>{
    const game=window.langeais,{stage}=game,{camera}=stage
    const backups=[],errors=[],rows=[]
    const {visibility}=stage
    let row
    for(const mesh of stage.views){
      const {geometry,runs}=mesh
      if(!runs?.sight)continue
      const {sight}=runs
      const exact=mesh.intersectsFrustum,reuse=sight.reuse
      const starts=runs.starts.slice(),counts=runs.counts.slice()
      const centre=geometry.boundingSphere.center.clone()
      sight.reuse=function(...args){
        const result=reuse.apply(this,args)
        if(result)row.retained++
        return result
      }
      mesh.intersectsFrustum=function(frustum){
        const answer=exact.call(mesh,frustum)
        const n=runs.count
        centre.copy(geometry.boundingSphere.center)
        starts.set(runs.starts.subarray(0,n))
        counts.set(runs.counts.subarray(0,n))
        runs.sight=null
        const truth=exact.call(mesh,frustum)
        runs.sight=sight
        row.selectors++
        row.ranges+=runs.count
        let same=n===runs.count&&answer===truth&&(!truth||centre.equals(geometry.boundingSphere.center))
        for(let i=0;i<n&&same;i++)same=starts[i]===runs.starts[i]&&counts[i]===runs.counts[i]
        if(!same){
          row.differences++
          if(errors.length<10)errors.push([row.name,mesh.name,visibility.revision,n,runs.count])
        }
        return truth
      }
      backups.push(()=>{mesh.intersectsFrustum=exact;sight.reuse=reuse})
    }
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
    try{
      for(const name of ['at0','at335','at520nightrain','at1180raincockpit','at1426nightrain','at1466',
        'thiersnightrain','cinema','mairie','motte','mottewalk','at517rainphoto','at1485']){
        row={name,selectors:0,ranges:0,retained:0,differences:0}
        rows.push(row)
        await game.setShot(name)
        const origin=camera.position.clone(),focus=stage.focus.clone()
        const yaw=camera.rotation.y,fov=camera.fov
        for(let i=0;i<60;i++){
          await tick()
          camera.position.copy(origin)
          camera.position.x+=i*.068
          camera.position.z-=i*.073
          camera.position.y+=Math.sin(i*.27)*.173
          camera.rotation.y=yaw+.003*i+(i>=37?1.9:0)
          camera.fov=i<32?fov:fov*.66
          camera.updateProjectionMatrix()
          if(i%11===7){
            focus.x+=.7
            stage.update(.014,focus,game.weather)
          }
          visibility.enabled=i!==19
          stage.draw()
        }
        camera.fov=fov;camera.updateProjectionMatrix()
      }
    }finally{
      visibility.enabled=true
      for(const restore of backups)restore()
    }
    return {rows,errors}
  })
  const {rows,errors}=log.result
  const sum=k=>rows.reduce((s,v)=>s+v[k],0)
  console.log(rows.length,'views',sum('selectors'),'surface checks',sum('retained'),'reused',sum('ranges'),
    'ranges compared',sum('differences'),'differences')
  assert.ok(sum('retained')>sum('selectors')*.4)
  assert.deepEqual(errors,[])
})
