import {Grid} from './math.js'

// SurveyRoof.edge samples the neighbour at a seam's midpoint. At a T
// junction that plane may stop halfway along the edge. Extrapolating it
// all the way to the other eave can leave metres of open sky. Follow the
// *oppositely wound* slate edges instead. Use only a complete, unambiguous
// chain with exactly the same plan endpoints, never bridge a courtyard.
const key=(x,z)=>Math.round(x*1000)*10000000+Math.round(z*1000)

function boundary(parts){
  const graph=new Map()
  for(const {pos:p,index:f} of parts){
    for(let i=0;i<f.length;i+=3)for(let k=0;k<3;k++){
      const a=3*f[i+k],b=3*f[i+(k+1)%3]
      const id=key(p[a],p[a+2])
      let list=graph.get(id)
      if(!list)graph.set(id,list=[])
      list.push({x:p[b],z:p[b+2],lo:p[a+1],hi:p[b+1]})
    }
  }
  return graph
}

function profile(graph,p,j){
  const x=p[j],z=p[j+2],dx=p[j+3]-x,dz=p[j+5]-z
  const length=Math.hypot(dx,dz)
  if(length<.1)return
  const end=key(p[j+3],p[j+5])
  // MeshPack's gable follows the source polygon. Its roof triangles use
  // the opposite XZ winding, so the neighbour runs from a to b.
  const path=[]
  let at=key(x,z),t=0
  while(at!==end){
    let edge,u
    for(const e of graph.get(at)??[]){
      const a=e.x-x,b=e.z-z
      if(Math.abs(a*dz-b*dx)>.0006*length)continue
      const step=(a*dx+b*dz)/(length*length)
      if(step<=t+.00001||step>1.00001)continue
      if(edge)return
      edge=e;u=step
    }
    if(!edge)return
    path.push({...edge,t:u})
    at=key(edge.x,edge.z);t=u
  }
  if(path.length<2)return
  // Require the original, unsplit pitch on the other side. This also
  // rejects coincident party walls belonging to independent buildings.
  const match=(graph.get(end)??[]).some(e=>e.x===x&&e.z===z&&
    Math.abs(e.lo-p[j+4])<.002&&Math.abs(e.hi-p[j+1])<.002)
  if(!match)return
  const prior=t=>p[j+10]+t*(p[j+7]-p[j+10])
  if(path.every((e,k)=>Math.abs(e.lo-prior(k?path[k-1].t:0))<.003&&Math.abs(e.hi-prior(e.t))<.003))return
  return path
}

function split(p,j,path){
  const x=p[j],z=p[j+2],dx=p[j+3]-x,dz=p[j+5]-z
  const length=Math.hypot(dx,dz)
  // Where two surveyed pitches actually cross, close each side up to
  // the intersection. A single quad there would fold over its diagonal.
  const spans=[],height=t=>p[j+1]+t*(p[j+4]-p[j+1])
  let prev=0
  for(const e of path){
    // Float32 plan coordinates and separately fitted roof planes disagree
    // by fractions of a millimetre at an otherwise shared endpoint.
    if(Math.abs(height(prev)-e.lo)<.0005)e.lo=height(prev)
    if(Math.abs(height(e.t)-e.hi)<.0005)e.hi=height(e.t)
    const left=height(prev)-e.lo,right=height(e.t)-e.hi
    if(!left&&!right)e.flush=true
    if(left*right<0){
      const t=prev+(e.t-prev)*left/(left-right)
      const mid=height(t)
      if((t-prev)*length>.0005&&(e.t-t)*length>.0005){
        spans.push({x:x+t*dx,z:z+t*dz,t,lo:e.lo,hi:mid})
        e.lo=mid
      }
    }
    spans.push(e)
    prev=e.t
  }
  return spans
}

