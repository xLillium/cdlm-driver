import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {DriveSynth} from '../src/sound/synth.js'
import {db,writeWav} from './audio-utils.mjs'
import assert from 'node:assert/strict'

// One uninterrupted encounter on the real road and its normal traffic seed.
// Frame stepping lets the offline stereo mix run on the simulation clock.
// Use QA_CONTACT=1 to check the camera moves without making a movie.
const contact=process.env.QA_CONTACT==='1'
const rate=48000,fps=60,length=fps*12
const cuts=[
  [0,[1.91,.73,5.08],[.09,.815,.43],[1.18,.88,4.06],[.035,.614,.53],32],
  [192,'bonnet'],
  [322,[-1.28,.77,3.81],[-.54,.765,.89],[-1.07,.63,4.54],[-.18,.74,.93],34],
  [469,[1.31,1.04,-4.66],[0,.59,-.91],[1.78,.74,-5.83],[.045,.76,-1.37],31],
  [589,[.69,1.08,5.17],[.09,.83,-1.01],[.3,1.53,6.93],[.095,1.22,-3.76],36]
]
await inspect('night-film',async({page,out,log,shot,width,height})=>{
  const frames=[]
  await page.exposeFunction('saveShot',(index,jpg)=>{
    writeFileSync(out+'/'+String(index).padStart(4,'0')+'.jpg',Buffer.from(jpg,'base64'))
    frames.push(index)
  })
  await page.evaluate(()=>{window.langeais.hold=true})
  await shot('bridgenightrainclean')
  const rows=await page.evaluate(async({length,cuts,fps,contact})=>{
    const g=window.langeais,{stage,model,car,traffic,cam,sound}=g
    const {camera,canvas}=stage
    stage.time=0;stage.optics.atmosphere.progress=-1
    stage.coach.last=-Infinity
    const input={steer:0,gas:0,brake:0,hand:0,lookX:0,lookY:0}
    const ordinary=cam.driving.bind(cam)
    let frame=0
    const rows=[]
    cam.driving=(...args)=>{
      const i=cuts.findLastIndex(([start])=>frame>=start)
      const [from,a,b,c,d,angle]=cuts[i]
      if(a==='bonnet'){
        cam.mode=1
        if(frame===from)cam.reset()
        ordinary(...args)
        return
      }
      cam.mode=0
      const end=cuts[i+1]?.[0]??length
      const u=(frame-from)/(end-from-1),k=.3*u+.7*u*u*(3-2*u)
      const pose=(a,b)=>a.map((v,j)=>v+(b[j]-v)*k)
      const eye=model.root.position
      const co=Math.cos(car.yaw),si=Math.sin(car.yaw)
      const world=([x,y,z])=>[eye.x+x*co+z*si,eye.y+y,eye.z-x*si+z*co]
      camera.position.set(...world(pose(a,c)))
      camera.lookAt(...world(pose(b,d)))
      camera.fov=angle;camera.near=.086
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
    }
    for(let i=0;i<8;i++){g.arrange(0,input);stage.draw()}
    for(;frame<length;frame++){
      const t=frame/fps
      input.gas=Math.max(0,Math.min(.78,(t-4.91)*1.05,(11.5-t)*.94))
      for(let j=0;j<2;j++){
        g.rail.step(g.playTime)
        traffic.step(car,stage.wetness,true)
        car.step(input,stage.wetness,traffic.near)
        g.nav.step(1/120)
        g.playTime+=1/120
      }
      g.arrange(1/fps,input)
      stage.draw()
      const f={type:'drive',speed:Math.abs(car.speed),throttle:car.throttle,gear:car.gear,
        rpm:car.rpm,reverse:false,cabin:0,hood:+(cam.mode===1),park:false,
        skid:car.skid,rough:car.rough,cobbles:0,bridge:1,rain:stage.rain,night:stage.hour,
        wet:stage.wetness,cover:stage.shower.shelter,sweep:0}
      sound.acoustics.update(g,f,1/fps)
      rows.push({f:structuredClone(f),time:t,s:g.tour.nearest(car.x,car.z).s,
        lights:stage.passing.count.value,collisions:car.collisions,road:car.road?.way.name})
      if(!contact||frame%24===0||frame===length-1||cuts.some(c=>Math.abs(frame-c[0])<2)){
        await window.saveShot(frame,canvas.toDataURL('image/jpeg',.98).split(',')[1])
      }
      if(!(frame%4))await new Promise(resolve=>requestAnimationFrame(resolve))
    }
    return rows
  },{length,cuts,fps,contact})
  log.cuts=cuts
  log.ride=rows.filter((_,i)=>!(i%30)||i===length-1)
  log.frames=frames
  console.log(frames.length,'stills',width,height,'end',rows.at(-1).s.toFixed(2),rows.at(-1).road)
  assert.ok(rows.every(r=>!r.collisions&&r.road==='Pont suspendu de Langeais'))
  assert.ok(rows.some(r=>r.lights>0))
  const count=rate/fps,synth=new DriveSynth(rate)
  const left=new Float32Array(length*count),right=new Float32Array(length*count)
  const output=Array.from({length:8},(_,i)=>Array.from({length:i<3?2:1},()=>new Float32Array(count)))
  const pan=new Float32Array(5)
  let gear=1
  for(const [i,{f}] of rows.entries()){
    if(f.gear!==gear){
      synth.message({type:'hit',kind:'shift',power:Math.sign(f.gear-gear)})
      gear=f.gear
    }
    synth.message(f)
    synth.render(output)
    for(let j=0;j<count;j++){
      const n=i*count+j,fade=Math.min(1,n/(rate*.2),(left.length-1-n)/(rate*.5))
      let a=output[0][0][j]*.82+output[1][0][j]*.97+output[2][0][j]*3.57
      let b=output[0][1][j]*.82+output[1][1][j]*.97+output[2][1][j]*3.57
      for(const [k,v] of f.voices.entries()){
        const side=v.x/Math.sqrt(4+v.x*v.x+v.z*v.z)
        pan[k]+=(side-pan[k])*.0016
        const sample=output[k+3][0][j]*(k===2?.55:1.75)
        a+=sample*Math.sqrt(.5-.5*pan[k])
        b+=sample*Math.sqrt(.5+.5*pan[k])
      }
      left[n]=a*fade
      right[n]=b*fade
    }
  }
  const peak=Math.max(db(left).peak,db(right).peak)
  const trim=Math.min(2,10**((-.98-peak)/20))
  for(let i=0;i<left.length;i++){left[i]*=trim;right[i]*=trim}
  log.audio=[db(left),db(right)]
  console.log(log.audio)
  assert.ok(log.audio.every(ch=>ch.peak<-.3&&ch.rms>-40))
  writeWav(out+'/crossing.wav',rate,left,right)
  if(contact)return
  assert.equal(frames.length,length)
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),
    '-i',out+'/%04d.jpg','-i',out+'/crossing.wav','-frames:v',String(length),
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-color_trc','bt709','-color_primaries','bt709','-colorspace','bt709',
    '-c:v','libx264','-preset','medium','-crf','19','-maxrate','27M','-bufsize','39M',
    '-threads','6','-c:a','aac','-b:a','224k',
    '-movflags','+faststart',out+'/crossing.mp4'],{windowsHide:true,stdio:'inherit'})
  assert.equal(result.status,0)
  // Silent excerpt for the release page, cut from the same crossing.
  const clip=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',
    '-framerate',String(fps),'-start_number','222','-i',out+'/%04d.jpg',
    '-vf','fps=20,scale=800:450:flags=lanczos,format=yuv420p',
    '-frames:v','70','-c:v','libwebp_anim','-quality','82','-loop','0',out+'/passing.webp'],
    {windowsHide:true,stdio:'inherit'})
  assert.equal(clip.status,0)
})
