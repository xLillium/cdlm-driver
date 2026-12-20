import {Grid,clamp} from './math.js'

// Keep the survey's full precision. The last two columns describe the
// crown and species, while collisions use a much smaller trunk radius.
// Both the renderer and the collision grid address the same six numbers.
export class TreeSurvey {
  constructor(rows){
    if(rows instanceof Float64Array){
      this.data=rows
      this.length=rows.length/6
    }else{
      this.length=rows.length
      this.data=new Float64Array(rows.length*6)
      for(let i=0;i<rows.length;i++)this.data.set(rows[i],i*6)
    }
    this.trunks=new Trunks(this.data)
  }
  // Matches Array.at for the original rows. Render passes each own their
  // output so reflection selection cannot clobber the main camera's row.
  at(id,out=[]){
    if(id<0)id+=this.length
    if(id<0||id>=this.length)return
    const k=id*6
    for(let j=0;j<6;j++)out[j]=this.data[k+j]
    return out
  }
  *[Symbol.iterator](){
    for(let i=0;i<this.length;i++)yield this.at(i)
  }
}

class Trunks extends Grid {
  constructor(data){
    super(20)
    this.data=data
    this.points=[]
    this.pool=[]
    for(let i=0;i<data.length;i+=6){
      const x=data[i],z=data[i+1]
      this.rect(x,z,x,z,i,3.7)
    }
  }
  // The collision, camera and placement probes consume one bucket at a
  // time. Reuse its decoded points until a different bucket is requested.
  at(x,z){
    const ids=super.at(x,z),{points,pool,data}=this
    if(ids===this.previous)return points
    this.previous=ids
    for(let j=0;j<ids.length;j++){
      const k=ids[j],p=pool[j]??={x:NaN,z:NaN,y:NaN,h:NaN,r:NaN}
      p.x=data[k];p.z=data[k+1];p.y=data[k+2];p.h=data[k+3]
      p.r=clamp(data[k+4]*.059,.10,.46)
      points[j]=p
    }
    points.length=ids.length
    return points
  }
}
