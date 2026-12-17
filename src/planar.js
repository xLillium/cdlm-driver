import {CAPTURE_LAYER} from './survey.js'
import * as T from 'three/webgpu'
import {uniform,vec2,vec4,texture,smoothstep,min,mix} from 'three/tsl'

const point=new T.Vector3(),forward=new T.Vector3()
const clip=new T.Plane(),plane=new T.Vector4(),q=new T.Vector4()
const worldToView=new T.Matrix4(),axis=new T.Vector3()

// One projected image, shared by every polygon belonging to the same plane.
// Keep the camera matrix used to *capture* the image. When the main camera
// moves between updates, fixed riverbanks and façades still line up.
export class PlanarImage {
  constructor(stage,name){
    this.stage=stage
    this.eye=new T.PerspectiveCamera()
    this.eye.layers.enable(CAPTURE_LAYER)
    this.projection=uniform(new T.Matrix4())
    this.strength=uniform(0)
    this.target=new T.RenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:true,
      generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter})
    this.target.texture.name=name
    this.eye.name=name
    this.lastPos=new T.Vector3(1e6,1e6,1e6)
    this.lastDirection=new T.Vector3()
    this.hidden=[];this.standIns=[]
    this.frame=-500;this.time=-Infinity;this.changed=true
    stage.renderer.initRenderTarget(this.target)
  }
  sample(pos,perturb,rough,ambient){
    const projected=this.projection.mul(vec4(pos,1))
    const project=projected.xy.div(projected.w.max(.0001))
    const p=project.mul(vec2(.5,-.5)).add(.5).add(perturb)
    const guard=min(p,vec2(1).sub(p))
    const edge=smoothstep(.002,.063,min(guard.x,guard.y)).mul(smoothstep(.01,.58,projected.w))
    const reflected=texture(this.target.texture,p).level(rough).rgb
    return mix(ambient,reflected,edge.mul(this.strength))
  }
  moved(distance=4,dot=.991){
    const {camera}=this.stage
    return this.lastPos.distanceToSquared(camera.position)>distance*distance||
      this.lastDirection.dot(camera.getWorldDirection(axis))<dot
  }
  hide(obj){
    if(obj?.visible){
      this.hidden.push(obj)
      obj.visible=false
    }
  }
  silhouette(l){
    if(!l.low||!l.high.visible)return
    this.hide(l.high)
    if(!l.low.visible)this.standIns.push(l.low)
    l.low.visible=true
  }
  render(normal,constant,width,prepare){
    const {stage,eye,target}=this
    const {camera,renderer,scene,sun}=stage
    const h=Math.round(width/camera.aspect)
    if(h!==target.height||width!==target.width)target.setSize(width,Math.max(h,2))
    camera.updateMatrixWorld(true)
    this.lastDirection.set(0,0,-1).applyQuaternion(camera.quaternion)
    this.lastPos.copy(camera.position)
    eye.coordinateSystem=renderer.coordinateSystem
    // Set the clip convention before replacing the projection near plane.
    // Otherwise the renderer rebuilds the projection on the first capture.
    const reverse=eye._reversedDepth=renderer.reversedDepthBuffer
    eye.position.copy(camera.position).addScaledVector(normal,-2*(normal.dot(camera.position)+constant))
    eye.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(normal)
    forward.copy(this.lastDirection).reflect(normal)
    eye.lookAt(point.copy(eye.position).add(forward))
    eye.aspect=camera.aspect;eye.fov=Math.min(142,camera.fov*1.122+1)
    eye.near=.12;eye.far=2540
    eye.updateMatrixWorld(true);eye.updateProjectionMatrix()
    // Put the near clip plane on the reflecting surface. This excludes the
    // river bed even with a virtual eye several metres under the terrain.
    clip.set(normal,constant+.031).applyMatrix4(eye.matrixWorldInverse)
    const n=clip.normal
    plane.set(n.x,n.y,n.z,clip.constant)
    q.set(Math.sign(n.x),Math.sign(n.y),reverse?0:1,1).applyMatrix4(eye.projectionMatrixInverse)
    const gpu=eye.coordinateSystem===T.WebGPUCoordinateSystem
    const denom=plane.dot(q)
    if(denom<=1e-5){
      this.strength.value=0
      return
    }
    // In reverse Z the oblique near plane is z = w and the far
    // corner is z = 0 on both backends. Preserve the opposite corner.
    plane.multiplyScalar((reverse?-1:gpu?1:2)/denom)
    const a=eye.projectionMatrix.elements
    a[2]=plane.x;a[6]=plane.y;a[10]=plane.z+(reverse?-1:gpu?0:1);a[14]=plane.w
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    worldToView.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    this.projection.value.copy(worldToView)
    const old=renderer.getRenderTarget()
    const oldShadows=sun.shadow.autoUpdate
    sun.shadow.autoUpdate=false
    let finish
    try{
      finish=prepare(this)
      renderer.setRenderTarget(target)
      renderer.render(scene,eye)
      this.frame=stage.frame
      this.time=stage.time
      this.strength.value=1
    }finally{
      renderer.setRenderTarget(old)
      sun.shadow.autoUpdate=oldShadows
      for(const obj of this.hidden)obj.visible=true
      for(const obj of this.standIns)obj.visible=false
      this.hidden.length=0;this.standIns.length=0
      finish?.()
    }
  }
}
