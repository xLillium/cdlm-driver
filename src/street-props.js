import * as T from 'three'
import {attribute,dFdx,dFdy,fwidth,normalViewGeometry,positionView,wgslFn} from 'three/tsl'

// Continuous, deterministic pigment breakup in the local frame of a prop.
// Four lattice corners share one vector hash. No lookup map or sampler.
export const propNoise=wgslFn(`
fn propNoise(p: vec2f) -> f32 {
  let grid = floor(p);
  let f = fract(p);
  let t = f*f*(3.-2.*f);
  let q = fract((grid.xyxy + vec4f(0.,0.,1.,1.))*vec4f(.1031,.11369,.1031,.11369));
  let a = q.xzxz;
  let b = q.yyww;
  let h = fract((a+b+19.19)*(a*b+7.13));
  return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
}`)

// Recover a surface gradient from millimetres of relief without tangents.
// Bound the slope on nearly edge-on triangles and across narrow bevels.
function propNormal(mm){
  const n=normalViewGeometry,dx=dFdx(positionView),dy=dFdy(positionView)
  const u=dy.cross(n),v=n.cross(dx),area=dx.dot(u)
  const slope=u.mul(dFdx(mm)).add(v.mul(dFdy(mm))).mul(.001)
    .mul(area.sign()).div(area.abs().max(1e-10))
  return n.sub(slope.div(slope.length().mul(3).max(1))).normalize()
}

// A finish returns dye multiplier, deposited pigment and (roughness,
// metallic fraction, relief in mm). Keep automatic instance tinting.
export function propFinish(material,finish,base=attribute('color','vec3')){
  const layers=finish.toVar(),surface=layers[2]
  material.vertexColors=false
  material.colorNode=base.mul(layers[0]).add(layers[1])
  material.roughnessNode=surface.x.add(fwidth(normalViewGeometry).length().mul(.36).min(.2)).clamp(.27,.98)
  material.metalnessNode=surface.y
  material.normalNode=propNormal(surface.z)
  return material
}

// Canvas and checked linen share the thread scale. Fade individual threads
// before they can beat against a moving pixel, retaining the broader folds.
export const canvasWeave=wgslFn(`
fn canvasWeave(p: vec2f, hem: f32, px: f32, wet: f32) -> mat3x3f {
  let fold = propNoise(p*vec2f(18.,3.));
  let fleck = propNoise(p*vec2f(46.,73.));
  let thread = sin(p*vec2f(2180.,2470.) + fold*3.);
  let weave = (thread.x*thread.y + .32*thread.x)*(1.-smoothstep(.00065,.0025,px));
  let dust = (1.-smoothstep(.004,.098,hem+.023*(fleck-.5)))*(.48+.52*fold);
  let tint = (1.+.068*weave+.084*(fold-.5)+.047*(fleck-.5))*(1.-.18*wet-.21*dust);
  return mat3x3f(vec3f(tint),vec3f(.062,.046,.026)*dust,
    vec3f(.79+.046*weave+.068*(fold-.5)-.085*wet+.08*dust,0.,.043*weave+.32*fold));
}`,[propNoise])

// Blender spreads the catalogue out for inspection. Use the local meshes
// at their own origins for the grip sockets and the market counters.
export function propShapes(models){
  const parts={}
  models.traverse(o=>{if(o.isMesh)parts[o.name]=o.geometry})
  return parts
}

// Merge the small opaque details of one prop at load time. All dimensions
// are in metres, with Y up. A common vertex palette avoids a draw per colour.
export class StreetProps {
  positions=[]
  normals=[]
  colors=[]
  indices=[]
  transform=new T.Matrix4()
  rotation=new T.Matrix4()
  normal=new T.Matrix3()
  angle=new T.Euler()
  point=new T.Vector3()
  tint=new T.Color()
  box=new T.BoxGeometry()
  fruit=new T.SphereGeometry(.5,7,5)
  rod=new T.CylinderGeometry(.5,.5,1,10)
  hoop=new T.TorusGeometry(.48,.02,6,36)

  // Optional surface IDs for a mixed batch. Record only marked ranges,
  // before the stand's rotation, so grain and hems turn with the stall.
  constructor(surface){
    this.surface=surface
    this.marked=[]
  }

  // Set a local frame for a stand or fixture.
  at(x,y,z,yaw=0){
    this.transform.makeRotationY(yaw).setPosition(x,y,z)
  }
  put(shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const {position,normal,color:paint}=shape.attributes
    const base=this.positions.length/3, p=this.point
    const m=this.rotation.makeRotationFromEuler(this.angle.set(rx,ry,rz,'YXZ'))
    m.scale(p.set(w,h,d)).setPosition(x,y,z)
    const id=this.surface?.(shape,color,y)
    if(id)this.marked.push({base,position,matrix:m.clone(),id})
    m.premultiply(this.transform)
    this.normal.getNormalMatrix(m)
    const c=this.tint.set(color)
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(m)
      this.positions.push(p.x,p.y,p.z)
      p.fromBufferAttribute(normal,i).applyNormalMatrix(this.normal)
      this.normals.push(p.x,p.y,p.z)
      if(paint)this.colors.push(c.r*paint.getX(i),c.g*paint.getY(i),c.b*paint.getZ(i))
      else this.colors.push(c.r,c.g,c.b)
    }
    const ids=shape.index.array
    for(let i=0;i<ids.length;i++)this.indices.push(base+ids[i])
  }
  block(...args){this.put(this.box,...args)}
  round(...args){this.put(this.fruit,...args)}
  tube(...args){this.put(this.rod,...args)}
  mesh(name,material){
    const geometry=new T.BufferGeometry()
    const attr=values=>new T.Float32BufferAttribute(values,3)
    geometry.setAttribute('position',attr(this.positions))
    geometry.setAttribute('normal',attr(this.normals))
    geometry.setAttribute('color',attr(this.colors))
    if(this.marked.length){
      // Signed normalized 16-bit coordinates span ±4 m at 0.12 mm.
      const local=new T.Int16BufferAttribute(this.positions.length/3*4,4,true)
      for(const {base,position,matrix,id} of this.marked)for(let i=0;i<position.count;i++){
        const p=this.point.fromBufferAttribute(position,i).applyMatrix4(matrix)
        local.setXYZW(base+i,p.x/4,p.y/4,p.z/4,id/4)
      }
      geometry.setAttribute('stall',local)
    }
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    const m=new T.Mesh(geometry,material)
    m.name=name
    m.castShadow=m.receiveShadow=true
    return m
  }
}
