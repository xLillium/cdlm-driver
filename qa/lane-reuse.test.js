import test from 'node:test'
import assert from 'node:assert/strict'
import {track,random} from '../src/math.js'
import {joinLane} from '../src/traffic.js'
import {RoadNetwork} from '../src/network.js'

test('temporary lane poses and pitch probes equal independent queries including both ends',()=>{
  const way={id:37},points=Array.from({length:222},(_,i)=>({x:i*2,z:Math.sin(i*.18)*13,y:38+Math.sin(i*.117)*3,way}))
  const path=track(points),out={},rng=random(37)
  assert.ok(points.every(p=>!('s' in p)))
  for(const s of [-5,0,path.length,path.length+3,...path.pts.map(p=>p.s),
    ...Array.from({length:2000},()=>rng()*path.length)]){
    const offset=rng()*4-2
    const single=path.at(s,offset)
    assert.equal(path.at(s,offset,out),out)
    assert.deepEqual(out,single)
    assert.equal(path.heightAt(s),single.y)
  }
})

test('reuse the previous lane tail without shifting the start, controls or short route threshold',()=>{
  const path=track([{x:0,z:100,y:1},{x:0,z:0,y:1}])
  for(const length of [259.98,260,261,405]){
    for(const s of [96.1,97,98,98.999,99.997,100]){
      const raw=[]
      for(let i=0;i<length;i++){
        raw.push({x:i,z:0,y:0},{x:i+.001,z:.002,y:0})
      }
      raw.push({x:length,z:0,y:0})
      const onward=track(raw)
      const prev=[path.at(s),path.at(Math.min(s+2,path.length))]
      const combo=track([...prev,...onward.pts])
      const live=joinLane(path,s,raw)
      if(length<260){assert.equal(live,null);continue}
      assert.equal(live.length,combo.length)
      assert.deepEqual(live.pts,combo.pts)
      assert.deepEqual(live.edges,combo.edges)
    }
  }
})

test('in-place lane smoothing retains both neighbours and leaves source roads untouched',()=>{
  const net=Object.create(RoadNetwork.prototype)
  const way={kind:'residential',width:5.7}
  way.route=track(Array.from({length:28},(_,i)=>({x:i*3,z:Math.sin(i)*1.5,y:i*2+30,way})))
  const snap=way.route.pts.map(p=>({...p}))
  const links=[{way,from:0,to:18.8,len:18.8,direction:1},{way,from:18.8,to:78,len:59.2,direction:1}]
  const positions=net.pathSamples(links,true)
  const xforms=[]
  const at=way.route.at
  way.route.at=(s,l)=>{const p=at(s,l);xforms.push({...p});return p}
  const current=net.path(links,true)
  const k=Math.ceil(links[0].len/1.8),a=xforms[k],b=xforms[k+1]
  xforms.splice(k,2,{...b,x:(a.x+b.x)*.5,z:(a.z+b.z)*.5})
  let expected=xforms
  for(let turn=0;turn<2;turn++){
    expected=expected.map((p,i,list)=>i===0||i===list.length-1?p:
      {...p,x:(list[i-1].x+p.x*2+list[i+1].x)*.25,z:(list[i-1].z+p.z*2+list[i+1].z)*.25})
  }
  assert.deepEqual(positions,expected)
  assert.deepEqual(current.pts,track(expected).pts)
  assert.deepEqual(way.route.pts,snap)
})
