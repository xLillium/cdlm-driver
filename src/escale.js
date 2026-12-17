import * as T from 'three'
import {MeshStandardNodeMaterial} from 'three/webgpu'
import {diffuseColor,float,mix,positionLocal,texture,uv,vec3} from 'three/tsl'
import {lineSegment} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import {covers,piers,posts,barrels,terraceY,pontoon,caravan} from './escale-layout.js'

// Two different tangents of the north bank. The canopy and towpath follow
// the orthophoto. The mooring is downstream of the bridge, off the slip.
const angle=Math.atan(.492),deck=39.94,quay=Math.atan(.42)
function bank(x,z,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return (u,v)=>[x+c*u-s*v,z-s*u-c*v]
}
export const cafe=bank(-6.66,333.35,angle)
const port=bank(-275.65,476.5,quay)

// Between two service aisles at the Camping municipal du Lac. The
// temporary pitches use the same local axes as their collision bounds.
const lane=Math.atan2(24.775,39.725)
const camp=bank(1008.611,-518.667,lane)
const pitch=(model,u,v,rotation,bounds,h)=>{
  const [x,z]=camp(u,v),yaw=lane+rotation
  return {model,x,z,yaw,frame:bank(x,z,yaw),bounds,h}
}
export const pitches=[
  pitch('Caravane',15.14,-13.68,.083,[-1.95,1.95,-.967,.967],2.42),
  pitch('Bivouac',15.13,-17.16,-.18,[-1.25,1.24,-.41,.63],.92),
  pitch('Tente',18.19,-8.13,-.29,[-.76,.76,-1.49,1.05],1.21),
  pitch('TenteOcre',14.04,-6.52,Math.PI-.415,[-.76,.76,-1.49,1.05],1.21)
]

function rectangle(frame,a,b,d,e){
  return [frame(a,d),frame(b,d),frame(b,e),frame(a,e)]
}
function obstacle(net,frame,name,bounds,base,top){
  const ring=rectangle(frame,...bounds),obj={id:name,ring,base,top}
  ring.forEach((p,i)=>net.walls.segment(lineSegment(...p,...ring[(i+1)%4],obj),3.8))
}

// Insert walk surfaces before the first grass tile is seeded. Keep the
// middle of the towpath clear between the steps and the smaller deck.
export function riverside(net,guests){
  function platform(bounds,h){
    const ring=rectangle(cafe,...bounds),x=ring.map(p=>p[0]),z=ring.map(p=>p[1])
    net.floors.rect(Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z),{ring,plane:[0,0,deck+h]})
  }
  function wall(bounds,h=1.1){
    obstacle(net,cafe,'Guinguette',bounds,deck-.88,deck+h)
  }
  platform([-6,6,-2.5,2.5],0)
  // The headroom and shower planes require counterclockwise world XZ.
  const ring=rectangle(cafe,-6.27,6.27,-2.65,2.65).reverse()
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
  net.ceilings.rect(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs),
    {ring,ceiling:deck+2.581},7)
  for(let i=0;i<3;i++)platform([-6,6,-2.795-i*.295,-2.5-i*.295],-.14*(i+1))
  platform(pontoon,terraceY)
  wall([-1.38,5.66,-.12,2.32])
  wall([-5.85,5.85,2.21,2.36])
  for(const x of [-5.79,5.79])wall([x-.084,x+.084,-2.26,2.26])
  for(const x of piers)wall([x-.084,x+.084,-2.365,-2.195],2.7)
  for(const x of [-5.38,5.38])wall([x-.23,x+.23,-2.26,-1.78],.5)
  for(const [x,y,h,left,right] of covers){
    wall([x-.813,x+.813,y-.426,y+.426],h+.84)
    for(const s of [-1,1]){
      const seed=s<0?left:right
      if(!seed)continue
      const [u,v]=cafe(x+s*.548,y)
      guests.push({seat:{x:u,y:deck+h,z:v,yaw:angle+s*Math.PI/2,seed},actor:null})
    }
  }
  for(const [x,y,h] of barrels)wall([x-.36,x+.36,y-.36,y+.36],h+.99)
  for(const [x,y] of posts)wall([x-.072,x+.072,y-.072,y+.072],3.08)
  wall([-4.13,.05,-12.52,-12.46],.49)
  for(const x of [-4.12,.04])wall([x-.035,x+.035,-12.49,-8.51],.49)
  wall([-2.47,-2.14,-10.65,-10.33],2.2)
  const [x,y]=caravan
  wall([x-1.97,x+1.97,y-.966,y+.966],2.2)
  wall([x+1.97,x+3.01,y-.25,y+.25],.4)
  for(const {model,x,z,frame,bounds,h} of pitches){
    const y=net.height(x,z)
    obstacle(net,frame,model,bounds,y-.3,y+h)
    if(model==='Caravane')obstacle(net,frame,model,[1.95,3.01,-.25,.25],y-.3,y+.51)
  }
}

