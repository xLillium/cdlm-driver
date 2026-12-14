import {build} from 'esbuild'
import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {filmSound} from './film-sound.mjs'
import assert from 'node:assert/strict'

// Two moving takes on the mapped route, each photographed from two angles.
// Ordinary steering, tyres and 120 Hz physics. The sky clock is accelerated.
// Frame-by-frame capture is separate from the real-time drive benchmarks.
const contact=process.env.QA_CONTACT==='1'
const rate=48000,fps=60
const legs=[
  {from:289,pace:.784,roll:60,clock:[9+20/60,17.74],shots:[
    [0,[-2.65,.83,-5.22],[.1,.68,-.38],[-1.28,1.14,-4.69],[.08,.696,-.16],33],
    [167,[.54,1.41,5.92],[.08,1.39,-1.47],[-1.33,2.38,7.44],[.04,1.18,-.71],44]
  ]},
  {from:1433,pace:.469,roll:80,clock:[17.74,20.64],rain:216,shots:[
    [0,[.28,2.01,6.76],[0,1.59,-.76],[-.6,1.67,6.15],[.16,1.36,-1.64],48],
    [213,[-1.42,1.11,5.62],[.24,1.118,-.05],[-.27,1.76,7.94],[.11,1.86,-2.16],47]
  ]}
]
const duration=7*fps
const code=await build({entryPoints:['qa/pilot.mjs'],bundle:true,format:'iife',globalName:'roadTest',write:false})
await inspect('colour-film',async({page,out,log,shot,width,height})=>{
  assert.deepEqual([width,height],[1920,1080])
  const frames=[]
  await page.exposeFunction('saveShot',(index,jpg)=>{
    writeFileSync(out+'/'+String(index).padStart(4,'0')+'.jpg',Buffer.from(jpg,'base64'))
    frames.push(index)
  })
  await page.addScriptTag({content:code.outputFiles[0].text})
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.settings.hud=false;g.settings.traffic=false
    g.cam.original=g.cam.driving
  })
  const rows=[]
  for(const [index,leg] of legs.entries()){
    await page.evaluate(()=>{
      const g=window.langeais
      g.cam.driving=g.cam.original
      g.weather.utc=undefined
    })
    await shot('at'+leg.from+'clean')
    const samples=await page.evaluate(async({index,leg,duration,fps,contact})=>{
      const g=window.langeais,{stage,model,car,traffic,cam,sound}=g
      const {camera,canvas}=stage
      const pilot=roadTest.pilot(g.tour,car,leg.pace,leg.from)
      const input={steer:0,gas:0,brake:0,hand:0,lookX:0,lookY:0}
      const step=()=>{
        for(let j=0;j<2;j++){
          g.rail.step(g.playTime)
          traffic.step(car,stage.wetness,false)
          Object.assign(input,pilot(stage.wetness,traffic.near))
          car.step(input,stage.wetness,traffic.near)
          g.nav.step(1/120)
          g.playTime+=1/120
        }
      }
      for(let j=0;j<leg.roll;j++)step()
      g.weather.utc=leg.clock[0];stage.resetTime(g.weather)
      stage.time=0;stage.optics.atmosphere.progress=-1;stage.coach.last=-Infinity
      let frame=0
      const rows=[]
      cam.driving=()=>{
        const i=leg.shots.findLastIndex(([start])=>frame>=start)
        const [from,a,b,c,d,angle]=leg.shots[i]
        const end=leg.shots[i+1]?.[0]??duration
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
      for(;frame<duration;frame++){
        step()
        const t=frame/(duration-1)
        const blend=index===0?t*(1.71-.71*t):t*(.571+.429*t)
        g.weather.utc=leg.clock[0]+blend*(leg.clock[1]-leg.clock[0])
        if(frame===leg.rain)g.weather.rain=1
        g.arrange(1/fps,input)
        stage.draw()
        const f={type:'drive',speed:Math.abs(car.speed),throttle:car.throttle,gear:car.gear,
          rpm:car.rpm,reverse:false,cabin:0,hood:0,park:false,
          skid:car.skid,rough:car.rough,cobbles:0,bridge:0,rain:stage.rain,night:stage.hour,
          wet:stage.wetness,cover:stage.shower.shelter,sweep:0}
        for(const wheel of car.wheels){
          if(wheel?.bridge)f.bridge+=.25
          if(wheel?.cobbles)f.cobbles+=.25
        }
        sound.acoustics.update(g,f,1/fps)
        rows.push({f:structuredClone(f),s:input.s,off:input.off,utc:stage.daylight.utc,
          collisions:car.collisions,road:car.road?.way.name})
        if(!contact||frame%24===0||frame===duration-1||leg.shots.some(c=>Math.abs(frame-c[0])<2)){
          await window.saveShot(index*duration+frame,canvas.toDataURL('image/jpeg',.98).split(',')[1])
        }
        if(!(frame%4))await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      return rows
    },{index,leg,duration,fps,contact})
    console.log(samples[0].road,samples[0].s.toFixed(2),samples.at(-1).s.toFixed(2),
      samples.at(-1).road,'max offset',Math.max(...samples.map(r=>r.off)))
    rows.push(...samples)
  }
  log.legs=legs;log.fps=fps;log.frames=frames.length
  log.ride=rows.filter((_,i)=>!(i%30)||i%duration===duration-1)
  assert.ok(rows.every(r=>!r.collisions&&r.off<1))
  assert.ok(rows.at(-1).f.rain>.9)
  assert.equal(rows.length,2*duration)
  filmSound(out+'/drive.wav',rows,log,rate,fps)
  if(contact)return
  assert.deepEqual(frames,Array.from({length:rows.length},(_,i)=>i))
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),
    '-i',out+'/%04d.jpg','-i',out+'/drive.wav','-frames:v',String(rows.length),
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-color_trc','bt709','-color_primaries','bt709','-colorspace','bt709',
    '-c:v','libx264','-preset','medium','-crf','18','-maxrate','27M','-bufsize','39M',
    '-threads','6','-c:a','aac','-b:a','224k',
    '-movflags','+faststart',out+'/Langeais-0.6.0-Bleu-paon.mp4'],{windowsHide:true,stdio:'inherit'})
  assert.equal(result.status,0)
})
