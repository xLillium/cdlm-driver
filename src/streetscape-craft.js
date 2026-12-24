import * as T from 'three/webgpu'
import {attribute,fwidth,normalGeometry,positionGeometry,positionWorld,texture,uv,vec3,vec4,wgslFn} from 'three/tsl'
import {propFinish,propNoise} from './street-props.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {random,project,smooth} from './math.js'
import {shadeLeaves} from './foliage-shading.js'
import {copyPositions} from './landmark-streams.js'
import {SUN_LAYER} from './shadows.js'
import {boundaryEdges,splitterAt} from './verges.js'

const V=T.Vector3,up=new V(0,1,0),tau=Math.PI*2
const {sin,cos,hypot,min,max,abs,floor}=Math

// World XZ, metres. The positive Z of each local frame points out into the street.
function offset(x,z,a,u,v){
  return [x+cos(a)*u+sin(a)*v,z-sin(a)*u+cos(a)*v]
}
const juillet=(u,v)=>offset(268.933,44.755,-53.28*Math.PI/180,u,-v)
const lawns=[
  [[-100.776,-27.539],[-98.6,-28.267],[-89.431,-20.96],[-91.168,-19.066]],
  [[-86.665,-21.509],[-81.066,-20.879],[-81.061,-15.919],[-88.059,-17.953]]
].map(loop=>loop.map(p=>juillet(...p)))

// Origins, bearings, opening extents and first-floor guard measurements from
// releve_thiers and the shop elevations. Include glazed entries and garages.
// Distances run from the left jamb of the building, not the shop sign centre.
const thiers=[
  [178.73499,-82.26173,53.593755,[[5.54,6.94],[8.43,9.54]],4.13,[1.32,7.684]],
  [184.86578,-90.66956,58.034415,[[.4,4.49],[6.76,8.04]]],
  [190.31523,-99.47586,59.036244,[[.27,1.3],[3.72,4.91]]],
  [194.85056,-106.95506,58.65745,[[4.22,5.84],[6.39,10.36],[11.18,14.44]],4.627,[2.091,8.739,12.715]],
  [199.7194,-96.20358,-120.723194,[[8.82,10.08]],3.672,[4.981,7.948]],
  [202.77164,-100.83966,-121.328693,[[1.83,3.32]]],
  [206.31523,-106.87586,-121.348608,[[2.71,4.22]],3.76,[1.997,4.764]],
  [215.06263,-121.04409,-121.494804,[[.55,3.62],[9.3,10.91],[14.8,15.97]],4.132,[5.524,11.657,14.682]],
  [218.64158,-126.9576,-121.390268,[[.49,1.62]],4.13,[2.976]]
].map(([x,z,deg,doors,rail,bays])=>{
  const a=deg*Math.PI/180,point=(u,v=0)=>offset(x,z,a,u,v)
  return {a,point,doors:doors.map(([l,r])=>[point(l),point(r)]),rail,bays}
})
const entrances=thiers.flatMap(f=>f.doors)

function edge2(x,z,a,b,c,d){
  const u=c-a,v=d-b,t=max(0,min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
  return (a+u*t-x)**2+(b+v*t-z)**2
}
function inside(x,z,ring){
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i]
    if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))odd=!odd
  }
  return odd
}
function nearEdge(x,z,ring,r){
  for(let i=0,j=ring.length-1;i<ring.length;j=i++)
    if(edge2(x,z,...ring[j],...ring[i])<=r*r)return true
  return false
}
function overlaps(t,x,z,r){
  const {a,b,c,d,e,f}=t
  const p=(c-a)*(z-b)-(d-b)*(x-a),q=(e-c)*(z-d)-(f-d)*(x-c),s=(a-e)*(z-f)-(b-f)*(x-e)
  if(min(p,q,s)>0||max(p,q,s)<0)return true
  return min(edge2(x,z,a,b,c,d),edge2(x,z,c,d,e,f),edge2(x,z,e,f,a,b))<=r*r
}

// Restrict the fine grid to the three survey windows. Bounds cover the full
// search radius, including the reserve around each candidate. Out of bounds
// is always blocked. No geometry or grid survives the one-time installation.
const districts=[[180,-35,234,17],[174,-132,222,-78],[26,-72,62,-25]]
const cell=(i,j)=>i+j*65536
const bedMargin=.75,furnitureMargin=.4,doorMargin=1.45
const benches=[[juillet(-90,-23.9),2.18,0xfff5e4],[juillet(-81,-23.1),2.24,0xeee7d8]]
const bins=[juillet(-88.21,-23.6),juillet(-79.25,-22.87),thiers[2].point(8.16,.98)]
const pots=[[thiers[6].point(6.42,1.04),0xc57850,true],[thiers[7].point(6.29,1.11),0x555458,false]]

// Only these quarter-metre cells can be read by the furniture, lawns
// or drainage surveys. A summed-area table rejects a whole mesh (then
// individual triangles) in four reads before any terrain sampling.
function surveyWindow(box,sites){
  const [x0,z0,x1,z1]=box
  const w=(x1-x0)*4+2,h=(z1-z0)*4+2
  const cells=new Uint32Array(w*h)
  const col=x=>min(w-1,max(1,floor(x*4)-x0*4+1))
  const row=z=>min(h-1,max(1,floor(z*4)-z0*4+1))
  function mark(x,z,u,v,r){
    if(x-r>x1||u+r<x0||z-r>z1||v+r<z0)return
    const l=col(x-r),b=col(u+r)+1
    for(let i=row(z-r);i<=row(v+r);i++)cells.fill(1,i*w+l,i*w+b)
  }
  for(const ring of lawns){
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
    mark(min(...xs),min(...zs),max(...xs),max(...zs),bedMargin+.262)
  }
  for(const [[x,z]] of benches)mark(x,z,x,z,1.02+furnitureMargin)
  for(const [x,z] of bins)mark(x,z,x,z,.24+furnitureMargin)
  for(const [[x,z]] of pots)mark(x,z,x,z,.395+furnitureMargin)
  for(const {u,v} of sites)mark(u,v,u,v,.41)
  for(let j=1;j<h;j++)for(let i=j*w+1;i<(j+1)*w;i++)
    cells[i]+=cells[i-1]+cells[i-w]-cells[i-w-1]
  return (x,z,u,v)=>{
    if(x>x1||u<x0||z>z1||v<z0)return false
    const a=col(x)-1,b=col(u),c=(row(z)-1)*w,d=row(v)*w
    return cells[d+b]-cells[d+a]-cells[c+b]+cells[c+a]>0
  }
}
function obstacleIndex(stage,net,sites){
  const windows=districts.map(box=>({box,needed:surveyWindow(box,sites)}))
  const grid=new Map(),turf=new Map()
  const bounds=new T.Box3()
  function survey({box,needed},p,idx,material){
    const grass=material.endsWith(' | Pelouse')
    const kerb=/B[eé]ton$/i.test(material)
    const n=idx?.length??p.length/3
    const heights=new Float32Array(p.length/3)
    function height(i){return heights[i/3]||(heights[i/3]=net.height(p[i],p[i+2]))}
    for(let i=0;i<n;i+=3){
      const A=3*(idx?idx[i]:i),B=3*(idx?idx[i+1]:i+1),C=3*(idx?idx[i+2]:i+2)
      const a=p[A],b=p[A+2],c=p[B],d=p[B+2],e=p[C],f=p[C+2]
      const x0=min(a,c,e),x1=max(a,c,e),z0=min(b,d,f),z1=max(b,d,f)
      if(!needed(x0,z0,x1,z1))continue
      const u=p[A+1],v=p[B+1],w=p[C+1]
      const ys=min(u,v,w),yt=max(u,v,w)
      // Conservative vertical interval, including faces that span the
      // complete band without having a vertex in it. Cache shared vertices.
      const h=height(A),j=height(B),k=height(C)
      let lo=min(h,j,k),hi=max(h,j,k)
      if(x1-x0>.25||z1-z0>.25){
        const g=net.height((a+c+e)/3,(b+d+f)/3)
        lo=min(lo,g);hi=max(hi,g)
      }
      if(yt<lo+.06||ys>hi+2.20)continue
      const ny=(d-b)*(e-a)-(c-a)*(f-b)
      // The double-sided Pelouse export winds downwards. Orient just
      // that surface towards the sky, never a step or an overhang.
      const flat=(grass?abs(ny):ny)>.88*hypot(ny,(v-u)*(f-b)-(d-b)*(w-u),(c-a)*(w-u)-(v-u)*(e-a))
      const ground=flat&&max(u-h,v-j,w-k)<.14
      if(ground&&!grass)continue
      const t={a,b,c,d,e,f,u,v,w,ny,rim:kerb&&yt<hi+.18}
      const buckets=grass&&ground?turf:grid
      for(let j=floor(max(z0,box[1])*4);j<=floor(min(z1,box[3])*4);j++)
        for(let k=floor(max(x0,box[0])*4);k<=floor(min(x1,box[2])*4);k++){
          const key=cell(k,j)
          let list=buckets.get(key)
          if(!list)buckets.set(key,list=[])
          list.push(t)
        }
    }
  }
  function visit(box,read){
    for(const area of windows)if(area.needed(box.min.x,box.min.z,box.max.x,box.max.z))read(area)
  }
  function mesh(g,m,label,box){
    if(!box){
      if(!g.boundingBox)g.computeBoundingBox()
      box=bounds.copy(g.boundingBox).applyMatrix4(m)
    }
    visit(box,area=>{
      const pos=g.attributes.position,p=new Float32Array(pos.count*3)
      copyPositions(p,0,pos,m)
      survey(area,p,g.index?.array,label)
    })
  }
  for(const {high,box} of stage.landmarks)if(windows.some(w=>w.needed(box.min.x,box.min.z,box.max.x,box.max.z)))high.traverse(o=>{
    // prepareLandmark also emits a duplicate depth-only hull.
    if(o.isMesh&&o.layers.mask!==(1<<SUN_LAYER))mesh(o.geometry,o.matrixWorld,o.material.name,o.worldBox)
  })
  // Planting is still unpopulated at this point. Use every surveyed root
  // with the actual inner and outer shoot meshes, independent of camera LOD.
  if(stage.plants)for(const rows of stage.plants.cells.values())for(const row of rows)
    for(const tier of stage.plants.groups[row.group])for(const m of tier.meshes)mesh(m.geometry,row.matrix,'Hedge')
  for(const {obj,part,box} of stage.batches)if(part?.pos&&box)
    visit(box,area=>survey(area,part.pos,part.index,obj.name))
  return {
    grass(x,z){
      const list=turf.get(cell(floor(x*4),floor(z*4)))
      if(list)for(const {a,b,c,d,e,f,u,v,w,ny} of list){
        if(!ny)continue
        const l=((z-b)*(e-a)-(x-a)*(f-b))/ny,h=((x-a)*(d-b)-(z-b)*(c-a))/ny
        if(l>=-1e-5&&h>=-1e-5&&l+h<=1.00001)return u+l*(v-u)+h*(w-u)
      }
      return null
    },
    blocked(x,z,r,bed=false){
      if(!districts.some(([a,b,c,d])=>x-r>a&&x+r<c&&z-r>b&&z+r<d))return true
      for(let j=floor((z-r)*4);j<=floor((z+r)*4);j++)for(let i=floor((x-r)*4);i<=floor((x+r)*4);i++){
        const list=grid.get(cell(i,j))
        if(list)for(const t of list){
          // The masonry trim gets a 10 cm setback beyond the full bed
          // radius. Keep the larger reserve against every plant and pole.
          const radius=bed&&t.rim?r-bedMargin+.10:r
          if(overlaps(t,x,z,radius))return true
        }
      }
      return false
    }
  }
}

