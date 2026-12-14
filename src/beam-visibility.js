// Horizontal visibility from a pair of reflectors, measured in metres
// forward of the lenses. A small setback covers both lamps with one fan.
// A single row per car stores the front depth in R and the rear depth in G.
export const SAMPLES=160
export const HEAD={range:36,spread:.65,setback:1.88}
export const TAIL={range:5.2,spread:1.42,setback:.82}

export class BeamFan {
  visited=new WeakMap()
  serial=0
  begin(bytes,slot,back,origin,axis,lens){
    const {spread,setback,range}=back?TAIL:HEAD
    const sign=back?-1:1
    this.bytes=bytes
    this.offset=2*SAMPLES*slot+(back?1:0)
    this.spread=spread
    this.setback=setback
    this.range=range
    this.dx=axis.x*sign
    this.dz=axis.y*sign
    this.grade=axis.z*sign
    this.x=origin.x+this.dx*lens.x
    this.z=origin.z+this.dz*lens.x
    this.y=origin.y+lens.y
    this.serial++
    for(let i=this.offset;i<this.offset+2*SAMPLES;i+=2)bytes[i]=255
    return this
  }

  // Clip a line to the lamp and far planes, then cover only its angular
  // span. Each sample solves the ray / segment intersection analytically.
  // Project low walls only at beam height. This keeps parallel streets,
  // the levée and the road below the railway on their own levels.
  segment(x,z,u,v,base,top){
    const {dx,dz,range,spread,setback,bytes,offset}=this
    x-=this.x;z-=this.z
    let a=x*dx+z*dz,b=-x*dz+z*dx
    const da=u*dx+v*dz,db=-u*dz+v*dx
    let c=a+da,d=b+db
    if(a<0&&c<0||a>=range&&c>=range)return
    if(a<0){b-=db*a/da;a=0}
    else if(c<0){d-=db*c/da;c=0}
    if(a>range){b+=db*(range-a)/da;a=range}
    else if(c>range){d+=db*(range-c)/da;c=range}
    const left=b/(a+setback),right=d/(c+setback)
    const lo=Math.min(left,right),hi=Math.max(left,right)
    if(lo>spread||hi< -spread)return
    const scale=SAMPLES/(2*spread)
    const start=Math.max(0,Math.ceil((lo+spread)*scale-.5))
    const end=Math.min(SAMPLES-1,Math.floor((hi+spread)*scale-.5))
    const numerator=b*da-db*(a+setback)
    const slope=this.grade-.011
    for(let j=start;j<=end;j++){
      const side=(j+.5)/scale-spread
      const t=numerator/(da*side-db)-setback
      const pixel=offset+j*2
      if(!(t>=0&&t<range))continue
      const height=this.y+t*slope
      if(height<base-.08||height>top+.13)continue
      const encoded=Math.round(255*t/range)
      if(encoded<bytes[pixel])bytes[pixel]=encoded
    }
  }

  survey(grid){
    const {x,z,dx,dz,range,spread,setback,visited,serial}=this
    const w=spread*(range+setback),near=spread*setback
    const u=x+dx*range,v=z+dz*range
    const width=Math.abs(dz)*w,depth=Math.abs(dx)*w
    const i0=Math.floor(Math.min(x-near,u-width)/grid.size)
    const i1=Math.floor(Math.max(x+near,u+width)/grid.size)
    const k0=Math.floor(Math.min(z-near,v-depth)/grid.size)
    const k1=Math.floor(Math.max(z+near,v+depth)/grid.size)
    for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){
      const list=grid.buckets.get(i+k*65536)
      if(!list)continue
      for(let j=0;j<list.length;j++){
        const s=list[j]
        if(visited.get(s)===serial)continue
        visited.set(s,serial)
        const f=s.feature
        if(f.id==='Clôture')continue
        const base=f.base??-Infinity
        this.segment(s.x,s.z,s.dx,s.dz,base,f.top??(f.h!=null&&f.base!=null?base+f.h:Infinity))
      }
    }
  }

  // Paint a conservative inner footprint. The first face must receive
  // light itself. Avoid extending the shadow in front of a curved bumper.
  body(x,y,z,yaw,length,width){
    if(Math.abs(y-this.y)>3.6)return
    const u=-Math.sin(yaw),v=-Math.cos(yaw)
    const a=length*.44,b=width*.43
    const hx=u*a,hz=v*a,wx=-v*b,wz=u*b
    const x0=x-hx-wx,z0=z-hz-wz
    this.segment(x0,z0,2*hx,2*hz,y,y+1.38)
    this.segment(x0,z0,2*wx,2*wz,y,y+1.38)
    this.segment(x0+2*wx,z0+2*wz,2*hx,2*hz,y,y+1.38)
    this.segment(x0+2*hx,z0+2*hz,2*wx,2*wz,y,y+1.38)
  }
}
