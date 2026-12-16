import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import {DepthTexture,EventDispatcher,PerspectiveCamera,Texture,Vector2} from 'three/webgpu'
import {mrt,uniform,vec4} from 'three/tsl'
import {clamp,mix,smooth} from '../src/math.js'
import {arc,reach,cavity,microHorizon,skyVisibility,multiBounce,specularVisibility} from '../src/gtao-craft.js'
import {StreetGI} from '../src/gi-craft.js'
import {primeKernels} from '../src/warmup.js'

// Evaluate the actual scalar WGSL (one colour channel for the polynomial).
function scalar(shader){
  const {code}=shader().functionNode
  const names=code.match(/\(([^)]*)\)/)[1].split(',').map(p=>p.split(':')[0])
  const ops={clamp,mix,inverseSqrt:x=>1/Math.sqrt(x),smoothstep:smooth,abs:Math.abs,cos:Math.cos,sin:Math.sin,max:Math.max,
    min:Math.min,exp2:x=>2**x,pow:Math.pow,saturate:x=>clamp(x,0,1),vec3f:x=>x}
  const body=code.slice(code.indexOf('{')+1,code.lastIndexOf('}'))
  return compileFunction(body,[...Object.keys(ops),...names]).bind(null,...Object.values(ops))
}

test('paired cosine horizons integrate the open hemisphere on tilted planes',()=>{
  const half=scalar(arc),pi=Math.PI
  for(const n of [-1.52,-.65,0,.53,1.42]){
    const open=half(-pi,n)+half(pi,n)
    assert.ok(Math.abs(open-(Math.cos(n)+n*Math.sin(n)))<1e-8)
    assert.ok(Math.abs(half(n+pi/2,n)-half(pi,n))<1e-8)
    assert.ok(Math.abs(half(n-pi/2,n)-half(-pi,n))<1e-8)
  }
  assert.equal(half(0,0),0)
  assert.ok(Math.abs(half(pi/4,0)+half(-pi/4,0)-.5)<1e-8)
})

test('finite thickness rejects a foreground post, keeping a nearby corner and fading at 2.2 m',()=>{
  const weight=scalar(reach)
  assert.equal(weight(.02,.1,.1),1)
  for(const dz of [-.6,.6,-5,20])assert.equal(weight(dz*dz+.01,dz,.1),0)
  assert.ok(weight(1,.1,.99)>weight(3,.1,1.72))
  assert.equal(weight(2.2**2,.15,2.19),0)
})

test('survey and local horizons never compound and a deep cavity retains sky',()=>{
  const blocked=scalar(cavity)
  assert.equal(blocked(0,0),0)
  assert.equal(blocked(.5,.2),blocked(.5,0))
  assert.equal(blocked(.5,.4),blocked(0,.4))
  assert.equal(blocked(.9,.9),.82)
})

test('native contact rejects coplanar slopes, back faces, silhouettes and distant taps',()=>{
  const micro=scalar(microHorizon)
  for(const nv of [.03,.42,1]){
    assert.equal(micro(0,.01,.095,5,nv),0)
    assert.equal(micro(-.04,.01,.04,5,nv),0)
    assert.equal(micro(.0008,.0004,.01,8,nv),0)
    assert.equal(micro(.22,.11,.32,5,nv),0)
    assert.equal(micro(.24,.125,.02,5,nv),0)
    assert.ok(micro(.024,.001,.012,9,nv)>.42)
  }
})

test('coverage rejects cutouts, lamps and glossy bodywork and fades both scales at range',()=>{
  const visibility=scalar(skyVisibility)
  for(const alpha of [0,.75,.78,.805,209/255]){
    assert.equal(visibility(.6,.81,alpha,10),1)
  }
  assert.equal(visibility(.6,.4,1,6),.4)
  assert.equal(visibility(.3,.6,1,6),.4)
  assert.equal(visibility(.6,.4,1,80),.7)
  assert.equal(visibility(.6,.8,1,95),1)
})

test('multi-bounce preserves warm stone chroma, neutral black and open sky',()=>{
  const tint=scalar(multiBounce)
  for(const v of [.18,.27,.54,.88,1]){
    assert.equal(tint(v,0),v)
    for(const a of [.03,.28,.59,.82]){
      assert.ok(tint(v,a)>=v&&tint(v,a)<=1+1e-8)
      assert.ok(Math.abs(tint(1,a)-1)<1e-8)
    }
  }
  assert.ok(tint(.3,.59)>tint(.3,.456)&&tint(.3,.456)>tint(.3,.303))
})

test('rough sky visibility stays bounded at grazing angles and open puddles return unity',()=>{
  const spec=scalar(specularVisibility)
  for(const nv of [0,.001,.35,1])for(const rough of [.145,.38]){
    assert.equal(spec(nv,1,rough,0,0),1)
    assert.equal(spec(nv,.18,rough,1,.04),1)
    assert.equal(spec(nv,.18,rough,0,.89),1)
    const deep=spec(nv,.18,rough,0,.04)
    assert.ok(deep>=.52&&deep<spec(nv,.6,rough,0,.04))
  }
})

test('both GTAO kernels warm before drawing, sharing the live GI grid and scratch textures',async()=>{
  const compiled=[],submitted=[],image=new EventDispatcher()
  const buffers=mrt({bounce:vec4(0)})
  const stage={renderer:{samples:4,compileComputeAsync:async nodes=>compiled.push(...nodes),
    compute:nodes=>submitted.push(nodes)},camera:new PerspectiveCamera(),skylight:{},
    optics:{night:uniform(0),lens:{kernels:[]}},wetStreet:{focal:uniform(new Vector2(1,1))}}
  image.getMRT=()=>buffers
  image.getTexture=()=>new Texture()
  image.updateBefore=()=>{}
  image.renderTarget={width:1921,height:1081,depthTexture:new DepthTexture()}
  const view={width:1921,height:1081}
  const gi=new StreetGI(stage,image,view)
  stage.optics.kernels=[...gi.kernels]
  await primeKernels(stage)
  assert.equal(submitted.length,0)
  const [horizons,filter]=compiled.slice(-2)
  assert.match(horizons.name,/GTAO horizons/)
  assert.match(filter.name,/GTAO 3x3/)
  image.updateBefore()
  assert.equal(submitted.length,1)
  assert.deepEqual([...submitted[0]],compiled)
  assert.equal(horizons.dispatchSize,compiled[0].dispatchSize)
  assert.equal(horizons.dispatchSize,filter.dispatchSize)
  assert.deepEqual(filter.dispatchSize,[121,68,1])
  assert.deepEqual([gi.result.image.width,gi.result.image.height],[961,541])
  for(const t of [gi.light,gi.guide,gi.result])assert.equal(t.generateMipmaps,false)
  view.width=1281;view.height=721
  image.updateBefore()
  assert.deepEqual(filter.dispatchSize,[81,46,1])
  assert.deepEqual([gi.result.image.width,gi.result.image.height],[961,541])
  image.dispatchEvent({type:'dispose'})
})
