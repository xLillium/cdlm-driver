import * as T from 'three/webgpu'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {TAU,clamp,damp,random,smooth} from './math.js'
import {cutStock,finishes,wearStrips} from './room-finishes.js'
import {batchStatic,contact,label} from './room-workshop.js'
import {inspectionGlove} from './inspection-glove.js'
import {print,hanging,manuscript,poster} from './heritage-prints.js'

// Two imagined public rooms. Coordinates are in metres about the centre
// of the floor. Furniture, animation pivots and collision volumes share a plan.
const half=Math.PI/2,pi=Math.PI
function at(parent,item,x,y,z,yaw=0){
  item.position.set(x,y,z)
  item.rotation.y=yaw
  parent.add(item)
  return item
}
function group(parent,x,y,z,yaw=0){
  return at(parent,new T.Group(),x,y,z,yaw)
}
function mesh(parent,material,shape,x,y,z){
  return cutStock(at(parent,new T.Mesh(shape,material),x,y,z))
}
function box(parent,material,x,y,z,w,h,d,r=0){
  return mesh(parent,material,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z)
}
function rod(parent,m,x,y,z,r,h,base=r,n=16){
  return mesh(parent,m,new T.CylinderGeometry(r,base,h,n),x,y,z)
}
function oval(parent,m,x,y,z,w,h,d){
  const o=mesh(parent,m,new T.SphereGeometry(1,16,10),x,y,z)
  o.scale.set(w,h,d)
  return o
}
function bar(parent,m,a,b,r){
  const v=new T.Vector3(...a),end=new T.Vector3(...b)
  const mid=v.clone().lerp(end,.5)
  const beam=rod(parent,m,mid.x,mid.y,mid.z,r,v.distanceTo(end),r,8)
  beam.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(v).normalize())
  return beam
}
function ring(parent,m,x,y,z,radius,wire,arc=TAU){
  return mesh(parent,m,new T.TorusGeometry(radius,wire,8,36,arc),x,y,z)
}
function plate(parent,m,x,y,z,w,h){
  return mesh(parent,m,new T.PlaneGeometry(w,h),x,y,z)
}
function enamel(tone){
  return new T.MeshStandardMaterial({color:tone,roughness:.36,metalness:.1})
}
function printMaterial(r,w,h,paint,variant){
  const cloth=paint===hanging
  // One texel per printed pixel keeps the four-pixel woven threads in
  // register on the curved hanging. The page carries both maps as it turns.
  const stock=r.finish(cloth?'linen':'plaster',0xffffff,w/256,h/256)
  const bump=cloth?.72:.16
  return new T.MeshStandardMaterial({map:print(w,h,(c,w,h)=>paint(c,w,h,variant)),
    normalMap:stock.normalMap,normalScale:new T.Vector2(bump,bump),
    roughnessMap:stock.roughnessMap,roughness:paint===poster?.83:.97})
}
function light(parent,x,y,z,tone,power,range){
  return at(parent,new T.PointLight(tone,power,range),x,y,z)
}
function frame(g,m,x,y,z,w,h,trim,d){
  for(const s of [-1,1]){
    box(g,m,x+(w-trim)*.5*s,y,z,trim,h,d,.004)
    box(g,m,x,y+(h-trim)*.5*s,z,w-2*trim,trim,d,.004)
  }
}

function salon(id,width,depth,height){
  const scene=new T.Scene(),solid=group(scene,0,0,0),finish=finishes(),ticks=[]
  const old=id==='chateau'
  scene.name=old?'Salle des gardes':'Salle d’attente'
  const r={scene,width,depth,height,obstacles:[],objects:[],solid,finish,wear:wearStrips(),
    oak:finish('oak',old?0x80462a:0xaa6744),walnut:finish('oak',0x563222),
    trim:finish('stone',0xd6c4a4),brass:finish('brass',0xe8b765),iron:enamel(0x302d30),
    blue:enamel(0x213f56),ivory:enamel(0xf6e8cd),rng:random(904),
    lit:new T.MeshBasicMaterial({color:0xffe6ac}),ticks,
    block(x,z,w,d){this.obstacles.push({x,z,w,d})},
    update(dt,environment={},camera){
      for(const tick of ticks)tick(dt,environment,camera)
    }}
  scene.background=new T.Color(0x231e21)
  const fill=new T.HemisphereLight(0xfff1de,old?0xb58a6d:0xcfa88f,1.25)
  scene.add(fill)
  const sky=at(scene,new T.DirectionalLight(0xffebcc,1.04),-4,2.7,.45)
  const lantern=light(scene,0,height-.92,0,old?0xffbe73:0xffe1ae,11,8)
  ticks.push((dt,{night=0,rain=0})=>{
    const daylight=(1-night)*(1-.59*rain)
    sky.intensity=.11+1.04*daylight
    fill.intensity=(old?.86:1.32)+daylight*.64
    lantern.intensity=(old?9:17)+night*(old?8:16)
    r.lit.color.setHex(0xffdf9e).multiplyScalar(1.38+night)
  })
  return r
}

