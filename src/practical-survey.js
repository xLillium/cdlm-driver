import {Box3,Color,Vector3 as V} from 'three/webgpu'
import {panels} from './commerce-craft.js'
import {trafficSpecs} from './vehicles.js'

// Same linear-sRGB Planckian fit as interiors.js. Radiance and candela
// are stored separately from source chromaticity until the final packing.
export function spectrum(k){
  const t=Math.max(0,Math.min(1,(k-2400)/3200))
  return [1,t*(.725-.216*t)+.351,t*(.508+.217*t)+.054]
}

const side=n=>new V(n.z,0,-n.x)
const planar=(a,b)=>a.x*b.x+a.z*b.z
const swatch=new Color()
function rectangles(mesh,visit){
  const v=new V(),box=new Box3()
  panels(mesh,(ids,pos,normal,color)=>{
    const i=ids[0]
    if(Math.abs(normal.getY(i))>.035)return
    box.makeEmpty()
    for(const j of ids)box.expandByPoint(v.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld))
    const {x,y:h,z}=box.getSize(v),w=Math.hypot(x,z)
    if(w<.32||h<.32)return
    const n=new V().fromBufferAttribute(normal,i).transformDirection(mesh.matrixWorld)
    n.setY(0).normalize()
    visit({p:box.getCenter(new V()),n,w,h},color&&swatch.fromBufferAttribute(color,i).getHex(),ids.length)
  })
}

// Caps survive the split normals of the eight independent gores. Recover
// the mast and span from the vent's lower ring (terrasses.py, umbrella).
function parasols(mesh,out){
  panels(mesh,(ids,pos)=>{
    if(ids.length!==8)return
    const ring=ids.map(i=>new V().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld))
    const p=new Box3().setFromPoints(ring).getCenter(new V())
    const radius=p.distanceTo(ring[0])/.238
    if(radius<1||radius>2.1||ring.some(q=>Math.abs(p.y-q.y)>.002||
      Math.abs(p.distanceTo(q)-radius*.238)>.002))return
    p.y+=.049
    out.push({kind:'parasol',p,radius})
  })
}

function frame(root,angle=0,x=0,z=0){
  const {x:e,z:s}=root.position
  return (u,v,y)=>new V(e+x+u*Math.cos(angle)-v*Math.sin(angle),y,s+z-u*Math.sin(angle)-v*Math.cos(angle))
}

// The non-modelled projectors share the survey frames, photometry and
// beam half-angles of scripts/lamplight.py. All elevations are NGF.
function projectors(name,root,lights){
  const beam=(f,x,a,y,b,h,peak,angle,range,aim=x)=>{
    const p=f(x,a,y),axis=f(aim,b,h).sub(p).normalize()
    lights.push({site:name,kind:'spot',p,axis,range,peak,cos:Math.cos(angle*Math.PI/180),k:3170})
  }
  if(name==='bridge'){
    const f=frame(root,root.rotation.y)
    for(const s of [44.893,134.958,224.978,315.068]){
      const t=s/359.961,y=root.position.y+2.6722*t-2.6387*t*t
      for(const sign of [-1,1])for(const face of [-1,1])
        beam(f,sign*4.04,s+face*3.97,y+.48,s,y+8.9,272,30,18,sign*5.26)
    }
  }else if(name==='chateau'||name==='eglise'){
    const castle=name==='chateau',angle=castle?Math.atan2(14.4,-6):Math.atan2(4,8.5)
    const local=(u,v,a)=>{
      const p=frame(root,angle)(u,v,0).sub(root.position)
      return frame(root,angle+a,p.x,p.z)
    }
    if(castle){
      for(const [x,y,r] of [[-19.198,1.07,4.117],[11.275,-1.205,4.159],[28.757,-4.088,5.447]])
        for(const a of [-.68,.64])beam(local(x,y,a),0,-r-3.85,43.04,-r,55.25,770,33,26)
      for(const x of [-9.8,-1.5,5.2])beam(local(0,1.292,-.028),x,-3.95,43.51,0,56.31,516,31,25)
      for(const x of [-2.35,3.8])beam(local(17,-3.59,-.096),x,-5.24,46.6,0,53.79,288,32,19)
    }else{
      for(let j=0;j<4;j++){
        const f=local(-18.454,1.074,j*Math.PI/2)
        beam(f,1.2,-9.15,45.28,-3.7,62.15,1030,25,36,.5)
        beam(f,0,-3.99,72.51,-1.83,82.4,387,23,29)
      }
      for(const v of [-10,10])beam(frame(root,angle),4,v*1.48,44.38,v*.57,53.05,391,38,19)
    }
  }else if(name==='mairie'){
    const f=frame(root,Math.atan2(11.7,-8.9))
    for(const s of [-1,1]){
      lights.push({kind:'point',site:name,p:f(s*3.037,-7.0135,46.86),peak:46,range:13,k:2660,radius:.2})
      beam(f,s*5.82,-9.6,42.88,-6.25,49.34,158,32,15)
    }
  }else if(name==='gare'){
    for(const x of [-11,-2.95,2.95,11])beam(frame(root,Math.atan2(11.7,26.5)),x,10.65,44.35,4.35,49.05,146,42,16)
  }else if(name==='anglade'){
    for(const x of [-7.81,-2.16,2.16,7.81])beam(frame(root,12.58*Math.PI/180),x,-15.86,45.21,-10.65,53.35,166,32,18)
  }
}

