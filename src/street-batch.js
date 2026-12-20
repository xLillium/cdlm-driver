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
    this.end=this.offset
  }
  // Keep the previous packed slice when only the middle of a large
  // selection changed. The unchanged head and tail each take one draw,
  // with the intervening runs read directly from the resident prefix.
  // Do not change the cache here. A later view can reuse either end.
  resident(runs,first,write){
    const {starts,counts,count}=runs
    let last=count,old=this.length,tail=this.end
    while(last>first&&old>first&&starts[last-1]===this.starts[old-1]&&counts[last-1]===this.counts[old-1]){
      tail-=counts[--last]
      old--
    }
    if(last-first>24)return false
    let n=0
    if(first){
      starts[n]=this.offset*4
      counts[n++]=write-this.offset
    }
    for(let i=first;i<last;i++){
      starts[n]=starts[i]
      counts[n++]=counts[i]
    }
    if(tail<this.end){
      starts[n]=tail*4
      counts[n++]=this.end-tail
    }
    runs.count=n
    return true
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
    if(end-write>8192&&this.resident(runs,first,write))return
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
    this.end=end
    runs.starts[0]=offset*4
    runs.counts[0]=end-offset
    runs.count=1
  }
}
