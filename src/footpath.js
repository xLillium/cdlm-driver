import {Color} from 'three/webgpu'
import {random,TAU} from './math.js'

// Short, irregular fans rooted on the grass side of unpaved footways.
// The same folded blades and car clearance as the river sedges, in the
// existing instanced draw. Keep this seed independent of the Loire banks.
export function pathTufts(net,edges,lawn,blocked,{plant,reeds}){
  const rand=random(63719),hit={},tint=new Color(.72,.91,.54)
  for(const {road,walk,soil,x,y,z,u,v,len,sign} of edges){
    if(road||walk||!soil||y<55||lawn(x,z,y)<.7)continue
    if(net.contact.lookup(x+u*len*.5+v*sign*.06,z+v*len*.5-u*sign*.06,null,hit)?.code!==3)continue
    for(let d=rand()*.65;d<len;d+=.22+rand()*.78){
      const r=.067+rand()*.079,s=sign*(.073+rand()*.093)
      const a=x+u*d-v*s,b=z+v*d+u*s
      if(blocked(a,b,.025)||net.contact.lookup(a,b,null,hit)?.code!==1)continue
      plant(reeds,a,hit.y-.012,b,rand()*TAU,r,.076+rand()*.094,r*.79,tint,37)
    }
  }
}
