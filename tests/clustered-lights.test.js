import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshStandardMaterial,PerspectiveCamera,Vector3 as V} from 'three/webgpu'
import {uniform} from 'three/tsl'
import {parseGlb} from '../pipeline/landmarks.mjs'
import {RoadNetwork} from '../src/network.js'
import {STREET_LAYER,CAPTURE_LAYER} from '../src/survey.js'
import {Practicals} from '../src/night-craft.js'
import {ClusteredLights,active,clusterIndex,lightBands,lightCandidates} from '../src/clustered-lights.js'
import {formFactor,ggxFit} from '../src/ltc-lights.js'
import {appendShadows,blockerGrid,blockers,blocked,sector} from '../src/practical-shadows.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))

// Read the actual high-detail Blender primitives without decoding their
// embedded textures. Preserve split normals, indices and normalized colours.
function site({asset,position,yaw}){
  const high=new Group()
  high.position.set(...position)
  high.rotation.y=yaw??0
  const {doc,bin}=parseGlb(read('public/assets/landmark_'+asset+'.glb'))
  const attr=id=>{
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
    const Type={5126:Float32Array,5123:Uint16Array,5121:Uint8Array,5125:Uint32Array}[a.componentType]
    const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]
    const offset=bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0)
    return new BufferAttribute(new Type(bin.buffer,offset,a.count*n),n,a.normalized)
  }
  for(const mesh of doc.meshes)for(const {material,indices,attributes} of mesh.primitives){
    const {name}=doc.materials[material]
    if(!/ \| (Vitrine|Lampes|Glass|Tissu|Iron|Piece|Matte)$/.test(name))continue
    const g=new BufferGeometry().setIndex(attr(indices))
    for(const [field,key] of Object.entries({POSITION:'position',NORMAL:'normal',COLOR_0:'color',TEXCOORD_0:'uv'})){
      if(field in attributes)g.setAttribute(key,attr(attributes[field]))
    }
    high.add(new Mesh(g,new MeshStandardMaterial({name})))
  }
  high.updateMatrixWorld(true)
  return {name:asset,high}
}