function restore(part,paths){
  const {pos:p,uv,color,g}=part
  let extra=-paths.size
  for(const {path} of paths.values())for(const e of path)if(!e.flush)extra++
  const count=g.v+extra*4
  const out={pos:new Float32Array(count*3),normal:new Int8Array(count*4),roofSteps:new Uint8Array(count/4),
    uv:new Float32Array(count*2),color:new Uint8Array(count*4),
    index:new (count<65536?Uint16Array:Uint32Array)(count/4*6)}
  let v=0
  for(let i=0;i<g.v;i+=4){
    const repair=paths.get(i)
    if(!repair){
      out.roofSteps[v/4]=part.roofSteps?.[i/4]??0
      for(const field of ['pos','normal','uv','color']){
        const size=part[field].length/g.v
        out[field].set(part[field].subarray(i*size,(i+4)*size),v*size)
      }
      for(let k=0;k<6;k++)out.index[v*1.5+k]=part.index[i*1.5+k]+v-i
      v+=4
      continue
    }
    const j=i*3,h=p[j+1],rise=p[j+4]-h
    let x=p[j],z=p[j+2],t=0
    for(const e of repair.path){
      if(e.flush){x=e.x;z=e.z;t=e.t;continue}
      // Only a surveyed junction has a continuous lower flashing. A
      // simple crossed pitch is a triangulation repair, not a new return.
      out.roofSteps[v/4]=+repair.junction
      const a=h+t*rise,b=h+e.t*rise
      out.pos.set([x,a,z,e.x,b,e.z,e.x,e.hi,e.z,x,e.lo,z],3*v)
      const u=uv[2*i+2]
      out.uv.set([t*u,a/3.5,e.t*u,b/3.5,e.t*u,e.hi/3.5,t*u,e.lo/3.5],2*v)
      out.color.set(color.subarray(i*4,i*4+16),4*v)
      const scale=127*Math.sign(e.hi+e.lo-a-b||1)/Math.hypot(e.x-x,e.z-z)
      for(let k=0;k<4;k++)out.normal.set([Math.round((z-e.z)*scale),0,Math.round((e.x-x)*scale),0],4*(v+k))
      out.index.set([v,v+1,v+2,v,v+2,v+3],1.5*v)
      x=e.x;z=e.z;t=e.t;v+=4
    }
  }
  Object.assign(part,out,{g:{...g,v:count,i:out.index.length}})
}

export function repairRoofSeams(batches,onRepair){
  const blocks=new Map()
  let repaired=0
  for(const batch of batches){
    const {obj,part}=batch
    if(!/^houses \/ (slate|tiles|sheet|gables)$/.test(obj.name)||!part.g.block)continue
    const id=part.g.block.join(',')
    if(!blocks.has(id))blocks.set(id,{roofs:[],gables:[]})
    const block=blocks.get(id)
    if(part.g.m==='gables')block.gables.push(batch)
    else block.roofs.push(part)
  }
  for(const {roofs,gables} of blocks.values()){
    if(!gables.length)continue
    const graph=boundary(roofs)
    for(const {part,box} of gables)repaired+=repairBlock(graph,part,box,onRepair)
  }
  return repaired
}

function repairBlock(graph,gable,box,onRepair){
  if(gable.g.v%4||gable.index.length!==gable.g.v*1.5)return 0
  // Only rebuild the original paired triangles. Counts alone say
  // nothing about the topology of a reindexed gable soup.
  const f=gable.index
  for(let j=0;j<f.length;j+=6){
    const a=2*j/3
    if(f[j]!==a||f[j+1]!==a+1||f[j+2]!==a+2||
       f[j+3]!==a||f[j+4]!==a+2||f[j+5]!==a+3)return 0
  }
  const paths=new Map(),p=gable.pos
  for(let i=0;i<gable.g.v;i+=4){
    const j=3*i,chain=profile(graph,p,j)
    // A genuine intersection of two straight pitches needs no new
    // survey data. Retain all four corners, triangulate to the crossing
    // instead of rendering a self-intersecting quad.
    const a=p[j+1]-p[j+10],b=p[j+4]-p[j+7]
    if(!chain&&(a*b>=0||Math.min(Math.abs(a),Math.abs(b))<.003))continue
    const path=split(p,j,chain??[{x:p[j+3],z:p[j+5],t:1,lo:p[j+10],hi:p[j+7]}])
    if(!chain&&path.length===1)continue
    paths.set(i,{path,junction:!!chain})
    onRepair?.(p.subarray(j,j+12),path,chain?'junction':'crossing')
  }
  if(paths.size){
    restore(gable,paths)
    box?.setFromArray(gable.pos)
  }
  return paths.size
}

