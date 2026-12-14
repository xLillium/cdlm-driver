// The game clock and the browser's frame counter stay at their native
// cadence. Adapt only the multisampled scene while driving. In
// particular, 60 Hz callbacks quantised to 16.7 ms aren't evidence of
// pressure, even though FrameTimes still reports them against 1000/60.
const scales=[1,.875,.75,.625]
const windowMs=350
const settleMs=230
export class DrivingResolution {
  constructor(){this.reset()}
  reset(){
    this.level=0
    this.backoff=1
    this.changes=0
    this.lastRaise=-Infinity
    this.time=0
    this.resume()
  }
  get scale(){return scales[this.level]}
  resume(){
    this.previous=null
    this.recovery=0
    this.delay=0
    this.clear()
  }
  clear(){
    this.ms=0
    this.samples=0
    this.slow=0
  }
  switchTo(level){
    if(level>this.level&&this.time-this.lastRaise<1800)this.backoff=Math.min(8,this.backoff*2)
    if(level<this.level)this.lastRaise=this.time
    this.level=level
    this.changes++
    this.recovery=0
    // Wait for the GPU queue to finish the previous resolution.
    this.delay=settleMs
  }
  record(now,width,height){
    const t=this.previous
    this.previous=now
    if(t==null||now<=t)return
    const dt=now-t
    if(dt>=500){this.resume();return}
    this.time+=dt
    if(this.delay>0){this.delay-=dt;return}
    this.ms+=dt
    this.samples++
    if(dt>17.5)this.slow++
    if(this.ms<windowMs||this.samples<6)return
    const mean=this.ms/this.samples
    const short=Math.min(width,height)
    // Keep at least 720 scene pixels on the shorter axis. Reserve the
    // largest reduction for displays at or above 1440p.
    const limit=short>=1440?3:short>=960?2:short>=823?1:0
    if(mean>=12&&this.slow>=Math.max(3,.075*this.samples)){
      // On large outputs, skip a stop if almost half the frames are
      // already late. Limit the jump to one stop on lighter pressure.
      const urgent=mean>20||limit===3&&this.slow>=.4*this.samples
      const down=Math.min(limit,this.level+(urgent?2:1))
      this.recovery=0
      if(down>this.level)this.switchTo(down)
    }else if(this.level>0){
      // A 60 Hz display cannot signal excess capacity with a faster frame.
      // Occasionally try the next level there too, backing off on failure.
      if(mean<12.5&&this.slow<=1)this.recovery+=this.ms
      else if(this.slow===0&&mean<17.5)this.recovery+=this.ms*.25
      else this.recovery=0
      if(this.recovery>=2600*this.backoff)this.switchTo(this.level-1)
    }
    this.clear()
  }
}