function clearance(net,index){
  const buildings=net.map.buildings.filter(({pts})=>{
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
    for(const [x,z] of pts){x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z)}
    return districts.some(([a,b,c,d])=>x1>=a&&z1>=b&&x0<=c&&z0<=d)
  })
  // Include ALL surveyed landmark solids (guardrails, bollards, posts, steps,
  // bike racks, urns), reserving extra entry clearance for doors/steps.
  const quarterSolids=(net.map.quarters??[]).flatMap(q=>q.solids??[])
  const steps=quarterSolids.filter(o=>/Perron|Seuil|Accès/.test(o.name))
  const props=quarterSolids.filter(o=>!/Perron|Seuil|Accès/.test(o.name))
  const terraces=net.map.terraces?.solids??[]
  const parked=net.map.parked??[]
  return (x,z,r,bed=false)=>{
    const margin=r+(bed?bedMargin:furnitureMargin)
    if(index.blocked(x,z,margin,bed))return false
    for(const s of net.walls.at(x,z)){
      const t=project(s,x,z)
      if(hypot(s.x+t*s.dx-x,s.z+t*s.dz-z)<margin+(s.feature.radius??0))return false
    }
    for(const s of net.roads.at(x,z)){
      const t=project(s,x,z)
      if(hypot(s.x+t*s.dx-x,s.z+t*s.dz-z)<s.way.width*.5+r+.4)return false
    }
    for(const {ring} of steps)if(inside(x,z,ring)||nearEdge(x,z,ring,r+doorMargin))return false
    for(const {ring} of props)if(inside(x,z,ring)||nearEdge(x,z,ring,margin))return false
    for(const [a,b] of entrances)if(edge2(x,z,...a,...b)<(r+doorMargin)**2)return false
    // Circumscribe the parked body (including mirrors), plus its buffer.
    for(const p of parked)if((x-p.x)**2+(z-p.z)**2<(r+2.9+.55)**2)return false
    for(const {ring} of terraces)if(inside(x,z,ring)||nearEdge(x,z,ring,r+.45))return false
    for(const {pts} of buildings)if(inside(x,z,pts)||nearEdge(x,z,pts,margin))return false
    for(const t of net.trees.at(x,z))if(hypot(x-t.x,z-t.z)<margin+t.r)return false
    return true
  }
}