// SurveyRoof.height() sampled one fitted plane at the centre of a LiDAR
// cluster. The triangulated, height-clamped surface can be much lower,
// especially where the footprint crosses a step. Keep the actual triangles
// across tile boundaries. Vertical gable triangles contribute a lower edge
// to the seat but never a pitch on which to lay zinc.
function roofIndex(batches){
  const grid=new Grid(8)
  for(const {obj,part:{pos:p,index:f}} of batches){
    if(!/^houses \/ (slate|tiles|sheet|gables)$/.test(obj.name))continue
    for(let i=0;i<f.length;i+=3){
      const a=3*f[i],b=3*f[i+1],c=3*f[i+2]
      const x=Math.min(p[a],p[b],p[c]),z=Math.min(p[a+2],p[b+2],p[c+2])
      const u=Math.max(p[a],p[b],p[c]),v=Math.max(p[a+2],p[b+2],p[c+2])
      grid.rect(x,z,u,v,{p,a,b,c,x,z,u,v},2)
    }
  }
  return grid
}

// Clip in the fixture's metre frame. The minimum over the intersection
// polygon includes ridge crossings and valleys between all four corners.
function clip(poly,axis,limit,sign){
  const out=[]
  let a=poly.at(-1),d=(a[axis]-limit)*sign
  for(const b of poly){
    const e=(b[axis]-limit)*sign
    if((d<0)!==(e<0)){
      const t=d/(d-e)
      const v=a.map((x,i)=>x+t*(b[i]-x))
      v[axis]=limit
      out.push(v)
    }
    if(e>=0)out.push(b)
    a=b;d=e
  }
  return out
}

