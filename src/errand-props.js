import {StreetProps} from './street-props.js'

// Keep a few regulars at sheltered tables during a shower. By night
// the terrace closes once the rain sets in.
export function terraceOpen(seed,night,rain){
  return (!night||rain<.45&&seed%3===0)&&(rain<.37||seed%2===0)
}

export function accessories(rows,guests,scene,material,parts){
  // Bake each grip once. Every wearer shares its buffers and material.
  function prop(shape,name){
    const b=new StreetProps()
    b.put(shape,0xffffff,0,0,0,1,1,1)
    return b.mesh(name,material)
  }
  const templates={bag:prop(parts.Cabas,'Courses · sac en papier'),
    book:prop(parts.Livre,'Roman relié'),coffee:prop(parts.Expresso,'Petit café')}
  // The cup is smaller than the far shadow texel. Keep the table and
  // its seated guest as the casters, with the cup still receiving light.
  templates.coffee.castShadow=false
  for(const r of [...rows,...guests]){
    if(r.seat&&r.seat.seed%2===0)r.carry='coffee'
    if(!templates[r.carry])continue
    r.item=templates[r.carry].clone()
    r.item.visible=false
    scene.add(r.item)
  }
}

// Follow the palm through the animated skeleton. Do not force a second
// matrix update of the whole crowd. Gravity keeps the bag upright.
export function holdItem(r,actor,sip=0){
  const {item,carry}=r
  const p=item.position,root=actor.root
  const coffee=carry==='coffee'
  p.set(0,coffee?-.068:-.085,0)
  for(let b=actor.arms[1].hand;b&&b!==root;b=b.parent){
    p.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position)
  }
  // The thumb lies on the inside of the right palm. Keep the cover
  // under the fingers and the bag's offset handle against the palm.
  if(coffee){p.x-=.054;p.y+=.002}
  else if(carry==='book'){p.x-=.041;p.y-=.023}
  else p.x+=.032
  p.applyQuaternion(root.quaternion).add(root.position)
  item.rotation.set(coffee?.59*sip:carry==='bag'?.081*Math.sin(actor.phase*6.283):.1,
    root.rotation.y,coffee?.09*sip:.02,'YXZ')
  item.visible=true
}
