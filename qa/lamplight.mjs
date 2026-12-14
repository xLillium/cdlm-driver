import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const root='public/map/',layer='lamplight.bin.gz'
const registry=JSON.parse(file('artifacts/map-release.json'))
const manifest=registry[layer],bytes=file(root+layer)
const digest=data=>createHash('sha256').update(data).digest('hex')
assert.equal(bytes.length,manifest.bytes)
assert.equal(digest(bytes),manifest.sha256)
assert.equal(manifest.inputs,registry['skyfield.bin.gz'].inputs,'Lighting archives are out of sync')
assert.equal(manifest.land,digest(file(root+'land.bin.gz')),'Rebuild the street lighting after street surface changes')
const raw=gunzipSync(bytes)
assert.equal(raw.toString('ascii',0,4),'LLM1')
const [w,h,d,x,y,z,b]=Array.from({length:7},(_,i)=>raw.readUInt32LE(4+i*4))
const [ox,oy,oz,pitch,cap]=Array.from({length:5},(_,i)=>raw.readFloatLE(32+i*4))
const base=52+w*h*d*4,brick=b+2
assert.equal(raw.length,base+4*x*y*z)
const page=(i,j,k)=>52+4*(i+w*(j+h*k))
function sample(n,i,j,k){
  const u=raw[n]*brick+i,v=raw[n+1]*brick+j,t=raw[n+2]*brick+k
  return raw.readUInt32LE(base+4*(u+x*(v+y*t)))
}
function lookup(east,height,south){
  const [a,c,e]=[east-ox,height-oy,south-oz].map(m=>Math.floor(m/pitch))
  const n=page(Math.floor(a/b),Math.floor(c/b),Math.floor(e/b))
  const rgba=sample(n,a%b+1,c%b+1,e%b+1)
  return {power:cap*((rgba&255)/255)**2,up:((rgba>>16&255)-128)/127}
}
let used=0
for(let k=0;k<d;++k)for(let j=0;j<h;++j)for(let i=0;i<w;++i){
  const n=page(i,j,k)
  if(!raw[n+3])continue
  ++used
  assert.ok(raw[n]*brick<x&&raw[n+1]*brick<y&&raw[n+2]*brick<z)
  // The interpolation shell and the first probe in the next brick must
  // match bit for bit along every seam, including a dark neighbour.
  for(let a=1;a<=b;++a)for(let t=1;t<=b;++t){
    assert.equal(sample(n,b+1,a,t),sample(page(i+1,j,k),1,a,t))
    assert.equal(sample(n,a,b+1,t),sample(page(i,j+1,k),a,1,t))
    assert.equal(sample(n,a,t,b+1),sample(page(i,j,k+1),a,t,1))
    assert.equal(sample(n,0,a,t),sample(page(i-1,j,k),b,a,t))
    assert.equal(sample(n,a,0,t),sample(page(i,j-1,k),a,b,t))
    assert.equal(sample(n,a,t,0),sample(page(i,j,k-1),a,t,b))
  }
}
assert.equal(used,manifest.cells)
const below=lookup(194,43.5,-221),above=lookup(194,49,-221)
assert.ok(below.power>1&&below.up>.7&&above.up<-.7,'Light direction at the cinema')
assert.ok(lookup(-51,50,697).up<-.5,'Aimed light at the bridge pier')
assert.ok(lookup(295,43,56).power>1,'Station forecourt')
assert.equal(lookup(120,84,-600).power,0)
console.log(manifest.lights,'sources,',manifest.patches,'bounce patches and',used,'cells with continuous borders')
