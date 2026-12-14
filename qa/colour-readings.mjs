import {readFileSync as file,writeFileSync as write,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'
import {summerTime} from '../src/weather.js'

// Fixed centres in the 1920 × 1080 frames. Measurements use the lossless
// source at native resolution, never the WebP derivative in the gallery.
const marks={
  "gambetta":[["Peacock enamel",900,764],["Asphalt",696,893],["Right façade",1508,275],["Left façade",82,124]],
  "pont":[["Peacock enamel",900,764],["Bridge deck",433,903],["Tuffeau",690,297],["Far bank",397,378]],
  "clocher":[["Peacock enamel",900,764],["Setts",624,915],["Château wall",517,528],["Church spire",1063,175]],
  "coteau":[["Peacock enamel",900,764],["Asphalt",502,855],["Render",362,353],["Hedge",386,509]],
  "volant":[["Bonnet",768,646],["Road",963,539],["Tower",935,407],["Dash",1361,787]],
  "ailes":[["Wing",1104,662],["Asphalt",1455,922],["Stones",357,132],["Shop sign",828,95]],
  "quai":[["Sky",913,93],["Water",309,883],["Hillside",1390,622],["Far shore",319,699]]
}
const region=[24,16]
const sl=s=>s<=.04045?s/12.92:((s+.055)/1.055)**2.4
const lin=Array.from({length:256},(_,c)=>sl(c/255))
const cie=y=>y>(6/29)**3?116*Math.cbrt(y)-16:y*(29/3)**3
const round=n=>+n.toFixed(2)
function reading(image,[name,u,v]){
  const [w,h]=region,x=u-w/2,y=v-h/2
  const pixels=image.data,n=w*h,rgb=[0,0,0]
  assert.ok(x>=0&&y>=0&&x+w<=image.width&&y+h<=image.height)
  let sum=0,squared=0
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const at=(j*image.width+i)*4
    for(let k=0;k<3;k++)rgb[k]+=pixels[at+k]
    const light=cie(.2126*lin[pixels[at]]+.7152*lin[pixels[at+1]]+.0722*lin[pixels[at+2]])
    sum+=light;squared+=light*light
  }
  return {rgb:rgb.map(c=>Math.round(c/n)),lightness:round(sum/n),sigma:round(Math.sqrt(Math.max(0,squared/n-(sum/n)**2)))}
}
const [priorGPU,currentGPU,priorGL,currentGL,out]=process.argv.slice(2)
const sets=[priorGPU,currentGPU,priorGL,currentGL].map(dir=>{
  const r=JSON.parse(file(join(dir,'report.json'),'utf8'))
  assert.deepEqual([r.width,r.height,r.rows.length],[1920,1080,49])
  assert.deepEqual([...r.errors,...r.warnings],[])
  assert.equal(new Set(r.rows.map(o=>o.id)).size,49)
  return r
})
assert.deepEqual(sets.map(r=>r.backend),['WebGPU','WebGPU','WebGL2','WebGL2'])
for(const r of sets.slice(1))assert.deepEqual(r.rows,sets[0].rows,'camera, light or weather changed')
const data={versions:['v0.5.0','v0.6.0'],width:1920,height:1080,region,marks,
  method:'Each patch is centred at the stated pixel in the 1920 × 1080 PNG. Average the CIE L* of individual pixels after decoding sRGB with D65 white. Sigma is the population standard deviation. Swatches average the encoded RGB values.',views:{}}
const pairs=[['WebGPU',priorGPU,currentGPU],['WebGL2',priorGL,currentGL]]
for(const {id,...camera} of sets[0].rows){
  const [scene]=id.split('-')
  assert.match(id,/^[a-z]+-[a-z]+$/)
  const row=data.views[id]={...camera,local:summerTime(camera.utc)}
  for(const [api,a,b] of pairs){
    row[api]=[a,b].map(dir=>{
      const img=PNG.sync.read(file(join(dir,id+'.png')))
      assert.deepEqual([img.width,img.height],[data.width,data.height])
      return marks[scene].map(m=>reading(img,m))
    })
  }
}
for(const [api] of pairs){
  const wall=data.views['gambetta-day'][api]
  const gap=c=>c[2].lightness-c[3].lightness
  assert.ok(gap(wall[1])>gap(wall[0])+6)
  assert.ok(Math.abs(wall[1][2].lightness-wall[0][2].lightness)<3)
  for(const name of ['day','gold','blue','night']){
    const [old,now]=data.views['gambetta-'+name][api]
    assert.ok(now[0].lightness>old[0].lightness+2)
    assert.ok(now[0].lightness>now[1].lightness)
  }
  console.log(api,'daylight wall separation',...wall.map(a=>round(gap(a))))
}
const diffs=Object.values(data.views).flatMap(r=>r.WebGPU[1].map((p,i)=>Math.abs(p.lightness-r.WebGL2[1][i].lightness)))
data.backendPatchDeviation={count:diffs.length,mean:round(diffs.reduce((sum,n)=>sum+n,0)/diffs.length),max:round(Math.max(...diffs))}
console.log(data.backendPatchDeviation)
mkdirSync(out,{recursive:true})
write(join(out,'readings.json'),JSON.stringify(data,null,2)+'\n')