function wall(a,b,base,top,kind='wall'){
  const p=new V((a[0]+b[0])/2,(base+top)/2,(a[1]+b[1])/2)
  const n=new V(b[1]-a[1],0,a[0]-b[0]),w=n.length()
  return {kind,p,n:n.normalize(),w,h:top-base}
}

function facades(map){
  const walls=[]
  const add=({ring,base,top})=>{
    if(top-base<2.1)return
    for(let i=0;i<ring.length;i++){
      const segment=wall(ring[i],ring[(i+1)%ring.length],base,top)
      if(segment.w>.35)walls.push(segment)
    }
  }
  for(const s of map.grounds.solids)if(!/grille|arbre|garde-corps|ramp[e]|lisse|chaîne/i.test(s.name))add(s)
  for(const q of map.quarters)for(const s of q.solids){
    if(/candélabre|réverbère|arbre|mât|grillage|garde-corps/i.test(s.name))continue
    add(s)
    if(s.name==='Véranda'&&q.asset==='fringale'){
      const [a,b,c]=s.ring
      const roof=wall(a,b,s.top-.18,s.top-.18,'roof')
      roof.h=Math.hypot(c[0]-b[0],c[1]-b[1])+.11
      roof.w+=.18
      roof.p.x=(a[0]+c[0])/2;roof.p.z=(a[1]+c[1])/2
      walls.push(roof)
    }
  }
  for(const b of map.buildings)add({ring:b.pts,base:b.base-.5,top:b.base+b.h})
  return walls
}

// Vitrine is double sided. Its exported winding changes even across a
// single shop. A full-height Piece rear wall lies behind the display. For
// stand-alone windows use the owning solid, never the driving camera.
function orient(face,backs,centre){
  const {n,p}=face
  let best=Infinity,sign
  for(const b of backs){
    const d=p.clone().sub(b.p)
    const across=Math.abs(planar(side(n),d)),depth=planar(n,d)
    if(Math.abs(planar(n,b.n))<.995||across>b.w*.5+.045||Math.abs(d.y)>.75||
       Math.abs(depth)<.9||Math.abs(depth)>2.7)continue
    const score=Math.abs(Math.abs(depth)-1.9)+Math.abs(d.y)+across*.045
    if(score<best){best=score;sign=depth}
  }
  if((sign??planar(n,p.clone().sub(centre)))<0)n.negate()
  return face
}

// Use one colour per room, including both sides of the optician’s corner.
// Test a point just inside the display against the cadastral footprint.
const lampSchedule=new Map([['batiment.327584',5400],['batiment.327585',3500],['batiment.327506',4500]])
function contains({x,z},ring){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i]
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside
  }
  return inside
}

function temperature(site,{p,n},{shops,parcels}){
  const room=p.clone().addScaledVector(n,-.75)
  for(const b of parcels)if(contains(room,b.pts))return lampSchedule.get(b.id)
  for(const [x,z,name] of shops)if(Math.hypot(p.x-x,p.z-z)<4.2){
    if(/Audilab|Coiffure|Optique|Pharmacie/i.test(name))return 4500
    if(/Café|Gourmand|Halles|vin/i.test(name))return 2880
  }
  return site==='gambetta'?2980:3400
}

