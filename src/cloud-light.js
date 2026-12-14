import * as T from 'three/webgpu'
import {positionWorld,texture3DLevel,vec3,uniform,renderGroup} from 'three/tsl'
import {compressed} from './assets.js'
import {clamp,smooth} from './math.js'

// The volume is indexed by the point at which the light ray crosses
// the mean cloud height, then by UTC. This carries the shadow sideways
// as the light moves, including across long stretches of low evening sun.
export async function cloudPaths(){
  const raw=await compressed('ombrage.bin',false,'textures/')
  const [signature,w,count,cell]=new Uint32Array(raw,0,4)
  const [height,start,step]=new Float32Array(raw,16,3)
  if(signature!==0x31444853||raw.byteLength!==28+w*w*count)throw Error('Invalid cloud paths')
  const map=new T.Data3DTexture(new Uint8Array(raw,28),w,w,count)
  map.name='Loire · ombre des nuages'
  map.format=T.RedFormat
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.wrapR=T.ClampToEdgeWrapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return {map,cell,level:height+1240+45,width:w*cell,count,start,step}
}

export class CloudLight {
  origin=new T.Vector2(5089,7311)
  wind=new T.Vector2(-7.84,2.83)
  offset=uniform(new T.Vector4()).setGroup(renderGroup)
  weight=uniform(new T.Vector2()).setGroup(renderGroup)
  enabled=true
  constructor(stage,paths){
    this.paths=paths
    const {map,width}=paths
    const p=positionWorld
    const uv=p.xz.div(width).add(this.offset.xy).add(this.offset.zw.mul(p.y))
    // The projected penumbra is much larger than the triangles of a
    // building. Interpolate the vertex samples across the visible surface.
    const shade=texture3DLevel(map,vec3(uv,this.weight.x),0).r.mul(this.weight.y)
    this.light=shade.oneMinus().toVarying('vCloudLight')
    stage.renderer.contextNode.value.getShadow=node=>node.light===stage.sun?
      node.shadowColorNode.mul(this.light):node.shadowColorNode
  }
  update(stage,time,cover){
    const {sunVector:s,daylight:sky,overcast}=stage
    const {width,level,count,start,step}=this.paths
    // Match the near-horizon curvature used in the view ray integration.
    const scale=1/Math.sqrt(s.y*s.y+.0035)
    const x=s.x*scale/width,z=s.z*scale/width
    this.offset.value.set((this.origin.x+this.wind.x*time)/width+x*level,
      (this.origin.y+this.wind.y*time)/width+z*level,-x,-z)
    const frame=clamp((sky.utc-start)/step,0,count-1)
    const power=(sky.lunar?.368:.577)*(1-overcast)*smooth(.014,.123,s.y)*cover
    this.weight.value.set((frame+.5)/count,this.enabled?power:0)
  }
}
