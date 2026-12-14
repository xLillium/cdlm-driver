import * as T from 'three/webgpu'
import {Fn,If,uniform,renderGroup,texture3DLevel,vec3,vec4,positionWorld,normalWorldGeometry,
  dot,mix,smoothstep} from 'three/tsl'
import {compressed} from './assets.js'

// Direction and irradiance must agree in the material shader and in
// the small environment capture used by the RIVE.
export function lampIncident(sample,n){
  const scattered=dot(sample.xyz,sample.xyz).clamp(0,1).oneMinus()
  const cosine=dot(n,sample.xyz).max(0)
  const incident=sample.w.mul(cosine.mul(.91).add(scattered.mul(.31)).add(.08))
  const tungsten=vec3(1,.485,.192)
  const globe=vec3(1,.66,.368)
  const color=mix(tungsten,globe,smoothstep(-.8,.72,sample.y))
  return {color,diffuse:color.mul(incident)}
}

// A page per occupied 12 m cube. The one-probe border around every page
// keeps interpolation continuous across address changes. Page zero is dark.
export async function streetLights(){
  const data=await compressed('lamplight.bin',false,'map/')
  const [signature,w,h,d,x,y,z,side]=new Uint32Array(data,0,8)
  const [ox,oy,oz,pitch,limit]=new Float32Array(data,32,5)
  const addressBytes=4*w*h*d
  if(signature!==0x314d4c4c||data.byteLength!==52+addressBytes+4*x*y*z)throw Error('Unsupported street light volume')
  const pages=new T.Data3DTexture(new Uint8Array(data,52,addressBytes),w,h,d)
  const lamps=new T.Data3DTexture(new Uint8Array(data,52+addressBytes),x,y,z)
  pages.name='Langeais · light grid'
  lamps.name='Langeais · practical lights'
  pages.minFilter=pages.magFilter=T.NearestFilter
  lamps.minFilter=lamps.magFilter=T.LinearFilter
  pages.needsUpdate=lamps.needsUpdate=true
  const strength=uniform(0).setGroup(renderGroup)
  const at=Fn(([p])=>{
    const result=vec4(0).toVar()
    If(strength.greaterThan(.0001),()=>{
      const uvw=p.sub(vec3(ox,oy,oz)).div(pitch*side)
      const page=texture3DLevel(pages,uvw.div(vec3(w,h,d)),0)
      If(page.a.greaterThan(.5),()=>{
        const local=uvw.fract().mul(side).add(1)
        const coord=page.rgb.mul(255*(side+2)).add(local).div(vec3(x,y,z))
        const tap=texture3DLevel(lamps,coord,0)
        const energy=tap.x.mul(tap.x).mul(limit).mul(strength)
        const direction=tap.yzw.sub(128/255).mul(255/127)
        result.assign(vec4(direction,energy))
      })
    })
    return result
  })
  // Look just outside the surface. The baked rays can end at the wall.
  const sample=at(positionWorld.add(normalWorldGeometry.mul(.68))).toVar()
  // First directional moment of incident flux. A soft isotropic term
  // represents the portion arriving from multiple opposing directions.
  return {strength,at,sample,...lampIncident(sample,normalWorldGeometry)}
}