// Bake each kit once, keeping the iron, timber, enamel and fired clay in
// one draw. The finish channels are constant across each component.
class Finish extends T.PhysicalLightingModel {
  finish(builder){
    super.finish(builder)
    const light=builder.context.outgoingLight
    light.mulAssign(light.r.max(light.g).max(light.b).sub(.82).max(0).mul(.96).add(1).reciprocal())
  }
}
// XY store the original metalness and roughness. ZW locate the ends of
// each casting, or identify the plank or the soil level on a clay vessel.
const furnitureFinish=wgslFn(`
fn furnitureFinish(f: vec4f, p: vec3f, world: vec3f, ny: f32, px: f32, wet: f32) -> mat3x3f {
  let fine = 1.-smoothstep(.002,.016,px);
  let grit = (propNoise(vec2f(world.x+.71*world.z,world.y-.57*world.z)*183.)-.5)*fine;
  let cloud = propNoise(vec2f(world.x-.63*world.z,world.y+.44*world.z)*8.3);
  let up = smoothstep(.44,.95,ny);
  var dye = vec3f(1.+.133*grit);
  var deposit = vec3f(0.);
  var rough = f.y+.065*grit;
  var metal = f.x;
  var relief = .12*grit;
  if (f.x==0. && f.y<.95) {
    // Watered compost. Crumbs dry pale on top of a dark, damp bed.
    let crumb = propNoise(p.xz*57.+vec2f(1.7*cloud));
    let clod = propNoise(p.xz*17.+vec2f(p.y*9.));
    let dry = smoothstep(.52,.86,.62*crumb+.38*clod+.1*grit);
    dye = vec3f(.5,.47,.45)*(.62+.52*clod)*(1.+.62*dry)+vec3f(.1*grit);
    rough = f.y-.17*(1.-dry)*(1.-smoothstep(.4,.8,clod));
    relief = 1.7*crumb+.6*clod+.2*grit;
  } else if (f.x>.03 && f.x<.04 && f.z>0.) {
    let rim = f.z-p.y;
    let line = propNoise(p.xz*vec2f(61.,72.)+vec2f(.7*cloud,.55*cloud));
    let run = smoothstep(.57,.84,line)*(1.-smoothstep(.02,.34,rim))*(1.-up);
    let lime = (1.-smoothstep(.003,.029,abs(rim+.011*(cloud-.5)+.008*grit)))*(.33+.67*line);
    let low = 1.-smoothstep(.013,min(.22,.69*f.z),p.y+.069*(cloud-.5)+.043*grit);
    let dirt = low*(.53+.47*line);
    let scuff = smoothstep(.67,.89,propNoise(vec2f((p.x+p.z)*16.,p.y*293.+p.x*24.)))*fine;
    // Uneven firing, then the tide line of water held in the wall.
    let tide = smoothstep(.02,.3,rim)*(1.-smoothstep(.34,.92,rim/f.z+.24*(cloud-.5)));
    dye *= mix(vec3f(1.07,.93,.83),vec3f(.93,.96,1.),cloud)*(1.-.15*tide);
    dye *= 1.-.33*dirt-.13*run-.17*lime;
    rough -= .045*tide;
    deposit = mix(vec3f(.073,.077,.075),vec3f(.15,.093,.047),cloud)*dirt
      + vec3f(.21,.194,.154)*(lime+.21*run+.105*scuff);
    rough += .086*dirt+.068*lime-.087*run-.095*scuff;
    relief += .15*lime-.082*scuff+.19*cloud;
  } else if (f.x>.3) {
    let side = 1.-abs(ny);
    let wave = sin(17.*p.x+11.*p.z+6.*p.y)*sin(23.*p.y-7.*p.z+cloud);
    let rub = up*(.53+.47*cloud)*(1.-smoothstep(.025,.088,f.w-p.y));
    let below = f.w-p.y;
    let joint = 1.-smoothstep(.003,.032,min(p.y-f.z,below));
    let foot = 1.-smoothstep(.016,.145,abs(p.y));
    let fleck = propNoise(vec2f(p.x-.77*p.z,p.y+.54*p.z)*79.);
    let vein = propNoise(p.xz*43.+vec2f(.22*cloud));
    let tail = smoothstep(.67,.88,vein)*(1.-smoothstep(.006,.17,below))*side;
    let pit = smoothstep(.59,.87,fleck+.17*grit)*max(.78*joint,foot)*(.31+.69*fine);
    let rust = saturate(pit+tail*.52);
    // Enamel over cast iron is mostly dielectric. Bare metal only shows
    // where hands and chair backs have polished the upper arrises.
    let worn = rub*smoothstep(.5,.82,.7*fleck+.3*vein+.12*grit)*(1.-rust);
    let chalk = up*(1.-rub)*(.3+.7*cloud);
    dye *= (1.+.34*rub)*(1.-.83*rust)*(1.-.4*worn);
    deposit = vec3f(.034,.036,.035)*rub + vec3f(.105,.1,.092)*worn + vec3f(.011,.012,.012)*chalk + mix(vec3f(.176,.071,.022),vec3f(.049,.019,.009),pit)*rust;
    rough += .27*rust-.149*rub+.034*wave-.07*worn+.06*chalk;
    metal = mix(.62*metal,.9,worn)*(1.-.91*rust);
    relief += .83*wave*side-.16*pit-.11*worn;
  } else if (f.x>.01 && f.x<.03) {
    let arm = f.z>7.;
    let along = select(p.x,p.z,arm);
    let across = select(p.y+p.z,p.x+p.y,arm);
    let seed = fract(f.z*.61803);
    let warp = sin(along*6.7+seed*17.)+cloud*1.6;
    let phase = across*391.+warp;
    let fibre = (.072*sin(phase)+.033*sin(2.71*phase+warp))*fine;
    let grain = sin(phase*.239+warp)*(1.-smoothstep(.012,.06,px));
    let bolt = abs(abs(p.x)-.694);
    let support = (1.-smoothstep(.008,.066,bolt))*(1.-up*.58)*select(1.,.2,arm);
    let damp = max(support,1.-smoothstep(.01,.136,p.y))*(.56+.44*cloud);
    let rub = up*(.65+.35*cloud)*(1.-.77*support)*select(0.,1.,f.z>0.);
    let silver = smoothstep(.52,.97,seed)*(.46+.54*cloud);
    dye = mix(vec3f(1.075,1.012,.922),vec3f(.88,.96,1.1),seed)
      * (1.+fibre+.084*grain-.34*damp+.058*rub);
    deposit = vec3f(.019,.024,.027)*silver;
    rough += .07*grain-.159*rub+.057*damp;
    relief = (1.31*fibre+.175*grain)*(1.-.51*rub);
  }
  return mat3x3f((1.-.17*wet)*dye,deposit*(1.-.35*wet),vec3f(rough-.095*wet,metal,relief));
}`,[propNoise])

function finishes(stage){
  const wet=stage.optics.wetness
  const hard=new T.MeshStandardNodeMaterial({name:'Fonte et terre cuite'})
  propFinish(hard,furnitureFinish(attribute('finish','vec4'),positionGeometry,positionWorld,
    normalGeometry.y,fwidth(positionWorld).length(),wet))
  hard.setupLightingModel=()=>new Finish()
  const leaves=new T.MeshStandardNodeMaterial({name:'Corolles et feuillage',vertexColors:true,side:T.DoubleSide})
  // Dense overlapping petals intercept only a fraction of a lantern's
  // downward flux. Preserve the warm directional light and stem shadows
  // while rolling off the strongest red and white returns at night.
  const night=stage.optics.night
  const pigment=attribute('color','vec3')
  const peak=pigment.r.max(pigment.g).max(pigment.b)
  const absorption=peak.mul(1.35).add(.43).mul(night).add(1).reciprocal()
  leaves.colorNode=vec4(vec3(absorption),1)
  leaves.positionNode=stage.wind.sway(0,.009,.22,0,attribute('leafShell','float'))
  shadeLeaves(stage,leaves)
  // Contact rings attenuate the signed wet return, never add their own
  // opacity to the receiver's negative reflection mask.
  const shade=new T.MeshBasicNodeMaterial({name:'Ombres de contact',transparent:true,vertexColors:true,depthWrite:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
  return {hard,leaves,shade}
}

const iron=0x35423f,edge=0x61675f,soil=0x463426
const metal=[.73,.588],ceramic=[.035,.76],earth=[0,.97],oak=[.02,.72]
// Growing medium, apart from the coir liners and the mortar of a drain.
const compost=[0,.93]
class Kit {
  p=[];n=[];colors=[];finish=[];idx=[];shell=[]
  vertex(p,n,c,dye=1,tip=0){
    this.p.push(p.x,p.y,p.z);this.n.push(n.x,n.y,n.z)
    this.colors.push(c.r*dye,c.g*dye,c.b*dye)
    this.shell.push(tip)
    return this.p.length/3-1
  }
  part(g,tint,finish=metal){
    const {position,normal}=g.attributes,c=new T.Color(tint)
    const start=this.p.length/3,v=new V(),n=new V()
    if(finish===metal)g.computeBoundingBox()
    const lo=finish===metal?g.boundingBox.min.y:finish[2]??0
    const hi=finish===metal?g.boundingBox.max.y:0
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i)
      this.vertex(v,n,c,.88+.12*n.y)
      this.finish.push(finish[0],finish[1],lo,hi)
    }
    if(g.index)for(const i of g.index.array)this.idx.push(start+i)
    else for(let i=0;i<position.count;i++)this.idx.push(start+i)
  }
  box(x,y,z,w,h,d,c=iron,finish=metal,r=0,tilt=0){
    const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
    this.part(g.rotateX(tilt).translate(x,y,z),c,finish)
  }
  turn(profile,c=iron,finish=metal,segments=20,x=0,z=0){
    const g=new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),segments)
    this.part(g.translate(x,0,z),c,finish)
  }
  rod(a,b,r,c=iron,finish=metal,sides=7){
    const v=new V(...a),w=new V(...b),d=w.clone().sub(v)
    const g=new T.CylinderGeometry(r,r,d.length(),sides,1,true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()))
    this.part(g.translate(...v.lerp(w,.5).toArray()),c,finish)
  }
  bend(points,r,c=iron){
    const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)))
    this.part(new T.TubeGeometry(path,points.length*2,r,6,false),c)
  }
  geometry(){
    const g=new T.BufferGeometry()
    const attr=(name,data,size)=>g.setAttribute(name,new T.Float32BufferAttribute(data,size))
    attr('position',this.p,3);attr('normal',this.n,3);attr('color',this.colors,3)
    if(this.finish.length)attr('finish',this.finish,4)
    else attr('leafShell',this.shell,1)
    g.setIndex(this.idx)
    return g
  }
}

function contact(){
  // A dark plateau beneath the foot, fading rapidly at its shoulder.
  const g=new T.RingGeometry(0,1,24,5).rotateX(-Math.PI/2)
  const p=g.attributes.position,a=[]
  for(let i=0;i<p.count;i++){
    const r=hypot(p.getX(i),p.getZ(i))
    a.push(.018,.012,.008,.72*min(1,max(0,(1-r)*1.48))**2)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(a,4))
  return g
}

