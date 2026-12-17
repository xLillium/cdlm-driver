import * as T from 'three/webgpu'
import {attribute,cameraPosition,cameraViewMatrix,dot,fwidth,mix,positionWorld,refract,
  smoothstep,texture,texture3DLevel,uv,vec2,vec3,vec4} from 'three/tsl'

// Two 25 m basins, one opaque draw. Use the existing water clock, wave
// spectra, rain volume and sky. The lake's planar image is several metres
// lower and would reflect the wrong bank across the pool coping.
export function poolWater(stage){
  const pool=stage.landmarks.find(site=>site.name==='piscine')
  if(!pool)return
  const {time:t,kit:{chop,rings}}=stage.water
  const {rain,overcast,sunDir}=stage.optics
  pool.high.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material.name.endsWith(' | Bassin'))return
    const m=new T.MeshStandardNodeMaterial({name:mesh.material.name})
    const p=positionWorld.xz,eye=cameraPosition.sub(positionWorld),distance=eye.length()
    const near=smoothstep(27,105,distance).oneMinus()
    const swell=texture(chop,p.add(vec2(t.mul(.139),t.mul(-.17))).div(14.7)).rgb.sub(.5)
    const cap=texture(chop,p.yx.add(vec2(t.mul(.185),t.mul(.078))).div(5.83)).rgb.sub(.5)
    const drops=texture3DLevel(rings,vec3(p.mul(.582),t.mul(1.405)),0).rg.sub(.502)
    const slope=swell.rg.mul(.213).add(cap.gr.mul(.122).add(drops.mul(rain).mul(.35)).mul(near))
    const n=vec3(slope.x,1,slope.y).normalize()
    m.normalNode=cameraViewMatrix.mul(vec4(n,0)).xyz.normalize()
    m.roughnessNode=near.mul(-.096).add(.232).add(rain.mul(.105))

    // Refract the view ray down to the tiled floor. Resolve lane T marks
    // in the actual pool axes, allowing for the glTF vertical UV flip.
    const color=attribute('color','vec4').rgb
    const sport=smoothstep(.02,.06,color.r).oneMinus()
    const ray=refract(eye.normalize().negate(),n,1/1.333)
    const path=mix(.91,mix(2.26,1.31,uv().x),sport).div(ray.y.negate().max(.36))
    const offset=ray.xz.mul(path)
    const long=vec2(.858513,-.512791),across=vec2(long.y,long.x.negate())
    const q=uv().mul(vec2(25,12.5)).add(vec2(dot(long,offset),dot(across,offset)))
    const end=q.x.min(q.x.oneMinus().add(24)),edge=q.y.min(q.y.oneMinus().add(11.5))
    const lane=q.y.mul(6/12.5).fract().sub(.5).abs().mul(12.5/6)
    const pixel=fwidth(q).max(.012)
    const stroke=(x,w,aa)=>smoothstep(aa.negate(),aa,x.sub(w)).oneMinus()
    const stripe=stroke(lane,.104,pixel.y).mul(smoothstep(1.84,2.01,end))
    const marks=stroke(end.sub(1.94).abs(),.112,pixel.x).mul(stroke(lane,.51,pixel.y))
    const floor=smoothstep(.01,.22,end.min(edge))
    const ink=marks.max(stripe).mul(floor).mul(sport)
    const a=smoothstep(.013,.083,swell.r.add(cap.b.mul(.37)).abs()).oneMinus()
    const b=smoothstep(.012,.065,cap.g.sub(swell.b.mul(.58)).abs()).oneMinus()
    const direct=smoothstep(.02,.38,sunDir.y).mul(overcast.oneMinus()).mul(near)
    const focus=a.mul(b).mul(1.38).add(a.add(b).mul(.29)).mul(direct)
    const bed=mix(color.mul(.68),color.mul(1.24),floor)
    const light=bed.mul(ink.mul(-.73).add(1)).mul(focus.add(.93))
    m.colorNode=mix(color,light,smoothstep(117,206,distance).oneMinus())
    mesh.material=m
  })
}