test('the town survey follows real glass, poster and luminaire primitives',async()=>{
  const world=JSON.parse(gunzipSync(read('public/map/world.json.gz')))
  const sites=JSON.parse(read('src/landmarks.json')).concat(world.quarters)
  let dispatches=0
  const stage={renderer:{contextNode:{value:{}},compute(){dispatches++}},camera:new PerspectiveCamera(),
    optics:{night:uniform(0),dusk:uniform(0),wetness:uniform(0)},mats:{render:{normalMap:null}},
    skylight:{sky:uniform(new V()),openness:uniform(0)}}
  const town=new Practicals(stage,world)
  for(const q of sites)town.survey(site(q))
  const {lights,walls,screens}=town.sources
  const faces=[...screens,...walls],index=blockerGrid(lights,faces)
  for(const light of lights){
    const full=[],local=[]
    appendShadows(full,light,faces)
    appendShadows(local,light,index.at(light.p.x,light.p.z))
    assert.deepEqual(local,full,light.site+' shadow sectors')
  }
  const match=(name,role)=>lights.filter(l=>l.site===name&&(l.role??l.kind)===role)
  const glass=match('fringale','conservatory')
  assert.equal(glass.length,2)
  assert.equal(glass[0].panes+glass[1].panes,13)
  assert.ok(Math.abs(glass[0].n.dot(glass[1].n))<.001)
  const roof=walls.find(w=>w.kind==='roof')
  for(const {n,p,w,h,ceiling} of glass){
    assert.ok(n.dot(p.clone().sub(roof.p))>3.7)
    assert.ok(w>7.5&&h>2.2)
    assert.ok(p.y+h/2<roof.p.y)
    assert.equal(ceiling,roof.p.y)
  }
  assert.equal(match('anglade','poster').length,4)
  assert.equal(new Set(match('anglade','poster').map(l=>l.tint.join())).size,4)
  const posters=match('anglade','poster')
  assert.equal(posters.filter(l=>l.reveal).length,2)
  for(const l of posters){
    assert.ok(l.peak>4&&l.range<=6)
    assert.ok(l.ceiling<l.p.y+l.h*.5+1.2)
    assert.ok(l.reveal?l.reveal<.3:l.range<4.5&&l.footing===2.5)
  }
  assert.equal(lights.filter(l=>l.diffuser).length,2)
  for(const s of ['anglade','mairie','gare','office'])assert.ok(match(s,'entrance').length>0)
  for(const s of ['menu','advert'])assert.equal(match('parvis',s).length,1)
  assert.equal(match('boyer','point').length,10)
  assert.equal(match('halles','point').length,16)
  const lot=match('fourchine','point')
  const fixtures=JSON.parse(read('blender_src/quartier_fourchine.json')).luminaires
  assert.equal(lot.length,fixtures.length)
  assert.deepEqual(lot.map(l=>l.p.toArray()),fixtures.map(l=>l.position))
  assert.equal(lot.filter(l=>l.k===4090&&l.range===22).length,12)
  const forecourt=lot.filter(l=>Math.hypot(l.p.x-1485.59,l.p.z+885.9)<8)
  assert.equal(forecourt.length,8)
  assert.ok(forecourt.every(l=>l.k===4070&&Math.abs(l.p.y-45.212)<.01))
  assert.equal(town.opal.count,10)
  assert.equal(town.opal.material.depthWrite,false)
  assert.equal(town.opal.material.transparent,true)
  for(const {p} of match('boyer','point'))assert.ok(!town.lamps.some(l=>l.p.distanceTo(p)<1))
  assert.equal(match('bridge','spot').length,16)
  assert.equal(match('chateau','spot').length,11)
  assert.equal(match('thiers','point').length,2)
  // Both street elevations belong to the same corner shop. The five
  // small brackets are emissive lenses, not pole-mounted street lights.
  const optician=match('brosse','shop')
  assert.equal(optician.length,3)
  assert.ok(optician.every(l=>l.k===4500))
  assert.equal(match('brosse','point').length,0)
  const hermine=match('anne','shop')
  assert.equal(hermine.length,7)
  assert.ok(hermine.every(l=>l.panes===1&&l.n.x>.82&&l.n.z>.53))
  assert.equal(hermine.filter(l=>l.n.z>.55).length,4)
  const flanks=match('anne_flanks','shop'),jean=match('saint_jean','shop')
  assert.equal(flanks.length,7)
  assert.ok(flanks.every(l=>l.n.x>.78&&l.n.z>.56))
  assert.equal(jean.length,12)
  assert.equal(jean.filter(l=>l.n.x>.91&&l.n.z<-.28).length,7)
  assert.equal(jean.filter(l=>l.n.x<-.55&&l.n.z<-.78).length,5)
  // These two rooms face away from different streets. Their shared
  // landmark pivot cannot establish the direction of either window.
  const boyer=match('boyer_ouest','shop')
  assert.equal(boyer.length,6)
  assert.equal(boyer.filter(l=>l.p.x<170&&l.n.x>.99&&l.n.z<-.12).length,3)
  assert.equal(boyer.filter(l=>l.p.x>225&&l.n.z<-.98&&l.n.x<-.17).length,3)
  // Le Pont Levis faces south-west. Les Agapes faces the château.
  const brosse=match('brosse_coeur','shop')
  assert.equal(brosse.length,4)
  assert.equal(brosse.filter(l=>l.p.x<30&&l.n.x<-.62&&l.n.z>.77).length,1)
  assert.equal(brosse.filter(l=>l.p.x>52&&l.n.x<-.97&&l.n.z>.22).length,3)
  const axa=match('anne_sud','shop'),eve=match('saint_jean_nord','shop')
  assert.equal(axa.length,2)
  assert.ok(axa.every(l=>l.n.x>.80&&l.n.z>.59))
  assert.equal(eve.length,2)
  assert.ok(eve.every(l=>l.n.x>.91&&l.n.z<-.40))
  const salon=match('anne_bout','shop'),precept=match('precept_dunois','shop')
  assert.equal(salon.length,3)
  assert.ok(salon.every(l=>l.n.x<-.65&&l.n.z<-.75))
  assert.equal(precept.length,4)
  assert.equal(precept.filter(l=>l.p.x<-30&&l.n.x>.32&&l.n.z>.94).length,2)
  // The Dunois dining room has one south-facing pane and one east-facing pane.
  assert.equal(precept.filter(l=>l.p.x>-30&&l.n.x>.28&&l.n.z>.95).length,1)
  assert.equal(precept.filter(l=>l.p.x>-30&&l.n.x>.99&&l.n.z<-.13).length,1)
  assert.equal(match('precept_dunois','point').length,1)
  assert.equal(match('foulques_nerra','point').length,2)
  const thiers=match('thiers','shop').map(l=>l.k)
  assert.equal(thiers.filter(k=>k===5400).length,3)
  assert.equal(thiers.filter(k=>k===3500).length,3)
  const displays=match('thiers','shop')
  assert.ok(displays.filter(l=>l.k===5400).every(l=>l.peak<displays.find(l=>l.k===3500).peak))
  assert.ok(match('gambetta','shop').length>40)
  assert.equal(screens.filter(b=>b.kind==='shutter').length,1)
  assert.equal(screens.filter(b=>b.kind==='parasol').length,17)
  const ground=gunzipSync(read('public/map/ground.bin.gz'))
  const net=new RoadNetwork(world,ground.buffer.slice(ground.byteOffset,ground.byteOffset+ground.byteLength))
  await town.install(net)
  const cars=screens.filter(b=>b.kind==='chassis')
  assert.equal(cars.length,world.parked.length)
  for(const car of cars){
    const {p,n,w,h}=car
    const light={p:p.clone().add(new V(0,6,0)),range:12}
    const bins=blockers(light,[car]),packed=[]
    appendShadows(packed,light,[car])
    const code=-packed[4*packed[0]+7]-2
    assert.ok(Math.abs((code%2048)/2048-.5-car.crossfall)<1/4096+1e-8)
    assert.ok(Math.abs(Math.floor(code/2048)/2048-.5-car.grade)<1/4096+1e-8)
    for(const u of [-.49,0,.49])for(const v of [-.49,0,.49]){
      const x=p.x+u*w*n.z+v*h*n.x,z=p.z-u*w*n.x+v*h*n.z
      const ray=new V(x,net.sample(x,z).y,z).sub(light.p)
      const [b]=bins[sector(ray.x,ray.z)]
      assert.ok(blocked(ray,b),'parked chassis must cover its sloping road surface')
      assert.ok(!blocked(ray.clone().setY(ray.y+.85),b),'bonnets must remain lit')
    }
  }
  const {clustered}=town
  assert.ok(clustered.counts.wall>1000)
  assert.deepEqual(['rect','point','spot'].map(k=>clustered.counts[k]),[250,152,47])
  assert.ok(clustered.counts.chassis>0)
  assert.equal(clustered.counts.rect+clustered.counts.point+clustered.counts.spot,lights.length)
  const {size,offset,data}=clustered
  assert.equal(size,lights.length+1)
  assert.equal(data.value.count,offset+size*16*9*21)
  assert.ok(data.value.array.every(Number.isFinite))
  for(const [i,l] of lights.entries()){
    const record=data.value.array.subarray(i*16,i*16+16)
    const direction=new V().fromArray(record,4)
    assert.equal(i<clustered.counts.rect,l.kind==='rect')
    const entry=Math.fround(i*64+record[3])
    assert.equal(Math.floor(entry/64),i)
    assert.ok(Math.abs(entry%64-l.range)<.002)
    assert.ok(record[12]>=lights.length*4&&record[12]<clustered.fit)
    if(l.kind==='rect'){
      assert.ok(direction.dot(l.n)>.99999)
      assert.ok(Math.abs(record[7]*2-l.w)<.00001)
      assert.ok(Math.abs(record[11]*2-l.h)<.00001)
      assert.ok(record[13]>l.p.y)
    }else if(l.kind==='spot'){
      assert.ok(direction.dot(l.axis)>.99999&&record[7]<0)
    }else assert.equal(record[7],0)
  }
  for(const [night,dusk] of [[0,0],[.0001,0],[.0001,.0001],[0,.0001]]){
    assert.equal(active(night,dusk),false)
    stage.optics.night.value=night
    stage.optics.dusk.value=dusk
    clustered.update()
  }
  assert.equal(dispatches,0)
  stage.optics.dusk.value=.00011
  clustered.update()
  assert.equal(dispatches,1)
  assert.ok(clustered.strength.value>0)
  stage.optics.dusk.value=0
  clustered.update()
  assert.equal(clustered.strength.value,0)
  assert.equal(dispatches,1)
  stage.optics.night.value=1
  clustered.update()
  assert.equal(clustered.strength.value,1)
  assert.equal(dispatches,2)
})