// Fit a local tangent plane, rejecting discontinuities rather than bridging
// steps with a floating foot. Test the outline and inner ring on the TIN.
function seat(height,x,z,r,tolerance){
  const y=height(x,z)
  if(y==null)return null
  const dx=(height(x+r,z)-height(x-r,z))/(2*r),dz=(height(x,z+r)-height(x,z-r))/(2*r)
  if(hypot(dx,dz)>.12)return null
  for(let i=0;i<24;i++){
    const u=r*cos(i*tau/12)*(i<12?1:.5),v=r*sin(i*tau/12)*(i<12?1:.5)
    if(abs(height(x+u,z+v)-y-dx*u-dz*v)>tolerance)return null
  }
  return new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(up,new V(-dx,1,-dz).normalize())).setPosition(x,y,z)
}
function pose(x,y,z,a=0,w=1,h=w,d=w,tilt=0){
  return new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,a,0,'YXZ')).scale(new V(w,h,d)).setPosition(x,y,z)
}
function batches(stage){
  const materials=finishes(stage),kits=new Map(),cells=new Map()
  function put(name,make,matrix,type='hard',dye=0xffffff){
    const p=matrix.elements
    // These sets of static props belong to three disjoint blocks, each
    // shorter than 55 m. Share a draw for each model within its block.
    const key=name+'/'+(p[12]<120?'Brosse':p[14]<-72?'Thiers':'Juillet')
    let group=cells.get(key)
    if(!group){
      if(!kits.has(name))kits.set(name,make())
      cells.set(key,group={name,geometry:kits.get(name),type,rows:[]})
    }
    group.rows.push([matrix,new T.Color(dye)])
  }
  function shadow(m,x,z,w,d){
    put('Contact',contact,m.clone().multiply(pose(x,.002,z,0,w,1,d)),'shade')
  }
  function install(enamel){
    const meshes=[]
    if(enamel){enamel.computeBoundingSphere();meshes.push(enamel)}
    for(const {name,geometry,type,rows} of cells.values()){
      const mesh=new T.InstancedMesh(geometry,materials[type],rows.length)
      mesh.name='Ville fleurie / '+name
      mesh.receiveShadow=type!=='shade'
      mesh.castShadow=mesh.receiveShadow&&!name.startsWith('Voirie')&&name!=='Paillis'&&name!=='Émail'
      mesh.matrixAutoUpdate=false
      for(let i=0;i<rows.length;i++){
        mesh.setMatrixAt(i,rows[i][0])
        if(type!=='shade')mesh.setColorAt(i,rows[i][1])
      }
      mesh.computeBoundingSphere()
      mesh.boundingSphere.radius+=.05
      stage.scene.add(mesh);meshes.push(mesh)
    }
    return {meshes,grates(rows){
      if(!kits.has('Voirie · Avaloir'))kits.set('Voirie · Avaloir',drain())
      const mesh=new T.InstancedMesh(kits.get('Voirie · Avaloir'),materials.hard,rows.length)
      mesh.name='Ville fleurie / Voirie · Avaloir'
      rows.forEach(({pose},i)=>mesh.setMatrixAt(i,pose))
      mesh.receiveShadow=true
      mesh.computeBoundingSphere()
      return mesh
    },update(eye){
      for(let i=0;i<meshes.length;i++){
        const m=meshes[i],b=m.boundingSphere
        m.visible=b.center.distanceToSquared(eye)<(b.radius+53)**2
      }
    }}
  }
  return {put,shadow,install}
}

// Creased blades share a raised midrib. Vary reach, tip drop and the light
// envelope independently, with darker throats inside the leaf canopy.
function blade(k,p,a,rise,reach,w,c,tip,fold=.36){
  const u=new V(cos(a),0,sin(a)),side=new V(-u.z,0,u.x)
  const n=u.clone().multiplyScalar(.53).addScaledVector(up,.84)
  const tipPoint=p.clone().addScaledVector(u,reach).addScaledVector(up,rise)
  const mid=p.clone().lerp(tipPoint,.56).addScaledVector(up,w*fold)
  const i=k.vertex(p,n,c,.58,tip*.85)
  k.vertex(mid.clone().addScaledVector(side,-w),n.clone().addScaledVector(side,-.35),c,.87,tip)
  k.vertex(mid.clone().addScaledVector(up,w*.28),n,c,1.12,tip)
  k.vertex(mid.addScaledVector(side,w),n.clone().addScaledVector(side,.35),c,.92,tip)
  k.vertex(tipPoint,n,c,1.04,tip)
  k.idx.push(i,i+2,i+1,i+1,i+2,i+4,i,i+3,i+2,i+2,i+3,i+4)
}
// Stitch small rosettes into the existing double-sided detail stream.
// The back of the real granite bed sits 154 mm inside the sidewalk.
// Probe both sides to reject internal cuts and the neighbouring garden.
export function splitterGrowth(stage,net){
  const rng=random(371809),kits=new Map()
  for(const part of net.contact.tiles){
    if(part.g.m!=='sidewalk'||part.g.finish)continue
    const p=part.pos
    boundaryEdges(part,(a,b)=>{
      const x=p[a*3],z=p[a*3+2],frame=splitterAt(x,z)
      if(!frame||frame!==splitterAt(p[b*3],p[b*3+2]))return
      const dx=p[b*3]-x,dz=p[b*3+2]-z,len=hypot(dx,dz)
      if(len<.04||rng()>min(.84,.19+len*.49))return
      const t=.1+.8*rng(),u=x+dx*t,v=z+dz*t
      for(const sign of [-1,1]){
        const nx=-dz*sign/len,nz=dx*sign/len
        if(net.contact.lookup(u-nx*.09,v-nz*.09)?.code!==2)continue
        const x=u+nx*.167,z=v+nz*.167,h=net.contact.lookup(x,z)
        if(h?.code!==4)continue
        if(!kits.has(frame))kits.set(frame,new Kit())
        const k=kits.get(frame),size=.54+rng()*.66
        const root=new V(x,h.y-.006,z)
        for(let j=0;j<9;j++){
          const c=new T.Color(rng()<.24?0x968044:0x687433)
          blade(k,root,j*2.4+rng(),size*(.026+.074*rng()),size*(.02+.063*rng()),
            .004+.008*rng(),c,0)
        }
        break
      }
    })
  }
  for(const k of kits.values()){
    const pos=new Float32Array(k.p),v=pos.length/3,normal=new Int8Array(v*4),color=new Uint8Array(v*4)
    for(let i=0;i<v;i++){
      for(let j=0;j<3;j++){
        normal[4*i+j]=Math.round(127*k.n[3*i+j])
        color[4*i+j]=Math.round(255*k.colors[3*i+j])
      }
      color[4*i+3]=255
    }
    const box=new T.Box3().setFromArray(pos),{center:c,radius:r}=box.getBoundingSphere(new T.Sphere())
    const index=new Uint16Array(k.idx),g={m:'detail',l:'edge',v,i:index.length,d:34,c:c.toArray(),r}
    const obj={name:'land / detail',material:stage.mats.detail,visible:true,castShadow:false}
    stage.batches.push({obj,box,c,r,d:g.d,layer:g.l,part:{g,pos,index,normal,color,uv:new Float32Array(v*2)}})
  }
}

