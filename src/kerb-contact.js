import {Vector3} from 'three'

// The smooth-road solver fits a plane to the central 174 mm of tread. A
// 141 mm kerb can meet the rolling circle almost 290 mm ahead of the hub.
// On those edges, solve vertical clearance at the actual arc instead.
export function kerbContact(wheels,ground,id='rive'){
  const hub=new Vector3(),up=new Vector3(),axle=new Vector3(),forward=new Vector3()
  const probe=new Vector3(),best=new Vector3(),lift=new Vector3()
  // Outer profile of the RIVE's rubber, from crown to shoulder. Both
  // axles share the same radial inset, with different section widths.
  // Clio 155/70 R13 stations follow SECTION in blender_src/clio/wheels.py.
  // The crown extends 50 mm each way. The last inboard station is
  // 9 mm deeper than the face with the moulded lettering.
  const clio=id==='clio'
  const widths=clio?[0,1,1.18,1.34,1.48,1.55]:[0,1,1.134,1.298,1.417,1.471,1.528]
  const inset=clio?[0,0,.002,.010,.028,.051]:[0,0,.001,.008,.018,.029,.053]
  const lateral=clio?1.55:1.53
  const reach=clio?.264:.294
  let clearance
  function sample(net,side,along,r){
    probe.copy(hub).addScaledVector(axle,side).addScaledVector(forward,along)
      .addScaledVector(up,-Math.sqrt(r*r-along*along))
    const height=net.height(probe.x,probe.z,hub.y)
    if(height-probe.y>clearance){
      clearance=height-probe.y
      best.copy(probe)
    }
    return height
  }
  function edge(net,w){
    if(Math.abs(w.gap)>.002)return true
    for(let i=0;i<4;i++){
      probe.copy(hub).addScaledVector(up,-w.radius)
        .addScaledVector(axle,(i&1?1:-1)*w.tread*lateral)
        .addScaledVector(forward,i<2?reach:-reach)
      if(Math.abs(net.height(probe.x,probe.z,hub.y)-probe.y)>.045)return true
    }
    return false
  }
  return (net,report=false)=>{
    for(let i=0;i<4;i++){
      const w=wheels[i]
      w.link.position.x=w.mountX;w.link.position.z=w.mountZ
    }
    const rows=ground(net,report)
    if(!net.height)return rows
    for(let i=0;i<4;i++){
      const w=wheels[i],frame=w.link.parent.matrixWorld
      hub.copy(w.link.position).applyMatrix4(frame)
      up.setFromMatrixColumn(frame,1).normalize()
      axle.set(0,0,1)
      if(w.steer)axle.applyQuaternion(w.steer.quaternion)
      axle.transformDirection(frame)
      forward.crossVectors(up,axle).normalize()
      if(!edge(net,w))continue
      clearance=-Infinity
      for(let j=1-widths.length;j<widths.length;j++){
        const k=Math.abs(j),side=Math.sign(j)*widths[k]*w.tread
        const depth=clio&&k===5&&side*w.mountZ<0?.060:inset[k]
        const r=w.radius-(clio?depth*w.radius/w.restRadius:depth)
        const low=-r*forward.y/Math.hypot(up.y,forward.y)
        const h=sample(net,side,low,r)
        for(let dir=-1;dir<=1;dir+=2){
          let a=low,b=dir*Math.min(reach,r*.97)
          const top=sample(net,side,b,r)
          if(top-h<.038)continue
          for(let n=0;n<12;n++){
            const x=(a+b)*.5
            if(sample(net,side,x,r)>(h+top)*.5)b=x
            else a=x
          }
        }
      }
      // Move vertically so the chosen point cannot cross back over the
      // edge on a banked road. Respect a genuine drop beyond suspension reach.
      const e=frame.elements
      lift.set(e[1],e[5],e[9]).multiplyScalar(clearance)
      if(Math.abs(w.link.position.y+lift.y-w.radius)>.16)continue
      w.link.position.add(lift)
      w.contact.copy(best);w.contact.y+=clearance
      w.gap=w.contact.y-net.height(w.contact.x,w.contact.z,hub.y)
      if(report){
        const row=rows[i]
        row.hub.copy(hub);row.hub.y+=clearance
        row.point.copy(w.contact)
        row.x=w.contact.x;row.y=w.contact.y;row.z=w.contact.z
        row.residual=w.gap;row.surfaceY=row.y-w.gap
        row.correction=w.link.position.y-w.poseY
        row.travel=w.link.position.y-w.radius
        row.before=-row.correction*up.y;row.limited=false
      }
    }
    return rows
  }
}
