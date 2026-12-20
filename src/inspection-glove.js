import {BufferGeometry,Color,Euler,Float32BufferAttribute,Mesh,MeshStandardMaterial,
  Quaternion,Vector3} from 'three'
import {smooth,TAU} from './math.js'

// The driver's GripR holds a steering rim. This open pinch uses the same
// leather, overlays, piping and wrist bands as the Pittards driving glove.
// Sections in mm from the contact between the thumb and index finger.
function glove(){
  const leather=0x141d20,pad=0x2a4145,teal=0x207980,ivory=0xe6d6ad,thread=0x84775f
  const points=[],colors=[],index=[]
  const colour=new Color(),v=new Vector3()
  function sweep(rows,dye,segments=12){
    const path=rows.map(([x,y,z])=>new Vector3(x,y,z))
    const axis=new Vector3(),u=new Vector3(),w=new Vector3()
    for(let i=0;i<rows.length;i++){
      const [,,,a,b=a,tint=dye]=rows[i]
      axis.subVectors(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]).normalize()
      if(!i)u.set(0,0,1)
      if(Math.abs(axis.dot(u))>.97)u.set(0,1,0)
      u.addScaledVector(axis,-u.dot(axis)).normalize()
      w.crossVectors(axis,u)
      const start=points.length/3
      for(let j=0;j<segments;j++){
        const t=TAU*j/segments
        v.copy(path[i]).addScaledVector(u,a*Math.cos(t)).addScaledVector(w,b*Math.sin(t))
        points.push(v.x*.001,v.y*.001,v.z*.001)
        colour.setHex(tint).multiplyScalar(.92+.08*Math.cos(t))
        colors.push(colour.r,colour.g,colour.b)
        if(i){
          const k=start+j,n=start+(j+1)%segments
          index.push(k-segments,n-segments,n,k-segments,n,k)
        }
      }
    }
  }
  // The heel of the palm tapers into an overlap with the gauntlet.
  sweep([[40,-12,-12,4,7],[46,-17,-12,19,25],[57,-31,-7,26,38],
    [66,-47,0,27,42],[74,-65,8,26,37],[82,-79,14,24,32],
    [91,-92,21,24,29],[95,-98,24,12,16]],leather,20)
  // Index over the hinge, thumb underneath. The other three fingers bend
  // progressively inward, exposing a little daylight between the knuckles.
  sweep([[56,-10,-20,11],[46,1,-20,12],[32,9,-18,11],[26,10,-16,11.3],
    [20,10,-14,10],[9,7,-12,10],[3,4,-12,10.4],[0,2,-12,9],[-4,1,-12,6],[-6,0,-12,.2]],leather)
  for(let i=0;i<3;i++){
    const x=5*i,y=-18-18*i,r=10-i*.65,z=-26+3*i
    sweep([[x+63,y-5,z+9,r],[x+49,y+3,z,r+1],[x+33,y+4,z-8,r],
      [x+22,y+3,z-9,r+.5],[x+15,y+1,z-6,r],[x+9,y-4,z+3,r],
      [x+8,y-6,z+12,r*.9],[x+11,y-6,z+20,r*.74],[x+16,y-7,z+25,.3]],leather)
    sweep([[x+30,y+12,z-7,.75],[x+22,y+13,z-8,.75],[x+15,y+10,z-5,.75],
      [x+9,y+6,z+3,.75],[x+8,y+3,z+12,.58]],thread,6)
  }
  sweep([[70,-54,9,15],[61,-42,17,18],[49,-32,23,17],[38,-25,23,14],
    [30,-18,21,14.4],[23,-13,19,13],[15,-8,17,12],[7,-5,15,12.5],
    [2,-3,14,12],[-3,-2,14,10],[-7,-1,14,6],[-8,-1,14,.2]],leather,16)
  // Leather thumb saddle, teal welt, ribbed overlays and ivory stitching.
  sweep([[-2,-3,23,1],[4,-6,25,2.1,6],[12,-10,27,2.8,8],
    [19,-13,30,2.3,7],[23,-15,30,.3,4]],pad)
  sweep([[27,-17,33,1],[30,-19,35,3,7],[38,-26,36,3,10],
    [47,-32,39,2.7,9],[51,-35,39,.2]],pad)
  sweep([[-5,-8,18,.7],[1,-13,19,.9],[10,-15,23,.9],[18,-20,25,.9],
    [28,-27,28,.9],[35,-35,30,.9],[48,-44,34,.9],[55,-53,31,.7]],teal,7)
  sweep([[-4,6,-6,.65],[4,12,-7,.8],[18,18,-9,.8],[27,20,-11,.8],
    [38,17,-14,.8],[46,11,-16,.6]],thread,6)
  const cuff=(s,r,b,c)=>[85+.45*s,-83-.79*s,16+.4*s,r,b,c]
  sweep([cuff(-13,26,32),cuff(-7,29,34),cuff(2,31,34),cuff(6,32,34,pad),
    cuff(9,33,35,pad),cuff(30,34,36,pad),cuff(32,32,35),
    cuff(46,34,36),cuff(48,35,38,teal),cuff(59,36,39,teal),
    cuff(61,36,39,ivory),cuff(69,38,41,ivory),cuff(71,38,41),
    cuff(90,41,42),cuff(103,39,41),...Array.from({length:8},(_,i)=>cuff(116+i*17,44,47))],leather,22)
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.58,
    emissive:0x101a1f,emissiveIntensity:.48}))
}

