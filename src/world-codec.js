// Decode straight into the collision and woodland survey. Most coordinates
// are exact centimetres. Unusual measurements use a binary64 escape and
// never perturb the predictor for the next tree.
export function unpackWorld(buffer){
  const view=new DataView(buffer)
  const size=view.getUint32(0,true),n=view.getUint32(4,true)
  let extra=8+size+24*n
  if(extra>buffer.byteLength)throw Error('Truncated tree columns')
  const map=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)))
  const src=new Uint8Array(buffer,8+size,24*n),data=new Float64Array(6*n)
  for(let c=0;c<6;c++){
    let previous=0
    for(let j=c,k=c*4*n;j<data.length;j+=6,k++){
      const word=src[k]|src[k+n]<<8|src[k+2*n]<<16|src[k+3*n]<<24
      if(word===-1){
        data[j]=view.getFloat64(extra,true)
        extra+=8
      }else{
        previous=(c<4?previous:0)+((word>>>1)^-(word&1))
        data[j]=previous/100
      }
    }
  }
  if(extra!==buffer.byteLength)throw Error('Unexpected tree data')
  map.trees=data
  return map
}
