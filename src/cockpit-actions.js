import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {smooth} from './math.js'

const ink=0x171b1e, slate=0x343b40, brass=0xe0b669, silver=0xadb4b5
const part=(x,y,z,angle=0)=>new Matrix4().makeRotationX(angle).setPosition(x,y,z)
const p=new Vector3(), n=new Vector3(), color=new Color(), pose=new Matrix4()
const wristAxis=new Vector3(0,0,1)

// Workshop dimensions in millimetres. Combine the castings into one draw,
// the illuminated legends into a second. Only moving sections need new
// positions. This also keeps the hit points in the sprung body's frame.
class Castings {
  position=[];normal=[];rgb=[];indices=[]
  add(geo,tint,x,y,z,rotation=0){
    const {position,normal}=geo.attributes, offset=this.count
    color.setHex(tint)
    if(rotation)geo.rotateZ(rotation)
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      this.position.push(p.x+x,p.y+y,p.z+z)
      n.fromBufferAttribute(normal,i)
      this.normal.push(n.x,n.y,n.z)
      this.rgb.push(color.r,color.g,color.b)
    }
    const count=geo.index?.count??position.count
    for(let i=0;i<count;i++)this.indices.push(offset+(geo.index?geo.index.getX(i):i))
    geo.dispose()
  }
  get count(){return this.position.length/3}
  box(x,y,z,w,h,d,r,tint,angle){
    this.add(new RoundedBoxGeometry(w,h,d,1,r),tint,x,y,z,angle)
  }
  boss(x,y,z,r,d,tint){
    this.add(new CylinderGeometry(r,r,d,28).rotateX(Math.PI/2),tint,x,y,z)
  }
  bead(r,z,tint){
    this.add(new TorusGeometry(r,.83,6,36),tint,0,0,z)
  }
  stroke(points,z,width,tint){
    for(let i=2;i<points.length;i+=2){
      const x=points[i-2],y=points[i-1],dx=points[i]-x,dy=points[i+1]-y
      this.add(new BoxGeometry(Math.hypot(dx,dy)+width*.55,width,.45),tint,
        x+dx/2,y+dy/2,z,Math.atan2(dy,dx))
    }
  }
  finish(root,material){
    const geo=this.geometry=new BufferGeometry()
    geo.setIndex(this.indices)
    for(const [name,data] of [['position',this.position],['normal',this.normal],['color',this.rgb]]){
      geo.setAttribute(name,new Float32BufferAttribute(data,3))
    }
    this.rgb=this.indices=null
    const mesh=new Mesh(geo,material)
    mesh.name=material.name
    root.add(mesh)
  }
  place(from,to,matrix,rotate){
    const {position,normal}=this.geometry.attributes
    if(to===from)return
    for(let i=from;i<to;i++){
      p.fromArray(this.position,i*3).applyMatrix4(matrix).multiplyScalar(.001)
      position.setXYZ(i,p.x,p.y,p.z)
      if(rotate){
        n.fromArray(this.normal,i*3).transformDirection(matrix)
        normal.setXYZ(i,n.x,n.y,n.z)
      }
    }
    position.needsUpdate=true
    if(rotate)normal.needsUpdate=true
  }
}

function ignition(m,light,trim){
  m.boss(0,0,1.3,18,4,ink)
  m.boss(0,0,3.8,16,2,trim)
  m.boss(0,0,5.2,13,2,slate)
  m.bead(14.5,5,trim)
  light.add(new TorusGeometry(12.7,.45,4,36),0xc19d6b,0,0,6.17)
  for(const a of [-.54,.56,1.08]){
    light.box(Math.sin(a)*11,Math.cos(a)*11,6.35,1.4,3,.4,.15,0xffdb94,-a)
  }
}

function legend(light,id,z){
  const trace=(points,width=1.35)=>light.stroke(points,z,width,0xffffff)
  if(id==='hazards'){
    trace([-7,-5,0,6.5,7,-5,-7,-5],1.7)
    trace([-2,-2.5,0,1,2,-2.5,-2,-2.5],1)
  }else if(id==='lights'){
    trace([0,5,4,4.5,6.5,2.7,7,0,6.5,-2.7,4,-4.5,0,-5,0,5])
    for(const y of [-3,0,3])trace([-7,y-1.6,-2,y])
  }else if(id==='wipers'){
    trace([-7,3,-4,-4,4,-4,7,3,3,4.5,-3,4.5,-7,3])
    trace([0,-4,3,2.5])
  }else{
    const side=id==='window'?-1:1
    trace([6*side,-4,-6*side,-4,-6*side,4,2*side,4,6*side,1,6*side,-4])
    trace([0,1,0,-6])
    trace([-2.5,-4,0,-6.5,2.5,-4])
  }
}

