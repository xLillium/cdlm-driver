// Leave space for the GPU, the compositor and one frame being submitted.
// On high-refresh displays unbounded submissions can block the browser for
// two whole frames, followed by a burst of stale input and camera poses.
// Never wait on the main thread. The next accepted tick gets its original
// RAF timestamp, so physics and FrameTimes include the entire interval.
export function presentationLoop(game,clock=()=>performance.now()){
  if(game.stage.backend!=='WebGPU')return now=>game.loop(now)
  // WebGPU resolves work-done promises in submission order. Record the
  // actual submit time, since the RAF timestamp can precede a slow draw.
  const submitted=new Float64Array(4)
  let head=0,pending=0,settling=0
  const retire=()=>{head=(head+1)&3;pending--}
  return now=>{
    game.resolution?.refresh?.(now)
    // On a cut the rear view, water, shadows and paint may all refresh at
    // once. Leave the third slot free until that burst has passed. A still
    // needs just two slots while its exposure converges.
    const framing=game.state==='photo'&&!game.stage.optics?.taa?.locked
    if(pending>=2&&!game.hold){
      if(settling||framing||pending===4)return
      // Permit one extra submission on a fast street only while the
      // oldest frame is still within two 120 Hz intervals. A saturated
      // junction should shed the slot before controls feel sluggish.
      if(pending===3&&(!game.stage.fastDrive||game.state!=='play'||clock()-submitted[head]>=17))return
    }
    const frame=game.frame
    game.loop(now)
    if(game.frame===frame)return
    if(game.stage.budget?.cut)settling=3
    else if(settling)settling--
    submitted[(head+pending)&3]=clock()
    pending++
    game.stage.renderer.backend.device.queue.onSubmittedWorkDone().then(retire,retire)
  }
}

// Browser presentation intervals, including GPU/compositor delays. A
// moving average of 1/dt overweights fast frames, so divide frames by the
// actual elapsed interval instead. Retain every late sample in the totals.
export class FrameTimes {
  constructor(hz=60){this.budget=1000/hz}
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
    if(ms>this.budget)this.late++
    if(ms>this.budget*2)this.overTwo++
    this.worst=Math.max(this.worst,ms)
  }
  get fps(){return this.elapsed>0?1000*this.count/this.elapsed:0}
  summary(){
    return {samples:this.total,overBudget:this.late,overTwoFrames:this.overTwo,worstMs:this.worst}
  }
}
