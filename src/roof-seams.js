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
