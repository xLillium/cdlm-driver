import {StreetProps} from './street-props.js'

// Keep a few regulars at sheltered tables during a shower. By night
// the terrace closes once the rain sets in.
export function terraceOpen(seed,night,rain){
  return (!night||rain<.45&&seed%3===0)&&(rain<.37||seed%2===0)
}

function shoppingBag(material){
  const b=new StreetProps()
  const kraft=0xb47c48
  for(const k of [-1,1]){
    b.block(kraft,k*.084,-.266,0,.009,.268,.298)
    b.block(0x94613c,0,-.266,k*.146,.164,.269,.009)
    b.block(0x826035,k*.086,-.14,0,.01,.023,.298)
    b.block(0x6a462b,k*.044,-.058,0,.009,.157,.011,0,0,k*.46)
    b.block(0x80562e,.0,-.055,k*.06,.011,.188,.009,-k*.68)
  }
  b.block(0x57412a,0,-.36,0,.164,.073,.291)
  b.round(0x4c7438,.007,-.131,-.065,.144,.146,.143)
  b.round(0xb67632,-.018,-.054,.08,.063,.389,.072,-.144)
  b.round(0xd39747,.031,-.052,.038,.06,.353,.068,.071)
  b.block(0x425738,.09,-.26,0,.004,.086,.165)
  b.block(0xe0c797,.093,-.259,0,.003,.012,.128)
  return b.mesh('Courses · sac en papier',material)
}

function novel(material){
  const b=new StreetProps()
  b.block(0xf5edce,0,-.067,0,.039,.18,.243)
  for(const k of [-1,1])b.block(0x80342a,k*.021,-.067,0,.005,.187,.252)
  b.block(0x742f2a,0,-.067,.125,.043,.19,.008)
  b.block(0xe1b15c,.025,-.03,.024,.002,.025,.134)
  b.block(0xc99447,.025,-.066,.024,.002,.005,.097)
  return b.mesh('Roman relié',material)
}

function espresso(material){
  const b=new StreetProps()
  b.tube(0xfff6df,0,0,0,.073,.067,.073)
  b.tube(0x602f18,0,.034,0,.065,.002,.065)
  b.put(b.hoop,0xf6f0de,.038,.002,0,.051,.056,.14)
  b.tube(0xe1dbc4,0,-.035,0,.053,.008,.053)
  return b.mesh('Petit café',material)
}

export function accessories(rows,guests,scene,material){
  const templates={bag:shoppingBag(material),book:novel(material),coffee:espresso(material)}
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
  p.x+=coffee?-.054:carry==='book'?.036:.057
  if(coffee)p.y+=.002
  p.applyQuaternion(root.quaternion).add(root.position)
  item.rotation.set(coffee?.59*sip:carry==='bag'?.081*Math.sin(actor.phase*6.283):.1,
    root.rotation.y,coffee?.09*sip:.02,'YXZ')
  item.visible=true
}