function shell(r,old){
  const {width:w,depth:d,height:h,solid:g,oak,walnut,trim,finish,rng}=r
  const bed=finish('plaster',old?0x847564:0xe9decc,5,3)
  const ceiling=old?finish('oak',0x74452e,4,9):finish('plaster',0xfaedd5,4,5)
  box(g,ceiling,0,h+.04,0,w,.08,d)
  box(g,old?walnut:trim,0,-.055,0,w,.086,d)
  const tile=old?[0x965837,0xab6948,0xb27653,0x985139]:[0xebe0cb,0xe5d6ba,0xb3b6ad,0x33536b]
  const clay=tile.map(t=>finish('stone',t))
  const cols=old?16:20,rows=old?15:16,cw=w/cols,cd=d/rows
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const rim=Math.min(i,j,cols-i-1,rows-j-1)
    const k=old?Math.floor(rng()*4):rim===1?3:(i+j)%2
    const x=(i+.5)*cw-w/2,z=(j+.5)*cd-d/2
    box(g,clay[k],x,-.013,z,cw-.004,.026,cd-.004)
    if(!old&&i>1&&i<cols-1&&j>1&&j<rows-1)
      box(g,clay[2],x-.5*cw,.001,z-.5*cd,.093,.003,.093).rotation.y=pi/4
  }
  const stones=old?[0xbdae93,0xd4c4a7,0xcbbb9e,0xcdbc9e,0xbaac93].map(t=>finish('stone',t)):[]
  // Split the room-facing return wall all the way through at the jambs.
  // Leaves swing away from the visitor into the lit reveal beyond.
  const entranceHalf=old?.82:.925,flank=w/2-entranceHalf
  const sideCentre=entranceHalf+flank*.5
  for(const [x,z,a,span] of [[0,-d/2,0,w],[-w/2,0,half,d],[w/2,0,-half,d],
    [sideCentre,d/2,pi,flank],[-sideCentre,d/2,pi,flank]]){
    const wall=group(g,x,0,z,a)
    box(wall,bed,0,h*.5,-.05,span,h,.1)
    if(old){
      for(let j=0;j<13;j++){
        let x=-span/2
        while(x<span/2-.001){
          const length=.56+.57*rng()
          const size=x+length+.21>span/2?span/2-x:length
          const m=stones[Math.floor(rng()*stones.length)]
          box(wall,m,x+.5*size,(j+.5)*h/13,.003,size-.009,h/13-.01,.033+.011*rng())
          x+=size
        }
      }
      box(wall,trim,0,.127,.067,span,.25,.115,.012)
      box(wall,walnut,0,h-.23,.095,span,.28,.18)
      box(wall,oak,0,h-.38,.11,span,.06,.22)
    }else{
      box(wall,r.blue,0,.495,.035,span,.99,.065)
      const count=Math.ceil(span/.62)
      for(let k=0;k<count;k++){
        const x=span*((k+.5)/count-.5)
        frame(wall,r.iron,x,.498,.078,span/count-.077,.707,.021,.022)
      }
      for(const [y,b,p,m] of [[.06,.12,.128,walnut],[.941,.07,.092,r.iron],
        [1.01,.066,.136,oak],[h-.266,.052,.09,trim],[h-.138,.18,.153,r.ivory],[h-.038,.071,.203,trim]])
        box(wall,m,0,y,p/2,span,b,p,.008)
    }
    r.wear(wall,0,.056,old?.126:.129,span,.112)
    // Broad falloff along floor/wall junctions, kept out of the walking path.
    for(let k=-1;k<=1;k++)contact(wall,k*span*.31,.003,.071,span*.86,.74,.46)
  }
  box(g,old?trim:bed,0,(h+2.38)/2,d/2+.05,entranceHalf*2,h-2.38,.1)
  if(old)for(let k=-3;k<=3;k++){
    const z=k*d/7
    box(g,walnut,0,h-.161,z,w,.314,.223,.009)
    box(g,oak,0,h-.327,z,w,.049,.17)
    for(const s of [-1,1])box(g,walnut,s*(w/2-.396),h-.574,z,.185,1.012,.179,.01).rotation.z=s*.74
  }
  entrance(r,old,entranceHalf*2)
  glazing(r,old)
}

function entrance(r,old,width){
  const {walnut,oak,trim,brass,iron,ivory}=r
  r.block(0,r.depth/2-.2,2.24,.4)
  const g=group(r.solid,0,0,r.depth/2,pi)
  const doors=group(r.scene,0,0,r.depth/2,pi)
  const opening=new T.MeshBasicMaterial()
  box(g,opening,0,1.19,-1.053,width+.022,2.38,.046)
  for(const s of [-1,1])box(g,trim,s*(width/2+.023),1.19,-.52,.046,2.38,1.04)
  for(const y of [-.018,2.398])box(g,trim,0,y,-.52,width,.036,1.04)
  // The dressed sill sits flush with the reveal. A burnished centre and
  // traces of damp grit continue just beyond the swing of the door.
  const sill=r.finish('stone',old?0xad9b7f:0xc2b7a4)
  sill.roughness=.76
  box(g,sill,0,-.007,.085,width-.01,.023,.55,.005)
  r.wear(g,0,.006,.174,width-.02,.35,0,true)
  r.wear(g,.084,.004,.719,width*.88,.907,.052,true)
  r.ticks.push((dt,{night=0,rain=0})=>{
    const sun=(1-night)*(1-.59*rain)
    opening.color.setRGB(.055+2.42*sun,.112+2.3*sun,.235+2.04*sun)
  })
  for(const s of [-1,1]){
    const hinge=group(doors,s*width/2,0,.172)
    hinge.name=s<0?'Left exit hinge':'Right exit hinge'
    const leaf=group(hinge,-s*width/4,0,0)
    if(old){
      for(let i=-2;i<=2;i++)box(leaf,oak,i*.163,1.184,0,.161,2.37,.069,.004)
      for(const y of [.29,1.73,2.17]){
        box(leaf,iron,0,y,.057,.809,.08,.037,.006)
        for(let k=-2;k<=2;k++)oval(leaf,brass,k*.168,y,.08,.015,.015,.012)
      }
      ring(leaf,iron,-s*.208,1.127,.106,.106,.019)
      oval(leaf,brass,-s*.208,1.233,.083,.047,.049,.064)
    }else{
      box(leaf,r.blue,0,1.185,0,width*.499,2.381,.065)
      box(leaf,enamel(0x69818a),0,1.54,.044,.684,1.272,.031)
      frame(leaf,ivory,0,1.54,.053,.746,1.345,.035,.038)
      box(leaf,brass,0,1.02,.102,.802,.057,.085,.014)
      for(let i=0;i<2;i++)box(leaf,ivory,0,1.343+i*.422,.068,.692,.028,.022)
    }
    batchStatic(hinge)
    r.ticks.push((dt,{door=0})=>{hinge.rotation.y=-s*door*1.12})
  }
  if(old){
    for(const s of [-1,1])for(let i=0;i<6;i++)
      box(g,trim,s*.94,.201+i*.403,.139,.21,.391,.272,.008)
    box(g,trim,0,2.496,.165,2.23,.188,.316,.012)
  }else{
    frame(g,ivory,0,1.22,.174,width+.18,2.456,.1,.132)
  }
  box(g,old?walnut:r.blue,0,2.486,.353,.845,.18,.053,.01)
  label(g,'S O R T I E',0,2.486,.384,.69,.111,{color:'#fce7b0',font:old?'Georgia':'Arial'})
}