function dashboard(clio){
  const shell=new Castings(),light=new Castings(),trim=clio?silver:brass
  const sections=[],targets=[]
  function set(at,build,id=null){
    const a=shell.count,b=light.count
    build()
    sections.push({at,id,a,b,end:shell.count,last:light.count})
    if(id)targets.push({id,centre:new Vector3(0,0,id==='ignition'?25:13)
      .applyMatrix4(at).multiplyScalar(.001),radius:id==='ignition'?.023:.017})
  }
  // Fit the tilted radio recess in the Chipie and the ledge below the
  // original RIVE oil and fuel gauges. Leave the shift gate completely clear.
  const plate=clio?part(59,770,-350,-.553):part(83,637,-136,-.46)
  const onPlate=x=>plate.clone().multiply(part(x,0,0))
  const span=clio?104:78
  set(plate,()=>{
    shell.box(0,0,-11,span*2,74,24,5,ink)
    shell.box(0,0,0,span*2-4,69,4,2,clio?slate:0x583929)
    for(const side of [-1,1]){
      shell.box(0,side*30,2,span*2-14,1.6,1.1,.4,clio?ink:trim)
      for(const row of [-1,1])shell.boss(side*(span-6),row*24,2.1,1.6,1,trim)
    }
  })
  const key=onPlate(clio?-71:-42)
  set(key,()=>ignition(shell,light,trim))
  set(key,()=>{
    shell.boss(0,0,7,8.5,2.8,silver)
    shell.box(0,0,11,3.2,10,7,1,silver)
    shell.box(0,0,18,10,26,13,3,ink)
    shell.box(0,0,24,7.5,22,2.3,1,slate)
    shell.box(0,6,25.4,3,6,.8,.4,trim)
    light.box(0,6,26,1.5,5,.65,.25,0xffffff)
  },'ignition')
  const push=(id,at,round=false)=>{
    set(at,()=>{
      if(round){
        shell.boss(0,0,4,12.4,9,ink)
        shell.bead(11.6,8.5,trim)
      }else{
        shell.box(0,0,3,28,44,5,2,ink)
        if(!clio)shell.box(0,0,5,26,41,2,1.6,trim)
      }
    })
    set(at,()=>{
      const enamel=id==='hazards'?0xbb241b:clio?0x363741:0x13292d
      if(round)shell.boss(0,0,10.5,10.5,6,enamel)
      else{
        shell.box(0,0,8.5,23,37,9,2.4,enamel)
        for(const y of [-14,-11])shell.box(0,y,13,15,1.3,1.4,.6,ink)
        shell.box(0,13,13,11,2,1,.4,ink)
        light.box(0,13,13.55,9,1.5,.4,.16,0xffffff)
      }
      legend(light,id,round?13.85:13.35)
    },id)
  }
  if(clio){
    // Keep the triangle on the original leftmost switch, beside the
    // heated rear screen. The other rockers fit within the recess.
    push('lights',onPlate(-27))
    push('hazards',part(-132,791,-355,-.553))
    push('wipers',onPlate(5))
  }else{
    for(const [i,id] of ['lights','hazards','wipers'].entries()){
      const j=1-i
      push(id,part(-88,754+29*j,-148.5-9.3*j,-.31),true)
    }
  }
  push('window',onPlate(clio?45:9))
  push('passengerWindow',onPlate(clio?77:43))
  const root=new Group()
  root.name='Tableau de bord'
  shell.finish(root,new MeshStandardMaterial({name:'Commutateurs',vertexColors:true,
    roughness:.39,metalness:.27,emissive:0x12100f}))
  light.finish(root,new MeshBasicMaterial({name:'Témoins',vertexColors:true,toneMapped:false}))
  function update(car,cabin,dt){
    for(const s of sections){
      const {id,at,a,end,b,last}=s
      const key=id==='ignition',glass=id==='window'||id==='passengerWindow'
      const on=key?car.ignition!==false:glass?car[id+'Open']>0:
        id==='wipers'?car.wipers==='on':id?car[id]:false
      let turn=key?(cabin.cranking>.25?-1.08:on?-.56:.54):0
      let press=on?1:0
      if(glass){
        const height=car[id+'Open']||0
        if(height!==s.height)s.direction=height>s.height?1:-1
        s.height=height
        press=Math.sin(height*Math.PI)
        turn=s.direction*.135*press
      }
      if(s.turn!==undefined){
        // The spring-loaded key turns to start and returns to run. The
        // plungers have less travel and settle in about half the time.
        const step=dt*7.5
        turn=Math.max(s.turn-step,Math.min(s.turn+step,turn))
        press=Math.max(s.press-2*step,Math.min(s.press+2*step,press))
      }
      if(s.press!==press||s.turn!==turn){
        const rotate=s.turn!==turn
        s.press=press;s.turn=turn
        if(glass)pose.makeRotationX(turn)
        else pose.makeRotationZ(turn)
        pose.setPosition(0,0,key?0:-2*press).premultiply(at)
        shell.place(a,end,pose,rotate)
        light.place(b,last,pose,rotate)
      }
      if(!id)continue
      const tint=id==='hazards'?(car.hazardBlink>.5?0xffce52:car.hazards?0x77221a:0xffe7d2):
        on?(key?0x84f6b8:0x79deeb):id==='wipers'&&car.wipers==='auto'?0xfabf74:0xbdb9ae
      if(tint===s.tint)continue
      s.tint=tint
      const rgb=light.geometry.attributes.color
      color.setHex(tint)
      for(let i=b;i<last;i++)rgb.setXYZ(i,color.r,color.g,color.b)
      rgb.needsUpdate=true
    }
  }
  return {root,targets,update}
}