test('only the main forward PBR draw is extended, preserving the original irradiance and coverage',async()=>{
  const gi=uniform(new V(1,.5,.2)),getOutput=()=>{}
  const value={getOutput,getGI:input=>input}
  const camera=new PerspectiveCamera(),stage={renderer:{contextNode:{value}},camera}
  const clustered=new ClusteredLights(stage,{lights:[],walls:[],screens:[]},await ggxFit())
  assert.equal(value.getOutput,getOutput)
  assert.equal(clustered.data.access,'readOnly')
  assert.throws(()=>new ClusteredLights(stage,{lights:[{range:64}],walls:[],screens:[]},[]),RangeError)
  const material={name:'Limestone',roughness:.8,lights:true}
  const receiver=(overrides={},cam=camera)=>({material:{...material,...overrides},camera:cam})
  assert.equal(value.getGI(null,receiver()),null)
  assert.equal(value.getGI(gi,receiver({},new PerspectiveCamera())),gi)
  for(const skip of [{lights:false},{roughness:undefined},{alphaToCoverage:true},{name:'Val de Loire | Lampes'}])
    assert.equal(value.getGI(gi,receiver(skip)),gi)
  for(const m of [{},{userData:{surfaceFilm:true}},{name:'Touraine · paint'},{clearcoat:1}])
    assert.notEqual(value.getGI(gi,receiver(m)),gi)
  const code=read('src/clustered-lights.js').toString()
  assert.doesNotMatch(code,/getOutput|output\.a|lamps\.diffuse|gi\.result|debit|\.deferred|StorageTexture|textureLoad|textureStore/)
  assert.match(code,/return gi\s*\n\s*}/)
  assert.match(code,/fwidth\(/)
  assert.doesNotMatch(read('src/night-craft.js').toString(),/\b(spill|portals)\(/)
})

test('depth priming reuses only the selected opaque street triangles without any colour writes',async()=>{
  const survey=new Group(),stage={survey,renderer:{contextNode:{value:{}}},water:{}}
  const clustered=new ClusteredLights(stage,{lights:[],walls:[],screens:[]},await ggxFit())
  const surface=(props={},layer=STREET_LAYER)=>{
    const mesh=new Mesh(new BufferGeometry(),Object.assign(new MeshStandardMaterial(),props))
    mesh.layers.set(layer)
    mesh.runs={count:1}
    survey.add(mesh)
    return mesh
  }
  const opaque=surface()
  for(const skip of [{transparent:true},{alphaTest:.5},{alphaToCoverage:true},{positionNode:{}},
    {depthWrite:false},{polygonOffset:true},{maskNode:{}},{vertexNode:{}},{depthNode:{}}])surface(skip)
  surface({},CAPTURE_LAYER)
  stage.water.material=surface().material
  clustered.occluders([...survey.children])
  const group=survey.children.at(-1)
  assert.equal(clustered.depthGroup,group)
  assert.ok(group.renderOrder<opaque.renderOrder)
  assert.equal(group.children.length,1)
  const [draw]=group.children
  assert.equal(draw.geometry,opaque.geometry)
  assert.equal(draw.runs,opaque.runs)
  assert.equal(draw.layers.mask,opaque.layers.mask)
  assert.ok(draw.material.depthWrite&&!draw.material.colorWrite)
  assert.equal(draw.intersectsFrustum(),true)
  opaque.runs.count=0
  assert.equal(draw.intersectsFrustum(),false)
  opaque.runs.count=1
  opaque.visible=false
  assert.equal(draw.intersectsFrustum(),false)
  opaque.visible=true
  opaque.material.alphaToCoverage=true
  assert.equal(draw.intersectsFrustum(),false)
  opaque.material.alphaToCoverage=false
  opaque.material=new MeshStandardMaterial()
  assert.equal(draw.intersectsFrustum(),false)
})

test('16 by 9 frustum tiles stay contiguous across exponential depth slices',()=>{
  assert.equal(clusterIndex(-1,-1,.1),0)
  assert.equal(clusterIndex(1,1,1),143)
  assert.equal(clusterIndex(0,0,1.01),72)
  assert.equal(clusterIndex(-1,-1,2),3*144)
  assert.equal(clusterIndex(1,1,128),21*144-1)
  const cells=new Set()
  for(let ix=0;ix<16;ix++)for(let iy=0;iy<9;iy++)for(let k=0;k<21;k++){
    const z=2**((k+.5)/3)
    const id=clusterIndex((ix+.5)/8-1,(iy+.5)*2/9-1,z)
    assert.equal(id,ix+16*iy+144*k)
    cells.add(id)
  }
  assert.equal(cells.size,16*9*21)
})

test('camera cull keeps tangent lights in survey order across every depth slice',()=>{
  const camera=new PerspectiveCamera()
  camera.position.set(1321,53,-892)
  camera.lookAt(1240,22,-1050)
  camera.updateMatrixWorld()
  for(const focal of [{x:.7,y:1.24},{x:2.7,y:1.35}]){
    const entries=[],expected=[]
    function lamp(x,y,z,r,keep){
      const p=new V(x,y,-z).applyMatrix4(camera.matrixWorld)
      if(keep)expected.push(entries.length/16)
      entries.push(p.x,p.y,p.z,r,...Array(12).fill(0))
    }
    lamp(0,0,-12,1,false)
    lamp(0,0,-2,2,true)
    for(let i=0;i<21;i++){
      const far=2**((i+1)/3),near=i===0?0:2**(i/3)
      for(const sign of [-1,1]){
        lamp(sign*(far/focal.x+.5),0,near,.5,true)
        lamp(0,sign*(far/focal.y+.5),near,.5,true)
        lamp(sign*400,0,near,2,false)
      }
    }
    lamp(0,0,135,7,true)
    lamp(0,0,136,7,false)
    const ids=new Uint32Array(entries.length/16)
    const data=new Float32Array(entries),rows=lightBands(ids.length)
    const n=lightCandidates(data,camera.matrixWorldInverse,focal,ids,rows)
    assert.deepEqual([...ids.subarray(0,n)],expected)
    for(let i=0;i<7;i++){
      const base=i*(ids.length+1),lo=i?1<<i:0,hi=2<<i
      const list=[...rows.subarray(base+1,base+1+rows[base])]
      assert.deepEqual(list,expected.filter(id=>{
        const depth=-new V().fromArray(data,16*id).applyMatrix4(camera.matrixWorldInverse).z
        const radius=data[id*16+3]+.025
        return depth+radius>=lo&&depth-radius<=hi
      }))
    }
    data.fill(0)
    lightCandidates(data,camera.matrixWorldInverse,focal,null,rows)
    for(let i=0;i<7;i++)assert.equal(rows[i*(ids.length+1)],0)
  }
})

test('LTC integrates solid angle and clips the visible and transformed horizons',async()=>{
  const quad=(z,r=1)=>[new V(-r,-r,z),new V(r,-r,z),new V(r,r,z),new V(-r,r,z)]
  const near=formFactor(quad(1))
  assert.ok(Math.abs(near-.554126424)<1e-8)
  assert.equal(formFactor(quad(-1)),0)
  assert.equal(formFactor(quad(0)),0)
  assert.ok(formFactor(quad(1,1000))>.99999)
  assert.ok(formFactor(quad(2))<near)
  assert.ok(Math.abs(formFactor(quad(1).reverse())-near)<1e-8)
  const wall=quad(0).map(p=>new V(1,p.x,p.y))
  assert.ok(formFactor(wall)>0&&formFactor(wall)<near)
  assert.equal(formFactor(wall,[1,-3,0,1]),0)
  const data=await ggxFit()
  assert.equal(data.length,64*64*8)
  assert.ok(data.every(Number.isFinite))
  const fit=r=>data.slice(4*(64*29+r),4*(64*29+r+1))
  assert.notEqual(formFactor(quad(1),fit(12)),formFactor(quad(1),fit(57)))
})

test('the clipped LTC agrees with independent area quadrature for oblique glazing',async()=>{
  const table=await ggxFit()
  const origin=new V(.83,-.21,.34),u=new V(.38,0,-.74),v=new V(0,.84,0)
  const point=(x,y)=>origin.clone().addScaledVector(u,x).addScaledVector(v,y)
  const corners=[point(-1,-1),point(1,-1),point(1,1),point(-1,1)]
  for(const [x,y] of [[17,15],[36,25],[54,59]]){
    const i=4*(64*y+x),m=table.slice(i,i+4)
    const transform=p=>new V(p.x*m[0]+p.z*m[2],p.y,p.x*m[1]+p.z*m[3])
    const area=transform(u).cross(transform(v))
    const n=192
    let integral=0
    for(let j=0;j<n;j++)for(let k=0;k<n;k++){
      const p=point((j+.5)*2/n-1,(k+.5)*2/n-1)
      const q=transform(p)
      if(p.z>0&&q.z>0)integral+=q.z*Math.abs(q.dot(area))/q.lengthSq()**2
    }
    const reference=integral*4/(Math.PI*n*n)
    assert.ok(Math.abs(formFactor(corners,m)-reference)<.001)
  }
})

test('finite walls, shutters, roofs and parasols intersect only the emitter-receiver segment',()=>{
  const light={p:new V(),n:new V(0,0,1),range:10}
  const wall={p:new V(0,0,3),n:new V(0,0,1),kind:'wall',w:2,h:4}
  const back={...wall,p:new V(0,0,-1)}
  const front=new V(.2,0,5)
  const bins=blockers(light,[wall,back])
  const row=bins[sector(front.x,front.z)]
  assert.equal(row.length,1)
  const packed=[]
  appendShadows(packed,light,[wall,back])
  const d2=packed[4*sector(front.x,front.z)+2]
  assert.ok(d2>2.99**2&&d2<=3**2)
  assert.ok(blockers({...light,range:2},[wall]).every(row=>row.length===0))
  assert.ok(blocked(front,row[0]))
  assert.ok(!blocked(new V(0,0,3),wall))
  assert.ok(!blocked(new V(3,0,4),wall))
  assert.ok(!blocked(new V(0,4,4),wall))
  assert.ok(blocked(new V(0,0,3.04),{...wall,kind:'shutter'}))
  const roof={...wall,p:new V(0,1,1),kind:'roof',h:2}
  assert.ok(blocked(new V(0,4,3),roof))
  assert.ok(!blocked(new V(0,.5,1),roof))
  const awning={kind:'parasol',p:new V(0,-1,1),radius:1.55}
  assert.ok(blocked(new V(0,-3,3),awning))
  assert.ok(!blocked(new V(0,1,2),awning))
  assert.ok(!blocked(new V(6,-2,2),awning))
  for(let j=0;j<360;j++){
    const a=j*Math.PI/180,n=new V(Math.cos(a),0,Math.sin(a))
    const b={...wall,p:n.clone().multiplyScalar(3),n}
    const bins=blockers({...light,n:null},[b])
    for(const offset of [-.99,0,.99]){
      const ray=b.p.clone().addScaledVector(new V(n.z,0,-n.x),offset).multiplyScalar(2)
      assert.ok(bins[sector(ray.x,ray.z)].some(o=>blocked(ray,o)))
    }
  }
})

test('the oriented lower chassis blocks pavement and shallow rays but leaves bonnets lit',()=>{
  const source={p:new V(205,48,-218),range:15}
  for(let i=0;i<64;i++){
    const yaw=i*Math.PI/32,n=new V(Math.sin(yaw),0,Math.cos(yaw))
    const side=new V(n.z,0,-n.x)
    const car={p:source.p.clone().addScaledVector(n,6).add(new V(0,-4,0)),n,kind:'chassis',w:1.75,h:4}
    const bins=blockers(source,[car]),packed=[]
    const base=appendShadows(packed,source,[car])
    for(const u of [-.82,0,.82])for(const v of [-1.9,0,1.9]){
      const ray=car.p.clone().sub(source.p).addScaledVector(side,u).addScaledVector(n,v)
      const cell=sector(ray.x,ray.z)
      const [b]=bins[cell]
      assert.ok(b&&blocked(ray.clone().setY(-4.18),b))
      assert.ok(!blocked(ray.clone().setY(-3.3),b))
      assert.equal(packed[4*(base+cell)+1]-packed[4*(base+cell)],2)
      assert.equal(packed[4*packed[4*(base+cell)]+7],-2-1024-2048*1024)
      assert.ok(packed[4*(base+cell)+2]<=ray.lengthSq())
    }
    const origin=car.p.clone().addScaledVector(side,4)
    const shallow=car.p.clone().sub(origin)
    const [b]=blockers({p:origin,range:8},[car])[sector(shallow.x,shallow.z)]
    assert.ok(blocked(shallow,b))
    assert.ok(!blocked(shallow.clone().multiplyScalar(.5),b))
  }
})