export function heritageRoom(id){
  const keep=id==='chateau'
  if(!keep&&id!=='gare')throw new Error('Unknown heritage room '+id)
  const r=keep?salon(id,8.4,7.6,4.52):salon(id,8.6,6.65,3.8)
  shell(r,keep)
  if(keep)guardroom(r)
  else station(r)
  batchStatic(r.solid)
  r.update(0)
  const {scene,width,depth,obstacles,objects,update}=r
  return {scene,width,depth,obstacles,objects,update}
}

function glazing(r,old){
  const {scene,solid:g,depth:d,width:w,trim,ivory,iron,ticks}=r
  const sash=old?trim:ivory
  const panes=new T.MeshBasicMaterial({map:print(256,512,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,'#89b7df');sky.addColorStop(.64,'#fff5cd');sky.addColorStop(1,'#849b84')
    c.fillStyle=sky;c.fillRect(0,0,w,h)
    const rng=random(33)
    for(let i=0;i<530;i++){
      const y=323+rng()*202
      c.fillStyle=(i%2?'#627c75':'#afb979')+'44'
      c.beginPath();c.arc(rng()*w,y,rng()*21+7,0,TAU);c.fill()
    }
    if(old){
      c.strokeStyle='#25374599';c.lineWidth=2.3
      for(let k=-12;k<15;k++)for(const s of [-1,1]){
        c.beginPath();c.moveTo(k*40,0);c.lineTo(k*40+s*384,512);c.stroke()
      }
    }
  })})
  const patch=new T.MeshBasicMaterial({map:print(256,512,(c,w,h)=>{
    c.fillStyle='black';c.fillRect(0,0,w,h)
    c.fillStyle='#ffbf79';c.filter='blur(10px)'
    for(let i=0;i<2;i++)for(let j=0;j<3;j++)c.fillRect(17+i*121,21+j*164,100,141)
  }),transparent:true,opacity:.35,depthWrite:false,blending:T.AdditiveBlending})
  for(const side of [-1,1]){
    const z=side*d*.247,p=group(g,-w/2,0,z,half)
    const height=old?2.16:1.46,base=old?.99:1.044,centre=base+height*.5
    const span=1.48
    plate(p,panes,0,centre,.078,span,height)
    if(!old){
      mesh(p,panes,new T.CircleGeometry(span/2,36,0,pi),0,base+height,.08)
      ring(p,ivory,0,base+height,.114,.75,.054,pi)
      for(let k=1;k<6;k++)
        bar(p,iron,[0,base+height,.101],[.72*Math.cos(k*pi/6),base+height+.72*Math.sin(k*pi/6),.101],.014)
    }
    for(const s of [-1,1])box(p,sash,s*.786,centre,.132,.148,height+.165,.236,.009)
    for(const [y,t] of [[base,.126],[base+height,.082]])box(p,sash,0,y,.159,1.84,t,.35,.006)
    box(p,sash,0,centre,.157,old?.133:.041,height,.137,.005)
    for(let i=1;i<=2;i++)box(p,sash,0,base+height*i/3,.158,span,old?.089:.028,.144,.004)
    const pool=plate(g,patch,-w*.19,.008,z+.68,1.96,3.8)
    pool.rotation.set(-half,-half+.291,0,'YXZ')
    pool.renderOrder=-2
  }
  const bounce=light(scene,-w*.378,2.055,0,0xffebc3,5,6)
  ticks.push((dt,{night=0,rain=0})=>{
    const day=(1-night)*(1-.51*rain)
    patch.opacity=.187*day
    panes.color.setRGB(.055+2.42*day,.112+2.3*day,.235+2.04*day)
    bounce.intensity=8.4*day
  })
}

