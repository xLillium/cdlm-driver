import * as T from 'three/webgpu'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Fn,attribute,cameraPosition,positionWorld,normalWorldGeometry,vec2,vec3,
  dot,reflect,mix,smoothstep,texture,cubeTexture,fwidth,uv} from 'three/tsl'
import {reflectedStreet} from './artisan.js'
import {shellHit} from './vehicle-reflections.js'
import {panels,satinLimit} from './commerce-craft.js'
import {foyerArt} from './foyer.js'
import {kelvin} from './interiors.js'

// Survey frames of the outside sheets (world metres). Several lights have
// a full-width backing pane, a split pair in front and a separate fan.
// Project all three in one frame, independent of the GLB's face winding.
const office=[-.5164,.8563],arch=[.783,.622],wing=[.792,.611],hotel=[.654,.756]
const openings=[]
function opening(axis,id,x,y,z,w,h,offset=0){
  const n=new T.Vector3(axis[0],0,axis[1]).normalize()
  const u=new T.Vector3(n.z,0,-n.x),origin=new T.Vector3(x,y,z)
  const frame={origin,n,u,id,w,h,offset}
  openings.push(frame)
  return frame
}
const entrance=opening(office,1,187.794,41.046,-69.715,1.63,2.071,-1.682)
for(const i of [-1,0,1]){
  const x=i*2.881,z=i*1.737
  opening(office,0,189.198+x,41.066,-68.787+z,1.011,2.106,i*3.364)
  opening(office,2,189.102+x,45.141,-68.628+z,.718,.718,i*.53)
}
const vestibule=opening(arch,3,170.449,41.156,-71.872,2.364,2.693)
opening(wing,4,174.03,41.726,-76.412,1.058,1.971,-1.24)
opening(wing,4,176.215,41.77,-79.249,.918,1.675,.07)
opening(wing,4,177.765,41.213,-81.259,1.201,2.202,1.16)
for(const i of [-1,0,1])opening(hotel,4,163.472+i*2.19,41.555,-65.141-i*1.895,1.256,1.924,i*1.62)

// The valley outlet is centred directly on the two opening leaves.
// Retain the hopper and route the runoff through the hollow marquise.
// Move the lower barrel and clips to the right jamb before the solar
// hull copies the original positions. Only move complete connected parts.
const drainX=.914,canopy=43.181
export function clearEntrance(root){
  const {origin,u,n}=entrance
  const colour=new T.Color(),local=new T.Vector3(),v=new T.Vector3()
  root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material.name.endsWith(' | Iron'))return
    const inverse=mesh.matrixWorld.clone().invert()
    panels(mesh,(ids,p,normal,color)=>{
      const tint=colour.fromBufferAttribute(color,ids[0]).getHex()
      if(![0x272b2c,0x909598,0x777a76,0x696963].includes(tint))return
      let bottom=Infinity,top=-Infinity
      for(const i of ids){
        v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
        local.copy(v).sub(origin)
        if(Math.abs(local.dot(u))>.09||Math.abs(local.dot(n)-.31)>.12)return
        bottom=Math.min(bottom,v.y);top=Math.max(top,v.y)
      }
      const cap=tint===0x909598&&Math.abs(bottom-45.909)<.01&&top-bottom<.01
      if(bottom>canopy&&!cap)return
      for(const i of ids){
        v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
        if(tint===0x272b2c)v.addScaledVector(n,-.213) // door control
        else{
          v.y=Math.min(canopy,v.y)
          v.addScaledVector(u,drainX)
        }
        v.applyMatrix4(inverse)
        p.setXYZ(i,v.x,v.y,v.z)
      }
    })
  })
}

// Start with the surveyed sky and street irradiance. At the square the
// two existing radial street captures resolve silhouettes across the road.
// Reproject both from the glass before cross-fading the exposures.
function squareReflection(stage,ray,n){
  const air=reflectedStreet(stage,ray,n,false)
  if(!stage.coach)return air
  const {maps,origins,phase,gain}=stage.coach
  function sample(i){
    const read=d=>cubeTexture(maps[i].texture,d).level(0)
    const delta=positionWorld.sub(origins[i]),range=read(ray).a.mul(256)
    const q=shellHit(ray,delta,range)
    const hit=read(q)
    const weight=smoothstep(.41,.89,hit.a).oneMinus()
    return mix(air,hit.rgb,weight)
  }
  const near=smoothstep(18,36,cameraPosition.sub(positionWorld).length()).oneMinus()
  return mix(air,mix(sample(0),sample(1),phase),near.mul(gain.clamp()).mul(.78))
}