function seat(grid,part,i,kind,flash){
  const p=part.pos,x=p[i],z=p[i+2],base=p[i+1],top=p[i+7]
  const w=Math.hypot(p[i+3]-x,p[i+5]-z),u=(p[i+3]-x)/w,v=(p[i+5]-z)/w
  const lead=kind==='stack',side=lead?1:-1
  const j=i+(lead?15:24),depth=Math.hypot(p[j]-x,p[j+2]-z)
  const point=([a,b,y])=>[x+a*u-b*v*side,y,z+a*v+b*u*side]
  const [cx,,cz]=point([w*.5,depth*.5,0])
  const radius=Math.hypot(w,depth)*.5
  let low=Infinity,high=-Infinity
  for(const {p:q,a,b,c,x:l,z:m,u:r,v:t} of grid.at(cx,cz)){
    if(cx+radius<l||cx-radius>r||cz+radius<m||cz-radius>t)continue
    let poly=[a,b,c].map(k=>{
      const dx=q[k]-x,dz=q[k+2]-z
      return [dx*u+dz*v,(dz*u-dx*v)*side,q[k+1]]
    })
    for(let k=0;k<4&&poly.length;k++)poly=clip(poly,k%2,k<2?0:k===2?w:depth,k<2?1:-1)
    if(poly.length<3)continue
    for(const vertex of poly){
      low=Math.min(low,vertex[2])
      high=Math.max(high,vertex[2])
    }
    if(!flash)continue
    // Both axes of the exposed pan lie in this triangle. A level hem
    // would hover several centimetres clear of a steep downhill pitch.
    const dx=q[b]-q[a],dy=q[b+1]-q[a+1],dz=q[b+2]-q[a+2]
    const ex=q[c]-q[a],ey=q[c+1]-q[a+1],ez=q[c+2]-q[a+2]
    const det=dx*ez-ex*dz
    if(Math.abs(det)<.00001)continue
    const gx=(dy*ez-ey*dz)/det,gz=(ey*dx-dy*ex)/det
    if(Math.hypot(gx,gz)>2)continue
    // Clip the four upstands independently at every change of pitch.
    // Reverse the segment to point the rolled hem away from the masonry.
    for(let k=0;k<poly.length;k++){
      const A=poly[k],B=poly[(k+1)%poly.length]
      const edge=(axis,value)=>A[axis]===value&&B[axis]===value
      if(!(edge(0,0)||edge(1,0)||edge(0,w)||edge(1,depth)))continue
      const len=Math.hypot(A[0]-B[0],A[1]-B[1])
      if(len<.009||Math.max(A[2],B[2])>top-.19)continue
      let from=point(A),to=point(B)
      if((to[0]-from[0])*(cz-from[2])>(to[2]-from[2])*(cx-from[0]))[from,to]=[to,from]
      flash(from,to,((to[0]-from[0])*gz-(to[2]-from[2])*gx)/len)
    }
  }
  const bottom=Math.min(base,low-.20)
  if(bottom<base)for(let k=i+1;k<i+(kind==='dormer'?60:72);k+=3)
    if(p[k]===base)p[k]=bottom
  return {kind,x:cx,z:cz,base,top,low,high,bottom:p[i+1]}
}

// Two dormer clusters in the archive fall entirely beyond an eave.
// Register their complete assemblies, including the separate glass, on
// the closest surveyed facet at sill height. Never bridge the courtyard.
function refitDormer(grid,batches,p,i,{x,z,base,top}){
  let best=2,dx,dz
  for(const {p:q,a,b,c} of grid.at(x,z)){
    const area=(q[b]-q[a])*(q[c+2]-q[a+2])-(q[c]-q[a])*(q[b+2]-q[a+2])
    if(Math.abs(area)<.1)continue
    for(const [j,k] of [[a,b],[b,c],[c,a]]){
      const u=q[k]-q[j],v=q[k+2]-q[j+2]
      const t=Math.max(0,Math.min(1,((x-q[j])*u+(z-q[j+2])*v)/(u*u+v*v)))
      const y=q[j+1]+t*(q[k+1]-q[j+1])
      if(y>top||y<base-1.6)continue
      const r=q[j]+u*t-x,s=q[j+2]+v*t-z,d=Math.hypot(r,s)
      if(d<best){best=d;dx=r;dz=s}
    }
  }
  if(dx===undefined)return false
  // The window centre is 30 mm outside the 1.20 m front face.
  const u=(p[i]+p[i+3])*.5,v=(p[i+2]+p[i+5])*.5
  for(const {obj,part:{pos:q},box} of batches)if(obj.name==='houses / facades'){
    for(let j=0;j<q.length;j+=12){
      if(Math.abs(q[j+1]-base-.215)>.002||Math.hypot((q[j]+q[j+3])*.5-u,(q[j+2]+q[j+5])*.5-v)>.032)continue
      for(let k=j;k<j+12;k+=3){q[k]+=dx;q[k+2]+=dz}
      box?.setFromArray(q)
      for(let k=i;k<i+59*3;k+=3){p[k]+=dx;p[k+2]+=dz}
      return true
    }
  }
  return false
}

