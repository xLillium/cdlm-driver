// Measure two image features, then triangulate them from the two
// rendered views. This is deliberately separate from the shader math.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {PNG} from 'pngjs'
import {PerspectiveCamera,Vector3} from 'three'

const dir=process.argv[2]||'qa/tmp/etages'
const parse=f=>JSON.parse(readFileSync(f))
const {rooms,localENU}=parse('qa/landmarks/landmark_gambetta.json')
const {facades}=parse('blender_src/gambetta_site.json')
const log=parse(join(dir,'report.json'))
const {width,height}=log
assert.equal(log.backend,'WebGPU')
assert.deepEqual([width,height],[1920,1080])

function windowAt(facade,room){
  const front=facades[facade]
  const panes=rooms.filter(r=>r.facade===facade&&r.room===room&&!r.dormer)
  assert.equal(panes.length,1)
  const pane=panes[0]
  const [e,n,z]=pane.centre.map((x,i)=>x+localENU[i])
  const a=front.angle
  return {centre:new Vector3(e,z,-n),right:new Vector3(Math.cos(a),0,-Math.sin(a)),
    normal:new Vector3(Math.sin(a),0,Math.cos(a)),pane}
}
function frame(id){
  const {location,quaternion,fov}=log.rows.find(r=>r.id===id)
  const camera=new PerspectiveCamera(fov,width/height,.05,2048)
  camera.position.fromArray(location);camera.quaternion.fromArray(quaternion)
  camera.updateMatrixWorld(true)
  const {data}=PNG.sync.read(readFileSync(join(dir,id+'.png')))
  return {camera,data}
}
function locate({centre,right,normal,pane},name,mask,limits){
  const {camera,data}=frame(name)
  const eye=camera.position.clone().sub(centre)
  const uv=new Vector3()
  const spots=new Map()
  // Restrict feature detection to the window. Process already graded
  // output pixels, including muntins, lighting and any glass reflections.
  for(let px=540;px<1380;px++)for(let py=130;py<920;py++){
    const i=4*(py*width+px)
    if(!mask(data[i],data[i+1],data[i+2]))continue
    uv.set((px+.5)*2/width-1,1-(py+.5)*2/height,.5).unproject(camera).sub(camera.position)
    uv.multiplyScalar(-eye.dot(normal)/uv.dot(normal)).add(eye)
    const u=uv.dot(right),v=uv.y
    if(Math.abs(u)>pane.width*.46||Math.abs(v)>pane.height*.46)continue
    if(!limits(u,v))continue
    spots.set(i/4,[u,v])
  }
  // The gilt frame and chandelier can match a few of the sun pixels.
  // Keep the largest complete shape, with the same rule for each eye.
  let largest={count:0}
  while(spots.size){
    const stack=[spots.keys().next().value]
    let count=0,x=0,y=0
    while(stack.length){
      const k=stack.pop()
      if(!spots.has(k))continue
      const [u,v]=spots.get(k)
      spots.delete(k);count++;x+=u;y+=v
      stack.push(k+width,k-width,k+1,k-1)
    }
    if(count>largest.count)largest={x:x/count,y:y/count,count}
  }
  const {count,x,y}=largest
  assert.ok(count>80,name+' only '+count+' pixels')
  return {name,pixels:count,x,y,station:eye.dot(right),distance:eye.dot(normal)}
}

function solve(id,window,mask,limits){
  const a=locate(window,id+'-l',mask,limits),b=locate(window,id+'-r',mask,limits)
  assert.ok(Math.abs(a.distance-b.distance)<.0001)
  assert.ok(Math.abs(a.y-b.y)<.005)
  const fraction=(b.x-a.x)/(b.station-a.station)
  const depth=a.distance*fraction/(1-fraction)
  return {a,b,depth,shift:b.x-a.x,baseline:b.station-a.station}
}

const result={
  bulb:solve('bulb',windowAt('boucher',0),(r,g,b)=>r>211&&g>211&&b>215,
    (x,y)=>x<-.045&&Math.abs(y)<.34),
  piano:solve('piano',windowAt('coiffure',4),(r,g,b)=>r>211&&g>180&&g<204&&b>122&&b<161,
    (x,y)=>Math.abs(x)<.36&&y>.26&&y<.48)
}
console.log(result)
writeFileSync(join(dir,'depth.json'),JSON.stringify(result,null,2)+'\n')
assert.ok(Math.abs(result.bulb.depth-.904)<.06)
assert.ok(Math.abs(result.piano.depth-3.12)<.13)
