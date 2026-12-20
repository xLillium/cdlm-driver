import test from 'node:test'
import assert from 'node:assert/strict'
import {Grid} from '../src/math.js'
import {packFittings,unpackFittings} from '../src/fitting-archive.js'

function sample(){
  const cell=new Float32Array(48)
  for(let i=0;i<cell.length;i++)cell[i]=i?Math.sin(i):-0
  const groups=new Map([
    ['steps',new Map([[-6003,cell.subarray(0,32)],[70,cell.subarray(32)]])],
    ['posts',new Map([[58,cell.subarray(16)]])],
    ['empty',new Map()]
  ])
  const plots=new Grid(4)
  plots.rect(-4,1,2,5,{min:{x:-4,z:1},max:{x:2,z:5}},3.5)
  const chip={type:'scatter',leaf:false,x:1/3,y:-0,z:13.9,dx:-.34,dz:.03,length:.06,angle:Math.PI,scale:1,tone:.4}
  return {houses:{groups,plots,shrubs:[{x:1.123,z:4}],stats:{steps:3}},
    plazas:[chip,{name:'château',x:.22},{...chip,leaf:true}]}
}

test('baked placements restore ordered cells, exact float bits and clearance queries',()=>{
  const data=sample()
  const restored=unpackFittings(packFittings(data,'current'),'current')
  assert.deepEqual(restored,data)
  assert.equal(restored.houses.plots.at(3,3)[0],restored.houses.plots.at(-5,5)[0])
  assert.ok(Object.is(restored.houses.groups.get('steps').get(-6003)[0],-0))
})

test('stale or truncated fittings cannot replace the live surveys',()=>{
  const raw=packFittings(sample(),'new')
  assert.throws(()=>unpackFittings(raw,'old'),/Incompatible/)
  assert.throws(()=>unpackFittings(raw.slice(0,-16),'new'),/Incompatible/)
  assert.throws(()=>unpackFittings(raw.slice(0,2),'new'))
})

test('panel tags, shop sign rectangles and both PBR values survive the bake',()=>{
  const data=sample()
  data.panels=[{key:'French slate',base:0,tags:new Uint8Array([75,87,1,255]),
    paint:new Float32Array([-0,.127]),labels:[[.125,0,.5,.5]],apertures:{motte:2}}]
  const packed=packFittings(data,'panels')
  assert.deepEqual(unpackFittings(packed,'panels'),data)
  assert.throws(()=>unpackFittings(packed.slice(0,-4),'panels'),/Incompatible/)
  data.panels[0].paint=new Float32Array(4)
  assert.throws(()=>packFittings(data,'panels'),/Invalid panel/)
})
