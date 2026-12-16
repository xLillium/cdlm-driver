import {attribute,cross,dot,positionGeometry,positionLocal,referenceAttribute,uniform,renderGroup,
  vec3,vec4,sin,cos,smoothstep,Fn} from 'three/tsl'

// Apply the child rotation first, so that its pivot rides the parent.
// Small-angle Rodrigues through second order (< 0.06 rad per joint).
// Transform vectors with w=0 before bending to respect nonuniform IGN
// crown dimensions without subtracting two kilometre-scale coordinates.
function branches(time,power){
  const limb=attribute('branchPivot','vec4'),shoot=attribute('twigPivot','vec4')
  const m=referenceAttribute('instanceMatrix','mat4')
  const arm=p=>m.mul(vec4(positionGeometry.sub(p.xyz),0)).xyz
  const phase=dot(m.element(3).xz,vec3(.093,0,-.033).xz).sub(time.mul(1.63))
  const wave=phase.add(limb.y.mul(.79))
  const flutter=sin(wave.mul(2.17).add(dot(shoot.xyz,vec3(2.2,.53,-1.7))))
  function rotate(r,axis,angle){
    const tangent=cross(axis,r).mul(angle)
    return tangent.add(cross(axis,tangent).mul(angle.mul(.5)))
  }
  const tip=rotate(arm(shoot),vec3(.6,0,.8),flutter.mul(.033).mul(shoot.w).mul(power))
  const pitch=sin(wave).mul(.023).add(.009).mul(limb.w).mul(power)
  return tip.add(rotate(arm(limb).add(tip),vec3(.28,0,.96),pitch))
}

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
  sway(height,amplitude,flutter=.1,ground=0,shell=null,jointed=false){
    const t=this.speed,power=this.force
    return Fn(()=>{
      const pos=positionLocal
      // Individually oriented boxwood shoots use their insertion-to-tip
      // weight. All rooted plants use nursery height above the collar.
      const hold=height?smoothstep(ground,height,positionGeometry.y):smoothstep(.51,1,shell)
      if(shell){
        // Share the long waves across bole, crown and both nursery tiers.
        // Delay their crests up the bough, then flex only the exposed tips.
        const along=pos.x.mul(.093).sub(pos.z.mul(.033))
        const front=along.sub(t.mul(1.09)).add(hold.mul(.42))
        const gust=sin(front).mul(.5).add(.5).pow2()
        const bend=sin(front.mul(.53)).mul(.38).add(.29)
          .add(gust.mul(.59)).add(sin(pos.z.mul(.15).add(along).sub(t.mul(1.83))).mul(.17))
        const twig=sin(pos.x.mul(2.4).add(pos.z.mul(1.7)).sub(t.mul(5.2)))
        const leaf=sin(pos.y.mul(7.7).sub(pos.z.mul(5.8)).add(t.mul(12.6)))
        const tip=twig.mul(.64).add(leaf.mul(.36)).mul(shell.pow2()).mul(flutter).mul(gust.mul(.68).add(.32))
        const cross=cos(front.mul(.77).add(t.mul(.39))).mul(.23).sub(bend.mul(.32))
        const drift=vec3(bend.add(tip),tip.mul(.67).sub(bend.mul(.073)),cross.sub(tip))
          .mul(hold).mul(power).mul(amplitude)
        if(!jointed)return pos.add(drift)
        // Bound the *composed* excursion even on very wide measured trees.
        // Leave 10 mm of headroom inside InstanceView's storm envelope.
        const d=drift.add(branches(t,power)).toVar()
        return pos.add(d.mul(.75).div(d.length().max(.75)))
      }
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
