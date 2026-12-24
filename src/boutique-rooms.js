// Small, imagined public interiors. The green bakery door, peach joinery,
// wheat and golden pendants follow saint_jean.py. The walnut niches, slats
// and frames repeat the display seen from Place Pierre de Brosse in brosse.py.
import * as T from 'three/webgpu'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {cutStock,finishes,wearStrips} from './room-finishes.js'
import {batchStatic,contact,label} from './room-workshop.js'
import {inspectionGlove} from './inspection-glove.js'
import {TAU,mix,random,smooth} from './math.js'

const halfPi=Math.PI/2,up=new T.Vector3(0,1,0)
function place(parent,node,x,y,z,yaw=0){
  node.position.set(x,y,z)
  node.rotation.y=yaw
  parent.add(node)
  return node
}
const group=(p,x=0,y=0,z=0,yaw=0)=>place(p,new T.Group(),x,y,z,yaw)
const mesh=(p,m,g,x,y,z)=>cutStock(place(p,new T.Mesh(g,m),x,y,z))
function box(p,m,x,y,z,w,h,d,r=0){
  return mesh(p,m,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z)
}
function cyl(p,m,x,y,z,r,h,top=r,n=20){
  return mesh(p,m,new T.CylinderGeometry(top,r,h,n),x,y,z)
}
function orb(p,m,x,y,z,w,h,d,n=12){
  const o=mesh(p,m,new T.SphereGeometry(.5,n,Math.ceil(n*.65)),x,y,z)
  o.scale.set(w,h,d)
  return o
}
function rod(p,m,a,b,r,n=8){
  const start=new T.Vector3(...a),end=new T.Vector3(...b)
  const mid=start.clone().lerp(end,.5),dir=end.sub(start)
  const node=cyl(p,m,mid.x,mid.y,mid.z,r,dir.length(),r,n)
  node.quaternion.setFromUnitVectors(up,dir.normalize())
  return node
}
function lathe(p,m,x,y,z,profile,n=32){
  return mesh(p,m,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),n),x,y,z)
}
function trim(p,m,x,y,z,w,h,band=.024,d=.028){
  for(const s of [-1,1]){
    box(p,m,x+s*(w-band)/2,y,z,band,h,d)
    box(p,m,x,y+s*(h-band)/2,z,w-2*band,band,d)
  }
}
function enamel(color,roughness=.54,metalness=0){
  return new T.MeshStandardMaterial({color,roughness,metalness})
}
function bulb(color,strength){
  return new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(strength)})
}

// The fan of a small downlight on the wall below it. Additive, unlit and
// shared by every shelf in the shop, so a whole display costs one draw.
// The falloff is held in vertex colours, so it needs no texture binding.
function scallops(color,strength){
  const fan=new T.PlaneGeometry(1,1,16,12),{uv}=fan.attributes
  const light=new Float32Array(uv.count*3)
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i)*2-1,d=1-uv.getY(i)
    const across=u/(.3+.62*Math.sqrt(d))
    const down=Math.min(1,d*12)*(1-smooth(.2,1,d))
    const edge=1-smooth(.74,1,Math.abs(u))
    light.fill(Math.exp(-1.9*across*across)*down*edge,3*i,3*i+3)
  }
  fan.setAttribute('color',new T.BufferAttribute(light,3))
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-1})
  const tint=new T.Color(color)
  const dim=level=>material.color.copy(tint).multiplyScalar(strength*level)
  dim(1)
  return {dim,at(p,x,y,z,w,h){place(p,new T.Mesh(fan,material),x,y,z).scale.set(w,h,1)}}
}

// Diffusing glass. The street-facing side remains frosted. A dark, broken
// slate roofline silhouettes against the changing light above the transom.
function frostedGlass(){
  const n=128,rgba=new Uint8Array(n*n*4),rng=random(37)
  for(let i=0;i<n*n;i++){
    const u=i%n/n,v=Math.floor(i/n)/n
    const sky=smooth(.56,.71,v+.12*Math.cos(9*u)+.033*Math.sin(29*u))
    const patch=.27+.38*v+.34*sky+.05*rng()
    rgba.set([patch*210,patch*231,patch*246,255],i*4)
  }
  const map=new T.DataTexture(rgba,n,n)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return new T.MeshBasicMaterial({map})
}

// On glass the same linear mask scatters the highlight and increases
// opacity where a few fingertips have caught the edge of a sliding pane.
function residue(flour){
  const n=128,bytes=new Uint8ClampedArray(n*n*4),rng=random(flour?411:703)
  for(let i=0;i<n*n;i++){
    const x=i%n,y=i>>7,r=rng()
    let value
    if(flour){
      const u=x-64,v=y-66
      const ring=Math.abs(u*u+v*v*.69-1610)
      const dust=Math.max(0,1-(u*u+v*v)/3700)
      const sweep=Math.max(0,1-Math.abs(v+12-.012*u*u)/9)
      value=(dust*(.24+.64*r*r+(r<.062?.82:0))+Math.max(0,1-ring/449)*.49)*(1-.73*sweep)
    }else{
      const wipe=Math.max(0,1-Math.abs((x-36)**2+(y+53)**2-13924)/3072)
      value=.23+wipe*(.09+.047*r)+.033*r
    }
    bytes[4*i+1]=255*value
    bytes[4*i+3]=255
  }
  if(!flour)for(const [x,y] of [[22,53],[28,55],[34,54],[39,51],[91,105]]){
    for(let j=-6;j<=6;j++)for(let i=-3;i<=3;i++){
      const oval=(i-.19*j)**2/10+j*j/39
      bytes[4*((y+j)*n+x+i)+1]+=Math.max(0,1-oval)*(57+46*rng())
    }
  }
  const mask=new T.DataTexture(new Uint8Array(bytes.buffer),n,n)
  mask.wrapS=mask.wrapT=T.RepeatWrapping
  mask.magFilter=T.LinearFilter
  mask.minFilter=T.LinearMipmapLinearFilter
  mask.generateMipmaps=true
  mask.needsUpdate=true
  return new T.MeshStandardMaterial({color:flour?0xffefcf:0xd9eeed,transparent:true,depthWrite:false,
    alphaMap:mask,opacity:flour?.59:.219,roughness:flour?.98:.52,roughnessMap:flour?null:mask})
}

