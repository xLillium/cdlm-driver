import {geometryParts} from './contact.js'

export const surveyFiles=['land','houses','roadwork','valley','enclosures','railway','autoroute']

// Group like fields and materials on the wire to keep repeated patterns
// close together. Start with the largest tile for the encoder's sample.
// Each view still writes to the original tile directory.
export function surveyParts(archive){
  return geometryParts(archive).sort((a,b)=>a.g.m<b.g.m?-1:a.g.m>b.g.m?1:b.g.v-a.g.v)
}

function positions(src,at,pos,grid){
  const n=pos.length/3,raw=new Int32Array(pos.buffer,pos.byteOffset,pos.length)
  for(let c=0;c<3;c++){
    const cm=grid&&c!==1
    let value=0
    for(let i=c;i<pos.length;i+=3,at++){
      const delta=src[at]|src[at+n]<<8|src[at+2*n]<<16|src[at+3*n]<<24
      value=(value+((delta>>>1)^-(delta&1)))|0
      if(cm)pos[i]=value/100
      else raw[i]=value
    }
    at+=3*n
  }
  return at
}

// Distances are in vertices along one axis. Copy float bits, including
// negative zero. Only literals advance the delta predictor.
function repeated(input,src,at,pos){
  const n=pos.length/3,bits=new Int32Array(pos.buffer,pos.byteOffset,pos.length)
  for(let c=0;c<3;c++){
    const count=input.getUint32(at,true)
    at+=4
    const base=at+n
    if(count>n||base+count*4>src.length)throw Error('Invalid survey literal count')
    let value=0,k=0
    for(let i=0;i<n;i++){
      const distance=src[at+i],j=3*i+c
      if(distance>i)throw Error('Invalid survey position reference')
      if(distance)bits[j]=bits[j-3*distance]
      else{
        const o=base+k++
        const delta=src[o]|src[o+count]<<8|src[o+count*2]<<16|src[o+count*3]<<24
        value=(value+((delta>>>1)^-(delta&1)))|0
        bits[j]=value
      }
    }
    if(k!==count)throw Error('Incorrect survey literal count')
    at=base+count*4
  }
  return at
}

// Ground and markings use planar UVs. Recreate the rounded projection,
// then correct its float32 bits to recover the exact authored UV.
function planar(src,at,pos,uv,period){
  const raw=new Int32Array(uv.buffer,uv.byteOffset,uv.length)
  for(let i=0,j=0;i<uv.length;i+=2,j+=3){
    uv[i]=pos[j]/period
    uv[i+1]=pos[j+2]/period
    raw[i]+=src[at++]
    raw[i+1]+=src[at++]
  }
  return at
}

export function unpackSurvey(packed,decoder){
  const input=new DataView(packed)
  const archive=new ArrayBuffer(input.getUint32(0,true))
  const header=4+input.getUint32(4,true)
  const src=new Uint8Array(packed),signed=new Int8Array(packed)
  new Uint8Array(archive,0,header).set(new Uint8Array(packed,4,header))
  let at=4+header
  const parts=surveyParts(archive)
  const copy=view=>{
    new Uint8Array(archive,view.byteOffset,view.byteLength).set(new Uint8Array(packed,at,view.byteLength))
    at+=view.byteLength
  }
  for(const {pos} of parts){
    const mode=src[at++]
    if(mode===0)copy(pos)
    else if(mode===1||mode===2)at=positions(src,at,pos,mode===2)
    else if(mode===3)at=repeated(input,src,at,pos)
    else throw Error('Unknown survey position format')
  }
  for(const {pos,uv} of parts){
    const period=input.getUint32(at,true)/1000
    at+=4
    if(period)at=planar(signed,at,pos,uv,period)
    else copy(uv)
  }
  for(const {normal} of parts)copy(normal)
  for(const {color} of parts)copy(color)
  for(const {index} of parts){
    const length=input.getUint32(at,true)
    const source=new Uint8Array(packed,at+4,length)
    const target=new Uint8Array(archive,index.byteOffset,index.byteLength)
    decoder.decodeGltfBuffer(target,index.length,index.BYTES_PER_ELEMENT,source,'INDICES')
    at+=4+length
  }
  if(at!==packed.byteLength)throw Error('Incorrect survey stream length')
  return archive
}
