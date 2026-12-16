// Requests arrive in render order. Reserve the next frame for the oldest
// deferred request so an animated sky or a fast car cannot starve the
// mirror. A request that goes out of view expires after one frame.
export const SKY=0,REGION=1,MIRROR=2,PAINT=3,WATER=4,VALLEY=5

export class FrameBudget {
  since=new Float64Array(6)
  tick=0
  pending=0
  begin(live,cut=false){
    this.live=live&&!cut
    this.cut=cut
    this.granted=this.reserved=-1
    this.tick++
    if(this.live){
      let oldest=Infinity
      for(let i=0;i<this.since.length;i++){
        if(!(this.pending&(1<<i)))this.since[i]=0
        else if(this.since[i]<oldest){
          oldest=this.since[i]
          this.reserved=i
        }
      }
    }else this.since.fill(0)
    this.pending=0
  }
  claim(pass){
    if(!this.live)return true
    if(this.granted<0&&(this.reserved<0||this.reserved===pass)){
      this.granted=pass
      this.since[pass]=0
      return true
    }
    this.pending|=1<<pass
    if(!this.since[pass])this.since[pass]=this.tick
    return false
  }
}