function glazing(stage){
  const art=foyerArt()
  const m=new T.MeshBasicNodeMaterial({name:'Langeais · accueil',side:T.DoubleSide})
  m.colorNode=Fn(()=>{
    const pane=attribute('pane','vec4'),span=attribute('span','vec2')
    const q=pane.xy,id=pane.z.round(),axis=attribute('outside','vec2')
    const attic=id.equal(2),hall=id.greaterThan(2),window=id.equal(4)
    const n=vec3(axis.x,0,axis.y),u=vec3(n.z,0,n.x.negate())
    const eye=cameraPosition.sub(positionWorld).normalize()
    const cosine=dot(eye,n).abs().max(.04)
    const ray=vec2(dot(eye,u),eye.y).negate().div(cosine)
    // Slab intersection with the first wall, floor or ceiling in room
    // space. Convert the hit back to the cubemap's unit box. The origin
    // at the probe centre is distinct from the eye at the glazing.
    const size=hall.select(vec3(6.2,3.15,3.1),attic.select(vec3(3.6,1.6,2.1),vec3(11,2.8,3.18)))
    const start=vec2(q.x.add(pane.w),q.y.add(attic.select(.43,window.select(.48,0))))
    const side=ray.greaterThan(vec2(0)).select(vec2(.5,1),vec2(-.5,0))
    const t=side.mul(size.xy).sub(start).abs().div(ray.abs().max(.0001))
    const depth=t.x.min(t.y).min(size.z)
    const hit=vec3(start.add(ray.mul(depth)),depth).div(size).mul(2).sub(vec3(0,1,1))
    const direction=vec3(hit.x.negate(),hit.yz)
    const read=map=>cubeTexture(map,direction).rgb
    const base=hall.select(read(art.vault),attic.select(read(art.attic),read(art.office)))
    const layer=(source,map,z)=>{
      const xy=start.add(ray.mul(z)).div(size.xy).add(vec2(.5,0))
      const ink=texture(map,xy.clamp())
      return mix(source,ink.rgb,ink.a.mul(smoothstep(z-.01,z,depth)))
    }
    const desk=layer(base,art.counter,1.64)
    const room=attic.select(base,layer(hall.select(base,desk),art.pendants,.86))
    const {night,dusk}=stage.optics
    const lamps=night.add(dusk.mul(.68)).clamp()
    // Remove the warm bounce painted into the office before applying
    // the lamp once in linear light. The separate vaulted hall keeps its
    // own illumination and the daylight transmission is unchanged.
    // The oak returns bounce more amber into the outer bays than the
    // pale map and lime walls in the centre of the room.
    const oak=smoothstep(.55,3.23,start.x.abs())
    const balance=attic.select(vec3(1,.614,.393),mix(vec3(1,.935,.478),vec3(1,.777,.415),oak))
    const gold=kelvin(2900).div(balance).mul(.396)
    const wash=mix(vec3(.158,.176,.221),hall.select(kelvin(2950).mul(.414),gold),lamps)
    const well=smoothstep(.03,1.36,depth).mul(.43).add(.57)
    const lintel=span.y.sub(q.y)
    const shade=smoothstep(.015,.38,lintel).mul(.42).add(.58)
    const inside=room.mul(wash).mul(well).mul(attic.select(.64,window.select(.58,1))).mul(shade)
    // Edge absorption and polished bevel in metres, including the round
    // lights. Filter both the rim and the reflected ray footprint.
    const local=vec2(q.x,q.y.sub(span.y.mul(.5)))
    const edge=span.mul(.5).sub(local.abs()),radial=local.length()
    const distance=attic.select(span.x.mul(.5).sub(radial),edge.x.min(edge.y))
    const pixel=fwidth(q).length().min(.06)
    const lip=smoothstep(.003,pixel.mul(.63).add(.017),distance).oneMinus()
    const rim=attic.select(local.div(radial.max(.001)),edge.x.lessThan(edge.y)
      .select(vec2(local.x.sign(),0),vec2(0,local.y.sign())))
    const bevel=u.mul(rim.x).add(vec3(0,rim.y,0)).mul(lip.mul(.14))
    const surface=n.add(bevel).normalize()
    const reflected=reflect(eye.negate(),surface)
    const blur=fwidth(surface).length().mul(.48).min(.36)
    const street=squareReflection(stage,reflected,surface)
    const high=smoothstep(-.086,.32,reflected.y)
    const sky=stage.skylight.sky.mul(high.mul(.86).add(.31))
    const image=mix(street,sky,blur).mul(vec3(1.19,1.46,1.77)).add(sky.mul(.57))
    const f=dot(eye,surface).abs().clamp().oneMinus().pow(5).mul(.958).add(.042)
    const endBay=id.equal(0).and(pane.w.greaterThan(3))
    const fresnel=f.mul(2).div(f.add(1)).mul(endBay.select(lamps.mul(.19).add(.81),1))
    const seal=smoothstep(.002,.122,distance).mul(.65).add(.35)
    const glint=sky.mul(lip).mul(.21)
    return mix(inside.mul(seal),image,fresnel).add(glint)
  })()
  satinLimit(m)
  return m
}

