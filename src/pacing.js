// Browser presentation intervals, including GPU/compositor delays. A
// moving average of 1/dt overweights fast frames, so divide frames by the
// actual elapsed interval instead. Retain every late sample in the totals.
export class FrameTimes {
  previous=null
  window=new Float64Array(512)
  count=0
  next=0
  elapsed=0
  total=0
  late=0
  overTwo=0
  worst=0
  resume(){
    this.previous=null
    this.count=this.next=this.elapsed=0
  }
  record(now){
    const t=this.previous
    this.previous=now
    if(t==null||now<=t)return
    const ms=now-t
    const a=this.window,n=a.length
    if(this.count===n)this.elapsed-=a[this.next]
    else this.count++
    a[this.next]=ms
    this.next=(this.next+1)%n
    this.elapsed+=ms
    while(this.count>1&&this.elapsed-a[(this.next+n-this.count)%n]>=1000){
      this.elapsed-=a[(this.next+n-this.count)%n]
      this.count--
    }
    this.total++
    if(ms>1000/60)this.late++
    if(ms>1000/30)this.overTwo++
    this.worst=Math.max(this.worst,ms)
  }
  get fps(){return this.elapsed>0?1000*this.count/this.elapsed:0}
  summary(){
    return {samples:this.total,overBudget:this.late,overTwoFrames:this.overTwo,worstMs:this.worst}
  }
}
