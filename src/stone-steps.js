// Find the first paved edge across the full width of a flight. A road,
// interrupted walk or pronounced kink is not a suitable lower landing.
export function walkLanding(contact,at,width,run,level,count){
  if(count<3)return
  const gaps=[],heights=[]
  for(let i=0;i<=8;i++){
    const t=width*(i/8-.5)
    const sample=d=>{
      const {x,z}=at(run+d,t)
      return contact.lookup(x,z)
    }
    let lo=0,hi=.06
    while(hi<=.601&&sample(hi)?.code===1){lo=hi;hi+=.06}
    if(hi>.601||sample(hi)?.code!==4||sample(hi+.14)?.code!==4)return
    for(let j=0;j<8;j++){
      const mid=(hi+lo)/2
      if(sample(mid)?.code===1)lo=mid
      else hi=mid
    }
    const walk=sample(hi)
    if(walk?.code!==4)return
    gaps.push(hi)
    heights.push(walk.y)
  }
  const skew=gaps[8]-gaps[0],rise=(level-heights[4])/count
  if(Math.abs(skew)>.15||rise<.11||rise>.185)return
  if(gaps.some((d,i)=>Math.abs(d-gaps[0]-skew*i/8)>.004))return
  if(heights.some(y=>Math.abs(heights[4]-y)>.045))return
  // Seat the foot 5 mm into the joint. The nosing projects beyond it.
  return {extra:Math.max(...gaps)+.005,skew,rise,bed:Math.min(...heights)-.18}
}

// Keep the landing square. Distribute the extension over the lower
// courses and bury the skewed rear edge of the last one in its neighbour.
export function layFlight(put,at,u,n,{width,landing,tread,level,beds,rise,walk,cheeks}){
  const count=beds.length,cheek=cheeks?.105:0
  const going=tread+(walk?walk.extra/(count-1):0)
  for(let i=0;i<count;i++){
    const last=i===count-1,skew=last&&walk?walk.skew:0
    const depth=i?going:landing,top=level-i*rise
    const back=i?landing+(i-1)*going:0
    const bed=last&&walk?Math.min(beds[i],walk.bed):beds[i]
    function block(name,left,span,lip){
      const p=at(back+skew*left/width-Math.max(0,skew),left-width*.5)
      p.y=top+lip
      const across=u.clone().multiplyScalar(span).addScaledVector(n,skew*span/width)
      put(name,p,across,p.clone().set(0,p.y-bed,0),n.clone().multiplyScalar(depth))
    }
    block('marche',cheek,width-2*cheek,0)
    if(cheek){
      block('limon',0,cheek,.092)
      block('limon',width-cheek,cheek,.092)
    }
  }
}
