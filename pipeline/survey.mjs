import {gzipSync} from 'node:zlib'
import {MeshoptEncoder} from 'meshoptimizer'
import {surveyParts} from '../src/survey-codec.js'

const raw=view=>Buffer.from(view.buffer,view.byteOffset,view.byteLength)
function word(value){
  const b=Buffer.alloc(4)
  b.writeUInt32LE(value)
  return b
}

// Some survey tiles already sit exactly on a centimetre lattice. Never
// snap a source vertex. Test the round trip, including signed zero.
function onGrid(pos){
  for(let i=0;i<pos.length;i+=3)for(let j=i;j<=i+2;j+=2){
    const x=pos[j],cm=Math.round(x*100)
    if((cm|0)!==cm||!Object.is(Math.fround((cm|0)/100),x))return false
  }
  return true
}

// Walls, kerbs and railings repeat exact coordinate values across
// many vertices, even when the other two coordinates change. Store the
// distance to their last use on that axis, or zero followed by a literal
// from the four delta planes. The decoder only needs the output array.
function repeated(bits){
  const n=bits.length/3,out=Buffer.alloc(12+bits.length*5)
  const values=new Uint32Array(n)
  let at=0
  for(let c=0;c<3;c++){
    const last=new Map()
    let count=0,previous=0
    for(let i=0;i<n;i++){
      const v=bits[3*i+c],previousIndex=last.get(v)
      last.set(v,i)
      if(previousIndex!==undefined&&i-previousIndex<=255)out[at+4+i]=i-previousIndex
      else{
        const delta=(v-previous)|0
        previous=v
        values[count++]=(delta<<1)^(delta>>31)
      }
    }
    out.writeUInt32LE(count,at)
    at+=4+n
    for(let j=0;j<4;j++)for(let i=0;i<count;i++)out[at++]=values[i]>>>(8*j)
  }
  return out.subarray(0,at)
}

function positions({pos,g},plans){
  const grid=onGrid(pos),key=(grid?'cm:':'bits:')+g.m
  const bits=new Int32Array(pos.buffer,pos.byteOffset,pos.length)
  const mode=plans.get(key)
  if(mode===0)return [0,raw(pos)]
  if(mode===3)return [3,repeated(bits)]
  const out=Buffer.alloc(pos.byteLength),n=pos.length/3
  for(let c=0;c<3;c++){
    const cm=grid&&c!==1
    let previous=0
    for(let i=c,o=c*4*n;i<pos.length;i+=3,o++){
      const v=cm?Math.round(pos[i]*100):bits[i]
      const delta=(v-previous)|0
      previous=v
      const u=(delta<<1)^(delta>>31)
      out[o]=u
      out[o+n]=u>>>8
      out[o+2*n]=u>>>16
      out[o+3*n]=u>>>24
    }
  }
  // Choose on the largest tile for each material. Ground tends to
  // favour deltas, masonry the small history and fine trim raw tuples.
  if(mode===undefined&&n>=1024){
    const size=b=>gzipSync(b,{level:1}).length
    const sample=Math.min(n,4096)
    const planes=Array.from({length:12},(_,i)=>out.subarray(i*n,i*n+sample))
    const delta=size(Buffer.concat(planes))
    const tuples=size(raw(pos).subarray(0,sample*12))
    const history=size(repeated(bits.subarray(0,sample*3)))
    const best=history<Math.min(delta,tuples)?3:tuples<delta?0:grid?2:1
    plans.set(key,best)
    if(best===0)return [0,raw(pos)]
    if(best===3)return [3,repeated(bits)]
  }
  return [grid?2:1,out]
}

// Estimate the repeat distance of a planar mapping from a few samples.
// Accept it only if every float can be reconstructed with a signed byte.
function planar({pos,uv}){
  let xy=0,yy=0
  const step=Math.max(1,Math.floor(uv.length/40))
  for(let i=0;i<uv.length/2;i+=step){
    xy+=pos[3*i]*uv[2*i]+pos[3*i+2]*uv[2*i+1]
    yy+=uv[2*i]**2+uv[2*i+1]**2
  }
  const mm=Math.round(1000*xy/yy)
  if(!(mm>0&&mm<=0xffffffff))return
  const period=mm/1000
  const f=new Float32Array(1),bits=new Int32Array(f.buffer)
  const src=new Int32Array(uv.buffer,uv.byteOffset,uv.length)
  const out=Buffer.alloc(uv.length)
  for(let i=0;i<uv.length;i++){
    f[0]=pos[(i>>1)*3+(i%2)*2]/period
    const d=src[i]-bits[0]
    if(d< -128||d>127||!Number.isFinite(f[0]))return
    out[i]=d
  }
  return [word(mm),out]
}

export function packSurvey(bytes){
  const archive=bytes.byteOffset===0&&bytes.buffer.byteLength===bytes.length?
    bytes.buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)
  const chunks=[word(bytes.length),bytes.subarray(0,4+bytes.readUInt32LE(0))]
  const parts=surveyParts(archive),plans=new Map()
  for(const part of parts){
    const [mode,block]=positions(part,plans)
    chunks.push(Buffer.from([mode]),block)
  }
  for(const part of parts)chunks.push(...(planar(part)??[word(0),raw(part.uv)]))
  for(const {normal} of parts)chunks.push(raw(normal))
  for(const {color} of parts)chunks.push(raw(color))
  // Retain the first corner as well as winding for the contact queries.
  for(const {index} of parts){
    const block=MeshoptEncoder.encodeGltfBuffer(raw(index),index.length,index.BYTES_PER_ELEMENT,'INDICES')
    chunks.push(word(block.length),block)
  }
  return Buffer.concat(chunks)
}
