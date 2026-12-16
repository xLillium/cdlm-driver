import {dist,lineSegment,track,random} from './math.js'

// The A85 has through traffic and its own physical elevation. It has no
// surveyed entrance inside the town, so it is absent from the local GPS graph.
export function addAutoroute(net,data){
  if(!data)return
  net.express=data.lanes.map(axis=>track(axis.map(([x,z,y])=>({x,z,y}))))
  for(const {ring,name,base,top} of data.solids){
    const obj={id:name,base,top}
    for(let i=0;i<ring.length;i++)net.walls.segment(lineSegment(...ring[i],...ring[(i+1)%ring.length],obj),4)
  }
  for(const side of data.sides){
    for(let i=1;i<side.length;i++){
      const [x,z,y]=side[i-1],[u,v,h]=side[i]
      net.walls.segment(lineSegment(x,z,u,v,{id:'A85',base:Math.min(y,h)-.88,top:Math.max(y,h)+1.08}),4)
    }
  }
}

export function throughTraffic(net){
  const lanes=net.express??[]
  const cars=[],rng=random(85)
  for(const path of lanes){
    for(let lane=0;lane<=1;lane++){
      const speed=lane?32.8:25.85
      let place=51+rng()*160
      while(place<path.length-47){
        const id=rng()<.25?'van':rng()<.34?'estate':rng()<.56?'city':'traffic'
        const colors=[0xc9cbc5,0xfcf7ed,0x434956,0x2a3644,0x8c212b,0x102336,0xb7b5ae]
        cars.push({path,place,id,offset:lane?-1.69:1.64,speed,active:true,brake:0,steer:0,
          paint:id==='van'?0xe9e9e9:colors[Math.floor(rng()*colors.length)]})
        place+=(lane?430:198)*(.59+rng()*.82)
      }
    }
  }
  const visible=[],position={}
  return (time,focus,enabled)=>{
    if(!enabled||focus.z> -673){visible.length=0;return visible}
    let count=0
    for(const obj of cars){
      const {path,offset}=obj
      const s=(obj.place+time*obj.speed)%path.length
      const p=path.at(s,offset,position)
      if(dist(p,focus)>227)continue
      obj.x=p.x;obj.z=p.z;obj.y=p.y;obj.yaw=p.yaw
      obj.pitch=Math.atan2(path.heightAt(s+1.6)-path.heightAt(s-1.6),3.2)
      visible[count++]=obj
    }
    visible.length=count
    return visible
  }
}
