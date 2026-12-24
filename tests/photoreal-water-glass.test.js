import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {float,vec2,vec3,vec4} from 'three/tsl'
import {eavesLine,highlight,streetSky} from '../src/artisan.js'
import {GLINT_KNEE,riverColumn,riverSky,windLanes} from '../src/loire.js'
import {capillary,drySand,riverMargin,soaked} from '../src/terrain.js'
import {SKY_KNEE,SKY_PEAK} from '../src/sky-craft.js'

// Evaluate the shipped shader graph on the CPU, not a copy of its algebra.
// pow and exp reject what WGSL leaves undefined.
const list=v=>Array.isArray(v)?v:[v]
const spread=(f,...args)=>{
  const n=Math.max(...args.map(a=>list(a).length))
  const out=Array.from({length:n},(_,i)=>f(...args.map(a=>list(a).length>1?a[i]:list(a)[0])))
  return n>1?out:out[0]
}
const clamp=(x,a,b)=>Math.min(Math.max(x,a),b)
const ops={'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>{assert.notEqual(b,0,'division by zero');return a/b}}
const maths={
  max:Math.max,min:Math.min,clamp,exp:Math.exp,abs:Math.abs,sign:Math.sign,sin:Math.sin,
  oneMinus:x=>1-x,negate:x=>-x,mix:(a,b,t)=>a+(b-a)*t,
  pow:(a,b)=>{assert.ok(a>=0,'pow of a negative base');return a**b},
  smoothstep:(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
}
function value(node){
  const name=node.constructor.name
  if(node.node&&(name==='ConvertNode'||name==='VarNode'))return value(node.node)
  if(name==='SplitNode'){
    const at=[...node.components].map(c=>value(node.node)['xyzwrgba'.indexOf(c)%4])
    return at.length>1?at:at[0]
  }
  if(name==='JoinNode')return node.nodes.flatMap(n=>value(n))
  if(name==='OperatorNode')return spread(ops[node.op],value(node.aNode),value(node.bNode))
  if(name==='MathNode'){
    const args=[node.aNode,node.bNode,node.cNode].filter(Boolean).map(value)
    if(node.method==='dot')return args[0].reduce((sum,x,i)=>sum+x*args[1][i],0)
    assert.ok(maths[node.method],'Unsupported '+node.method)
    return spread(maths[node.method],...args)
  }
  assert.ok(node.value!==undefined,'Unsupported '+name)
  return node.value.toArray?node.value.toArray():node.value
}
const luma=([r,g,b])=>.2126*r+.7152*g+.0722*b
const bounded=(rgb,top)=>{for(const x of list(rgb))assert.ok(Number.isFinite(x)&&x>=0&&x<=top,'out of range: '+rgb)}
const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')

test('mirrored light is linear to the knee, monotone and ends with the sky',()=>{
  const at=rgb=>value(highlight(vec3(...rgb),SKY_KNEE,SKY_PEAK))
  const tone=[.3,.6,.85],below=at(tone)
  tone.forEach((x,i)=>assert.ok(Math.abs(below[i]-x)<1e-9))
  let previous=0
  for(let y=.01;y<4e4;y*=1.3){
    const [r,g,b]=at([y,y*.5,y*.25])
    assert.ok(r>previous&&r<=SKY_PEAK)
    assert.ok(Math.abs(g/r-.5)<1e-9&&Math.abs(b/r-.25)<1e-9,'hue moved')
    previous=r
  }
  // The former water curve ended a cloud near 1.4 whatever its radiance.
  assert.ok(at([2.5,2.5,2.5])[0]>1.8)
  assert.ok(previous>4.1)
  assert.deepEqual(at([-1,-1,-1]).map(Math.abs),[0,0,0])
})

test('a facet clears the bloom threshold under the key without passing the sky',()=>{
  const facet=lobe=>value(highlight(vec3(4.65,4.4,3.7).mul(lobe),GLINT_KNEE,SKY_PEAK))
  assert.ok(facet(.3)[0]>1.35)
  assert.ok(facet(1)[0]>2.5)
  assert.ok(facet(12)[0]<=SKY_PEAK)
  assert.deepEqual(facet(0),[0,0,0])
})

test('wind lanes leave both true slicks and fully ruffled reaches',()=>{
  const lane=(b,r=0,l=0)=>value(windLanes(vec3(r,0,b),vec3(0,0,l)))
  // One standard deviation of the shipped height channel either way.
  assert.ok(lane(-.187)<.02)
  assert.ok(lane(.187)>.98)
  let previous=-1
  for(let b=-.5;b<=.5;b+=.02){
    const x=lane(b)
    assert.ok(x>=previous&&x>=0&&x<=1)
    previous=x
  }
  // The shorter field frays an edge.
  assert.ok(lane(0,0,.2)-lane(0,0,-.2)>.3)
})

test('fallback river sky follows day, dusk, storm and night',()=>{
  const at=(dusk,night,overcast,up=0)=>value(riverSky({dusk:float(dusk),night:float(night),overcast:float(overcast)},float(up)))
  for(const dusk of [0,.5,1])for(const night of [0,.5,1])for(const overcast of [0,.5,1])for(const up of [0,.2,1])
    bounded(at(dusk,night,overcast,up),1)
  const day=at(0,0,0),high=at(0,0,0,1),gold=at(1,0,0),storm=at(0,0,1),night=at(0,1,0)
  assert.ok(day[2]>day[0]&&luma(high)<luma(day))
  assert.ok(gold[0]>2*gold[2])
  assert.ok(luma(storm)<luma(day)&&Math.max(...storm)/Math.min(...storm)<1.4)
  assert.ok(luma(night)<.03&&luma(night)>.01)
})

test('ankle-deep water is amber and the channel is a dark olive teal',()=>{
  const bed=[.24,.19,.13]
  const at=(depth,silt=0)=>{
    const {transmission,water}=riverColumn(float(depth*2.3),float(depth),float(silt))
    const t=value(transmission),w=value(water)
    bounded(t,1);bounded(w,.3)
    return w.map((x,i)=>x+(bed[i]-x)*t[i])
  }
  for(const depth of [0,.1,.2,.35]){
    const [r,g,b]=at(depth)
    assert.ok(r>g&&g>b,'cold shallows at '+depth)
  }
  const deep=at(2.6)
  assert.ok(deep[1]>deep[0]&&deep[2]>deep[0]&&deep[1]>=deep[2])
  assert.ok(luma(deep)<.06&&luma(deep)>.02)
  assert.ok(luma(at(.2))>2*luma(deep))
  for(const depth of [0,.5,4])for(const silt of [0,.5,1])at(depth,silt)
})

test('the beach dries from a saturated film through damp sand',()=>{
  const at=(fall,wet=0)=>{
    const zone=capillary(float(fall),float(0),float(wet))
    return {film:value(zone.film),damp:value(zone.damp),drift:value(zone.drift)}
  }
  let film=2,damp=2
  for(let fall=-1;fall<=1.5;fall+=.05){
    const zone=at(fall)
    assert.ok(zone.film<=film&&zone.damp<=damp&&zone.damp>=zone.film)
    bounded([zone.film,zone.damp,zone.drift],1)
    ;({film,damp}=zone)
  }
  assert.equal(at(0).film,1)
  assert.ok(at(.38).film===0&&at(.38).damp>.5)
  assert.equal(at(1.1).damp,0)
  assert.ok(at(.3,1).film>at(.3).film)
  // Wet grains are darker and more saturated, never black or brighter.
  const dry=[.5,.41,.3],wet=value(soaked(vec3(...dry)))
  dry.forEach((x,i)=>assert.ok(wet[i]<x*.75&&wet[i]>x*.4))
  assert.ok(wet[0]/wet[2]>dry[0]/dry[2])
  bounded(value(soaked(vec3(0,1,3))),1)
})

test('bright dry quartz sand keeps a physical albedo',()=>{
  // Above the capillary fringe nothing downstream darkens the grains.
  assert.equal(value(capillary(float(1.1),float(0),float(0)).damp),0)
  const at=(rgb,tone,quartz)=>value(drySand(vec3(...rgb),float(tone),float(quartz)))
  for(const texel of [0,.5,.9993,1])for(const tone of [-1.5,0,.55,1,1.5])for(const quartz of [0,.12,.24])
    bounded(at([texel,texel,texel],tone,quartz),1)
  assert.deepEqual(at([1,1,1],1,.24),[1,1,1])
  // The bound leaves ordinary sand, its tint and its flecks as calibrated.
  const tint=[1.045,1,.925]
  at([.5,.41,.3],.5,.24).forEach((x,i)=>assert.ok(Math.abs(x-[.5,.41,.3][i]*.975*tint[i]*1.24)<1e-9))
  // The shipped margin must use the bounded sand, with no gain after it.
  const body=riverMargin.toString()
  assert.match(body,/const sand\s*=\s*drySand\(/)
  assert.match(body,/const bar\s*=\s*mix\(sand,/)
})

test('glazing mirrors lit crests, a warm sunset and a neutral storm',()=>{
  const at=(cloud,ray,sun,dusk=0,overcast=0)=>
    value(streetSky(vec4(...cloud),vec3(...ray),vec3(...sun),{dusk:float(dusk),overcast:float(overcast)},float(1)))
  const noon=[-.5,.71,.5],low=[-.98,.12,.15],up=[0,.6,.8],west=[-.98,.1,.15],east=[.98,.1,-.15]
  const crest=at([1,.95,.8,.2],up,noon),base=at([1,.3,.2,.2],up,noon)
  assert.ok(luma(crest)>2&&luma(crest)>3*luma(base))
  const gold=at([0,0,0,0],west,low,1),away=at([0,0,0,0],east,low,1)
  assert.ok(gold[0]>1.3&&gold[0]>2*gold[2]&&luma(gold)>2*luma(away))
  const storm=at([1,.5,.5,.5],up,noon,0,1)
  assert.ok(Math.max(...storm)<1)
  for(const cloud of [[0,0,0,0],[1,1,1,1]])for(const ray of [[0,1,0],[0,-1,0],up,west,east])
    for(const dusk of [0,1])for(const overcast of [0,1]){
      const light=highlight(vec3(...at(cloud,ray,low,dusk,overcast)),SKY_KNEE,SKY_PEAK)
      bounded(value(light),SKY_PEAK)
    }
})

test('raking panes see over the eaves and a facing pane sees the frontage',()=>{
  for(let along=-60;along<=60;along+=2.5){
    const at=facing=>value(eavesLine(float(facing),float(along)))
    assert.ok(at(1)>.6&&at(1)<1)
    assert.ok(at(.2)<.2&&at(0)>.03&&at(0)<at(.2))
  }
})

test('the three modules add no texture binding',()=>{
  const samplers=text=>(text.match(/\b(?:texture|texture3DLevel|cubeTexture)\(/g)||[]).length
  // Sampling expressions before this wave. A new one needs a binding audit.
  assert.ok(samplers(source('loire.js'))<=10)
  assert.ok(samplers(source('artisan.js'))<=9)
  assert.ok(samplers(source('terrain.js'))<=13)
  assert.ok((source('terrain.js').match(/\btex\s*\(/g)||[]).length<=6)
})
