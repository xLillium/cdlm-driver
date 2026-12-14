import assert from 'node:assert/strict'
import {loadMap} from './map.mjs'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const net=loadMap(),channels=net.map.waters.filter(row=>row.openChannel)
assert.equal(channels.length,1)
const branch=channels[0]
assert.deepEqual(branch.osm,[184420952,314444998])
assert.equal(branch.openChannel.length,2)
assert.equal(branch.h,net.map.channelLevel)

// Follow both centrelines, including each crossing. A broad-phase water
// sample alone can incorrectly reset a car travelling across the bridge.
let water=0,under=0,road=0
for(const line of branch.openChannel){
  let reach=0
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],[u,v]=line[i]
    const len=Math.hypot(u-x,v-z),steps=Math.ceil(len*2)
    reach+=len
    for(let j=0;j<steps;j++){
      const a=x+(u-x)*j/steps,b=z+(v-z)*j/steps
      const q=net.sample(a,b)
      if(q.asphalt||q.bridge){
        assert.ok(!q.wet&&q.y>branch.h+.72)
        under++
      }else{
        assert.ok(q.wet&&q.y<branch.h,'Dry streambed at '+a+', '+b)
        water++
      }
    }
  }
  assert.ok(reach>95)
}
assert.ok(under>=12&&water>780)
for(const id of [345784971,345784972,345784973,178117652]){
  const way=net.byId.get(id)
  const {route}=way
  for(let s=0;s<route.length;s+=.2){
    const p=route.at(s)
    for(const w of [-.85,0,.85]){
      const q=net.sample(p.x+w*Math.cos(p.yaw),p.z-w*Math.sin(p.yaw))
      assert.ok(!q.wet&&q.asphalt&&!q.curb)
      assert.ok(Math.abs(q.y-p.y)<(way.deck?.kind==='stone'?.005:.045))
      road++
    }
  }
}
// Check the compressed in-game root transforms, including the clusters
// whose LiDAR peaks were over the water. Use the actual indexed terrain.
const which=process.env.LANGEAIS_EXTENT==='wide'?'data/wide/release':'public/map'
const read=id=>gunzipSync(readFileSync(new URL('../'+which+'/'+id+'.bin.gz',import.meta.url)))
const support={tree:0,planting:0,meadow:0,coppice:0}
function root(label,x,y,z){
  if(x < -301 || x > -8 || z < -98 || z > -26 || net.water[net.index(x,z)]!==4)return
  const p=net.contact.lookup(x,z)
  if(p?.code!==1)return
  assert.ok(p.y>branch.h&&Math.abs(p.y-y)<.09,label+' at '+x+', '+z+' has base '+y+' on '+p.y)
  support[label]++
}
for(const [x,z,y] of net.map.trees)root('tree',x,y,z)
const file=read('planting')
const rows=new Float32Array(file.buffer,file.byteOffset,file.byteLength/4)
for(let i=0;i<rows.length;i+=10)root('planting',rows[i],rows[i+1],rows[i+2])
for(const layer of ['meadow','coppice']){
  const data=read(layer)
  const props=new Uint16Array(data.buffer,data.byteOffset,data.byteLength/2)
  for(let i=0;i<props.length;i+=6){
    const x=props[i]*.1+net.extent[0]
    if(x>=-301&&x<=-8)root(layer,x,props[i+1]*.01,props[i+2]*.1+net.extent[1])
  }
}
assert.ok(support.tree>15&&support.meadow>600)
console.log('Douve',water,'stream tests,',under,'under crossings,',road,'dry pavement samples and planted roots',support)