// One painted fascia and one chalk menu share their texture and draw.
function lettering(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=768
  const p=canvas.getContext('2d')
  p.textAlign='center';p.textBaseline='middle'
  const ivory='#fff3cf',gold='#ecb759'
  function type(text,x,y,font,color=ivory,width=970){
    p.fillStyle=color;p.font=font;p.fillText(text,x,y,width)
  }
  p.fillStyle='#153734';p.fillRect(0,0,1024,176)
  p.strokeStyle=gold;p.lineWidth=3;p.strokeRect(12,9,1000,152)
  type('LA GUINGUETTE',512,69,'bold 90px Georgia, serif',ivory,776)
  type('L A N G E A I S    •    L O I R E',512,129,'bold 30px Georgia, serif',gold)
  for(const x of [72,952]){
    p.fillStyle=gold
    p.beginPath();p.moveTo(x-31,97);p.lineTo(x,39);p.lineTo(x,97);p.fill()
    p.beginPath();p.moveTo(x+6,53);p.lineTo(x+32,97);p.lineTo(x+6,97);p.fill()
    p.beginPath();p.moveTo(x-41,104);p.lineTo(x+41,104);p.lineTo(x+24,118);p.lineTo(x-24,118);p.fill()
  }
  p.fillStyle='#242e2d';p.fillRect(0,180,524,588)
  p.strokeRect(13,198,488,550)
  type('À la carte',256,259,'italic bold 77px Georgia, serif',gold)
  for(const [i,t] of ['Planches à partager','Fromages de Loire','Rillettes de Tours','Limonade • Jus de fruits','Café  &  thé glacé'].entries()){
    type(t,256,364+i*76,'italic 44px Georgia, serif',ivory,436)
  }
  const pos=[],uv=[],indices=[]
  function sign(x,y,z,w,h,left,top,width,height){
    const i=pos.length/3
    for(const side of [-.5,.5])for(const up of [-.5,.5]){
      pos.push(x+side*w,z+up*h,-y)
      uv.push((left+(.5+side)*width)/1024,1-(top+(.5-up)*height)/768)
    }
    indices.push(i,i+2,i+1,i+1,i+2,i+3)
  }
  sign(0,-2.675,2.564,3.54,.574,0,0,1024,170)
  sign(1.11,1.818,1.686,1.076,1.216,0,186,514,580)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const m=new T.Mesh(g,new T.MeshStandardMaterial({map,roughness:.84}))
  m.receiveShadow=true;m.name='Ardoises'
  return m
}