export class CockpitActions {
  constructor(game){
    this.game=game
    const {model}=game
    this.panel=dashboard(model.spec.id==='clio')
    model.body.add(this.panel.root)
    this.panel.update(game.car,game.cabin,0)
    this.update()
  }
  reset(){
    this.hand=null
    this.panel.update(this.game.car,this.game.cabin,1)
  }
  update(dt=0){
    const {car,cabin,state,model}=this.game
    this.panel.root.visible=!!car.cockpit||state==='photo'||state==='pause'&&this.game.cam.mode===2
    const hand=this.hand
    if(hand){
      if(car.parked||state==='play'&&(!car.cockpit||cabin.open||this.game.promenade.active)){
        this.hand=null
      }else{
        hand.time+=dt
        hand.reach=smooth(0,.19,hand.time)*(1-smooth(.33,.56,hand.time))
        if(hand.id==='ignition'){
          // Rotate about the key, keeping the knuckles on the barrel.
          const twist=hand.turn*smooth(.19,.32,hand.time)
          hand.rotation.setFromAxisAngle(wristAxis,twist).premultiply(hand.rest)
          hand.position.set(-.004,-.013,.034).applyQuaternion(hand.rotation).add(hand.centre)
        }
        if(!model.controls.touch(hand)){
          // A shift can start during the reach. Don't displace the palm
          // from a moving lever, but still honour the player's command.
          if(!hand.used&&state==='play')cabin.action(hand.id)
          this.hand=null
        }else if(!hand.used&&hand.time>=.19&&state==='play'){
          hand.used=true
          cabin.action(hand.id)
        }
        if(hand.time>=.56)this.hand=null
      }
    }
    if(this.panel.root.visible)this.panel.update(car,cabin,dt)
  }
  press(target){
    const {model,cabin,car}=this.game
    if(this.hand&&!this.hand.used)return
    if(this.hand||Math.abs(car.steer)>.18){
      cabin.action(target.id)
      return
    }
    // The closed glove touches with the crown of the index knuckle.
    // Point the wrist from the shoulder towards the switch and lean only
    // as far as necessary for the far side of the Chipie's longer dash.
    const shoulder=model.controls.links[1].shoulder.clone().add(model.controls.driver.position)
    const direction=target.centre.clone().sub(shoulder)
    const lean=Math.min(.09,Math.max(0,direction.length()-.564)*1.23)
    direction.z+=lean
    const rotation=new Quaternion().setFromUnitVectors(new Vector3(0,0,-1),direction.normalize())
    const position=new Vector3(-.004,-.013,.034).applyQuaternion(rotation).add(target.centre)
    this.hand={id:target.id,position,rotation,lean,time:0,used:false,
      rest:rotation.clone(),turn:car.ignition?.64:-.78,centre:target.centre}
  }
  target(x=0,y=0){
    const {model,stage,car,cabin}=this.game
    if(!car.cockpit||Math.abs(x)>1||Math.abs(y)>1)return null
    const {camera}=stage
    camera.updateWorldMatrix(true,false)
    model.body.updateWorldMatrix(true,false)
    let best=1,selected,button
    // Measure the angular miss in both axes. Preserve a small touch margin
    // at portrait aspect ratios and favour the nearest legend on a panel.
    const test=(id,radius,switchTarget)=>{
      p.applyMatrix4(camera.matrixWorldInverse)
      if(p.z>-.06)return
      const reach=radius*camera.projectionMatrix.elements[5]/-p.z+.018
      p.applyMatrix4(camera.projectionMatrix)
      if(Math.abs(p.x)>1||Math.abs(p.y)>1)return
      const error=((p.x-x)*camera.aspect)**2+(p.y-y)**2
      const score=error/(reach*reach)
      if(score<best){best=score;selected=id;button=switchTarget}
    }
    for(const target of this.panel.targets){
      p.copy(target.centre).applyMatrix4(model.body.matrixWorld)
      test(target.id,target.radius,target)
    }
    for(const id of ['door','passengerDoor']){
      const door=id==='door'?model.driverDoor:model.passengerDoor
      if(!door)continue
      door.handleWorld(p,true)
      test(id,.055)
      door.pullWorld(p)
      test(id,.049)
      const side=id==='door'?-1:1,clio=model.spec.id==='clio'
      // The GT has two rockers on each armrest. The Clio retains a
      // manual winder. Both follow the physical door through its swing.
      if(clio)p.set(side*.646,.511,-.295)
      else p.set(side*.571,.651,.129)
      door.leaf.localToWorld(p)
      test(side<0?'window':'passengerWindow',clio?.052:.041)
    }
    return selected?{label:cabin.label(selected),use:()=>button?this.press(button):cabin.action(selected)}:null
  }
}
