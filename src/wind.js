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
  sway(height,amplitude,flutter=.1,ground=0,shell=null){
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
        // At storm strength even the largest tree stays below 0.59 m
        // (1.43 + .081) * .194 * 1.975, inside InstanceView's 0.76 m.
        return pos.add(vec3(bend.add(tip),tip.mul(.67).sub(bend.mul(.073)),cross.sub(tip))
          .mul(hold).mul(power).mul(amplitude))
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