function stem(k,p,q,w,c,tip){
  const i=k.p.length/3
  for(let j=0;j<3;j++){
    const a=tau*j/3,n=new V(cos(a),.34,sin(a))
    k.vertex(p.clone().addScaledVector(n,w),n,c,.75,tip)
    k.vertex(q.clone().addScaledVector(n,w*.66),n,c,1,1)
  }
  k.idx.push(i,i+1,i+2,i+2,i+1,i+3,i+2,i+3,i+4,i+4,i+3,i+5,i+4,i+5,i,i,i+5,i+1)
}
const petals=[0xd4263a,0xec6a57,0xf2ecdf,0x7d64ac]
// Shoots shade each other towards the root and the axis of the clump. Bake
// that into the pigment, where the open tips keep their full colour.
function rooted(k){
  const {p,colors}=k
  for(let i=0;i<p.length;i+=3){
    const light=.27+.73*smooth(.005,.19,p[i+1]+.42*hypot(p[i],p[i+2]))
    colors[i]*=light;colors[i+1]*=light;colors[i+2]*=light*(.93+.07*light)
  }
  return k.geometry()
}
function tuft(species){
  const k=new Kit(),rng=random(19317+species*2332)
  const lavender=species===3,bush=species===4,white=species===2
  const leaf=new T.Color(lavender?0x84965e:bush?0x50732a:0x507622),flower=new T.Color(petals[species]??0x6a892f)
  for(let i=0;i<(bush?92:58);i++){
    const a=i*2.399+rng()*.52,t=rng(),h=(bush ? .24:lavender ? .19:.14)*(1-t*.58)
    const p=new V(.057*t*cos(a),.006,.057*t*sin(a))
    const col=leaf.clone().multiplyScalar(.47+rng()*.82)
    blade(k,p,a,h*(.7+rng()*.52),.04+t*.104,lavender ? .009:.021+rng()*.029,col,.46+rng()*.47)
  }
  if(bush)return rooted(k)
  const count=lavender?16:white?13:8
  for(let i=0;i<count;i++){
    const a=i*2.399+rng()*.67,r=.126*Math.sqrt(i/count)
    const h=(lavender ? .354:white ? .187:.221)-r*.52+rng()*.102
    const p=new V(r*cos(a),h,r*sin(a))
    stem(k,new V(p.x*.25,.022,p.z*.25),p,.0034,leaf,.1)
    if(lavender){
      for(let j=0;j<9;j++){
        const q=p.clone().addScaledVector(up,-j*.011)
        const col=flower.clone().multiplyScalar(1.47-.084*j)
        for(let l=0;l<3;l++)blade(k,q,j*1.83+l*tau/3,.022,.009+j*.0008,.009,col,1)
      }
    }else{
      // Domed umbels, individual cupped five-petal flowers and pollen eyes.
      const heads=white?5:9
      for(let j=0;j<heads;j++){
        const b=a+j*2.4,t=Math.sqrt(j/heads),s=white ? .027:.043
        const q=p.clone().add(new V(cos(b)*s*t,s*(.6-t*t),sin(b)*s*t))
        stem(k,p,q,.0019,leaf,1)
        const col=flower.clone().multiplyScalar(.72+rng()*.5)
        const length=white ? .019:.027
        const n=new V(cos(b)*t,1.1-t*.77,sin(b)*t).normalize()
        const tangent=new V(-sin(b),0,cos(b)),bitangent=new V().crossVectors(n,tangent)
        const at=(angle,r)=>q.clone().addScaledVector(tangent,cos(angle)*r).addScaledVector(bitangent,sin(angle)*r)
        // Inner florets sit in the throat of the umbel.
        const throat=.74+.26*t
        const center=k.vertex(q,n,new T.Color(white?0xe7b947:0x880e23),throat,1)
        for(let l=0;l<5;l++){
          const a=b+l*tau/5
          const v=k.vertex(at(a-.65,length*.59),n,col,.66*throat,1)
          k.vertex(at(a-.29,length).addScaledVector(n,.007),n,col,1.12*throat,1)
          k.vertex(at(a+.29,length).addScaledVector(n,.006),n,col,1.04*throat,1)
          k.vertex(at(a+.65,length*.59),n,col,.72*throat,1)
          k.idx.push(center,v,v+1,center,v+1,v+2,center,v+2,v+3)
        }
      }
    }
  }
  return rooted(k)
}
function ivy(){
  const k=new Kit(),rng=random(283),c=new T.Color(0x688d36)
  for(let i=0;i<3;i++){
    // Root in the compost, arch over the lip, then let the shoots
    // separate. Keep the first lobes outside the vessel at full wind.
    let p=new V()
    const n=7+i*2,spread=(i-1)*.118
    for(const q of [new V(0,.044,.052),new V(spread*.23,.053,.138)]){
      stem(k,p,q,.003,c,.16)
      p=q
    }
    for(let j=1;j<=n;j++){
      const t=j/n
      const q=new V(.022*sin(j*.81+i)+t*spread,.067+.017*sin(j*.62)-.034*j,.181+.012*sin(t*5))
      stem(k,p,q,.003,c,t)
      const length=.069-t*.025,a=(j%2?0:Math.PI)+(rng()-.5)*1.83
      const col=c.clone().multiplyScalar(.54+rng()*.72)
      for(let s=-1;s<=1;s++)
        blade(k,q,a+s*.66,-.034-rng()*.028,length*(s ? .7:1.15),length*.41,col,.66+rng()*.28)
      p=q
    }
  }
  return k.geometry()
}
function nursery(batch,rng){
  function plant(m,species,scale){
    const size=scale*(.89+rng()*.17),yaw=rng()*tau,tilt=(rng()-.5)*.24
    const tint=new T.Color().setRGB(.86+rng()*.34,.83+rng()*.31,.81+rng()*.38)
    const local=pose(0,0,0,yaw,size,size*(.87+rng()*.28),size,tilt)
    batch.put(['Carmin','Corail','Alysse','Lavande','Buis'][species],()=>tuft(species),m.clone().multiply(local),'leaves',tint)
  }
  function spill(m,x,z,a,pot){
    const local=pose(x,0,z,a+(rng()-.5)*.32,pot ? .56:.66+rng()*.35,.54+rng()*(pot ? .34:.61),pot ? .814:.93+rng()*.17,(rng()-.5)*.088)
    batch.put('Lierre',ivy,m.clone().multiply(local),'leaves',new T.Color().setRGB(.75+rng()*.47,.74+rng()*.48,.86+rng()*.32))
  }
  function bouquet(m,kind){
    const red=rng()<.54?0:1,accent=rng()<.66?2:3
    const box=kind==='box',pot=kind==='pot',count=box?6:pot?5:9
    const angle=rng()*tau,leading=rng()<.24?accent:red
    const radius=pot ? .146:.192
    for(let i=0;i<count;i++){
      const a=i*tau/(count-1)+angle+.11*sin(angle+i*1.41)
      const x=box?(i-2.5)*.149:!i?0:cos(a)*radius
      const z=box ? .005+rng()*.075:!i?0:sin(a)*radius
      const spread=pot ? .77:1
      const p=m.clone().multiply(pose((x+rng()*.052-.026)*spread,0,z*spread))
      const species=!i&&!box&&rng()<.61?3:rng()<.48?leading:rng()<.68?accent:1-red
      plant(p,species,box ? .77+rng()*.176:pot ? .9:1.026)
      if(!box&&i>0&&i%2===1)spill(m,x,z,Math.PI*.5-a,pot)
    }
    if(box){
      const start=rng()*.102-.42
      for(let x=start;x<.46;x+=.208+rng()*.245)spill(m,x,.063,0,false)
    }
  }
  return {plant,bouquet}
}

