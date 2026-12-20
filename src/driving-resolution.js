// The display cadence and simulation clock are independent. Detect a
// fast panel from raw animation callbacks, including callbacks skipped
// for GPU backpressure. A steady 60 Hz panel should stay at native size.
const scales=[1,.875,.75,.625]
const fastScales=[1,.875,.75,2/3,.625]
const windowMs=350
const settleMs=230
export class DrivingResolution {
  fast=false
  ticks=0
  constructor(){this.reset()}
  refresh(now){
    if(this.fast)return
    const dt=now-this.refreshTime
    this.refreshTime=now
    // Disregard isolated short intervals from jitter or a tab switch.
    // The five samples must belong to one burst. Once established, a
    // demanding street cannot masquerade as a slower monitor.
    if(!(dt>=2&&dt<=8.65))return
    if(!this.ticks||now-this.firstTick>250){
      this.firstTick=now
      this.ticks=0
    }
    if(++this.ticks>=5){
      this.fast=true
      if(this.level===3)this.level=4
      this.clear()
    }
  }
  reset(){
    this.level=0
    this.backoff=1
    this.changes=0
    this.lastRaise=-Infinity
    this.time=0
    this.resume()
  }
  get scale(){return (this.fast?fastScales:scales)[this.level]}
  // The actual chase camera runs under the loader. On a fast panel, a
  // consistently late native view can start one or two steps down without
  // making the first second of steering repeat the same experiment.
  prime(intervals,width,height){
    if(!this.fast||this.level||intervals.length<4)return
    const late=intervals.filter(dt=>dt>8.7&&dt<80).length
    // The first submissions can fill an empty queue in consecutive
    // ticks. Look beyond that burst before calling a view sustainable.
    if(intervals.length<8?late<.7*intervals.length:late<.25*intervals.length)return
    const short=Math.min(width,height)
    if(short>=823)this.switchTo(short>=960&&late>=.375*intervals.length?2:1)
  }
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
    if(dt>(this.fast?8.7:17.5))this.slow++
    if(this.ms<windowMs||this.samples<6)return
    const mean=this.ms/this.samples
    const short=Math.min(width,height)
    // Keep at least 720 scene pixels on the shorter axis. Reserve the
    // largest reduction for displays at or above 1440p.
    const limit=this.fast&&short>=1080?(short>=1440?4:3):
      short>=1440?3:short>=960?2:short>=823?1:0
    if(mean>=(this.fast?8.6:12)&&this.slow>=Math.max(3,.075*this.samples)){
      // On large outputs, skip a stop if almost half the frames are
      // already late. Limit the jump to one stop on lighter pressure.
      const urgent=this.fast?mean>12:mean>20||limit===3&&this.slow>=.4*this.samples
      const down=Math.min(limit,this.level+(urgent?2:1))
      this.recovery=0
      if(down>this.level)this.switchTo(down)
    }else if(this.level>0){
      // A 60 Hz display cannot signal excess capacity with a faster frame.
      // Occasionally try the next level there too, backing off on failure.
      if(mean<(this.fast?8.5:12.5)&&this.slow<=1)this.recovery+=this.ms
      else if(!this.fast&&this.slow===0&&mean<17.5)this.recovery+=this.ms*.25
      else this.recovery=0
      if(this.recovery>=2600*this.backoff)this.switchTo(this.level-1)
    }
    this.clear()
  }
}