// Consolidate adjacent glazing on a common plane. Recessed doors, corner
// returns and panes with different lamps must remain separate emitters.
function joinBays(faces){
  const bays=[]
  for(const f of faces){
    const u=side(f.n),x=f.p.dot(u)
    const b=bays.find(b=>b.k===f.k&&b.n.dot(f.n)>.99999&&Math.abs(b.p.y-f.p.y)<.025&&
      Math.abs(b.h-f.h)<.03&&Math.abs(b.p.dot(f.n)-f.p.dot(f.n))<.024&&
      Math.abs(Math.abs(b.p.dot(u)-x)-(b.w+f.w)*.5)<.055)
    if(!b){bays.push(f);continue}
    const dx=x-b.p.dot(u)
    b.p.addScaledVector(u,Math.sign(dx)*f.w*.5)
    b.w+=f.w
    b.panes++
  }
  return bays
}

export class PracticalSurvey {
  lights=[]
  screens=[]
  constructor(map){
    this.shops=map.shops
    this.parcels=map.buildings.filter(b=>lampSchedule.has(b.id))
    this.walls=facades(map)
  }
  // Sample after the road triangles have loaded. The axle heights and
  // offsets are those of parkOnMap, without mutating its collision grid.
  parked(net){
    for(const {x,z,id,yaw,lift=0} of net.map.parked??[]){
      const {width,length,wheelbase}=trafficSpecs[id]
      const n=new V(Math.sin(yaw),0,Math.cos(yaw))
      const track=width*.433,axle=wheelbase*.5
      // In the blocker frame positive v points towards the rear axle.
      const height=(u,v)=>net.sample(x+u*n.z+v*n.x,z-u*n.x+v*n.z).y
      const a=height(-track,-axle),b=height(track,-axle),c=height(-track,axle),d=height(track,axle)
      const y=(a+b+c+d)*.25+lift
      const crossfall=(b+d-a-c)*.25/track,grade=(c+d-a-b)*.25/axle
      // Extend the tyre plane 185 mm into the road for camber and
      // gutters, and 445 mm above it, below the glass and bonnet.
      this.screens.push({kind:'chassis',p:new V(x,y+.13,z),n,w:width-.09,h:length-.15,crossfall,grade})
    }
  }
  site({name,high},lamps){
    const backs=[],glass=[],bays=[]
    const area=(face,role,k,peak,range,tint)=>{
      this.lights.push({...face,site:name,kind:'rect',role,k,peak,range,tint})
    }
    projectors(name,high,this.lights)
    const centre=high.position
    high.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.layers.isEnabled(0))return
      const key=mesh.material.name.split(' | ').at(-1)
      if(key==='Piece')rectangles(mesh,f=>{if(f.h>1.8&&f.w>2)backs.push(f)})
      if(key==='Vitrine')rectangles(mesh,f=>bays.push(f))
      if(key==='Tissu'&&name==='terrasses')parasols(mesh,this.screens)
      if(key==='Iron'&&name==='thiers')rectangles(mesh,(f,c)=>{
        if(c===0x777e81&&f.w>2.8&&f.h>1.8&&
          !this.screens.some(b=>b.kind==='shutter'&&b.p.distanceTo(f.p)<.15))
          this.screens.push({...f,kind:'shutter'})
      })
      if(key==='Matte'&&name==='anglade')rectangles(mesh,(f,c,count)=>{
        if(count!==4||!(Math.abs(f.w-1.236)<.003&&Math.abs(f.h-1.745)<.003||
            Math.abs(f.w-1.444)<.003&&Math.abs(f.h-1.939)<.003))return
        orient(f,[],centre)
        // The small cases stand just proud of the limestone. Only those
        // frames can return light to a pier behind the face of the print.
        const mounted=f.w<1.3
        if(mounted)f.reveal=.28
        else f.footing=2.5
        f.ceiling=f.p.y+f.h*.5+1.18
        const dye=swatch.setHex(c),scale=.84/Math.max(dye.r,dye.g,dye.b)
        area(f,'poster',0,mounted?5.4:4.7,mounted?5.6:4.35,dye.toArray().map(v=>.16+scale*v))
      })
      if(key==='Iron'&&name==='parvis')rectangles(mesh,(f,c)=>{
        if(c===0x2a3030&&f.n.x<-.9&&f.w>.8){
          f.p.y-=.095*f.h;f.h*=.66;f.w*=.9
          area(f,'advert',2990,2.35,5)
        }
      })
      if(key==='Glass'&&['anglade','gare','office','mairie','parvis'].includes(name))
        rectangles(mesh,(f,c)=>{
          const {w,h,p}=f
          if(name==='parvis'&&c===0x7d8f72){
            // The broad menu sits on the front of the vending cabinet.
            if(f.n.z<0)f.n.negate()
            area(f,'menu',4120,3.4,4)
          }
          if(name==='anglade'&&h>3&&h<3.13&&w>2.8&&w<2.86||
             name==='gare'&&w>1.58&&h>3.64&&h<3.8||
             name==='mairie'&&c===0x3d4447&&w>1.3&&w<1.35||
             name==='office'&&p.y-h*.5<centre.y+1&&
               [[1.648,2.083],[1.029,1.894],[2.382,2.126],[1.274,1.924],[1.076,1.971],[.936,1.675],[1.219,2.202]]
               .some(([a,b])=>Math.abs(a-w)+Math.abs(b-h)<.009))glass.push(f)
        })
    })
    for(const f of glass){
      orient(f,[],centre)
      // Office arches and the hotel are in detached wings facing the
      // square, on the same side of each street as the lobby.
      if(name==='office'&&f.n.z<0)f.n.negate()
      if(glass.some(g=>g!==f&&g.p.distanceToSquared(f.p)<.0225&&
        planar(g.p,f.n)>planar(f.p,f.n)))continue
      // The Anglade doors illuminate two flights of pale stone. Half
      // the hemisphere of a riser faces a light limestone tread.
      if(name==='anglade')f.tread=.32
      area(f,'entrance',name==='gare'?3680:2860,name==='anglade'?7.2:1.55,8)
    }
    if(name==='fringale'){
      const roof=this.walls.find(b=>b.kind==='roof')
      if(roof)for(const f of bays){
        orient(f,[],roof.p)
        f.ceiling=roof.p.y
      }
    }
    const glazedCentre=bays.reduce((sum,f)=>sum.add(f.p),new V()).divideScalar(bays.length||1)
    for(const f of bays){
      // Dunois has two separate rooms. Their shared centre is outside
      // the terrace window, whose exported normal already faces south.
      if(name!=='fringale'&&name!=='precept_dunois')orient(f,backs,glazedCentre)
      f.k=name==='fringale'?2870:temperature(name,f,this)
      f.panes=1
    }
    for(const f of joinBays(bays)){
      const veranda=name==='fringale'
      // The three cool Allianz panels share one display. Meter them
      // together so the limestone and the recessed grout keep contrast.
      const peak=veranda?4.8:f.k===5400?.88:f.k>4000?1.92:2.55
      // Bound the far field by projected solid angle. A narrow recessed
      // door subtends much less of the street than a full-width display.
      const aperture=Math.min(f.w,Math.sqrt(f.w*f.h))
      const range=veranda?16:Math.min(10.8,Math.max(2.7,1.77*aperture))
      area(f,veranda?'conservatory':'shop',f.k,peak,range)
    }
    for(const {p,radius,light} of lamps){
      const globe=name==='boyer',avenue=name==='avenue'
      if(light){
        const {k,peak,range}=light
        this.lights.push({p,kind:'point',site:name,k,peak,range,radius})
        continue
      }
      // Limit the direct lobe to about three mounting heights. The low
      // terrace lanterns light their own tables. The volume carries the
      // wider diffuse response across the street.
      const range=avenue?25:globe?15:name==='terrasses'?5.9:12
      this.lights.push({p,kind:'point',site:name,k:globe?3070:avenue?4110:2540,
        peak:globe?127/5:avenue?208:59,range,radius,diffuser:name==='thiers'?1.65:0})
    }
  }
}