function glassSheets(stage,root,mesh){
  const g=mesh.geometry,{position:p}=g.attributes
  const pane=new T.BufferAttribute(new Float32Array(p.count*4),4)
  const outside=new T.BufferAttribute(new Float32Array(p.count*2),2)
  const span=new T.BufferAttribute(new Float32Array(p.count*2),2)
  const delta=new T.Vector3(),world=new T.Vector3(),selected=new Uint8Array(p.count)
  for(let i=0;i<p.count;i++){
    world.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
    for(const {origin,n,u,w,h,id,offset} of openings){
      delta.subVectors(world,origin)
      const x=delta.dot(u)
      if(Math.abs(delta.dot(n))>.08||Math.abs(x)>w*.5+.026||delta.y<-.026||delta.y>h+.026)continue
      selected[i]=1
      pane.setXYZW(i,x,delta.y,id,offset)
      outside.setXY(i,n.x,n.z)
      span.setXY(i,w,h)
      break
    }
  }
  const glass=[],other=[],f=g.index.array
  for(let i=0;i<f.length;i+=3){
    const a=f[i],b=f[i+1],c=f[i+2]
    const list=selected[a]&&selected[b]&&selected[c]?glass:other
    list.push(a,b,c)
  }
  if(!glass.length)return
  // The solar hull has already copied its indices. Split only the colour
  // geometry, leaving every original jamb, rail, frame and reveal in situ.
  g.setIndex(other)
  const display=new T.BufferGeometry()
  display.setAttribute('position',p)
  display.setAttribute('normal',g.attributes.normal)
  display.setAttribute('pane',pane);display.setAttribute('outside',outside)
  display.setAttribute('span',span);display.setIndex(glass)
  const windows=new T.Mesh(display,glazing(stage))
  windows.applyMatrix4(root.matrixWorld.clone().invert().multiply(mesh.matrixWorld))
  root.add(windows)
}