// A single warm additive surface for the moving tongues. Rings of vertices
// travel upwards with the draught. The tips are thinner, redder and fade
// out before the next pulse rises between the charred logs.
function embers(r,hearth){
  const {scene,iron,brass,rng}=r
  const charcoal=r.finish('stone',0x34221c)
  const coal=new T.MeshBasicMaterial({color:0xe74608})
  const count=15,sections=12,sides=8
  const flame=new T.BufferGeometry(),indices=[]
  const positions=new T.BufferAttribute(new Float32Array(count*sides*sections*3),3)
  positions.setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(count*sides*sections*4),4)
  for(let i=0;i<count;i++)for(let j=0;j<sections;j++){
    const t=j/(sections-1)
    for(let k=0;k<sides;k++){
      const a=(i*sections+j)*sides+k,b=a-k+(k+1)%sides
      colors.setXYZW(a,1.78-.9*t,.57*(1-t)**2+.028,.056*(1-t),.64*(1-t*t))
      if(j+1<sections)indices.push(a,a+sides,b,a+sides,b+sides,b)
    }
  }
  flame.setIndex(indices)
  flame.setAttribute('position',positions)
  flame.setAttribute('color',colors)
  flame.boundingSphere=new T.Sphere(new T.Vector3(0,.43,0),1.41)
  const glow=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  mesh(scene,glow,flame,0,.298,-3.212)
  const chord=Array.from({length:sides},(_,i)=>[Math.cos(i*TAU/sides),Math.sin(i*TAU/sides)])
  r.ticks.push((dt,{time=0})=>{
    for(let i=0;i<count;i++){
      const phase=i*31.83+time*(7.6+Math.sin(i)*1.6)
      const h=.55+.19*Math.sin(i*2.7)+.07*Math.cos(phase)+.083*Math.cos(phase*1.71)
      for(let j=0;j<sections;j++){
        const t=j/(sections-1),a=phase-6*t
        const w=(.113+.014*Math.sin(a))*(1-t*t)*(1-.55*t)
        const u=(i-7)*.087+t*(.054*Math.sin(a)+.045*Math.cos(a*1.16))
        const z=.113*Math.cos(i*3)+.038*Math.sin(a)
        for(let k=0;k<sides;k++)
          positions.setXYZ((i*sections+j)*sides+k,u+w*chord[k][0],h*t,z+w*chord[k][1])
      }
    }
    positions.needsUpdate=true
  })
  for(let i=0;i<60;i++){
    const x=(rng()-.5)*1.52,z=.31+rng()*.51
    box(hearth,rng()<.45?coal:charcoal,x,.25+rng()*.05,z,.026+rng()*.082,.075,.05).rotation.y=rng()*pi
  }
  for(const s of [-1,1]){
    const x=s*.631
    rod(hearth,iron,x,.486,.871,.029,.491,.036)
    oval(hearth,brass,x,.751,.871,.058,.068,.058)
    bar(hearth,iron,[x,.42,.871],[x,.329,.261],.046)
    for(const k of [-1,1])bar(hearth,iron,[x,.369,.871],[x+.123*k,.237,.943],.022)
    const start=[-.748,.432+s*.066,.605+s*.169],end=[.764,.432-s*.066,.605+s*.169]
    bar(hearth,charcoal,start,end,.078)
    for(let j=0;j<13;j++){
      const u=rng()
      box(hearth,coal,-.748+u*1.512,.432+s*.066*(1-u*2),.681+s*.169,.006+rng()*.11,.003+rng()*.006,.006)
    }
  }
  const lightPool=light(scene,0,.705,-2.729,0xff8429,6.64,4.78)
  r.ticks.push((dt,{time=0})=>{lightPool.intensity=6.9+.38*Math.cos(8.7*time)+.35*Math.cos(13.1*time)})
}

