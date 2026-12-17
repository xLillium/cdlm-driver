// Leave space for the GPU, the compositor and one frame being submitted.
// On high-refresh displays unbounded submissions can block the browser for
// two whole frames, followed by a burst of stale input and camera poses.
// Never wait on the main thread. The next accepted tick gets its original
// RAF timestamp, so physics and FrameTimes include the entire interval.
export function presentationLoop(game){
  if(game.stage.backend!=='WebGPU')return now=>game.loop(now)
  let pending=0,settling=0
  const retire=()=>{pending--}
  return now=>{
    // On a cut the rear view, water, shadows and paint may all refresh at
    // once. Leave the third slot free until that burst has passed. A still
    // needs just two slots while its exposure converges.
    const framing=game.state==='photo'&&!game.stage.optics?.taa?.locked
    if(pending>=(settling||framing?2:3)&&!game.hold)return
    const frame=game.frame
    game.loop(now)
    if(game.frame===frame)return
    if(game.stage.budget?.cut)settling=3
    else if(settling)settling--
    pending++
    game.stage.renderer.backend.device.queue.onSubmittedWorkDone().then(retire,retire)
  }
}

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