function furniture(root){
  const parts=[]
  const inverse=root.matrixWorld.clone().invert()
  const brass=0xcb9650,green=0x375844,steel=0xa7a596
  function mount(frame,shape,colour,x,y,z){
    const centre=frame.origin.clone().addScaledVector(frame.u,x).addScaledVector(frame.n,z)
    centre.y+=y
    shape.rotateY(Math.atan2(frame.n.x,frame.n.z)).translate(...centre).applyMatrix4(inverse)
    const rgb=new T.Color(colour),count=shape.attributes.position.count
    const tint=new T.BufferAttribute(new Float32Array(count*3),3)
    for(let i=0;i<count;i++)tint.setXYZ(i,rgb.r,rgb.g,rgb.b)
    shape.setAttribute('color',tint)
    parts.push(shape)
  }
  const box=(frame,x,y,z,w,h,d,c)=>mount(frame,new RoundedBoxGeometry(w,h,d,1,.006),c,x,y,z)
  function bar(frame,x,y,z,length,r,c,turn=0){
    const tube=new T.CylinderGeometry(r,r,length,12).rotateZ(turn)
    mount(frame,tube.toNonIndexed(),c,x,y,z)
  }
  const run=45.913-canopy
  bar(entrance,0,canopy+run/2-entrance.origin.y,.321,run,.052,0x909598)
  for(const s of [-1,1]){
    bar(entrance,.393*s,.963,.158,.647,.031,steel,Math.PI/2)
    for(const x of [.128,.656])box(entrance,s*x,.963,.105,.04,.04,.102,steel)
    box(entrance,s*.394,.148,.053,.71,.143,.019,steel)
    box(entrance,s*.39,1.73,.038,.744,.026,.037,0x353837)
    box(entrance,s*.387,.961,.052,.748,.073,.046,0x353837)
    box(entrance,s*.759,1.023,.064,.043,2.035,.059,0x353837)
    box(vestibule,s*.383,1.245,.067,.046,1.614,.054,green)
    bar(vestibule,s*.301,1.037,.139,.34,.023,brass)
    for(const y of [.902,1.173])box(vestibule,s*.301,y,.085,.044,.044,.106,brass)
  }
  for(const i of [-1,0,1]){
    box(vestibule,i*.757,.14,.118,.63,.115,.015,brass)
    box(vestibule,i*.757,1.645,.062,.735,.039,.045,green)
    for(const s of [-1,1])bar(vestibule,i*.757+s*.277,.141,.129,.012,.009,0x624422)
  }
  box(vestibule,0,2.09,.076,2.29,.061,.045,green)
  const m=new T.MeshStandardNodeMaterial({name:'Langeais · crémones',vertexColors:true})
  const metal=attribute('color','vec3').r.greaterThan(.16)
  m.metalnessNode=metal.select(.72,.12)
  m.roughnessNode=metal.select(.285,.42).add(fwidth(normalWorldGeometry).length().mul(.27).min(.26))
  const roll=normalWorldGeometry.y.mul(.5).add(.5).pow(4)
  m.emissiveNode=attribute('color','vec3').mul(metal.select(roll.mul(.46).add(.056),.022))
  satinLimit(m)
  const hardware=new T.Mesh(mergeGeometries(parts),m)
  hardware.receiveShadow=true
  root.add(hardware)
}

// The original letter meshes on the small wall plaque fall below one
// pixel at street distance. Keep the backing and use one filtered enamel
// face set 6 mm proud of the printed sheet.
function plaque(stage,root){
  const c=new OffscreenCanvas(384,620).getContext('2d')
  c.fillStyle='#efe5c9';c.fillRect(0,0,384,620)
  c.strokeStyle='#7d6944';c.lineWidth=7;c.strokeRect(5,5,374,610)
  c.textAlign='center';c.fillStyle='#192e38'
  c.font='bold 59px Georgia, serif';c.fillText('LANGEAIS',192,115,346)
  c.fillRect(38,142,308,5)
  c.font='bold 68px Georgia, serif';c.fillText('Tourisme',192,519,335)
  c.fillStyle='#416871';c.fillRect(48,187,288,236)
  c.fillStyle='#e6ac50';c.beginPath();c.arc(241,266,52,0,2*Math.PI);c.fill()
  c.fillStyle='#ecd8aa';c.fillRect(101,301,182,89)
  for(const x of [92,169,246]){
    c.fillStyle='#fcf1ce';c.fillRect(x,273,39,112)
    c.fillStyle='#1f3140';c.beginPath();c.moveTo(x-7,274)
    c.lineTo(x+20,212);c.lineTo(x+47,274);c.fill()
    for(let i=0;i<3;i++)c.fillRect(x+14,288+i*31,9,16)
  }
  c.fillStyle='#9a472b';c.fillRect(48,384,288,15)
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const m=new T.MeshStandardNodeMaterial({map,name:'Langeais · émail',roughness:.49,metalness:.09})
  const edge=uv().min(uv().oneMinus()).div(fwidth(uv()).max(.0001))
  const lip=smoothstep(.15,1.52,edge.x.min(edge.y)).oneMinus()
  m.emissiveNode=texture(map,uv()).rgb.mul(stage.optics.night.mul(.043).add(.097))
    .add(stage.skylight.sky.mul(lip.mul(.28)))
  satinLimit(m)
  const plate=new T.Mesh(new T.PlaneGeometry(.646,1.043),m)
  plate.position.set(185.267,42.276,-70.945).sub(root.position)
  plate.rotation.y=Math.atan2(...office)
  plate.receiveShadow=true
  root.add(plate)
}

export function gateway(stage,root){
  let glass
  root.traverse(o=>{if(o.isMesh&&o.material.name.endsWith(' | Glass'))glass=o})
  if(!glass)return
  glassSheets(stage,root,glass)
  furniture(root)
  plaque(stage,root)
  // Survey skips automatic world matrix updates after installation.
  root.updateMatrixWorld(true)
}