function envelope(room,bakery){
  const {fixed:p,scene,finish,width,depth,brass,ink,oak,light,tick,obstacle}=room
  const w=width/2,d=depth/2,h=2.84
  const wall=finish('plaster',bakery?0xffead1:0xefebda,4,2)
  const joinery=enamel(bakery?0xd89a7b:0x5c5148),door=enamel(bakery?0x30574b:0x474340)
  const glass=frostedGlass()
  box(p,wall,0,h+.05,0,width,.1,depth)
  box(p,ink,0,-.055,0,width,.1,depth)
  const flooring=bakery?[0xe5ccac,0xeedbc0,0xe8d4b8]:[0xbc885b,0xb58055,0xad7549]
  const planks=flooring.map(c=>finish(bakery?'stone':'oak',c))
  const rows=bakery?14:28,cols=bakery?16:4
  const dx=width/cols,dz=depth/rows
  for(let i=0;i<rows;i++){
    const z=-d+(i+.5)*dz
    for(let j=0;j<cols+(!bakery&&i%2);j++){
      const start=Math.max(-w,-w+dx*(j-(bakery?0:(i%2)*.5)))
      const end=Math.min(w,-w+dx*(j+1-(bakery?0:(i%2)*.5)))
      box(p,planks[(i*5+j*7+Math.floor(i/3))%3],(start+end)/2,-.01,z,end-start-.003,.02,dz-.002)
      if(bakery&&i&&j)box(p,door,start,.0006,z-dz/2,.081,.001,.081).rotation.y=Math.PI/4
    }
  }
  for(const s of [-1,1]){
    box(p,wall,s*(w+.05),h/2,0,.1,h,depth)
    box(p,wall,s*(w+.62)/2,h/2,d+.05,w-.62,h,.1)
  }
  box(p,wall,0,h/2,-d-.05,width,h,.1)
  box(p,wall,0,2.58,d+.05,1.24,.52,.1)
  for(const s of [-1,1])for(const [y,b,r,m] of [[.078,.156,.036,oak],[h-.12,.17,.1,wall],[h-.23,.052,.054,oak]]){
    box(p,m,0,y,s*(d-r/2),width,b,r)
    box(p,m,s*(w-r/2),y,0,r,b,depth-2*r)
  }
  for(const s of [-1,1])for(const k of [-1,0,1]){
    contact(p,k*w*.64,0,s*d,w*1.82,.81,.35)
    contact(p,s*w,0,k*d,.81,d*1.82,.35)
  }
  for(const s of [-1,1]){
    room.wear(p,s*(w-.037),.059,0,depth-.08,.118,-s*halfPi)
    room.wear(p,s*(w+.7)/2,.059,d-.037,w-.7,.118,Math.PI)
  }
  room.wear(p,0,.059,-d+.037,width-.08,.118)
  const front=group(p,0,0,d-.02,Math.PI)
  for(const s of [-1,1]){
    const span=w-.9,x=s*(.75+span/2)
    box(front,glass,x,1.51,.01,span,1.86,.02)
    trim(front,joinery,x,1.51,.055,span,1.86,.065,.09)
    box(front,joinery,x,2.04,.05,span,.058,.068)
    box(front,joinery,x,1.51,.049,.043,1.86,.068)
    box(front,oak,x,.563,.087,span+.11,.059,.19,.01)
  }
  // A deep luminous recess beyond the jamb keeps the opening bright as
  // the leaf swings out into it. No flat backdrop slicing through the leaf.
  box(front,glass,0,1.15,-1.23,1.36,2.4,.018)
  for(const s of [-1,1])box(front,glass,s*.676,1.15,-.61,.018,2.4,1.24)
  for(const y of [0,2.35])box(front,glass,0,y,-.61,1.36,.018,1.24)
  trim(front,joinery,0,1.21,.096,1.415,2.42,.09,.075)
  const hinge=group(scene,.62,0,d-.128,Math.PI),leaf=group(hinge,.62,0,-.055)
  hinge.name='Shop door'
  box(leaf,door,0,1.165,.055,1.236,2.33,.051)
  box(leaf,glass,0,1.384,.094,1.052,1.38,.009)
  trim(leaf,brass,0,1.384,.11,1.097,1.42,.018,.02)
  trim(leaf,joinery,0,.36,.1,1.054,.45,.028,.025)
  box(leaf,brass,0,.094,.1,1.189,.137,.012)
  for(const y of [.94,1.25])rod(leaf,brass,[.555,y,.09],[.555,y,.185],.014)
  rod(leaf,brass,[.555,.9,.185],[.555,1.29,.185],.018)
  label(leaf,'SORTIE',0,2.185,.1,.57,.122,{font:'Arial',color:'#f8eaca'})
  batchStatic(hinge)
  box(p,finish('linen',0x635140,3,2),0,.005,d-.65,1.55,.01,.88)
  room.wear(p,0,.011,d-.68,1.31,.739,0,true)
  room.wear(p,-.054,.003,d-1.355,1.41,.532,.076,true)

  const sky=new T.HemisphereLight(0xfff6ea,0xddb994,1.27)
  const sun=place(scene,new T.DirectionalLight(0xffe6bf,1.13),1.6,3,d)
  scene.add(sky)
  const day=new T.Color(0xfff6ed).multiplyScalar(2.45),blue=new T.Color(0x34486f)
  const amber=new T.Color(0xffa352).multiplyScalar(2.1),noon=new T.Color(0xffe6bf),low=new T.Color(0xff9d4a)
  const pendants=[]
  // Late sun colours the shopfront while the lamps take over the room. The
  // ambient level drops with it, leaving pools of light between the shelves.
  tick.push((_,{night=0,rain=0,door=0,utc})=>{
    const shade=(1-night)*(1-rain*.37)
    const evening=Math.max(night,Number.isFinite(utc)?smooth(16.2,17.9,utc):0)
    const golden=evening*(1-night)*(1-rain)
    hinge.rotation.y=Math.PI+door*1.12
    glass.color.copy(blue).lerp(day,shade).lerp(amber,golden*.72)
    sky.intensity=.72+.69*shade-.3*golden
    sun.color.copy(noon).lerp(low,golden)
    sun.intensity=shade*(1.17+.75*golden)
    for(const [lamp,level] of pendants)lamp.intensity=level*(1+.55*evening)
    room.wash.dim(.62+.68*evening)
  })
  for(const x of [-1.77,0,1.77]){
    const z=bakery?-.94:-.43
    // Keep a sight line from the threshold to the painted bakery sign.
    const rise=bakery?(x===0?.193:.097):0
    cyl(p,ink,x,2.81,z,.066,.059)
    cyl(p,ink,x,2.56+rise/2,z,.006,.47-rise)
    cyl(p,brass,x,2.344+rise,z,.041,.093)
    if(bakery){
      lathe(p,brass,x,2.118+rise,z,[[.192,0],[.196,.012],[.183,.041],[.064,.16],[.056,.19],[0,.19]])
      cyl(p,light,x,2.12+rise,z,.188,.009)
      orb(p,light,x,2.12+rise,z,.155,.137,.155)
    }else{
      orb(p,light,x,2.19,z,.276,.276,.276,22)
      cyl(p,brass,x,2.321,z,.055,.041)
    }
    const lamp=place(scene,new T.PointLight(bakery?0xffbf7c:0xffdcb0,bakery?3.7:2.85,5.2,2),x,2.018+rise,z)
    lamp.name='Pendant'
    pendants.push([lamp,lamp.intensity])
  }
  // The door opens outward. Leave a generous clear turning circle at entry.
  obstacle(0,d-.086,1.43,.176)
}

