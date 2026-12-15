import test from 'node:test'
import assert from 'node:assert/strict'
import {roadField,stoneHeight} from '../src/road-craft.js'
import {laneOffset} from '../src/network.js'

const field=(ways,parts=[])=>roadField({extent:[-6,-6,12,12],map:{ways}},parts)
const route={pts:[{x:0,z:-3,y:42},{x:0,z:9,y:43.5}]}

test('a sloping lane keeps its metric frame on both sides of each grid boundary',()=>{
  const way={route,paved:true,width:6}
  const {data,starts,nx,nz}=field([way,{...way,paved:false}])
  assert.equal(starts.length,nx*nz+1)
  assert.equal(starts.at(-1),data.length/8)
  for(let i=0;i<nx*nz;i++){
    const count=starts[i+1]-starts[i]
    assert.equal(count,i%nx<2?1:0)
    if(count){
      const row=data.slice(8*starts[i],8*starts[i+1])
      assert.deepEqual([...row],[0,-3,0,1,12,42,.125,Math.fround(laneOffset(way))])
    }
  }
})

test('one-way, narrow and ring roads have one centred pair, with no degenerate segments',()=>{
  for(const shape of [{width:6,one:true},{width:3.7},{width:5.5,ring:true}]){
    const {starts,data}=field([{...shape,paved:true,route:{pts:[route.pts[0],...route.pts]}}])
    assert.equal(starts.at(-1),6)
    for(let i=7;i<data.length;i+=8)assert.equal(data[i],0)
    assert.ok(data.every(Number.isFinite))
  }
})

test('only the kerb foot and external cobble edges enter the gutter list',()=>{
  const quad={g:{m:'cobbles',v:4},index:[0,1,2,2,3,0],
    pos:[1,42,1, 3,42,1, 3,42,3, 1,42,3]}
  const kerb={...quad,g:{m:'kerb'},uv:[0,.03,.5,.03,.5,.095,0,.095],
    pos:[1,42,4, 4,42,4, 4,42.2,4, 1,42.2,4]}
  const {starts,data}=field([],[quad,kerb,{...quad,g:{m:'render'}}])
  assert.equal(starts.at(-1),5)
  assert.deepEqual([...data.filter((_,i)=>i%8===4)].sort(),[2,2,2,2,3])
  for(let i=7;i<data.length;i+=8)assert.equal(data[i],-1)
})

test('joint recovery is periodic, with opposite lip normals and level dark stone crowns',()=>{
  const n=48,pixels=new Uint8Array(n*n).fill(98)
  for(let i=0;i<n;i++)pixels[i*n]=32
  const relief=stoneHeight(pixels,n,'setts')
  const pixel=x=>[...relief.slice(x*4,x*4+4)]
  assert.deepEqual(pixel(n/2),[128,128,0,0])
  assert.ok(pixel(0)[2]>pixel(1)[2])
  assert.equal(pixel(0)[3],255)
  assert.equal(pixel(n-1)[2],pixel(1)[2])
  assert.ok(pixel(n-1)[0]>128&&pixel(1)[0]<128)
  assert.equal(pixel(0)[1],128)
})

test('dark granite speckles away from the dressed kerb cuts stay flush',()=>{
  const n=512,green=new Uint8Array(n*n).fill(168)
  for(let y=0;y<n;y++){
    green[y*n]=85
    green[y*n+64]=85
  }
  const relief=stoneHeight(green,n,'kerb')
  assert.ok(relief[2]>0)
  assert.equal(relief[4*64+2],0)
})