function guardroom(r){
  const {height:h,solid:g,brass,iron,ivory,trim,walnut,lit}=r
  const hearth=group(g,0,0,-r.depth/2)
  r.block(0,-3.22,2.77,1.22)
  box(hearth,r.finish('stone',0x382820,4,4),0,.91,.057,2.29,1.82,.086)
  box(hearth,trim,0,.1,.594,2.78,.2,1.21,.019)
  box(hearth,iron,0,.211,.52,1.98,.044,.885)
  contact(hearth,0,.005,.88,5.067,1.87,.66)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++)box(hearth,trim,1.115*s,.362+i*.319,.445,.299,.315,.893,.01)
    for(const [y,w,b] of [[.267,.445,.129],[1.61,.381,.084],[1.727,.459,.164]])
      box(hearth,trim,1.115*s,y,.492,w,b,.969,.011)
    // Both hanging cloths have true folds and a scalloped lower edge.
    const panel=new T.PlaneGeometry(1.63,2.81,64,10)
    const v=panel.attributes.position
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),y=v.getY(i)
      v.setXYZ(i,x,y+(1.405-y)*.007*Math.cos(x*20),.034*Math.cos(x*22)+.008*Math.sin(x*4+y))
    }
    panel.computeVertexNormals()
    const banner=printMaterial(r,512,880,hanging,s>0)
    mesh(hearth,banner,panel,s*2.675,2.24,.148)
    rod(hearth,brass,s*2.675,3.717,.149,.032,2.03).rotation.z=half
    for(const k of [-1,1])oval(hearth,brass,s*2.675+k*1.04,3.717,.149,.07,.07,.07)
    for(let k=-4;k<=4;k++)box(hearth,s<0?r.blue:ivory,s*2.675+k*.186,3.686,.152,.093,.132,.066)
    for(let k=-16;k<=16;k++)rod(hearth,brass,s*2.675+k*.048,.79,.142,.006,.135,.014,6)
  }
  for(const [y,w,b,d] of [[1.87,2.86,.13,1.09],[2.116,2.68,.383,.97],[2.34,2.88,.113,1.12]])
    box(hearth,trim,0,y,d/2,w,b,d,.011)
  frame(hearth,trim,0,2.114,.994,2.584,.305,.039,.037)
  for(let i=-6;i<=6;i++){
    const centre=i*.179
    box(hearth,trim,centre,2.121,1.007,.102,.102,.066,.01).rotation.z=pi/4
    oval(hearth,brass,centre,2.121,1.044,.013,.013,.008)
  }
  const hood=new T.BoxGeometry(2.561,h-2.37,1),v=hood.attributes.position
  for(let i=0;i<v.count;i++)if(v.getY(i)>0){
    v.setX(i,v.getX(i)*.56)
    v.setZ(i,v.getZ(i)*.58-.21)
  }
  hood.computeVertexNormals()
  mesh(hearth,trim,hood,0,(h+2.37)/2,.5)
  const emblem=group(hearth,0,2.935,.936)
  emblem.rotation.x=-.19
  for(const n of [0,1]){
    const shield=new T.Shape()
    shield.moveTo(-.337,.327);shield.lineTo(.337,.327)
    shield.bezierCurveTo(.337,-.165,.33,-.218,0,-.418)
    shield.bezierCurveTo(-.33,-.218,-.337,-.165,-.337,.327)
    const face=mesh(emblem,n?r.blue:brass,new T.ExtrudeGeometry(shield,{depth:.027,bevelSize:.01,bevelThickness:.006,bevelSegments:2}),0,0,n*.041)
    if(n)face.scale.set(.88,.9,1)
  }
  for(const [u,y] of [[-.142,.133],[.142,.133],[0,-.121]]){
    for(let i=-1;i<2;i++)oval(emblem,brass,u+.044*i,y+.014,.079,.026,.076-Math.abs(i)*.019,.01).rotation.z=-i*.65
    box(emblem,brass,u,y-.033,.09,.116,.017,.024)
  }
  embers(r,hearth)
  for(const y of [2.78,2.871])ring(g,iron,0,y,0,.741,.027).rotation.x=half
  for(let i=0;i<12;i++){
    const x=.74*Math.cos(TAU*i/12),z=.74*Math.sin(TAU*i/12)
    if(!(i%3))bar(g,iron,[0,h,0],[x,2.85,z],.011)
    rod(g,brass,x,2.881,z,.077,.068,.025)
    rod(g,ivory,x,3.014,z,.035,.22)
    oval(g,lit,x,3.169,z,.021,.049,.021)
  }
  // Against the east wall, a stand of short pikes and riveted bucklers.
  const rack=group(g,3.91,0,.213,-half)
  for(const y of [.161,1.285])box(rack,walnut,0,y,0,3.365,.174,.198,.007)
  for(let i=-3;i<=3;i++){
    const x=i*.473
    rod(rack,r.oak,x,1.116,.104,.026,2.214)
    rod(rack,brass,x,2.203,.104,.046,.169)
    rod(rack,iron,x,2.448,.104,.004,.424,.095,4)
    if(i%2===0)continue
    oval(rack,walnut,x,1.159,.176,.387,.387,.082)
    ring(rack,iron,x,1.159,.208,.361,.031)
    oval(rack,iron,x,1.159,.264,.098,.098,.071)
    for(let k=0;k<8;k++)oval(rack,brass,x+.323*Math.cos(k*pi/4),1.159+.323*Math.sin(k*pi/4),.23,.019,.019,.019)
  }
  r.block(3.953,.213,.824,3.42)
  coffer(r,-2.31,-2.168)
  lectern(r,2.24,-2.133)
}

function coffer(r,x,z){
  const {oak,walnut,iron,brass,ivory}=r
  const g=group(r.solid,x,0,z)
  r.block(x,z,1.475,.797)
  contact(g,.049,.005,.05,2.969,1.61,.62)
  box(g,walnut,0,.209,0,1.352,.158,.672,.016)
  for(const s of [-1,1]){
    box(g,oak,s*.673,.463,0,.064,.473,.705,.009)
    box(g,oak,0,.46,s*.334,1.396,.47,.057,.006)
    for(const k of [-1,1]){
      box(g,walnut,s*.577,.114,k*.284,.164,.228,.135,.012)
      contact(g,s*.577,.005,k*.284,.56,.47,.7)
      box(g,iron,s*.495,.445,k*.368,.073,.505,.026,.004)
      for(let j=0;j<4;j++)oval(g,brass,s*.495,.252+j*.129,k*.386,.013,.013,.014)
    }
  }
  frame(g,walnut,0,.453,.368,.896,.406,.043,.018)
  box(g,brass,0,.52,.397,.109,.106,.017,.007)
  oval(g,iron,0,.531,.411,.013,.013,.008)
  box(g,iron,0,.508,.411,.013,.037,.008)
  for(let i=-2;i<=1;i++){
    const x=i*.269+.103
    rod(g,ivory,x,.413,0,.101,.509,.097,19).rotation.x=half
    ring(g,brass,x,.413,.023,.103,.015)
  }
  for(let i=-1;i<=1;i++){
    rod(g,ivory,i*.245,.57,0,.081,.527).rotation.x=half
    ring(g,brass,i*.245,.57,-.016,.083,.01)
  }
  const lid=group(r.scene,x,.706,z-.346)
  lid.name='Coffer lid'
  box(lid,walnut,0,.061,.346,1.45,.135,.766,.017)
  for(const s of [-1,1]){
    box(lid,iron,s*.495,.141,.346,.081,.021,.777,.006)
    box(lid,brass,s*.495,.063,.732,.081,.139,.028,.004)
  }
  box(lid,brass,0,.011,.758,.119,.23,.033,.011)
  ring(lid,iron,0,-.059,.789,.04,.011)
  batchStatic(lid)
  let open=false
  r.objects.push({x,y:.767,z:z+.36,sound:'wood',radius:.577,
    label:()=>open?'Close the coffer':'Open the coffer',use(){open=!open}})
  r.ticks.push(dt=>{lid.rotation.x=damp(lid.rotation.x,open?-1.486:0,6,dt)})
}