function bench(){
  const k=new Kit(),boards=[0x9c5e33,0xb37844,0x985e37,0xaa693a]
  for(let i=0;i<4;i++){
    const z=.209-i*.126
    k.box(0,.448,z,1.81,.045,.112,boards[i],[...oak,i+1],.009)
    if(i<3)k.box(0,.575+i*.131,-.236-i*.029,1.81,.117,.042,boards[3-i],[...oak,i+5],.008,-.218)
    for(const x of [-.694,.694]){
      k.turn([[.47,.007],[.474,.008],[.476,0]],edge,metal,8,x,z)
      if(i<3)k.rod([x,.575+i*.131,-.22-i*.029],[x,.575+i*.131,-.21-i*.029],.009,edge)
    }
  }
  for(const x of [-.694,.694]){
    for(const s of [-1,1]){
      const z=s*.215
      k.turn([[-.011,.054],[.023,.053],[.035,.037],[.035,0]],iron,metal,10,x,z)
      k.bend([[x,.022,z],[x,.092,z*.86],[x,.326,z*.52],[x,.411,z*.84]],.032)
      k.bend([[x,.159,z*.78],[x,.292,z*.94],[x,.385,z],[x,.405,z*1.14]],.014)
    }
    k.rod([x,.242,-.137],[x,.242,.137],.024)
    k.box(x,.404,.01,.067,.057,.534,iron,metal,.014)
    k.bend([[x,.397,-.174],[x,.48,-.226],[x,.62,-.272],[x,.89,-.332]],.029)
    k.bend([[x,.423,.157],[x,.603,.175],[x,.665,.103],[x,.662,-.111],[x,.617,-.264]],.022)
    k.bend([[x,.422,-.114],[x,.517,.002],[x,.562,-.064],[x,.519,-.109],[x,.495,-.068]],.013)
    k.box(x,.679,.004,.067,.031,.257,boards[0],[...oak,x<0?8:9],.014)
  }
  k.rod([-.694,.242,0],[.694,.242,0],.021)
  return k.geometry()
}
function bin(){
  const k=new Kit()
  k.turn([[-.006,.176],[.033,.18],[.056,.139],[.111,.132],[.138,.19],[.16,.19],[.18,.16],
    [.704,.186],[.72,.21],[.752,.21],[.763,.184],[.761,.161],[.62,.152]],iron)
  k.turn([[.612,.154],[.613,0]],0x161b1b,earth)
  for(let i=0;i<20;i++){
    const a=tau*i/20
    k.rod([.167*cos(a),.154,.167*sin(a)],[.197*cos(a),.725,.197*sin(a)],.014,edge)
  }
  for(const x of [-.181,.181])k.rod([x,.74,0],[x,.922,0],.016)
  k.turn([[.909,0],[.91,.222],[.935,.226],[.968,.153],[.984,0]])
  k.turn([[.673,.196],[.686,.202],[.694,.195]],0x9c8558)
  return k.geometry()
}
function pot(){
  const k=new Kit()
  k.turn([[-.004,.151],[.014,.159],[.043,.161],[.052,.152],[.094,.157],[.365,.218],[.391,.225],
    [.4,.242],[.453,.243],[.462,.229],[.46,.209],[.398,.202]],0xe3c1a6,[...ceramic,.452],26)
  k.turn([[.302,.204],[.31,.217],[.323,.216],[.333,.21]],0xcca181,[...ceramic,.452],26)
  k.turn([[.446,.209],[.452,0]],soil,compost)
  return k.geometry()
}
// Use the very same fork endpoints as the sockets for the leaf sprays.
const crown=Array.from({length:14},(_,j)=>{
  const a=j*2.4,r=j ? .131+.024*cos(3*a):0
  return [r*cos(a),j ? .532+.109*sin(2.95*a):.701,r*sin(a)]
})
function bay(){
  const k=new Kit(),rng=random(418)
  k.rod([0,0,0],[.027,.61,.009],.022,0x705038,oak)
  for(const end of crown)k.rod([.016,.303+rng()*.104,.005],end,.007,0x826348,oak,5)
  return k.geometry()
}
function furniture(batch,garden,net,clear,rng){
  const occupied=[]
  function place(point,r,a,name,make,dye,benchSeat=false,scale=1){
    const [x,z]=point
    if(!clear(x,z,r)||net.contact.lookup(x,z)?.code!==4||
      occupied.some(p=>hypot(x-p.x,z-p.z)<p.r+r+.4))return
    const m=seat((u,v)=>net.height(u,v),x,z,benchSeat?1:.245,benchSeat ? .009:.004)
    if(!m)return
    occupied.push({x,z,r})
    m.multiply(pose(0,0,0,a,scale))
    batch.put(name,make,m,'hard',dye)
    if(benchSeat){
      batch.shadow(m,0,0,1.052,.48)
      for(const u of [-.694,.694])for(const v of [-.215,.215])batch.shadow(m,u,v,.138,.136)
    }else batch.shadow(m,0,0,.365,.365)
    return m
  }
  for(const [p,a,color] of benches)place(p,1.02,a,'Banc',bench,color,true)
  for(const p of bins)place(p,.24,rng()*tau,'Corbeille',bin)
  for(const [point,color,tree] of pots){
    const m=place(point,.395,rng()*tau,'Poterie',pot,color,false,.89+rng()*.106)
    if(!m)continue
    const root=m.clone().multiply(pose(0,.447,0))
    if(tree){
      batch.put('Laurier',bay,root)
      for(const tip of crown)garden.plant(root.clone().multiply(pose(...tip)),4,.79+rng()*.143)
    }
    garden.bouquet(root,'pot')
  }
}

// Smooth the union of the accepted footprints into a continuous cut bed.
// The raised shoulder, dark soil at the edge and bark chips follow the
// actual lawn triangles rather than a plane through the kerb corners.
function mulch(points,grass){
  const k=new Kit(),rng=random(2418),step=.052
  const x0=min(...points.map(p=>p.x))-.35,z0=min(...points.map(p=>p.z))-.35
  const cols=Math.ceil((max(...points.map(p=>p.x))+.35-x0)/step)
  const rows=Math.ceil((max(...points.map(p=>p.z))+.35-z0)/step)
  const dye=new T.Color(0x604733)
  const depths=new Float32Array(cols*rows)
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const x=x0+j*step,z=z0+i*step
    // The blend is bounded by the cleared discs, even in narrow gaps.
    let nearest=1,next=1
    for(const p of points){
      const d=(p.x-x)**2+(p.z-z)**2
      if(d<nearest){next=nearest;nearest=d}
      else next=min(next,d)
    }
    const distance=Math.sqrt(nearest)
    const blend=max(0,1-(Math.sqrt(next)-distance)*3)
    const depth=.205+.046*blend*blend-distance
    depths[j+i*cols]=depth
    const rise=min(.034,depth*.53)+.008*rng()
    const y=depth>-.08?grass(x,z):points[0].base.elements[13]
    // The crown of a plant hides most of the sky from the soil at its foot.
    const crown=.46+.54*smooth(.05,.225,distance)
    k.vertex(new V(x,y+max(-.016,rise),z),up,dye,(.68+.54*rng())*(depth<.034 ? .73:1)*crown)
    k.finish.push(...compost,0,0)
    if(i&&j){
      const a=i*cols+j,b=a-cols
      if(max(depths[a],depths[b],depths[a-1],depths[b-1])>0)
        k.idx.push(b-1,a-1,a,b-1,a,b)
    }
  }
  for(const p of points)for(let i=0;i<14;i++){
    const a=rng()*tau,r=.075+rng()*.065,x=p.x+r*cos(a),z=p.z+r*sin(a)
    k.part(new T.IcosahedronGeometry(.009+rng()*.016).scale(1,.41,.56).rotateY(a)
      .translate(x,grass(x,z)+.034,z),i%3?0x493423:0x735539,compost)
  }
  const geo=k.geometry()
  geo.computeVertexNormals()
  return geo
}
function parterres(batch,garden,clear,index,rng){
  const clusters=[]
  for(const ring of lawns){
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
    // Stagger the rows and group colours in drifts, with taller spikes
    // towards the back and scallops of alyssum at the cut edge.
    let j=0
    for(let z=min(...zs);z<max(...zs);z+=.264,j++){
      for(let x=min(...xs)+(j%2)*.154;x<max(...xs);x+=.308){
        const u=x+rng()*.067,v=z+rng()*.065
        if(!inside(u,v,ring)||nearEdge(u,v,ring,.388)||!clear(u,v,.262,true))continue
        const base=seat(index.grass,u,v,.24,.012)
        if(base)clusters.push({x:u,z:v,base,front:nearEdge(u,v,ring,.56)})
      }
    }
  }
  const beds=clusters.filter(p=>clusters.some(q=>p!==q&&hypot(p.x-q.x,p.z-q.z)<.407))
  if(!beds.length)return
  const {x,z}=beds[0]
  batch.put('Paillis',()=>mulch(beds,index.grass).translate(-x,0,-z),pose(x,0,z))
  for(const {x,z,base,front} of beds){
    batch.shadow(base,0,0,.316,.316)
    const drift=sin(4.17*x+z*1.8)+cos(3.2*z-x)
    const species=rng()<.13?4:front&&drift<-.18?2:!front&&drift<-.12?3:drift>.96?1:0
    garden.plant(base.clone().multiply(pose(0,.026,0)),species,front ? .97:1.04)
  }
}

