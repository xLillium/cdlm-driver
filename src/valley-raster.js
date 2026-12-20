import {smooth} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'

export const mistCeiling=9.5

// Height above the sloping Loire, and relative saturation at that height.
// The open Roumer has its own surveyed waterline. Leave the paved returns
// and built footprints dry even when their elevation matches a meadow.
export function mistBed(h,water,surface){
  if(h>=mistCeiling)return 0
  if(water)return 1
  if(surface===2)return 0
  const damp=surface===4?.86:surface===3?.48:.73
  return damp*Math.exp(-Math.max(0,h)/10)*(1-smooth(6.6,mistCeiling,h))
}

export function moistureInput({width,depth,ox,ground,water,surface,map}){
  const roumer=map.waters.find(row=>row.name==='La Roumer')?.h
  return {width,depth,ox,ground,water,surface,roumer,channelLevel:map.channelLevel}
}

export function moistureField({width,depth,ox,ground,water,surface,roumer,channelLevel}){
  // Four terrain soundings per texel. Weight the bed by moisture so a
  // high dry embankment cannot pull the narrow mill stream up the wall.
  const w=Math.ceil(width/2),d=Math.ceil(depth/2),data=new Uint8Array(2*w*d)
  for(let j=0;j<depth;j+=2)for(let i=0;i<width;i+=2){
    let floor=0,wet=0
    for(let b=j;b<Math.min(j+2,depth);b++)for(let a=i;a<Math.min(i+2,width);a++){
      const k=b*width+a,plane=RIVER_LEVEL+(ox+2*a)*RIVER_SLOPE
      const channel=water[k]
      const y=channel===3?roumer:channel===4?channelLevel:null
      const h=Math.max(0,(y??ground[k]*.01)-plane)
      const amount=mistBed(h,channel,surface[k])
      floor+=amount*h
      wet+=amount
    }
    const k=j*w+i
    data[k]=wet?Math.round(floor*255/(wet*mistCeiling)):255
    data[k+1]=Math.round(wet*255/4)
  }
  return data
}