function lectern(r,x,z){
  const {oak,walnut,brass,ivory}=r
  const g=group(r.solid,x,0,z)
  r.block(x,z,1.195,.858)
  contact(g,0,.005,0,1.974,1.488,.71)
  box(g,walnut,0,.077,0,.835,.154,.659,.014)
  for(const s of [-1,1]){
    rod(g,oak,s*.271,.56,0,.07,.87,.102,8)
    for(const b of [.201,.853])rod(g,brass,s*.271,b,0,.107,.041)
    bar(g,walnut,[s*.271,.536,0],[s*.368,.91,.267],.046)
  }
  const top=group(g,0,1.052,0)
  top.rotation.x=-half+.519
  box(top,oak,0,0,0,1.146,.736,.094,.012)
  box(top,brass,0,-.333,.083,1.148,.043,.137,.005)
  box(top,walnut,0,0,.066,.899,.617,.031,.009)
  for(const s of [-1,1]){
    box(top,ivory,s*.209,0,.111,.402,.546,.061,.004)
    plate(top,printMaterial(r,512,672,manuscript,s<0?0:3),s*.209,0,.143,.4,.546)
  }
  const spine=group(r.scene,x,1.052,z)
  spine.rotation.x=top.rotation.x
  const page=group(spine,0,0,.148)
  page.name='Illuminated leaf'
  for(const s of [-1,1]){
    const side=plate(page,printMaterial(r,512,672,manuscript,s<0?2:1),.209,0,s*.0006,.4,.546)
    if(s<0)side.rotation.y=pi
  }
  let turned=false,angle=0
  r.objects.push({x,y:1.168,z:z+.107,sound:'paper',radius:.405,
    label:()=>turned?'Turn back one page':'Turn the page',use(){turned=!turned}})
  r.ticks.push(dt=>{
    angle=clamp(angle+(turned?1:-1)*dt*1.41,0,1)
    page.rotation.y=-pi*smooth(0,1,angle)
  })
}

