import {clamp} from './math.js'

// Sweep the camera's near-plane clearance against a vertical segment with
// round ends. Clip the query interval to the feature's actual height first.
// The return value is the first fraction of the boom that would touch it.
function cylinder(x,z,u,v,rr,lo,hi) {
  const approach=x*u+z*v
  const square=u*u+v*v
  const delta=approach*approach-square*(x*x+z*z-rr)
  if(delta<=0||square<1e-12)return hi
  const hit=(-approach-Math.sqrt(delta))/square
  return hit>=lo&&hit<hi?hit:hi
}

export function contact(px,pz,u,v,x,z,dx,dz,length,radius,lo,hi){
  // Coordinates in this segment's tangent/normal frame, with its start at 0.
  x=px-x;z=pz-z
  const along=(x*dx+z*dz)/length,across=(x*dz-z*dx)/length
  const du=(u*dx+v*dz)/length,dv=(u*dz-v*dx)/length
  const t=along+du*lo,n=across+dv*lo
  const end=t-clamp(t,0,length),rr=radius*radius
  if(n*n+end*end<=rr){
    // A walker can start just inside our clearance. Allow a move away.
    return lo>0||n*dv+end*du<0?lo:hi
  }
  if(Math.abs(n)>radius&&Math.abs(dv)>1e-9){
    const time=((n>0?radius:-radius)-across)/dv
    if(time>=lo&&time<hi){
      const at=along+time*du
      if(at>=0&&at<=length)return time
    }
  }
  if(t<0||along+du*hi<0)hi=cylinder(along,across,du,dv,rr,lo,hi)
  if(t>length||along+du*hi>length)hi=cylinder(along-length,across,du,dv,rr,lo,hi)
  return hi
}

function boundary(from,u,dy,v,s,gap,hi){
  if(s.len<1e-7)return hi
  const f=s.feature
  const min=(f.base??-Infinity)-.17-from.y,max=(f.top??(f.h!=null?f.base+f.h:Infinity))+.17-from.y
  let lo=0
  if(min>0){if(dy<=min)return hi;lo=min/dy}
  if(max<0){if(dy>=max)return hi;lo=max/dy}
  if(lo>=hi)return hi
  const limit=dy>max?Math.min(hi,max/dy):dy<min?Math.min(hi,min/dy):hi
  if(limit<=lo)return hi
  const at=contact(from.x,from.z,u,v,s.x,s.z,s.dx,s.dz,s.len,gap+(f.radius||0),lo,limit)
  return at<limit?at:hi
}

// Walls and trunks occupy grid cells padded by at least 3.7 m, so a
// 5.7 m step still leaves room for both the trunk and the camera radius.
export function boomReach(net,from,to,gap=.3,traffic=null){
  const u=to.x-from.x,v=to.z-from.z,dy=to.y-from.y
  const steps=Math.max(1,Math.ceil(Math.sqrt(u*u+v*v)/5.7))
  const {walls,trees}=net
  let hi=1,wKey,tKey
  for(let i=0;i<=steps&&i-1<hi*steps;i++){
    const x=from.x+u*i/steps,z=from.z+v*i/steps
    const key=walls.key(x,z)
    if(key!==wKey){
      wKey=key
      const list=walls.buckets.get(key)
      if(list)for(let j=0;j<list.length;j++){
        const s=list[j]
        if(s.feature.id!=='bridge')hi=boundary(from,u,dy,v,s,gap,hi)
      }
    }
    const group=trees?.key(x,z)
    if(group===tKey)continue
    tKey=group
    const trunks=trees.buckets.get(group)
    if(!trunks)continue
    for(let j=0;j<trunks.length;j++){
      const p=trunks[j],dx=from.x-p.x,dz=from.z-p.z
      const at=cylinder(dx,dz,u,v,(p.r+gap)**2,0,hi)
      const y=from.y+at*dy-p.y
      if(y>-.13&&y<p.h)hi=at
    }
  }
  if(traffic)for(let i=0;i<traffic.length;i++){
    const car=traffic[i]
    if(!car.active||Math.abs(car.x-from.x)>14||Math.abs(car.z-from.z)>14)continue
    const van=car.id==='van'
    const half=van?1.67:1.26
    const dx=Math.sin(car.yaw)*half,dz=Math.cos(car.yaw)*half
    const at=contact(from.x,from.z,u,v,car.x-dx,car.z-dz,2*dx,2*dz,2*half,gap+(van?1:.91),0,hi)
    const y=from.y+at*dy-car.y
    if(y>-.15&&y<(van?2.59:1.82))hi=at
  }
  return hi
}
