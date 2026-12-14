import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {Motor} from '../src/sound/motor.js'
import {Weather} from '../src/sound/weather.js'
import {db,writeWav} from './audio-utils.mjs'
import assert from 'node:assert/strict'

// Fixed-clock capture only. Frame pacing is measured separately in drivetime.
// Set QA_CONTACT=1 to export a contact sheet's worth of frames without FFmpeg.
const contact=process.env.QA_CONTACT==='1'
const rate=48000,fps=60,seconds=13
const length=seconds*fps
const cuts=[
  [0,[-1.21,1.08,2.24],[-.64,.72,1.58],[-.88,1.18,2.25],[-.22,.73,1.49],31],
  [210,[-1.63,.69,.32],[-.85,.495,.04],[-1.9,.8,.83],[-.86,.52,.11],31],
  [414,[-.29,1.18,2.53],[.09,.72,1.42],[-.77,1.27,2.48],[.055,.73,1.45],27],
  [546,[-1.42,.97,2.93],[-.18,.64,1.58],[-3.14,1.09,4.96],[0,.85,.39],30]
]
await inspect('vernis-film',async({page,out,log,shot,width,height})=>{
  const count=rate/fps,motor=new Motor(rate),sky=new Weather(rate)
  const left=new Float32Array(count*length),right=new Float32Array(left.length)
  const a=new Float32Array(count),b=new Float32Array(count)
  let frames=0
  await page.exposeFunction('saveShot',(index,jpg)=>{
    writeFileSync(out+'/'+String(index).padStart(4,'0')+'.jpg',Buffer.from(jpg,'base64'))
    frames++
  })
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.settings.hud=false;g.settings.traffic=false
  })
  await shot('at780')
  const rows=await page.evaluate(async({cuts,fps,length,contact})=>{
    const g=window.langeais,{stage,weather,model,car}=g
    const {camera,canvas,paintRain}=stage
    const pose=g.tour.at(780),c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
    const p=model.root.position
    const world=([x,y,z])=>[p.x+x*c-z*s,p.y+y,p.z-x*s-z*c]
    const input={lookX:0,lookY:0,steer:0,brake:0,gas:0}
    weather.utc=17.29;stage.time=0;stage.resetTime(weather)
    g.lightSwitch=false;stage.optics.atmosphere.progress=-1
    if(stage.coach)stage.coach.last=-Infinity
    let frame=0
    const rows=[]
    g.cam.driving=()=>{
      const i=cuts.findLastIndex(([start])=>frame>=start)
      const [from,a,b,c,d,angle]=cuts[i]
      const to=cuts[i+1]?.[0]??length
      const t=(frame-from)/(to-from-1),k=.23*t+.77*t*t*(3-2*t)
      const blend=(a,b)=>a.map((x,j)=>x+(b[j]-x)*k)
      camera.position.set(...world(blend(a,c)))
      camera.lookAt(...world(blend(b,d)))
      camera.fov=angle;camera.near=.04
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
    }
    for(let i=0;i<5;i++){g.arrange(0,input);stage.draw()}
    for(;frame<length;frame++){
      if(frame===14||frame===252)g.action('weather')
      g.playTime+=1/fps
      g.arrange(1/fps,input)
      stage.draw()
      rows.push([stage.rain,paintRain.amount,car.rpm,stage.hour])
      if(!contact||frame%24===0||frame===length-1){
        await window.saveShot(frame,canvas.toDataURL('image/jpeg',.98).split(',')[1])
      }
      if(!(frame%4))await new Promise(resolve=>requestAnimationFrame(resolve))
    }
    return rows
  },{cuts,fps,length,contact})
  log.cuts=cuts
  log.weather=rows.filter((_,i)=>!(i%30))
  console.log(frames,'stills',width,height)
  assert.equal(rows[0][1],0)
  assert.ok(rows[209][1]>.8)
  assert.ok(rows.at(-1)[0]<.001&&rows.at(-1)[1]>.5&&rows.at(-1)[1]<rows[251][1])
  if(contact)return
  assert.equal(frames,length)
  for(const [i,[rain,,rpm,night]] of rows.entries()){
    sky.set({rain,cabin:0,night,cover:0,canopy:0})
    const start=i*count
    sky.render(left.subarray(start,start+count),right.subarray(start,start+count))
    motor.set({rpm,throttle:0,cabin:0,hood:0,park:false,speed:0,reverse:false})
    motor.render(a,b)
    for(let j=0;j<count;j++){
      const n=start+j
      const fade=Math.min(1,n/(rate*.2),(left.length-1-n)/(rate*.35))
      left[n]=(5.3*left[n]+.83*a[j])*fade
      right[n]=(5.3*right[n]+.83*b[j])*fade
    }
  }
  log.audio=[db(left),db(right)]
  console.log(log.audio)
  assert.ok(log.audio.every(ch=>ch.peak<-.3&&ch.rms>-42))
  writeWav(out+'/rain.wav',rate,left,right)
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),
    '-i',out+'/%04d.jpg','-i',out+'/rain.wav','-frames:v',String(length),
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-color_trc','bt709','-color_primaries','bt709','-colorspace','bt709',
    '-c:v','libx264','-preset','medium','-crf','20','-maxrate','25M','-bufsize','35M',
    '-threads','6','-c:a','aac','-b:a','224k',
    '-movflags','+faststart',out+'/RIVE-37-GT.mp4'],{windowsHide:true,stdio:'inherit'})
  assert.equal(result.status,0)
})