function station(r){
  const {scene,solid:g,brass,blue,iron,ivory,oak,walnut,lit}=r
  const back=-r.depth/2
  const counter=group(g,0,0,back)
  r.block(0,back+.594,4.14,1.188)
  contact(counter,0,.005,.971,6.37,1.6,.68)
  for(const s of [-1,1])contact(counter,s*1.738,.005,1.044,1.711,.926,.54)
  box(counter,walnut,0,.499,.544,3.98,.998,.955,.011)
  r.wear(counter,0,.054,1.023,3.96,.108)
  r.wear(counter,0,.004,1.279,3.98,.509,0,true)
  bar(counter,brass,[-1.88,.159,1.149],[1.88,.159,1.149],.023)
  for(let i=-1;i<=1;i++)bar(counter,brass,[i*1.846,.159,1.149],[i*1.846,.159,1.01],.021)
  for(let i=-3;i<=3;i++)
    frame(counter,oak,i*.554,.496,1.039,.497,.744,.038,.044)
  box(counter,oak,0,1.01,.571,4.109,.097,1.136,.01)
  box(counter,brass,0,.946,1.059,4.041,.026,.031)
  for(const s of [-1,1]){
    const pane=group(counter,.946*s,1.064,.549)
    box(pane,blue,0,.614,-.32,1.853,1.463,.125)
    // Behind the grille, bundles of cardstock sit in shallow pigeonholes.
    for(let i=-4;i<=4;i++)box(pane,oak,i*.181,.618,-.188,.013,1.13,.203)
    for(let j=0;j<=4;j++)box(pane,oak,0,.074+j*.273,-.182,1.469,.017,.215)
    for(let i=0;i<32;i++)if(i%3!==1){
      const height=.025+r.rng()*.078
      box(pane,ivory,(i%8-3.5)*.181,.084+height*.5+Math.floor(i/8)*.273,-.185,.146,height,.156)
    }
    frame(pane,walnut,0,.676,0,1.921,1.422,.129,.135)
    frame(pane,brass,0,.676,.073,1.743,1.253,.024,.044)
    for(let i=-9;i<=9;i++)if(Math.abs(i)>2)
      rod(pane,brass,.086*i,.683,.064,.012,1.195)
    for(let i=-2;i<=2;i++)
      rod(pane,brass,.086*i,.798,.064,.012,.944)
    ring(pane,brass,0,.155,.066,.235,.023,pi)
    box(pane,walnut,0,1.487,.006,1.92,.293,.154)
    box(pane,blue,0,1.479,.089,1.616,.203,.023,.008)
    label(pane,s<0?'B I L L E T S':'R E N S E I G N E M E N T S',0,1.48,.105,1.387,.136,
      {color:'#ffefc9',font:'Arial',pixels:768})
  }
  for(const s of [-1,1])box(counter,walnut,1.931*s,1.868,.331,.143,1.629,.608)
  box(counter,oak,0,2.749,.399,4.149,.104,.813,.014)
  box(counter,blue,0,3.064,.354,3.311,.41,.149,.021)
  frame(counter,ivory,0,3.064,.435,3.246,.364,.017,.018)
  label(counter,'L A N G E A I S',0,3.069,.449,2.718,.291,
    {color:'#f9f8ee',font:'Arial',pixels:1024,size:.838})
  for(const z of [-1.57,1.57])for(const x of [-1.8,1.8]){
    rod(g,iron,x,3.545,z,.019,.51)
    rod(g,brass,x,3.789,z,.109,.096,.073)
    rod(g,blue,x,3.208,z,.049,.17,.211,24)
    rod(g,brass,x,3.121,z,.216,.019,.219,24)
    oval(g,lit,x,3.074,z,.141,.129,.141)
  }
  light(scene,.11,2.294,-1.784,0xffd996,4.5,3.9)
  departures(r,-3.159,2.021,back+.169)
  clock(r,3.039,2.409,back+.203)
  bell(r,-1.004,back+.888)
  validator(r,2.769,-1.952)
  for(const s of [-1,1]){
    const z=.181+s*1.299
    const posterFrame=group(g,4.201,1.998,z,-half)
    box(posterFrame,walnut,0,0,.007,1.045,1.528,.075,.009)
    frame(posterFrame,brass,0,0,.052,.974,1.436,.033,.026)
    plate(posterFrame,printMaterial(r,512,768,poster,s<0),0,0,.06,.923,1.388)
    const side=s*3.823
    const bench=group(g,side,0,s>0?.679:0,-s*half)
    const size=s>0?3.691:4.203
    r.block(side,s>0?.679:0,.825,size)
    for(let i=-3;i<=3;i++){
      box(bench,oak,0,.442,i*.072,size,.049,.063,.008)
      box(bench,oak,0,.793+i*.069,-.261-i*.009,size,.058,.052,.006)
    }
    for(const k of [-1,0,1]){
      const x=k*(size*.5-.122)
      for(const d of [-1,1]){
        box(bench,iron,x,.215,d*.188,.056,.43,.045,.009)
        contact(bench,x,.005,d*.188,.385,.339,.38)
      }
      box(bench,iron,x,.383,0,.07,.07,.588)
      box(bench,iron,x,.731,-.304,.056,.658,.044).rotation.x=-.128
      bar(bench,iron,[x,.4,.177],[x,.661,.177],.022)
      bar(bench,iron,[x,.657,.177],[x,.657,-.262],.022)
    }
    contact(bench,0,.005,0,size*1.54,1.34,.46)
    {
      const caseBody=group(bench,s>0?.931:1.524,.469,.006,s>0?-.08:.187)
      contact(bench,s>0?.931:1.524,.466,.006,1.131,.684,.53)
      box(caseBody,r.finish('linen',0x773b2f),0,.211,0,.638,.419,.247,.035)
      for(const k of [-1,1]){
        box(caseBody,walnut,k*.194,.208,0,.048,.431,.258,.006)
        box(caseBody,brass,k*.196,.361,.134,.064,.071,.022,.005)
        rod(caseBody,brass,k*.091,.448,0,.009,.061)
      }
      box(caseBody,walnut,0,.479,0,.211,.041,.046,.017)
      label(caseBody,s>0?'TOURS':'SAUMUR',.013,.216,.129,.181,.074,{roll:-.29,bg:'#ecdda9',font:'Arial',pixels:144})
    }
  }
}

function clock(r,x,y,z){
  const g=group(r.solid,x,y,z)
  rod(g,r.blue,0,0,0,.578,.178,.578,48).rotation.x=half
  ring(g,r.brass,0,0,.09,.534,.029)
  mesh(g,r.ivory,new T.CircleGeometry(.526,64),0,0,.092)
  for(let i=0;i<60;i++){
    const m=i*TAU/60,major=i%5===0,offset=major?.437:.468
    box(g,r.iron,Math.sin(m)*offset,Math.cos(m)*offset,.102,
      major?.032:.01,major?.096:.034,.009).rotation.z=-m
  }
  const hour=group(r.scene,x,y,z+.118),minute=group(r.scene,x,y,z+.137)
  hour.name='Station hours';minute.name='Station minutes'
  box(hour,r.iron,0,.12,0,.064,.327,.012,.004)
  box(minute,r.iron,0,.164,0,.042,.484,.012,.004)
  oval(g,enamel(0xb72d25),0,0,.153,.045,.045,.018)
  r.ticks.push((dt,{utc=9+1/3})=>{
    hour.rotation.z=-(utc+2)*TAU/12
    minute.rotation.z=-(utc+2)*TAU
  })
}

function departures(r,x,y,z){
  const g=group(r.solid,x,y,z)
  box(g,r.blue,0,0,0,1.924,.985,.136,.013)
  box(g,r.iron,0,-.116,.079,1.797,.543,.025)
  label(g,'D É P A R T S',0,.286,.087,1.51,.153,{color:'#e4eee1',font:'Arial'})
  const signs=['Tours','Saumur','En gare','En ligne'].map((text,i)=>{
    const destination=i<2
    const sign=label(r.scene,text,x,y+(destination?-.029:-.258),z+.099,1.47,destination?.262:.148,
      {color:destination?'#ffcd63':'#e4eee1',font:'Consolas, monospace'})
    sign.name=text
    return sign
  })
  r.ticks.push((dt,{train})=>{
    const east=train?.destination!=='Saumur',platform=!!(train?.doors||train?.speed===0)
    signs[0].visible=east;signs[1].visible=!east
    signs[2].visible=platform;signs[3].visible=!platform
  })
}