// Wall.block has no back. A projecting lucarne on the opposite pitch
// can expose both the open cheeks and the sky below its little gable.
function closeDormers(part,backs){
  const {g}=part
  part.dormers=backs
  const count=g.v+5*backs.length
  for(const [name,size] of [['pos',3],['uv',2],['normal',4],['color',4]]){
    const field=part[name],out=new field.constructor(count*size)
    out.set(field);part[name]=out
  }
  const {pos:p,normal:n,color:c}=part
  const index=new (count<65536?Uint16Array:Uint32Array)(g.i+9*backs.length)
  index.set(part.index)
  for(const id of backs){
    const a=3*(id+8),b=a+3,k=g.v
    const y=p[id*3+7]
    p.set([p[b],p[b+1],p[b+2],p[a],p[a+1],p[a+2],p[a],y,p[a+2],p[b],y,p[b+2],
      (p[a]+p[b])*.5,y+.66,(p[a+2]+p[b+2])*.5],3*k)
    for(let j=k;j<k+5;j++){
      c.set(c.subarray(id*4,id*4+4),j*4)
      n.set([-n[id*4],0,-n[id*4+2],0],j*4)
    }
    index.set([k,k+1,k+2,k,k+2,k+3,k+3,k+2,k+4],g.i)
    g.v+=5;g.i+=9
  }
  part.index=index
}

export function groundRoofFixtures(batches,flash,observe){
  const grid=roofIndex(batches)
  const stats={stack:0,legacy:0,dormer:0,extended:0,shaftsExtended:0,refitted:0,unsupported:0}
  for(const {obj,part,box} of batches){
    const lead=obj.name==='houses / capping'
    if((!lead&&obj.name!=='houses / detail')||part.fixturesSeated)continue
    const {pos:p,color:c,index:f}=part,backs=[]
    let write=0
    for(let j=0;j<f.length;j+=3){
      const id=f[j],k=id*4
      let i=id*3,kind
      if(lead){
        // Frame.box: lead sleeve, masonry shaft, bed, crown. The pots
        // are independent turned profiles in the gutter stream.
        if(j+144>f.length||c[k]!==33||c[k+1]!==28||c[k+2]!==25||c[k+192]!==64||c[k+288]!==137){
          f.copyWithin(write,j,j+3);write+=3
          continue
        }
        // Retire only the level sleeve. Keep the two crown courses and
        // all 24 vertices of the structural shaft, including its sole.
        f.copyWithin(write,j+36,j+144);write+=108
        kind='stack'
        i+=72
      }else{
        // Wall.block: front, lid, sole and two cheeks. Dormers have a
        // 1.10 m sill and triangular pediment. Legacy stacks have a
        // sixth back face and two rectangular terracotta terminals.
        const h=p[i+7]-p[i+1]
        if(f[j+3]!==id||p[i+1]!==p[i+4])continue
        if(h>=1.409&&f[j+62]===id+42&&c[k+172]===8&&
           Math.abs(Math.hypot(p[i+3]-p[i],p[i+5]-p[i+2])-1.2)<.001)kind='dormer'
        else if(Math.abs(h-1.85)<.001&&c[k+96]===134&&c[k+176]===77&&f[j+185]===id+123)kind='legacy'
        else continue
      }
      let result=seat(grid,part,i,kind,flash)
      if(kind==='dormer'){
        if(!Number.isFinite(result.low)&&refitDormer(grid,batches,p,i,result)){
          result=seat(grid,part,i,kind,flash)
          stats.refitted++
        }
        if(result.low<result.top+.66)backs.push(id)
      }
      stats[kind]++
      if(!Number.isFinite(result.low))stats.unsupported++
      if(result.base>result.bottom+.0001){
        stats.extended++
        if(kind!=='dormer')stats.shaftsExtended++
      }
      observe?.(result,part,i)
      j+=(lead?144:kind==='legacy'?186:87)-3
    }
    if(lead){part.index=f.subarray(0,write);part.g.i=write}
    if(backs.length)closeDormers(part,backs)
    part.fixturesSeated=true
    box?.setFromArray(part.pos)
  }
  return stats
}