function consoleArm(pole){
  const k=new Kit()
  if(pole){
    for(const y of [-.365,-.035])k.turn([[y-.043,.049],[y-.034,.075],[y+.033,.075],[y+.04,.049]])
  }else{
    k.box(0,-.183,.024,.115,.556,.048,iron,metal,.015)
    for(const y of [-.394,.041])k.rod([0,y,.048],[0,y,.063],.019,edge)
  }
  k.bend([[0,-.036,.039],[0,.004,.339],[0,.01,.638],[0,-.004,.814],[0,-.066,.849],[0,-.092,.806]],.019)
  k.bend([[0,-.37,.04],[0,-.331,.231],[0,-.184,.412],[0,-.079,.569],[0,.003,.701]],.016)
  k.bend([[0,-.04,.062],[0,-.065,.205],[0,-.148,.29],[0,-.247,.24],[0,-.225,.157],[0,-.166,.177]],.012)
  return k.geometry()
}
function basket(){
  const k=new Kit()
  k.turn([[-.209,.033],[-.182,.119],[-.128,.207],[-.048,.273],[0,.283]],0x886141,earth)
  k.turn([[-.037,.277],[-.03,.297],[.006,.301],[.014,.272]])
  k.turn([[-.003,.279],[0,0]],soil,compost)
  for(let i=0;i<12;i++){
    const a=tau*i/12
    const point=(r,y)=>[cos(a)*r,y,sin(a)*r]
    k.bend([point(0,-.215),point(.132,-.185),point(.211,-.13),point(.268,-.074),point(.291,-.014)],.008)
    if(i%4===0){
      k.rod(point(.293,-.016),[0,.62,0],.0065,edge)
      for(let j=1;j<=6;j++){
        const [x,y,z]=point(.293*(1-j/7),-.016+.636*j/7)
        k.turn([[y-.012,.009],[y,.012],[y+.012,.009]],iron,metal,6,x,z)
      }
    }
  }
  k.rod([0,.614,0],[0,.682,0],.011)
  k.bend([[0,.616,0],[0,.655,.013],[0,.689,0],[0,.675,-.032],[0,.645,-.009]],.011)
  return k.geometry()
}
function suspensions(batch,garden,stage,rng,wall){
  function hang(x,y,z,a,pole=false){
    const mount=pose(x,y,z,a)
    batch.put(pole?'Collier':'Console',()=>consoleArm(pole),mount)
    const [u,v]=offset(x,z,a,0,.81)
    const m=pose(u,y-.757,v,rng()*tau,.92+rng()*.16,1,.97+rng()*.09)
    batch.put('Suspension',basket,m)
    garden.bouquet(m,'basket')
  }
  // Match actual lamp centres, not the bounding boxes of their parapets.
  for(const [x,z,a] of [[196.833,-16.448,2.84],[230.487,-3.6,.32],[215.732,12.41,-1.91]]){
    const light=stage.practicals.lamps.find(({p})=>hypot(p.x-x,p.z-z)<.03)
    if(light)hang(light.p.x,light.p.y-.697,light.p.z,a,true)
  }
  // Existing Rue Thiers applique, hanging directly from its arm, clear
  // of the diagonal stay. The hook seats over the 45 mm horizontal rod.
  const lamp=stage.practicals.lamps.find(({p})=>hypot(p.x-195.56,p.z+106.12)<.04)
  if(lamp){
    const [x,z]=thiers[2].point(8.391,.956)
    const m=pose(x,lamp.p.y-.313-.694,z,rng()*tau,.98,1,.98)
    batch.put('Suspension',basket,m)
    garden.bouquet(m,'basket')
  }
  // The side wall of the pâtisserie returns towards the château. Keep
  // the corbeille above the parasols, on the town side of the square.
  const a=-Math.atan2(.9,2.8)
  const [x,z]=offset(43.9,-49.205,a,1.98,0)
  hang(x,47.41,z,a)
}

function trough(rail){
  const k=new Kit()
  k.box(0,.092,0,.916,.176,.198,0xbe7049,[...ceramic,.198],.024)
  k.box(0,.175,0,.965,.043,.232,0xd18a60,[...ceramic,.198],.012)
  k.box(0,.198,0,.921,.012,.193,soil,compost,.006)
  for(const x of [-.319,.319]){
    k.box(x,.01,0,.036,.022,.251)
    k.box(x,.104,.115,.035,.194,.016)
    k.box(x,.056,rail?-.145:-.113,.036,.113,.021)
    if(rail){
      k.box(x,.011,-.172,.036,.022,.103)
      k.box(x,-.036,-.218,.036,.094,.017)
    }
  }
  k.box(0,.123,.123,.746,.019,.016)
  return k.geometry()
}
// The survey casts short probes into the same few static terraces hundreds
// of times. Coarsely reject runs in local space, then leave all side,
// normalisation and distance tests to Mesh.raycast in original index order.
function probes(){
  const tables=new WeakMap(),a=new T.Vector3(),b=new T.Vector3(),bounds=new T.Box3()
  return (o,ray,hits)=>{
    if(!ray.ray.intersectsBox(o.worldBox))return
    const g=o.geometry,{index,attributes:{position},drawRange}=g
    if(!index||drawRange.start||drawRange.count!==Infinity||o.isSkinnedMesh||o.morphTargetInfluences)
      return o.raycast(ray,hits)
    let table=tables.get(o)
    if(!table){
      const runs=[]
      for(let j=0;j<index.count;j+=192){
        const box=new T.Box3(),end=min(j+192,index.count)
        for(let i=j;i<end;i++)box.expandByPoint(a.fromBufferAttribute(position,index.getX(i)))
        runs.push({box,start:j,count:end-j})
      }
      table={runs,inverse:o.matrixWorld.clone().invert()}
      tables.set(o,table)
    }
    a.copy(ray.ray.origin).applyMatrix4(table.inverse)
    ray.ray.at(ray.far,b).applyMatrix4(table.inverse)
    bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(1e-6)
    try{
      for(const run of table.runs)if(bounds.intersectsBox(run.box)){
        g.setDrawRange(run.start,run.count)
        o.raycast(ray,hits)
      }
    }finally{g.setDrawRange(0,Infinity)}
  }
}
function windows(batch,garden,rng,stage,probe){
  // Verify both hooks on the installed GLB, including its quantisation
  // and site transform. A missing guard or a remodelled sill gets no box.
  const ledges=[]
  for(const site of stage.landmarks)if(site.name==='thiers'||site.name==='gambetta'){
    site.high.traverse(o=>{
      if(o.isMesh&&/ \| (Iron|Mineral|Taille)$/.test(o.material.name))ledges.push(o)
    })
  }
  const ray=new T.Raycaster(),hits=[]
  ray.far=.06;ray.ray.direction.set(0,-1,0)
  function support(x,y,z){
    ray.ray.origin.set(x,y+.03,z)
    hits.length=0
    for(const o of ledges)probe(o,ray,hits)
    let top=-Infinity
    for(const h of hits)top=max(top,h.point.y)
    return abs(top-y)<.004?top:null
  }
  function fit(x,y,z,a,rail,w=1,landmark=true){
    if(landmark){
      let top=0
      for(const sign of [-1,1]){
        const [u,v]=offset(x,z,a,.319*w*sign,rail?-.182:-.121)
        const height=support(u,y,v)
        if(height==null)return
        top+=height*.5
      }
      y=top+(rail?0:.001)
    }
    const m=pose(x,y,z,a,w,.93+rng()*.12,1)
    batch.put(rail?'Garde-corps':'Appui',()=>trough(rail),m,'hard',
      [0xf8ece0,0xffcf9e,0x927969,0xb5b8b2][floor(rng()*4)])
    garden.bouquet(m.clone().multiply(pose(0,.199,0)),'box')
  }
  for(const f of thiers)if(f.bays)for(const u of f.bays){
    const [x,z]=f.point(u,.184+.182)
    const narrow=f===thiers[6]&&u>4 // clearance to the optician’s projecting spectacles
    fit(x,41.45+f.rail+.0215,z,f.a,true,narrow ? .84:.88+rng()*.174)
  }
  const shop=-1.243396115
  const [x,z]=offset(46.7,-48.305,shop,3.27866,.197+.182)
  fit(x,42.862+3.872+.023+.69+.0215,z,shop,true,1.08)
  // Stone appuis, including the returns and the row beyond the bend.
  // Endpoints are the two front arrises of the actual upward faces.
  for(const [x,z,u,v,y] of [
    [26.903,-62.76,28.015,-61.868,43.504],[28.928,-61.135,30.04,-60.243,43.504],
    [22.853,-66.01,23.965,-65.118,43.504],[41.414,-66.473,41.558,-65.054,45.307]
  ]){
    const a=Math.atan2(z-v,u-x)
    const [px,pz]=offset((x+u)/2,(z+v)/2,a,0,.006)
    fit(px,y,pz,a,false,.92+rng()*.134,false)
  }
  for(const [x,z,a,u,y] of [[48.5,-43.005,-1.205049,2.376,46.995],[50.3,-38.305,.176709,1.437,46.898],
    [50.3,-38.305,.176709,3.979,46.898]]){
    const [px,pz]=offset(x,z,a,u,.168)
    fit(px,y+.008,pz,a,false,.89+rng()*.092)
  }
}