function bell(r,x,z){
  const g=group(r.solid,x,1.065,z)
  rod(g,r.iron,0,.023,0,.141,.046,.147,32)
  rod(g,r.brass,0,.051,0,.132,.029,.138,32)
  mesh(g,r.brass,new T.SphereGeometry(.118,32,14,0,TAU,0,half),0,.068,0)
  const head=group(r.scene,x,1.243,z)
  head.name='Bell plunger'
  rod(head,r.iron,0,.03,0,.008,.072)
  oval(head,r.brass,0,.061,0,.043,.019,.043)
  label(g,'SONNEZ',0,-.077,.255,.465,.081,
    {color:'#392414',bg:'#e2ba6d',font:'Arial',pixels:256})
  let age=2
  r.objects.push({x,y:1.209,z,sound:'bell',label:'Ring the bell',use(){age=0}})
  r.ticks.push(dt=>{
    age+=dt
    head.position.y=1.243-.048*Math.exp(-age*12)*Math.cos(age*33)
  })
}

function validator(r,x,z){
  const {blue,iron,brass,scene,ivory}=r
  const g=group(r.solid,x,0,z)
  const yellow=enamel(0xf6b91e)
  r.block(x,z,.56,.63)
  contact(g,0,.005,0,1.488,1.44,.68)
  box(g,blue,0,.037,0,.543,.073,.572,.018)
  box(g,blue,0,.557,-.068,.252,1.089,.284,.031)
  box(g,yellow,0,1.059,0,.462,.153,.554,.022)
  box(g,iron,0,1.143,-.017,.399,.021,.484,.005)
  box(g,yellow,0,1.355,-.062,.462,.337,.431,.037)
  box(g,blue,0,1.373,.158,.393,.174,.017,.008)
  label(g,'COMPOSTAGE',0,1.373,.169,.374,.066,{color:'#f8ebbb',font:'Arial',pixels:256})
  const slip=group(scene,x,1.158,z+.212)
  slip.name='Rail ticket'
  box(slip,ivory,0,0,0,.181,.008,.289)
  const paper=printMaterial(r,360,580,(c,w,h)=>{
    c.fillStyle='#ffedc5';c.fillRect(0,0,w,h)
    c.fillStyle='#123354';c.fillRect(0,0,w,78)
    c.font='bold 34px Georgia, serif';c.fillStyle='#ffedc5'
    c.fillText('VAL DE LOIRE',w/2,43)
    c.fillStyle='#123354';c.strokeStyle='#123354';c.lineWidth=3
    c.strokeRect(12,93,w-24,299)
    c.font='24px Georgia, serif';c.fillText('CHEMIN DE FER',w/2,138)
    c.font='bold 52px Georgia, serif';c.fillText('LANGEAIS',w/2,211,w-56)
    c.font='21px Consolas, monospace';c.fillText('2ᵉ CLASSE    № 0037',w/2,268)
    for(let i=0;i<17;i++)c.fillRect(i*22,418,12,3)
    c.font='bold 40px Arial';c.fillText('LANGEAIS',w/2,478)
    c.font='22px Consolas, monospace';c.fillText('T O U R A I N E',w/2,536)
  })
  plate(slip,paper,0,.005,0,.179,.286).rotation.x=-half
  const mark=label(slip,'VALIDÉ',-.016,.0056,.027,.102,.037,
    {pitch:-half,roll:.08,color:'#96302c',font:'Arial',pixels:192})
  const punch=group(scene,x,1.23,z+.166)
  punch.name='Ticket punch'
  box(punch,brass,0,0,0,.163,.077,.068,.008)
  // A spring-loaded die catches the ticket, stamps it and returns the
  // punched end to the player. A second press withdraws the used slip.
  const target=new T.Vector3(),orient=new T.Quaternion(),tilt=new T.Quaternion()
  tilt.setFromEuler(new T.Euler(half-.16,.11,-.086))
  const hold=inspectionGlove(scene)
  let age=3,stamped=false
  mark.visible=false
  r.objects.push({
    get held(){return !stamped&&age<2},
    get x(){return this.held?slip.position.x:x},
    get y(){return this.held?slip.position.y:1.228},
    get z(){return this.held?slip.position.z:z+.228},
    get radius(){return this.held?.144:.318},
    sound:'metal',
    putAway(){if(!stamped)age=3;hold()},
    label:()=>stamped?'Take the ticket':age<2?'Put the ticket away':'Stamp the ticket',
    use(){
      if(age<.56&&stamped)return
      if(!stamped&&age<2){age=1.682;return}
      stamped=!stamped;age=0
    }})
  r.ticks.push((dt,environment,camera)=>{
    age+=dt
    const cycle=stamped?smooth(0,.204,age)-smooth(.315,.53,age):0
    slip.position.set(x,1.158,z+.212-.076*cycle)
    slip.quaternion.identity()
    punch.position.y=1.23-.031*(stamped?smooth(.14,.226,age)-smooth(.25,.33,age):0)
    mark.visible=stamped?age>.212:age<2
    slip.visible=true
    hold()
    if(!stamped&&age<2){
      if(!camera){slip.visible=false;return}
      const lift=smooth(.163,.671,age)
      slip.position.z+=.158*smooth(0,.168,age)
      target.set(.044,-.035-.427*smooth(1.686,2,age),-.367)
        .applyQuaternion(camera.quaternion).add(camera.position)
      slip.position.lerp(target,lift)
      slip.quaternion.slerp(orient.copy(camera.quaternion).multiply(tilt),lift)
      hold(camera,slip,smooth(0,.67,age),true)
    }
  })
}
