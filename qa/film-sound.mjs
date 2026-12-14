import {DriveSynth} from '../src/sound/synth.js'
import {db,writeWav} from './audio-utils.mjs'
import assert from 'node:assert/strict'

// Render the same engine, road, weather and spatial voices from each saved
// simulation frame. Audio runs on sample time, independent of capture time.
export function filmSound(path,rows,log,rate,fps){
  const length=rows.length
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
  writeWav(path,rate,left,right)
}