// Taper both ends of a crescent with the change in radius at each fold of
// dough. The spine bends horizontally, with the tips tucked forwards.
function croissant(){
  const vertices=[],uv=[],faces=[],rows=28,cols=10
  for(let i=0;i<=rows;i++){
    const u=i/rows,a=2.3*(u-.5),r=.031*(.115+.885*Math.sin(u*Math.PI)**.72)*(.91+.09*Math.cos(7*TAU*u))
    for(let j=0;j<=cols;j++){
      const b=j/cols*TAU,rho=.076+r*Math.cos(b)
      vertices.push(Math.sin(a)*rho,r*.87*Math.sin(b),.069-Math.cos(a)*rho)
      uv.push(u,j/cols)
      const k=i*(cols+1)+j
      if(i<rows&&j<cols)faces.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

function boule(p,bread,x,y,z){
  const loaf=group(p,x,y,z)
  lathe(loaf,bread.crust,0,0,0,[[0,0],[.087,.002],[.11,.019],[.123,.042],
    [.119,.071],[.095,.099],[.063,.118],[0,.128]])
  for(const i of [-1,0,1]){
    const slash=orb(loaf,bread.crumb,0,.124-i*i*.009,i*.044,.149-i*i*.028,.012,.014)
    slash.rotation.set(-i*.32,.16,0)
  }
  return loaf
}

function stemware(room,x,y,z,bakery){
  const {fixed,finish,brass}=room
  const vase=group(fixed,x,y,z),rng=random(7145)
  const glaze=enamel(bakery?0x426e65:0xc2aa82,.23)
  const leaves=[0x305a38,0x75814b,0x465b3c].map(c=>finish('linen',c))
  const petals=finish('linen',0xf3cf73)
  contact(vase,0,0,0,.45,.385)
  lathe(vase,glaze,0,0,0,[[.064,0],[.073,.005],[.096,.066],[.09,.143],[.054,.182],
    [.04,.21],[.04,.264],[.047,.265],[.047,.27],[.032,.27],[.032,.13]])
  cyl(vase,brass,0,.252,0,.041,.007)
  for(let i=0;i<8;i++){
    const stem=group(vase,0,.168,0,TAU*i/8),h=.389+rng()*.23
    stem.rotation.z=.08+rng()*.428
    rod(stem,leaves[0],[0,0,0],[0,h,0],.003,5)
    for(let j=0;j<5;j++){
      const s=j%2?1:-1
      orb(stem,leaves[(i+j)%3],s*.037,h-j*.052,0,.048,.098,.014,7).rotation.z=-s*.98
    }
    if(bakery&&i%2===0)for(let k=0;k<8;k++){
      const a=k*TAU/8
      orb(stem,petals,.026*Math.cos(a),h+.026*Math.sin(a),.017,.041,.022,.02,6).rotation.z=a
    }
  }
}

function bakeryShelves(room,bread){
  const {fixed:p,oak,brass,ink,light,depth,finish}=room
  const rack=group(p,0,0,-depth/2+.033)
  const walnut=finish('oak',0x65402d),rng=random(731)
  box(rack,walnut,0,1.3,0,6.41,2.52,.053)
  for(const s of [-1,1]){
    const x=s*1.39
    box(rack,oak,x,.324,.28,2.69,.64,.48)
    for(let j=0;j<4;j++)trim(rack,walnut,x+(j-1.5)*.665,.35,.525,.624,.472,.038)
    for(const i of [-1,1])box(rack,oak,x+i*1.337,1.334,.235,.075,1.544,.445)
    for(const y of [.68,1.402,2.135]){
      box(rack,oak,x,y,.254,2.63,.068,.482,.011)
      box(rack,brass,x,y+.015,.497,2.63,.008,.008)
      if(y>.7){
        box(rack,light,x,y-.038,.394,2.49,.008,.052)
        for(let i=-1;i<=1;i++)room.wash.at(rack,x+i*.83,y-.35,.029,.98,.62)
      }
    }
    for(let i=0;i<9;i++){
      const u=x+(i-4)*.272
      const tray=group(rack,u,.716,.3,(rng()-.5)*.38)
      const base=boule(tray,bread,0,0,0)
      const size=.85+.15*rng()
      base.scale.set(size,.88+.33*rng(),size)
      contact(tray,0,0,0,.46,.39)
      if(rng()<.58){
        const top=boule(tray,bread,(rng()-.5)*.04,.121*base.scale.y,0)
        top.scale.setScalar(.89)
        top.rotation.y=rng()
      }
    }
    for(let i=0;i<21;i++){
      if((s===1&&i===5)||(s===-1&&i>12&&i<16))continue
      const stick=group(rack,x+(i-10)*.119,1.435,.38+.045*(i%2))
      stick.rotation.set(-.38-.16*rng(),.19*(rng()-.5),.09*Math.sin(i*.48)+.062*(rng()-.5))
      const len=.78+.22*rng()
      stick.scale.y=len
      lathe(stick,i%4?bread.crust:bread.gold,0,0,0,[[0,0],[.032,.034],[.046,.151],[.048,.469],
        [.043,.553],[.034,.61],[.015,.643],[0,.648]],10)
      for(let j=0;j<4;j++)orb(stick,bread.crumb,0,.142+j*.127,.046,.026,.097,.012,7).rotation.z=-.42
    }
    for(const y of [.804,1.598])rod(rack,brass,[x-1.31,y,.478],[x+1.31,y,.478],.012)
    // Product slates sit in removable clips on each retaining rail.
    for(const [i,t] of (s<0?['Au levain','Tradition']:['Seigle','Ficelle']).entries()){
      const u=x+s*.41,v=.836+i*.778
      box(rack,ink,u,v,.494,.492,.131,.021,.008)
      label(rack,t,u,v,.507,.439,.09,{color:'#ffe7c0',italic:true,pixels:256})
    }
  }
  label(rack,'Boulangerie de l’Église',0,2.348,.04,3.98,.37,
    {color:'#ffe1ad',font:'Georgia',weight:500,italic:true,pixels:1024})
  for(const s of [-1,1]){
    const ornament=group(rack,s*1.96,2.31,.048)
    ornament.rotation.z=-s*1.3
    rod(ornament,brass,[0,0,0],[0,.582,0],.006)
    for(const k of [-1,1])for(let i=0;i<7;i++)
      orb(ornament,brass,.022*k,.156+.06*i,0,.034,.087,.024,7).rotation.z=-k*.71
  }
  const chalk=group(p,-room.width/2+.065,1.59,1.04,halfPi)
  box(chalk,finish('slate',0x293037,2,2),0,0,0,1.56,1.34,.075)
  trim(chalk,oak,0,0,.05,1.596,1.377,.053,.069)
  trim(chalk,brass,0,0,.041,1.415,1.204,.006,.006)
  label(chalk,'Du fournil',0,.424,.04,1.08,.24,{color:'#ffd59a',italic:true})
  for(const [i,t] of ['Tradition    ·    1,30 €','Croissant    ·    1,20 €','Tartelette    ·    3,50 €','Pain de campagne   ·   au poids'].entries())
    label(chalk,t,0,.167-i*.183,.04,1.31,.145,{color:'#f9ecd4',weight:400})
}

function pastryCase(room,bread){
  const {fixed:p,oak,brass,light,finish}=room
  const cabinet=group(p,-1.47,0,-.834),pastry=croissant()
  const board=finish('stone',0xf3ddbb),berry=enamel(0xb72d2b,.29)
  const glass=new T.MeshStandardMaterial({color:0xc2eceb,transparent:true,opacity:.115,roughness:.18,
    depthWrite:false,side:T.DoubleSide})
  const rng=random(115)
  for(const [i,y] of [.581,.851].entries()){
    box(cabinet,oak,0,y,0,3.05,.037,.723)
    box(cabinet,brass,0,y,.362,3.05,.021,.01)
    box(cabinet,light,0,y+.224,.293,3.02,.009,.025)
    for(let j=0;j<3;j++){
      const x=j-1
      box(cabinet,board,x,y+.033,0,.938,.023,.642,.008)
      for(let a=0;a<4;a++)for(let b=0;b<3;b++){
        if((i+j*2+a+b*3)%11===0)continue
        const u=x+(a-1.5)*.219+rng()*.013,z=(b-1)*.178+rng()*.019,h=y+.045
        if((i+j)%3===0)mesh(cabinet,bread.gold,pastry,u,h+.025,z).rotation.y=.41*(rng()-.5)
        else if((i+j)%3===1){
          cyl(cabinet,bread.gold,u,h+.018,z,.062,.032,.075,14)
          cyl(cabinet,bread.crumb,u,h+.035,z,.066,.007,.066,14)
          for(let k=0;k<6;k++){
            const angle=k*TAU/6
            orb(cabinet,berry,u+.04*Math.cos(angle),h+.052,z+.04*Math.sin(angle),.037,.048,.037,7)
          }
        }else{
          orb(cabinet,bread.crust,u,h+.023,z,.17,.054,.064)
          orb(cabinet,bread.chocolate,u,h+.043,z,.159,.02,.061)
        }
        contact(cabinet,u,h,z,.261,.191,.33)
      }
    }
  }
  for(const x of [-1.51,-.5,.5,1.51]){
    rod(cabinet,brass,[x,.574,.414],[x,1.12,.34],.012)
    rod(cabinet,brass,[x,1.12,.34],[x,1.12,-.36],.012)
  }
  for(const x of [-1.51,1.51])box(cabinet,glass,x,.846,0,.005,.54,.735)
  box(cabinet,glass,0,.845,.377,3.02,.545,.006).rotation.x=-.135
  box(cabinet,glass,0,1.12,-.009,3.02,.005,.7)
  box(cabinet,brass,0,1.12,.34,3.05,.026,.026,.005)
}

function serviceBell(room){
  const {fixed,scene,ink,brass,objects,tick}=room,x=.572,y=1.008,z=-.625
  contact(fixed,x,y,z,.306,.302)
  cyl(fixed,ink,x,y+.016,z,.092,.032,.084)
  const bell=group(scene,x,y+.032,z)
  lathe(bell,brass,0,0,0,[[.076,0],[.076,.007],[.069,.012],[.064,.04],[.053,.055],[.034,.065],[.01,.07],[0,.07]])
  const plunger=group(bell,0,.066,0)
  plunger.name='Bell plunger'
  cyl(plunger,ink,0,.015,0,.006,.027)
  cyl(plunger,brass,0,.03,0,.019,.009,.018)
  let t=1
  objects.push({x,y:y+.124,z,label:'Ring the bell',sound:'bell',use(){t=0}})
  tick.push(dt=>{
    if(t>=1)return
    t=Math.min(t+dt,1)
    plunger.position.y=.066-.021*Math.sin(Math.PI*Math.min(1,t/.22))
    bell.rotation.z=.053*Math.sin(t*75)*Math.exp(-t*6)*(1-t)
  })
}

function balance(room,bread){
  const {fixed,scene,brass,ink,objects,tick,finish}=room
  const x=1.747,y=1.008,z=-.791
  const scale=group(fixed,x,y,z),body=enamel(0x356057,.39)
  contact(scale,0,0,0,.743,.584)
  box(scale,body,0,.043,0,.48,.073,.353,.028)
  box(scale,body,0,.173,-.019,.31,.247,.233,.035)
  cyl(scale,brass,0,.216,.063,.17,.149,.17,48).rotation.x=halfPi
  cyl(scale,enamel(0xffedc9),0,.216,.139,.149,.008,.149,48).rotation.x=halfPi
  for(let i=0;i<=40;i++){
    const a=5*(i/40-.5),b=group(scale,0,.216,.145)
    b.rotation.z=-a
    box(b,ink,0,.131,0,i%5?.0017:.003,i%5?.01:.018,.002)
    if(i%10===0)label(scale,String(i/20),.105*Math.sin(a),.216+.105*Math.cos(a),.146,.047,.03,{pixels:128})
  }
  label(scale,'kg',0,.149,.147,.045,.032,{italic:true,pixels:128})
  const needle=group(scene,x,y+.216,z+.15)
  needle.name='Scale needle'
  box(needle,enamel(0x9e3627),0,.055,0,.006,.154,.004)
  cyl(needle,brass,0,0,.005,.013,.008).rotation.x=halfPi
  const pan=group(scene,x,y+.397,z)
  cyl(pan,brass,0,-.033,0,.024,.063)
  lathe(pan,brass,0,0,0,[[0,0],[.146,0],[.21,.031],[.21,.039],[.143,.009],[0,.009]])
  const board=finish('oak',0xc6864c)
  board.roughness=.61
  box(fixed,board,x+.692,y+.011,z,.44,.022,.35,.01)
  const flour=residue(true)
  // The missing ring of flour is exposed as the loaf lifts off the board.
  mesh(fixed,flour,new T.PlaneGeometry(.437,.34),x+.692,y+.0226,z).rotation.x=-halfPi
  mesh(fixed,flour,new T.PlaneGeometry(.54,.278),x+.408,y+.0007,z+.255).rotation.x=-halfPi
  const loaf=boule(scene,bread,x+.692,y+.023,z)
  loaf.name='Country loaf'
  loaf.scale.setScalar(1.19)
  const shade=contact(scene,x+.692,y+.023,z,.477,.414)
  let loaded=false,t=0
  objects.push({x,y:y+.26,z:z+.14,sound:'metal',radius:.257,label:()=>loaded?'Return the loaf':'Weigh the loaf',
    use(){loaded=!loaded}})
  tick.push(dt=>{
    t=T.MathUtils.clamp(t+dt*(loaded?1:-1),0,1)
    const lift=smooth(0,.35,t)*(1-smooth(.71,.91,t)),slide=smooth(.08,.81,t)
    const weight=smooth(.87,.971,t)
    pan.position.y=y+.397-weight*.019
    needle.rotation.z=2.5-weight*1.25
    loaf.position.set(x+.692*(1-slide),mix(y+.023,pan.position.y+.01,slide)+lift*.253,z)
    loaf.rotation.y=-.23*Math.sin(t*Math.PI)
    shade.visible=t<.18
  })
}

function bakeryRoom(room){
  const {fixed:p,oak,finish,ink,brass,width,obstacle}=room
  const bread={crust:finish('stone',0xc77932),gold:finish('stone',0xf1a64a),crumb:finish('stone',0xffda92),
    chocolate:enamel(0x592e21,.3)}
  const sage=enamel(0x365149),marble=finish('stone',0xf1dfc7,2,1)
  bakeryShelves(room,bread)
  obstacle(0,-1.635,width,2.512)
  const counter=group(p,0,0,-.84)
  box(counter,ink,0,.061,0,width-.05,.122,.76)
  room.wear(counter,0,.047,.381,width-.06,.094)
  room.wear(counter,.54,.003,.647,width-.99,.481,0,true)
  box(counter,sage,0,.319,0,width-.05,.449,.823)
  box(counter,oak,0,.551,0,width-.045,.044,.878,.009)
  box(counter,oak,1.641,.754,0,3.141,.435,.832)
  box(counter,marble,1.641,.979,0,3.205,.058,.91,.01)
  for(let i=0;i<8;i++){
    const x=(i-3.5)*.79
    trim(counter,brass,x,.311,.416,.717,.306,.009,.012)
    contact(counter,x,0,.362,1.75,.727,.35)
  }
  pastryCase(room,bread)
  serviceBell(room)
  balance(room,bread)
  stemware(room,-2.682,1.126,-.865,true)
  // The cut edge of the paper roll leads over a brass dispenser on the
  // pastry counter. Keep the hand bell clear of the cutter and the dial.
  const paper=finish('linen',0xe8c98c),roll=group(p,1.038,1.012,-1.07)
  contact(roll,0,0,0,.776,.395)
  box(roll,oak,0,.015,0,.462,.03,.184,.008)
  for(const s of [-1,1])box(roll,brass,s*.21,.086,0,.013,.155,.026)
  rod(roll,brass,[-.227,.129,0],[.227,.129,0],.017,12)
  rod(roll,paper,[-.189,.129,0],[.189,.129,0],.085,20)
  box(roll,paper,0,.128,.116,.375,.183,.002).rotation.x=-.5
  box(roll,brass,0,.052,.168,.406,.019,.016)
  const wall=group(p,width/2-.06,1.323,.354,-halfPi)
  // Two retired bread peels on the return behind the scale.
  const rail=group(p,width/2-.037,1.77,-1.735,-halfPi)
  const maple=finish('oak',0xd6ac6f)
  box(rail,oak,0,.125,0,1.415,.12,.063,.01)
  for(const s of [-1,1]){
    const peel=group(rail,s*.23,0,.072)
    peel.rotation.z=-s*.105
    cyl(peel,oak,0,.249,0,.021,.809,.016,12)
    cyl(peel,brass,0,.123,0,.026,.057)
    box(peel,maple,0,-.331,0,.31,.466,.042,.021)
    box(peel,oak,0,-.194,-.022,.038,.212,.031,.011)
    rod(peel,brass,[0,.123,0],[0,.123,-.065],.015)
    for(let i=0;i<3;i++)box(peel,oak,(i-1)*.063,-.362,.022,.003,.339,.003)
  }
  const jam=[enamel(0x9e4135,.21),enamel(0xd88637,.24),enamel(0x673048,.28)]
  for(const y of [-.414,-.076,.262]){
    box(wall,oak,0,y,.111,1.51,.049,.222,.006)
    for(const side of [-.63,.63])box(wall,brass,side,y-.055,.093,.017,.024,.219)
    for(let i=0;i<9;i++){
      const x=(i-4)*.153
      if(i===2&&y>0)continue
      cyl(wall,jam[Math.floor(i/3)],x,y+.108,.12,.061,.16,.062,12)
      cyl(wall,paper,x,y+.107,.12,.063,.071,.063,12)
      cyl(wall,brass,x,y+.197,.12,.065,.021,.065,12)
    }
  }
  label(wall,'Confitures',0,.681,.016,1.3,.228,{italic:true,color:'#754137'})
  obstacle(width/2-.14,.354,.28,1.51)
}

function spectacles(parent,frame,lens,pin,x,y,z,style=0,detail=false){
  const pair=group(parent,x,y,z)
  const rx=.027,ry=[.022,.025,.018][style%3],thick=style===1?.00145:.0027
  for(const s of [-1,1]){
    const rim=group(pair,s*.033,0,0)
    rim.rotation.z=style===2?s*.102:0
    // Elliptical acetate and wire rims. The small bevel at each end of the
    // temple and metal pin are visible when the wearer turns the frames.
    const frameRing=mesh(rim,frame,new T.TorusGeometry(rx,thick,detail?9:5,detail?40:19),0,0,0)
    frameRing.scale.y=ry/rx
    const pane=mesh(rim,lens,new T.CircleGeometry(rx*.984,24),0,0,0)
    pane.scale.y=ry/rx
    rod(rim,frame,[s*.023,.01,0],[s*.036,.011,0],.0032)
    rod(pair,frame,[s*.068,.013,0],[s*.07,.008,-.099],.0023)
    rod(pair,frame,[s*.07,.008,-.099],[s*.066,-.009,-.131],.0027)
    if(detail){
      orb(rim,pin,s*.031,.011,.003,.003,.003,.002)
      const pad=enamel(0xe4c6a9)
      orb(rim,pad,-s*.024,-.004,-.007,.005,.012,.007)
    }
  }
  rod(pair,frame,[-.008,.007,0],[0,.01,0],.0018)
  rod(pair,frame,[.008,.007,0],[0,.01,0],.0018)
  return pair
}

function frameWall(room,paints,cx,z,angle,n){
  const {fixed,oak,light,finish,brass,ink}=room
  const shelf=group(fixed,cx,0,z,angle)
  const backing=finish('linen',0xddbb8d,2,2),walnut=finish('oak',0x513124)
  for(let i=0;i<n;i++){
    const q=(i-(n-1)/2)*.894
    box(shelf,walnut,q,.379,.19,.89,.758,.38)
    room.wear(shelf,q,.041,.381,.871,.082)
    for(let k=0;k<3;k++){
      box(shelf,oak,q,.192+.214*k,.39,.87,.2,.031,.009)
      box(shelf,brass,q,.232+.214*k,.42,.213,.015,.03,.004)
    }
    box(shelf,backing,q,1.428,.04,.893,1.332,.079)
    const pane=mesh(shelf,paints.caseGlass,new T.PlaneGeometry(.853,.963),q,1.267,.355)
    const uv=pane.geometry.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)+.31*i,uv.getY(j)+.17*(n-i))
    pane.renderOrder=1
    box(shelf,oak,q-.429,1.428,.149,.036,1.332,.297)
    for(let row=0;row<4;row++){
      const h=.779+row*.324
      box(shelf,oak,q,h,.17,.895,.038,.34)
      box(shelf,brass,q,h+.005,.342,.895,.009,.006)
      if(row){
        box(shelf,light,q,h-.024,.253,.789,.012,.031)
        room.wash.at(shelf,q,h-.166,.082,.84,.28)
      }
      if(row===3)continue
      for(let j=0;j<3;j++){
        const x=q+(j-1)*.243,variant=(i*2+j+row)%paints.frames.length
        const rise=j===1?.157:.093
        cyl(shelf,ink,x,h+.026,.194,.047,.01,.042,12)
        cyl(shelf,brass,x,h+rise/2,.194,.004,rise)
        rod(shelf,brass,[x,h+rise,.194],[x,h+rise,.258],.004)
        const pair=spectacles(shelf,paints.frames[variant],variant%3?paints.clear:paints.dark,
          brass,x,h+rise-.006,.258,variant%3)
        pair.rotation.y=.143*(1-j)
        contact(shelf,x,h+.019,.194,.19,.173,.29)
      }
    }
    box(shelf,walnut,q,1.912,.188,.89,.277,.315)
    box(shelf,brass,q,2.044,.349,.893,.014,.017)
    contact(shelf,q,0,.385,1.74,.601,.36)
  }
  box(shelf,oak,n*.447-.019,1.428,.149,.038,1.332,.298)
  if(n===5){
    label(shelf,'L A N G E A I S     O P T I Q U E',0,1.913,.352,3.8,.232,
      {color:'#fce7b9',font:'Georgia',weight:500,pixels:1024})
  }
}

function collection(room,paints){
  const {scene,fixed,objects,brass,tick,oak,finish,obstacle}=room
  const desk=group(fixed,0,0,.023),stone=finish('stone',0xe8d8c6,2,1),felt=finish('linen',0x425658)
  const line=group(desk,0,.85,0)
  box(line,oak,0,-.041,0,2.62,.08,.936,.034)
  box(line,brass,0,.001,0,2.59,.01,.912,.004)
  box(line,stone,0,.026,0,2.58,.043,.909,.014)
  obstacle(0,.023,2.62,.936)
  for(const s of [-1,1]){
    box(desk,oak,s*.972,.38,0,.364,.76,.739,.04)
    room.wear(desk,s*.972,.035,.371,.305,.07)
    box(desk,brass,s*.972,.094,0,.373,.046,.747,.018)
    contact(desk,s*.972,0,0,1.13,1.654,.51)
  }
  const target=new T.Vector3(),orient=new T.Quaternion(),local=new T.Euler(),spin=new T.Quaternion()
  const hold=inspectionGlove(scene)
  let selected=null
  for(const s of [-1,1]){
    const x=s*.651,y=s<0?.948:.953,z=.19
    box(desk,brass,x,.907,.113,.691,.019,.423,.009)
    box(desk,felt,x,.92,.113,.674,.011,.407,.005)
    contact(desk,x,.926,.127,.246,.217,.34)
    const sleeve=group(desk,x+.073,.898,-.231,s*.133)
    box(sleeve,oak,0,.026,0,.183,.05,.082,.022)
    box(sleeve,brass,0,.03,0,.185,.002,.083,.001)
    contact(sleeve,0,0,0,.36,.176,.29)
    // Thin brass tag on the matte front of the pad.
    box(desk,brass,x,.927,.275,.208,.003,.045,.001)
    label(desk,s<0?'S O L A I R E':'L E C T U R E',x,.929,.275,.181,.031,
      {pitch:-halfPi,color:'#492512',font:'Arial',pixels:256})
    const pair=spectacles(scene,s<0?paints.frames[3]:paints.frames[1],s<0?paints.dark:paints.clear,
      brass,x,y,z,s<0?2:1,true)
    pair.name=s<0?'Sunglasses':'Reading glasses'
    batchStatic(pair)
    const rest=pair.position.clone()
    let t=0,lift=0,returning=false
    const inspect=s<0?'Examine the sunglasses':'Examine the reading glasses'
    function putAway(){
      if(selected!==pair)return
      hold()
      pair.position.copy(rest)
      pair.quaternion.identity()
      t=lift=0;selected=null;returning=false
    }
    // Keep the pickup target on the frames all the way to eye level. The
    // visitor has to set them down before lifting the other pair.
    objects.push({
      get x(){return pair.position.x},get y(){return pair.position.y},get z(){return pair.position.z},
      get radius(){return mix(.175,.09,lift)},
      get disabled(){return returning||selected!==null&&selected!==pair},
      get held(){return selected===pair},
      sound:'glass',label:()=>selected===pair?'Put the glasses back':inspect,
      use(){
        if(!selected)selected=pair
        else if(selected===pair)returning=true
      },
      putAway
    })
    // Aim into the camera's view from either side of the table. The arms
    // point away from the wearer; the inner hinge is revealed on the turn.
    tick.push((dt,_,camera)=>{
      if(selected!==pair)return
      t+=dt
      if(t>=2.57)returning=true
      // Releasing early reverses the motion from its current position.
      lift=T.MathUtils.clamp(lift+(returning?-dt/.63:dt/.62),0,1)
      if(!lift)return putAway()
      // The frames stay on the felt while the fingers reach the hinge.
      const f=smooth(.3,1,lift)
      const angle=Math.sin((t-.58)*2.9)*.81
      if(camera){
        target.set(0,-.035,-.263).applyQuaternion(camera.quaternion).add(camera.position)
        orient.copy(camera.quaternion)
      }else{
        target.set(x,1.4,z+.18)
        orient.identity()
      }
      orient.multiply(spin.setFromEuler(local.set(-.25,angle,-.075)))
      pair.position.lerpVectors(rest,target,f)
      pair.position.y+=.136*Math.sin(f*Math.PI)
      pair.quaternion.identity().slerp(orient,f)
      hold(camera,pair,lift)
    })
  }
}

function fittingTools(room,paints){
  const {fixed,brass,ink,oak,width,depth,obstacle}=room
  const tools=group(fixed,0,.898,-.202)
  contact(tools,0,0,0,.411,.297)
  cyl(tools,ink,0,.016,0,.121,.032,.098)
  cyl(tools,brass,0,.037,0,.087,.013,.081)
  cyl(tools,brass,0,.126,0,.015,.193)
  // Trial lenses in their brass fitting stand, with numbered pull tabs.
  for(let i=0;i<5;i++){
    const a=(i-2)*.657,r=.177,x=r*Math.sin(a),y=.204+r*Math.cos(a)
    rod(tools,brass,[0,.201,0],[x,y,0],.006)
    mesh(tools,brass,new T.TorusGeometry(.051,.005,6,24),x,y,0)
    mesh(tools,i%2?paints.clear:paints.dark,new T.CircleGeometry(.048,26),x,y,0)
    const tab=group(tools,x,y,0)
    tab.rotation.z=-a
    box(tab,ink,0,.065,0,.032,.03,.008,.003)
    label(tab,String(i+1),0,.065,.005,.021,.022,{color:'#ffe9c3',pixels:64})
  }
  cyl(tools,brass,0,.205,.007,.023,.021).rotation.x=halfPi
  const stand=group(fixed,width/2-.533,0,-depth/2+.92)
  cyl(stand,brass,0,.044,0,.237,.088,.206)
  cyl(stand,oak,0,.492,0,.186,.81,.186)
  cyl(stand,brass,0,.904,0,.238,.033)
  contact(stand,0,0,0,.811,.811)
  obstacle(stand.position.x,stand.position.z,.484,.484)
  stemware(room,stand.position.x,.921,stand.position.z,false)
}

function testChart(room){
  const {fixed,scene,brass,oak,ink,light,objects,tick,obstacle}=room
  const x=room.width/2,z=.25
  const panel=group(fixed,x-.019,1.512,-1.846,-halfPi)
  box(panel,oak,0,0,0,1.43,1.831,.071)
  trim(panel,brass,0,0,.043,1.392,1.8,.026,.019)
  box(panel,room.finish('linen',0x214548,2,2),0,0,.04,1.319,1.719,.013)
  // Gilt optic sign, with the old-fashioned oval frame bent from wire.
  for(const s of [-1,1]){
    mesh(panel,brass,new T.TorusGeometry(.223,.015,8,36),s*.278,.155,.057).scale.y=.775
    rod(panel,brass,[s*.487,.222,.057],[s*.567,.254,.057],.018)
    rod(panel,brass,[s*.065,.208,.057],[0,.237,.057],.013)
  }
  label(panel,'L’Atelier',0,-.302,.051,1.04,.26,{color:'#f9e3af',italic:true})
  label(panel,'4   PLACE PIERRE DE BROSSE',0,-.577,.051,1.103,.087,{color:'#f9e3af',font:'Arial'})
  const chart=group(fixed,x,1.56,z,-halfPi)
  const screen=bulb(0xfff6df,1.47)
  box(chart,oak,0,0,.043,1.41,1.678,.085)
  box(chart,screen,0,0,.086,1.144,1.414,.021)
  trim(chart,brass,0,0,.113,1.172,1.44,.027,.039)
  for(const [i,t] of ['E','F   P','T   O   Z','L   P   E   D','P   E   C   F   D','E   D   F   C   Z   P'].entries())
    label(chart,t,0,[.465,.162,-.056,-.226,-.371,-.487][i],.101,.94,[.45,.31,.215,.157,.128,.09][i],
      {font:'Arial',color:'#101416',weight:900,size:.91})
  box(chart,ink,0,-.596,.102,.858,.004,.002)
  const lamp=place(scene,new T.PointLight(0xffebc6,1.68,2.65),x-.64,1.765,z)
  lamp.name='Eye chart lamp'
  const toggle=group(scene,x-.119,.849,z,-halfPi)
  box(toggle,brass,0,0,0,.179,.088,.034,.012)
  box(toggle,ink,0,0,.019,.094,.058,.015,.008)
  const rocker=box(toggle,light,0,0,.031,.041,.046,.026,.004)
  obstacle(x-.074,z,.148,1.41)
  let lit=true
  objects.push({x:x-.12,y:1.482,z,sound:'switch',radius:.727,label:()=>lit?'Switch off the eye chart':'Illuminate the eye chart',
    use(){lit=!lit;rocker.rotation.x=lit?.21:-.21}})
  tick.push(dt=>{
    lamp.intensity=mix(lamp.intensity,lit?1.68:0,1-Math.exp(-dt*17))
    screen.color.set(0xfff6df).multiplyScalar(.31+.69*lamp.intensity)
  })
}

function opticianRoom(room){
  const {fixed,oak,finish,width,depth,obstacle}=room
  const glass=(color,opacity)=>new T.MeshStandardMaterial({color,opacity,transparent:true,side:T.DoubleSide,
    roughness:.125,depthWrite:false,metalness:.08})
  const paints={caseGlass:residue(false),frames:[enamel(0x282328,.25),enamel(0xcca55f,.29,.45),enamel(0x265d64,.27),
    enamel(0x6a2b17,.26),enamel(0x7d343f,.27)],clear:glass(0xa6cce2,.24),dark:glass(0x251d31,.82)}
  const walnut=finish('oak',0x382019)
  box(fixed,walnut,0,1.31,-depth/2+.011,width,2.62,.019)
  for(let i=-34;i<=34;i++)box(fixed,oak,i*.082,1.31,-depth/2+.041,.055,2.62,.04)
  frameWall(room,paints,0,-depth/2+.069,0,5)
  frameWall(room,paints,-width/2+.024,-.372,halfPi,4)
  obstacle(0,-depth/2+.242,4.52,.484)
  obstacle(-width/2+.222,-.372,.448,3.58)
  collection(room,paints)
  fittingTools(room,paints)
  testChart(room)
}

export function boutiqueRoom(id){
  if(id!=='bakery'&&id!=='optician')throw new Error('Unrecognised shop '+id)
  const bakery=id==='bakery',scene=new T.Scene(),finish=finishes(),fixed=group(scene)
  const obstacles=[],objects=[],tick=[]
  const room={scene,fixed,finish,objects,tick,wear:wearStrips(),width:bakery?6.56:5.72,depth:bakery?5.74:6.16,
    oak:finish('oak',bakery?0x9c5e33:0x72442b),brass:finish('brass',0xe8b365),
    ink:enamel(0x27231f),light:bulb(bakery?0xffd089:0xffe6bd,4.6),
    wash:scallops(bakery?0xffa94f:0xffcf94,bakery?.62:.5),
    obstacle:(x,z,w,d)=>obstacles.push({x,z,w,d})}
  envelope(room,bakery)
  if(bakery)bakeryRoom(room)
  else opticianRoom(room)
  batchStatic(fixed)
  return {scene,width:room.width,depth:room.depth,obstacles,objects,
    update(dt,weather={},camera){for(const animate of tick)animate(dt,weather,camera)}}
}