const black=0x1e2221,grit=0x635b50
function drain(){
  const k=new Kit()
  k.box(0,.001,0,.423,.002,.679,grit,earth)
  k.box(0,.002,0,.391,.002,.642,black,ceramic)
  for(const s of [-1,1]){
    k.box(s*.18,.004,0,.032,.006,.656,edge,metal,.002)
    k.box(0,.004,s*.311,.331,.006,.033,edge,metal,.002)
    for(const z of [-.282,.282])k.turn([[.007,.009],[.008,0]],black,metal,8,s*.18,z)
  }
  for(let i=-6;i<=6;i++)k.box(0,.0046,i*.046,.331,.005,.021,0x444943,metal,.002)
  k.box(0,.004,0,.027,.005,.594,iron)
  return k.geometry()
}
function regard(){
  const k=new Kit()
  k.turn([[.0004,.365],[.0017,.355],[.0018,0]],grit,earth,40)
  k.turn([[.001,.344],[.006,.341],[.007,.324],[.004,.32],[.004,.308],[.007,.305],[.007,.292],
    [.005,.288],[.005,0]],0x4d5049,metal,40)
  k.turn([[.004,.319],[.0043,.309]],black,metal,40)
  k.turn([[.005,.117],[.007,.115],[.007,.106],[.005,.104]],edge,metal,28)
  for(let j=0;j<3;j++){
    const n=14+6*j,r=.14+j*.057
    for(let i=0;i<n;i++){
      const a=i*tau/n
      k.part(new T.BoxGeometry(.044,.002,.014).rotateY(a+(j%2?-.67:.67)).translate(r*sin(a),.006,r*cos(a)),edge)
    }
  }
  // Cast L and two lifting recesses.
  k.box(-.021,.0064,0,.019,.0027,.128,edge)
  k.box(.017,.0064,.054,.056,.0027,.02,edge)
  for(const x of [-.217,.217])k.box(x,.0071,0,.047,.001,.024,black)
  return k.geometry()
}
function drainSites(net){
  const sites=[]
  // Survey marks along the three actual ways. Resolve the last few cm
  // against the walking surface, never the interpolated centreline level.
  for(const [x,z,side,track=-.77] of [
    [196,-21,-1],[198,-20,1],[212,-12,-1],[197,-21,0,.73],[208,-15,0],
    [205,-114,1],[203,-113,-1],[199,-105,1],[194,-96,-1],[205,-115,0],[198,-102,0],
    [43,-37,1],[42,-39,-1],[39,-46,1],[44,-36,0,.98],[41,-41,0]
  ]){
    const road=net.nearest(x,z)
    if(!road)continue
    const a=road.yaw
    const d=side?side*(road.way.width*.5-.332):track
    const [u,v]=offset(road.x,road.z,a,d,0)
    sites.push({u,v,a,side})
  }
  return sites
}
function drainage(batch,net,index,sites){
  const height=(x,z)=>net.height(x,z)
  for(const {u,v,a,side} of sites){
    if(index.blocked(u,v,.41))continue
    const m=seat(height,u,v,side ? .26:.367,.0017)
    if(!m)continue
    m.multiply(pose(0,0,0,a))
    let safe=true
    for(const i of [-1,0,1])for(const j of [-1,0,1]){
      const p=new V(i*(side ? .213:.256),0,j*(side ? .34:.256)).applyMatrix4(m)
      const hit=net.contact.lookup(p.x,p.z)
      if(!hit||![2,5].includes(hit.code)||abs(p.y-hit.y)>.0017)safe=false
    }
    if(safe)batch.put(side?'Voirie · Avaloir':'Voirie · Regard',side?drain:regard,m)
  }
}

function facadeSurvey(stage,probe){
  const site=stage.landmarks.find(l=>l.name==='thiers')
  if(!site)return ()=>null
  const walls=[]
  site.high.traverse(o=>{if(o.isMesh&&o.layers.mask!==(1<<SUN_LAYER))walls.push(o)})
  const ray=new T.Raycaster(),hits=[]
  return function wall(f,u,y,width=.344,height=.165){
    let front=null
    ray.far=1.36
    ray.ray.direction.set(-sin(f.a),0,-cos(f.a))
    const cols=width>.12?[0,-width,-width*.5,width*.5,width]:[0,-width,width]
    for(const du of cols)for(const dy of [0,-height,height]){
      const [x,z]=f.point(u+du,1.3)
      ray.ray.origin.set(x,y+dy,z)
      hits.length=0
      for(const o of walls)if(ray.layers.test(o.layers))probe(o,ray,hits)
      hits.sort((a,b)=>a.distance-b.distance)
      const h=hits[0]
      if(!h||!/Stone|Crepi|Mineral|Tuffeau|Enduit/i.test(h.object.material.name))return
      if(front==null)front=1.3-h.distance
      if(abs(1.3-h.distance-front)>.002)return
    }
    const [x,z]=f.point(u,front)
    return pose(x,y,z,f.a)
  }
}
// Distances in the enamel face plane. Keep the bleed tied to the four
// actual screw centres and out of the lettering on the original atlas.
const streetEnamel=wgslFn(`
fn streetEnamel(p: vec2f, px: f32, wet: f32) -> mat3x3f {
  let d = vec2f(.33,.165)-abs(p);
  let edge = min(d.x,d.y);
  let corner = 1.-smoothstep(.007,.061,length(d));
  let grit = propNoise(p*322.);
  let scar = propNoise(p*74.)+.27*grit;
  let chip = smoothstep(.71,.95,scar+.19*corner)
    * (1.-smoothstep(.0007,.0038+.006*corner+px*.26,edge));
  let screw = vec2f(abs(p.x)-.293,p.y-.128*sign(p.y));
  let run = -screw.y;
  let streak = abs(screw.x+.002*(grit-.5)+.028*run);
  let trail = smoothstep(.002,.009,run)*(1.-smoothstep(.009,.058,run))
    * (1.-smoothstep(.0006,.005,streak));
  let rust = (.37+.6*grit)*max(.78*trail,1.-smoothstep(.005,.011,length(screw)));
  let curve = dot(p*vec2f(2.6,4.7),p*vec2f(2.6,4.7));
  let tint = vec3f(1.-chip)*(1.-.72*rust);
  let iron = vec3f(.021,.023,.025)*chip+vec3f(.164,.052,.016)*rust;
  return mat3x3f(tint,iron,vec3f(.421+.107*curve+.21*rust+.041*grit-.092*wet,
    .115+.62*chip,-2.36*curve-.37*chip-.065*grit));
}`,[propNoise])

function plaques(wall,batch,stage){
  const anchors=[]
  for(const [i,u,h] of [[3,3.55,2.52],[7,4.244,2.47],[4,.67,2.45],[2,5.51,2.13]]){
    const m=wall(thiers[i],u,h+41.45)
    if(m)anchors.push(m)
    if(anchors.length===2)break
  }
  if(!anchors.length)return
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#153979';ctx.fillRect(0,0,512,256)
  ctx.strokeStyle=ctx.fillStyle='#fff9e2';ctx.lineWidth=7
  ctx.beginPath();ctx.roundRect(15,15,482,226,20);ctx.stroke()
  ctx.textAlign='center';ctx.font='bold 54px Arial';ctx.fillText('RUE',256,86)
  ctx.font='bold 96px Arial';ctx.fillText('THIERS',256,195)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const mat=new T.MeshStandardNodeMaterial({name:'Émail · Rue Thiers'})
  propFinish(mat,streetEnamel(positionGeometry.xy,fwidth(positionGeometry).length(),stage.optics.wetness),texture(map,uv()).rgb)
  mat.setupLightingModel=()=>new Finish()
  const face=new T.PlaneGeometry(.66,.33).translate(0,0,.017)
  const mesh=new T.InstancedMesh(face,mat,anchors.length)
  mesh.name='Ville fleurie / Rue Thiers';mesh.receiveShadow=true;mesh.castShadow=false
  function frame(){
    const k=new Kit()
    k.box(0,0,.008,.681,.348,.016,0x1c2a43,metal,.008)
    for(const x of [-.293,.293])for(const y of [-.128,.128])k.rod([x,y,.015],[x,y,.021],.006,edge)
    return k.geometry()
  }
  anchors.forEach((m,i)=>{
    mesh.setMatrixAt(i,m)
    batch.put('Émail',frame,m)
  })
  stage.scene.add(mesh)
  return mesh
}

export async function dressStreetscape(stage,net,yieldFrame){
  const probe=probes()
  const rng=random(37130),batch=batches(stage)
  const sites=drainSites(net),index=obstacleIndex(stage,net,sites),clear=clearance(net,index)
  await yieldFrame()
  const garden=nursery(batch,rng)
  parterres(batch,garden,clear,index,rng)
  furniture(batch,garden,net,clear,rng)
  await yieldFrame()
  const wall=facadeSurvey(stage,probe)
  suspensions(batch,garden,stage,rng,wall)
  await yieldFrame()
  windows(batch,garden,rng,stage,probe)
  await yieldFrame()
  drainage(batch,net,index,sites)
  splitterGrowth(stage,net)
  const enamel=plaques(wall,batch,stage)
  return batch.install(enamel)
}
