import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {geometryParts,SurfaceIndex} from '../src/contact.js'
import {splitterCharts} from '../src/plaza-craft.js'
import {splitterAt} from '../src/verges.js'
import {easeKerbs} from '../src/road-craft.js'
import {splitterGrowth} from '../src/streetscape-craft.js'

test('raised pours occupy complete sidewalk triangles and growth stays behind the kerb',()=>{
  const land=geometryParts(gunzipSync(readFileSync(new URL('../public/map/land.bin.gz',import.meta.url))).buffer)
  const tiles=land.filter(({g})=>g.m==='sidewalk'&&!g.finish)
  const frames=new Set()
  for(const part of tiles){
    const {index,pos,uv}=part,original=uv.slice()
    splitterCharts(part)
    for(let i=0;i<index.length;i+=3){
      const a=index[i],frame=splitterAt(pos[3*a],pos[3*a+2])
      for(let j=i;j<i+3;j++){
        const k=index[j]
        assert.equal(splitterAt(pos[3*k],pos[3*k+2]),frame)
        if(frame){
          frames.add(frame)
          assert.ok(uv[2*k]>2047&&Math.abs(uv[2*k+1])<6)
        }else{
          assert.equal(uv[2*k],original[2*k])
          assert.equal(uv[2*k+1],original[2*k+1])
        }
      }
    }
  }
  assert.equal(frames.size,7)
  assert.equal(splitterAt(27.66,283.96),undefined)
  const contact=new SurfaceIndex(land),stage={batches:[],mats:{detail:{}}}
  splitterGrowth(stage,{contact})
  assert.equal(stage.batches.length,frames.size)
  for(const {part,obj} of stage.batches){
    assert.equal(obj.material,stage.mats.detail)
    assert.ok(part.index.every(i=>i<part.g.v))
    for(let i=0;i<part.pos.length;i+=15){
      const [x,y,z]=part.pos.subarray(i,i+3),hit=contact.lookup(x,z)
      assert.equal(hit?.code,4)
      assert.ok(hit.y>y&&hit.y-y<.007)
    }
  }
})

test('duplicated kerb lips settle together while the toe and seat remain fixed',()=>{
  const pos=new Float32Array([1,0,2, 1,.11,2, 1,.11,2, 1,.118,2.014, 1,.118,2.014, 1,.114,2.154])
  const uv=[0,.03,0,.095,0,.095,0,.099,0,.099,0,.134]
  const normal=new Int8Array([0,0,127,0, 0,0,127,0, 0,-110,63,0, 0,-110,63,0, 0,-127,0,0, 0,-127,0,0])
  const before=pos.slice()
  easeKerbs({pos,uv,normal})
  assert.equal(pos[1],before[1])
  assert.equal(pos[16],before[16])
  assert.equal(pos[4],pos[7])
  assert.equal(pos[10],pos[13])
  assert.ok(pos[4]<before[4]&&pos[4]>.108)
  assert.ok(pos[10]<before[10]&&pos[10]>pos[4])
  assert.ok(normal[9]>-110&&normal[13]<-110)
})
