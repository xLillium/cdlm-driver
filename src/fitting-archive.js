import {Grid} from './math.js'

// After plaza clipping, only the pose and colour parameters of scattered
// leaves and stone chips reach the instancer. Store them in binary64, so
// the same double precision rotation runs on both paths. Preserve their
// positions in the original proposal sequence and all non-scatter rows.
const scatterFields=['x','y','z','dx','dz','length','angle','scale','tone']
const scatterSize=8*(1+scatterFields.length)

// The survey produces far more float32 transforms than metadata. Keep
// transforms binary and column-major on the wire so repeated bases and
// upright axes make long runs. Reconstruct the same cell order and the
// exact float32 bits consumed by the instancing code.
export function packFittings({houses,plazas,panels},revision){
  const {groups,plots,shrubs,stats}=houses
  const rows=[]
  let count=0
  const layout=Array.from(groups,([name,cells])=>[name,Array.from(cells,([id,m])=>{
    if(!(m instanceof Float32Array)||m.length%16)throw Error('Invalid fitting transform')
    rows.push(m)
    count+=m.length/16
    return [id,m.length/16]
  })])
  const boxes=new Set()
  for(const bucket of plots.buckets.values())for(const box of bucket)boxes.add(box)
  const footprints=Array.from(boxes,({min,max})=>[min.x,min.z,max.x,max.z])
  const surfaces=plazas.filter(q=>q.type!=='scatter')
  const scatter=plazas.length-surfaces.length
  let panelBytes=0
  const finishes=panels?.map(({tags,paint,...info})=>{
    if(!(tags instanceof Uint8Array)||tags.length%4||!(paint instanceof Float32Array)||
      paint.length!==tags.length/2)throw Error('Invalid panel data')
    panelBytes+=tags.byteLength+paint.byteLength
    return {...info,n:tags.length/4}
  })
  const header=new TextEncoder().encode(JSON.stringify({revision,layout,stats,shrubs,footprints,surfaces,scatter,count,finishes}))
  const offset=(header.length+11)&~7
  const panelStart=offset+count*64+scatter*scatterSize
  const buffer=new ArrayBuffer(panelStart+panelBytes)
  new DataView(buffer).setUint32(0,header.length,true)
  new Uint8Array(buffer,4,header.length).set(header)
  const columns=new Uint32Array(buffer,offset,count*16)
  const particles=new Float64Array(buffer,offset+count*64,scatter*scatterSize/8)
  for(let i=0,k=0;i<plazas.length;i++){
    const q=plazas[i]
    if(q.type!=='scatter')continue
    particles[k]=2*i+Number(q.leaf)
    for(let j=0;j<scatterFields.length;j++)particles[(j+1)*scatter+k]=q[scatterFields[j]]
    k++
  }
  let start=0
  for(const values of rows){
    const bits=new Uint32Array(values.buffer,values.byteOffset,values.length)
    for(let i=0;i<bits.length;i++)columns[(i&15)*count+start+(i>>4)]=bits[i]
    start+=values.length/16
  }
  let pos=panelStart
  for(const {tags,paint} of panels??[]){
    new Uint8Array(buffer,pos,tags.length).set(tags)
    pos+=tags.byteLength
    new Float32Array(buffer,pos,paint.length).set(paint)
    pos+=paint.byteLength
  }
  return buffer
}

export function unpackFittings(buffer,expected){
  const length=new DataView(buffer).getUint32(0,true)
  const offset=(length+11)&~7
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)))
  const {layout,stats,shrubs,footprints,surfaces,scatter,count,finishes}=meta
  const panelStart=offset+64*count+scatter*scatterSize
  if(!expected||meta.revision!==expected||!Number.isSafeInteger(count)||count<0||
    !Number.isSafeInteger(scatter)||scatter<0||
    panelStart>buffer.byteLength)throw Error('Incompatible town fittings')
  let pos=panelStart
  const panels=finishes?.map(({n,...info})=>{
    if(!Number.isSafeInteger(n)||n<0||pos+12*n>buffer.byteLength)throw Error('Incompatible town fittings')
    const tags=new Uint8Array(buffer,pos,4*n)
    const paint=new Float32Array(buffer,pos+4*n,n*2)
    pos+=12*n
    return {...info,tags,paint}
  })
  if(pos!==buffer.byteLength)throw Error('Incompatible town fittings')
  const particles=new Float64Array(buffer,offset+count*64,scatter*scatterSize/8)
  const plazas=new Array(surfaces.length+scatter)
  let k=0
  for(let i=0;i<plazas.length;i++){
    if(k<scatter&&Math.floor(particles[k]/2)===i){
      const q=plazas[i]={type:'scatter',leaf:!!(particles[k]&1)}
      for(let j=0;j<scatterFields.length;j++)q[scatterFields[j]]=particles[(j+1)*scatter+k]
      k++
    }else plazas[i]=surfaces[i-k]
  }
  if(k!==scatter)throw Error('Incomplete plaza fittings')
  const columns=new Uint32Array(buffer,offset,count*16)
  const bits=new Uint32Array(columns.length)
  for(let col=0;col<16;col++){
    for(let j=0;j<count;j++)bits[16*j+col]=columns[col*count+j]
  }
  const groups=new Map(),plots=new Grid(4)
  let start=0
  for(const [name,layoutRows] of layout){
    const cells=new Map()
    for(const [id,n] of layoutRows){
      if(!Number.isSafeInteger(n)||n<0||start+n>count)throw Error('Invalid fitting cell')
      cells.set(id,new Float32Array(bits.buffer,start*64,n*16))
      start+=n
    }
    groups.set(name,cells)
  }
  if(start!==count)throw Error('Incomplete town fittings')
  for(const [x,z,u,v] of footprints)plots.rect(x,z,u,v,{min:{x,z},max:{x:u,z:v}},3.5)
  const result={houses:{groups,plots,stats,shrubs},plazas}
  if(panels)result.panels=panels
  return result
}
