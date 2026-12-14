import {positionGeometry,positionLocal,uniform,renderGroup,vec3,sin,cos,smoothstep,Fn} from 'three/tsl'

// The wave runs in the same Lambert frame for the whole river and hillside.
// Instanced positionLocal is already in scene coordinates at this stage of
// the vertex pipeline. positionGeometry retains the original height above
// the root collar. Both levels of the same model move on the same phase.
export class Wind {
  time=uniform(0).setGroup(renderGroup)
  speed=uniform(0).setGroup(renderGroup)
  force=uniform(.48).setGroup(renderGroup)
  update(stage,dt){
    this.time.value=stage.time
    this.speed.value+=dt*(1.15+stage.rain*.685)
    this.force.value=.63+stage.rain*1.345
  }
  sway(height,amplitude,flutter=.1,ground=0){
    const t=this.speed,power=this.force
    return Fn(()=>{
      const pos=positionLocal
      const hold=smoothstep(ground,height,positionGeometry.y)
      const phase=pos.x.mul(.181).sub(pos.z.mul(.079)).sub(t.mul(1.37))
      const bent=sin(phase).mul(.531).add(sin(pos.z.mul(.118).add(pos.x.mul(.062)).sub(t.mul(1.972))).mul(.369))
      const tip=sin(pos.x.mul(4.14).add(pos.y.mul(2.42)).sub(t.mul(6.76))).mul(flutter)
      const weight=power.mul(amplitude).mul(hold)
      const u=bent.add(tip).add(.39).mul(weight)
      const v=cos(phase.mul(.41).add(t.mul(.708))).mul(weight).mul(.38)
      const y=tip.sub(bent.mul(.08)).mul(weight).mul(.58)
      return pos.add(vec3(u,y,v.sub(u.mul(.285))))
    })()
  }
}