// Keep the sleeve attached to the wrist all the way out to the counter.
// The far end remains behind the shoulder, outside even a very wide lens.
function fitSleeve(hand){
  const {position,normal}=hand.geometry.attributes
  const start=position.count-9*22
  const cuff=new Vector3(),end=new Vector3(),axis=new Vector3()
  const bend=new Vector3(),u=new Vector3(),w=new Vector3(),v=new Vector3()
  const invert=new Quaternion()
  for(let i=0;i<22;i++)cuff.add(v.fromBufferAttribute(position,start+i))
  cuff.divideScalar(22)
  const seam=v.fromBufferAttribute(position,start).clone().sub(cuff).normalize()
  const crease=new Vector3(.45,-.79,.4).normalize()
  hand.frustumCulled=false
  return camera=>{
    end.set(.265,-.337,.054).applyQuaternion(camera.quaternion).add(camera.position)
      .sub(hand.position).applyQuaternion(invert.copy(hand.quaternion).invert())
    bend.copy(cuff).addScaledVector(crease,Math.min(.125,end.distanceTo(cuff)*.36))
    u.copy(seam)
    for(let i=1;i<=8;i++){
      const t=i/8
      axis.subVectors(bend,cuff).multiplyScalar(1-t)
        .addScaledVector(end,t).addScaledVector(bend,-t).normalize()
      u.addScaledVector(axis,-u.dot(axis)).normalize()
      w.crossVectors(axis,u)
      const r=.041+.019*t+.002*Math.sin(t*17)
      for(let j=0;j<22;j++){
        const k=start+i*22+j,a=TAU*j/22
        v.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w,Math.sin(a))
        normal.setXYZ(k,v.x,v.y,v.z)
        v.multiplyScalar(r).addScaledVector(cuff,(1-t)**2)
          .addScaledVector(bend,2*t*(1-t)).addScaledVector(end,t*t)
        position.setXYZ(k,v.x,v.y,v.z)
      }
    }
    for(const attribute of [position,normal]){
      attribute.clearUpdateRanges()
      attribute.addUpdateRange((start+22)*3,8*22*3)
      attribute.needsUpdate=true
    }
  }
}

// One rigid pose, one draw in the active room. Follow the object's actual
// edge throughout its turn, limiting wrist rotation independently of grip.
export function inspectionGlove(scene){
  const hand=glove()
  const sleeve=fitSleeve(hand)
  hand.name='Inspection glove'
  hand.visible=false
  scene.add(hand)
  const turn=new Quaternion(),bend=new Euler(),offset=new Vector3()
  return function hold(camera,object,lift,ticket=false){
    hand.visible=!!(camera&&object&&lift>0)
    if(!hand.visible)return
    const reach=1-smooth(.015,.33,lift)
    const contact=hand.position
    if(ticket)contact.set(.084,0,.079)
    else contact.set(.068,.012,0)
    contact.applyQuaternion(object.quaternion).add(object.position)
    // At arm's length the fingers appear from the lower right of frame.
    // Raise the wrist across the desk before turning the item for inspection.
    offset.set(.26,-.37,-.3).applyQuaternion(camera.quaternion).add(camera.position)
    contact.lerp(offset,reach)
    hand.quaternion.copy(camera.quaternion)
    if(!ticket)hand.quaternion.slerp(object.quaternion,.23)
    turn.setFromEuler(bend.set(-.86*(1-lift),ticket?.1:0,ticket?-.13:0))
    hand.quaternion.multiply(turn)
    sleeve(camera)
  }
}
