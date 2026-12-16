// Keep the immutable survey in the prefix shared with planar and mirror
// cameras. A bounded tail belongs to the street alone. Both its depth
// prepass and its shaded draw consume the very same selection, including
// paint order and coincident triangles. No gap triangles are submitted.
export class StreetBatch {
  constructor(index,capacity){
    this.index=index
    this.offset=index.count
    const tail=Math.min(index.count,3*65536)
    const array=new Uint32Array(index.count+tail)
    array.set(index.array)
    index.array=array
    index.count=array.length
    this.starts=new Int32Array(capacity)
    this.counts=new Int32Array(capacity)
    this.length=0
  }
  pack(runs){
    const {index,offset}=this
    const {count,starts,counts}=runs
    if(count<3)return
    // Reuse a stationary street even if a conservative frustum envelope
    // changed. A camera cut or a newly exposed tile dirties only the suffix.
    let first=0,write=offset
    while(first<count&&first<this.length&&starts[first]===this.starts[first]&&counts[first]===this.counts[first]){
      write+=counts[first++]
    }
    let end=write
    for(let i=first;i<count;i++)end+=counts[i]
    if(end>index.count)return
    if(end>write){
      index.addUpdateRange(write,end-write)
      for(let i=first;i<count;i++){
        const from=starts[i]/4
        index.array.copyWithin(write,from,from+counts[i])
        this.starts[i]=starts[i]
        this.counts[i]=counts[i]
        write+=counts[i]
      }
      index.needsUpdate=true
    }
    this.length=count
    runs.starts[0]=offset*4
    runs.counts[0]=end-offset
    runs.count=1
  }
}
