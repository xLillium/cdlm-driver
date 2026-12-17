import * as T from 'three'
import {StreetProps} from './street-props.js'
import {clamp} from './math.js'

// The origin of the racquet is inside the palm, +Y points up the shaft.
// The centre of the string bed is 48 cm from the grip.
const reach=.48
function racquet(material,paint){
  const b=new StreetProps()
  b.tube(0x28282a,0,.026,0,.031,.194,.031)
  for(let i=0;i<11;i++)b.tube(0x585352,0,-.064+i*.017,0,.032,.002,.032)
  b.tube(0xefeee1,0,-.07,0,.036,.009,.036)
  for(const k of [-1,1]){
    b.block(paint,k*.033,.207,0,.017,.226,.018,0,0,-k*.303)
    b.block(0x323336,k*.067,.304,0,.018,.052,.021,0,0,-k*.29)
  }
  b.put(b.hoop,paint,0,reach,0,.279,.374,.47)
  b.put(b.hoop,0x262423,0,reach,0,.266,.361,.32)
  for(let i=-8;i<=8;i++){
    const u=i*.014
    b.block(0xc4b996,u,reach,0,.0016,.35*Math.sqrt(1-(u/.129)**2),.0014)
  }
  for(let i=-11;i<=11;i++){
    const v=i*.014
    b.block(0xc4b996,0,reach+v,0,.258*Math.sqrt(1-(v/.175)**2),.0016,.0014)
  }
  return b.mesh('Tennis · raquette',material)
}

const shoulder=new T.Vector3(),spot=new T.Vector3(),dir=new T.Vector3(),wrist=new T.Vector3()
const pole=new T.Vector3(),elbow=new T.Vector3(),axis=new T.Vector3(),face=new T.Vector3()
const cross=new T.Vector3(),down=new T.Vector3(0,-1,0),basis=new T.Matrix4()
const parent=new T.Quaternion(),upper=new T.Quaternion(),lower=new T.Quaternion()

// Solve shoulder, elbow and grip in world space. Keep the racket rigid and
// put the strings at the point of impact, even on a shorter resident.
export function stroke(actor,p,item){
  const arm=actor.arms[1],root=actor.root
  const turn=Math.sin(p.swing*Math.PI)
  actor.chest.rotation.y-=p.side*turn*.41
  actor.spine.rotation.x-=.081*(1-p.serve)
  const free=actor.arms[0]
  free.upper.rotation.x=.32+turn*(p.serve?1.57:.29)
  free.upper.rotation.z=-.33-turn*.4
  free.fore.rotation.x=.83-.64*turn
  shoulder.copy(arm.upper.position)
  parent.identity()
  let scale=1
  for(let b=arm.upper.parent;b;b=b.parent){
    shoulder.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position)
    scale*=b.scale.y
    parent.premultiply(b.quaternion)
    if(b===root)break
  }
  const a=arm.fore.position.length()*scale,b=(arm.hand.position.length()+.075)*scale
  const max=a+b-.001
  spot.set(p.racketX,p.racketY,p.racketZ)
  dir.subVectors(spot,shoulder)
  const d=Math.max(.001,dir.length())
  dir.multiplyScalar(1/d)
  const span=Math.min(max+reach,d)
  // Prefer an upright grip in the ready position. The racquet and the two
  // arm segments extend progressively as a wide return approaches.
  const length=clamp(.42+turn*.09,Math.min(max,Math.abs(span-reach)+.0001),max)
  const along=clamp((span*span+reach*reach-length*length)/(2*span*reach),-1,1)
  pole.set(.3*p.side*turn,1,-.28).applyQuaternion(root.quaternion)
  pole.addScaledVector(dir,-pole.dot(dir)).normalize()
  axis.copy(dir).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,1-along*along))).normalize()
  wrist.copy(shoulder).addScaledVector(dir,span).addScaledVector(axis,-reach)
  dir.subVectors(wrist,shoulder)
  const h=clamp(dir.length(),.052,max)
  dir.normalize()
  const pivot=(a*a-b*b+h*h)/(2*h)
  pole.set(.61,-1,.58).applyQuaternion(root.quaternion)
  pole.addScaledVector(dir,-pole.dot(dir)).normalize()
  elbow.copy(dir).multiplyScalar(pivot).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-pivot*pivot)))
  upper.setFromUnitVectors(down,elbow.normalize())
  lower.setFromUnitVectors(down,dir.multiplyScalar(h).addScaledVector(elbow,-a).normalize())
  arm.upper.quaternion.copy(parent.invert()).multiply(upper)
  arm.fore.quaternion.copy(upper.invert()).multiply(lower)
  arm.hand.quaternion.identity()
  face.set(0,.1,-1).applyQuaternion(root.quaternion)
  cross.crossVectors(axis,face).normalize()
  face.crossVectors(cross,axis)
  item.position.copy(wrist)
  item.quaternion.setFromRotationMatrix(basis.makeBasis(cross,axis,face))
  item.visible=true
}

export function courtProps(scene,material,game){
  for(const [i,row] of game.rows.entries()){
    row.item=racquet(material,i?0xc04925:0x255e95)
    row.item.visible=false
    scene.add(row.item)
  }
  const b=new StreetProps()
  b.put(new T.SphereGeometry(.0335,14,9),0xdff13b,0,0,0,1,1,1)
  const ball=b.mesh('Tennis · balle',material)
  ball.visible=false
  scene.add(ball)
  return ball
}