// The fronts and long edges use metric UVs from the modeller. Green is
// the middle of the existing oak tile's range in linear colour space.
// A reserved coordinate leaves iron and canvas untouched.
function timber(stage,terrace){
  const m=new MeshStandardNodeMaterial({vertexColors:true,roughness:.72})
  if(stage.oak){
    const sample=texture(stage.oak,uv()).g.mul(5.96).clamp(.41,1.61)
    m.colorNode=vec3(mix(float(1),sample,uv().x.greaterThan(-24).toFloat().mul(.48)))
  }
  if(terrace){
    // Pool the pendants into a local falloff on the bar and boards. The
    // river deck has a separate circuit along its two strings of lights.
    const p=positionLocal
    const lobe=(v,k)=>v.dot(v).mul(k).add(1).reciprocal()
    const near=p.x.add(4.05).div(2.84).round().clamp(0,3).mul(2.84).sub(4.05)
    const lamp=lobe(p.sub(vec3(near,2.28,.61)),.64)
    const strings=lobe(vec3(p.x.add(2.04),p.y.sub(2.23),p.z.sub(10.49).mul(.64)),.43)
    const shade=p.z.sub(6.7).clamp().mul(p.y.sub(.65).clamp())
    const spill=lamp.mul(1.11).add(strings.mul(.82)).mul(shade.mul(-.91).add(1))
    const dimmer=stage.optics.night.add(stage.optics.dusk.mul(.61)).clamp()
    m.emissiveNode=diffuseColor.rgb.mul(vec3(1,.594,.246)).mul(spill).mul(dimmer)
  }
  return m
}

export class LoireStop{
  constructor(net,stage,material,parts){
    const {scene}=stage
    function add(name,mat=material){
      const o=new T.Mesh(parts[name],mat)
      o.name=name
      o.castShadow=o.receiveShadow=name!=='Festons'
      scene.add(o)
      return o
    }
    const kiosk=add('Guinguette',timber(stage,true))
    const [x,z]=cafe(0,0)
    kiosk.position.set(x,deck,z)
    kiosk.rotation.y=angle
    stage.woodland.coppice.clearPatch({x,z},16,(u,v)=>{
      const dx=u-x,dz=v-z,c=Math.cos(angle),s=Math.sin(angle)
      const l=dx*c-dz*s,w=-dx*s-dz*c
      return l>pontoon[0]&&l<pontoon[1]&&w>pontoon[2]&&w<pontoon[3]
    })
    this.bulbs=new T.MeshBasicMaterial({vertexColors:true})
    const signs=lettering()
    signs.material.emissiveMap=signs.material.map
    signs.material.emissive.set(0xffcc88)
    this.signs=signs.material
    scene.add(signs)
    for(const o of [add('Festons',this.bulbs),signs]){
      o.position.copy(kiosk.position);o.rotation.y=angle
    }
    // Fit the wheels to the camber and the drawbar to its jockey wheel.
    function seat(name,frame,yaw){
      const o=add(name),[x,z]=frame(0,0)
      const sample=(u,v)=>net.height(...frame(u,v))
      const l=sample(0,.855),r=sample(0,-.855),y=(l+r)/2
      const slope=name==='Caravane'?(sample(2.45,-.15)-y)/2.45:(sample(.8,0)-sample(-.8,0))/1.6
      o.position.set(x,y-.008,z)
      o.rotation.set(Math.atan((l-r)/1.71),yaw,Math.atan(slope),'YXZ')
    }
    seat('Caravane',bank(...cafe(...caravan),angle),angle)
    for(const {model,frame,yaw} of pitches)seat(model,frame,yaw)
    const hull=timber(stage,false)
    function boat(name,u,v,yaw){
      const [x,z]=port(u,v),o=add(name,hull)
      o.position.set(x,RIVER_LEVEL+RIVER_SLOPE*x,z)
      o.rotation.set(0,quay+yaw,0,'YXZ')
      return o
    }
    this.toue=boat('Toue',0,0,0)
    this.futreau=boat('Futreau',-10.3,1.6,-.16)
    boat('Amarres',0,0,0)
  }
  update(t,stage){
    // Pivot at the waterline. The lines stay seated on the wooden pins.
    const a=this.toue,b=this.futreau
    a.rotation.x=.0036*Math.sin(t*.87)
    a.rotation.z=.00135*Math.cos(t*1.152)
    b.rotation.x=.0102*Math.sin(t*1.43+.64)
    b.rotation.z=.0034*Math.cos(t*1.089+.31)
    this.signs.emissiveIntensity=.33*stage.hour+.18*stage.dusk
    this.bulbs.color.setScalar(.91+stage.hour*3.1+stage.dusk*1.72)
  }
}
