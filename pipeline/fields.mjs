import {edge,volumeLayout} from '../src/field-codec.js'

// Wire-only predictor. Width zero denotes a self-describing light volume.
// Keep the original in public/map for source previews and as a fallback.
export function packField(bytes,width=0){
  const packed=Buffer.alloc(4+bytes.length)
  packed.writeUInt32LE(width,0)
  const out=packed.subarray(4)
  const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  if(width){
    const count=bytes.length/4
    if(!Number.isInteger(count)||!count||count%width)throw Error('Invalid terrain grid')
    const heights=new Uint16Array(input,0,count)
    for(let i=0;i<count;i++){
      const left=i%width!==0,above=i>=width
      const base=(left?heights[i-1]:0)+(above?heights[i-width]:0)-(left&&above?heights[i-width-1]:0)
      const delta=(heights[i]-base)<<16>>16
      const value=delta<<1^delta>>31
      out[i]=value
      out[count+i]=value>>8
    }
    out.set(bytes.subarray(2*count),2*count)
  }else{
    const {offset,count,width:row}=volumeLayout(input)
    out.set(bytes.subarray(0,offset))
    const rgba=bytes.subarray(offset)
    for(let c=0;c<4;c++)for(let p=0;p<count;p++){
      const i=p*4+c
      const left=p%row?rgba[i-4]:0,above=p>=row?rgba[i-4*row]:0
      const corner=p>=row&&p%row?rgba[i-4*(row+1)]:0
      out[offset+c*count+p]=rgba[i]-edge(left,above,corner)
    }
  }
  return packed
}
