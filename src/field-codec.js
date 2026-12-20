// The terrain is a signed centimetre grid followed by two byte masks.
// The light volumes are RGBA8 slices. Keep masks, volume headers and the
// sparse lantern page table intact. Predict each colour channel separately
// from neighbouring samples, using the median edge predictor at walls.
export const fieldFiles=['ground','skyfield','lamplight']

export function volumeLayout(data){
  const [signature,w,h,d,x,y,z]=new Uint32Array(data,0,7)
  const sky=signature===0x3152504c
  const offset=sky?40:52+4*w*h*d
  const count=sky?w*h*d:x*y*z
  if(!sky&&signature!==0x314d4c4c||!count||offset+4*count!==data.byteLength)throw Error('Invalid light field')
  return {offset,count,width:sky?w:x}
}

export function edge(left,above,corner){
  const lo=Math.min(left,above),hi=Math.max(left,above)
  return corner>=hi?lo:corner<=lo?hi:left+above-corner
}

export function unpackField(packed){
  const view=new DataView(packed)
  const width=view.getUint32(0,true)
  const data=packed.slice(4)
  const src=new Uint8Array(packed,4)
  if(width){
    const count=data.byteLength/4
    if(!Number.isInteger(count)||count%width||!count)throw Error('Invalid terrain grid')
    const heights=new Uint16Array(data,0,count)
    for(let i=0;i<count;i++){
      const delta=src[i]|src[count+i]<<8
      const left=i%width!==0,above=i>=width
      const base=(left?heights[i-1]:0)+(above?heights[i-width]:0)-(left&&above?heights[i-width-1]:0)
      heights[i]=base+((delta>>>1)^-(delta&1))
    }
  }else{
    const {offset,count,width:row}=volumeLayout(data)
    const rgba=new Uint8Array(data,offset)
    for(let c=0;c<4;c++){
      let i=c
      for(let y=0;y<count;y+=row){
        let left=0,corner=0
        for(let x=0;x<row;x++,i+=4){
          const above=y?rgba[i-row*4]:0
          left=rgba[i]=(src[offset+count*c+y+x]+edge(left,above,corner))&255
          corner=above
        }
      }
    }
  }
  return data
}
