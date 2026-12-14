import {clamp,mix,smooth} from './math.js'

// Sample the same open hemisphere and first directional moments as the
// surface shader. Keep the existing bytes and their terrain-relative Y.
// A few dozen samples per moving eye cost less than sampling a 3D texture
// in the fragment shader of every wall, road, tree and transparent window.
export class SkyAccess {
  constructor(net,bytes){
    const [,w,h,d]=new Uint32Array(bytes,0,4)
    const [x,z,spacing,first,base,ratio]=new Float32Array(bytes,16,6)
    Object.assign(this,{net,w,h,d,x,z,spacing,first,base,log:Math.log2(ratio),
      data:new Uint8Array(bytes,40)})
  }
  tap(at,sx,sz){
    const a=this.data
    return (a[at]+((a[at+1]-128)*sx+(a[at+2]-128)*sz)*1.45)/255
  }
  plane(at,u,v,sx,sz){
    const next=at+4*this.w
    return mix(mix(this.tap(at,sx,sz),this.tap(at+4,sx,sz),u),
      mix(this.tap(next,sx,sz),this.tap(next+4,sx,sz),u),v)
  }
  opening(x,y,z,sx,sz){
    const {w,h,d}=this
    const u=clamp((x-this.x)/this.spacing,0,w-1)
    const v=clamp((z-this.z)/this.spacing,0,h-1)
    const height=y-this.net.groundAt(x,z)-this.first
    const level=Math.min(d-1,Math.log2(1+Math.max(0,height)/this.base)/this.log)
    const i=Math.min(w-2,u|0),j=Math.min(h-2,v|0),k=Math.min(d-2,level|0)
    const start=4*((k*h+j)*w+i)
    const a=this.plane(start,u-i,v-j,sx,sz)
    const b=this.plane(start+4*w*h,u-i,v-j,sx,sz)
    return smooth(.37,.95,mix(a,b,level-k))
  }
  // A low Sun disappears behind the opposite hillside before the
  // astronomical sunset. Trace three close bearings over the survey and
  // soften the transition over the angular width of the scattered light.
  ridge(eye,sun,altitude){
    let high=0
    for(let i=-1;i<=1;i++){
      const dx=sun.x-.021*i*sun.z,dz=sun.z+.021*i*sun.x
      let slope=0
      for(let d=40;d<=1200;d+=16){
        const h=this.net.groundAt(eye.x+dx*d,eye.z+dz*d)
        slope=Math.max(slope,(h-eye.y)/d)
      }
      high+=Math.atan(slope)
    }
    return smooth(-2.8,2.4,altitude-high*60/Math.PI)
  }
  // Estimate the amount of illuminated air in the forward scattering
  // lobe. Spread the samples across the street and down the solar azimuth
  // so crossing under a tree or a single balcony cannot extinguish it.
  toward(eye,sun){
    const {x:sx,z:sz}=sun
    let sum=0
    for(let d=0;d<=48;d+=6){
      const x=eye.x+sx*d,z=eye.z+sz*d,y=eye.y+d*.048
      const spread=2+d*.11
      sum+=2*this.opening(x,y,z,sx,sz)
      sum+=this.opening(x+sz*spread,y,z-sx*spread,sx,sz)
      sum+=this.opening(x-sz*spread,y,z+sx*spread,sx,sz)
    }
    return sum/36
  }
}
