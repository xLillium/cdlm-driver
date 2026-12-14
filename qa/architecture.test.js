import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {prepareLandmark,SUN_LAYER} from '../src/shadows.js'
import {assembleArchitecture} from '../src/architecture.js'
import {CAPTURE_LAYER,STREET_LAYER} from '../src/survey.js'

test('multiple landmarks share stone but keep the same triangles, orientation, glazing and shadows',()=>{
  const scene=new T.Group()
  const original=[],landmarks=[]
  const map=new T.Texture()
  for(let i=0;i<3;i++){
    const root=new T.Group()
    root.position.set(-54*i,42+i,7.01)
    root.rotation.y=.283*i
    landmarks.push({name:'Site '+i,high:root})
    scene.add(root)
    for(const [name,opts] of [
      ['Stone',{map}],['Plaster',{roughness:.7+i*.1}],['Glass',{transparent:true}],
      ['Slats',{alphaTest:.32}],['Night',{emissive:0xffe6c6}]
    ]){
      const shape=new T.BoxGeometry(1,2.7,3)
      shape.clearGroups()
      const a=new Uint16Array(shape.attributes.position.count*4)
      a.fill(39721+i)
      shape.setAttribute('color',new T.BufferAttribute(a,4,true))
      const part=new T.Mesh(shape,new T.MeshStandardMaterial({vertexColors:true,...opts}))
      part.name=name
      part.material.name=root.id+' | '+name
      part.castShadow=part.receiveShadow=true
      part.position.set(1,i*.4,-3)
      part.scale.set(.8,2,1.3)
      part.rotation.x=-.8*i
      root.add(part)
      if(name==='Stone')original.push(part)
    }
    root.updateMatrixWorld(true)
    prepareLandmark(root)
  }
  const [main,capture,...other]=assembleArchitecture(scene,landmarks.reverse())
  assert.equal(other.length,0)
  assert.ok(main.layers.isEnabled(STREET_LAYER))
  assert.ok(capture.layers.isEnabled(CAPTURE_LAYER))
  assert.equal(main.geometry.attributes.position,capture.geometry.attributes.position)
  const all={intersectsBox:()=>true}
  assert.ok(main.intersectsFrustum(all))
  assert.equal(main.geometry.drawRange.count,108)
  const source=new T.Vector3(),dst=new T.Vector3(),nm=new T.Matrix3()
  for(const [i,part] of original.entries()){
    const root=landmarks[2-i].high
    assert.ok(root.children.some(m=>m.castShadow&&m.layers.isEnabled(SUN_LAYER)))
    for(const name of ['Plaster','Glass','Slats','Night'])assert.ok(root.getObjectByName(name))
    assert.equal(part.parent,null)
    const g=part.geometry
    nm.getNormalMatrix(part.matrixWorld)
    for(let k=0;k<g.index.count;k++){
      const before=g.index.getX(k),after=main.geometry.index.getX(i*g.index.count+k)
      source.fromBufferAttribute(g.attributes.position,before).applyMatrix4(part.matrixWorld)
      dst.fromBufferAttribute(main.geometry.attributes.position,after)
      assert.ok(source.distanceTo(dst)<.00001)
      source.fromBufferAttribute(g.attributes.normal,before).applyNormalMatrix(nm)
      dst.fromBufferAttribute(main.geometry.attributes.normal,after)
      assert.ok(source.distanceTo(dst)<.00001)
      for(const field of ['uv','color']){
        source.fromBufferAttribute(g.attributes[field],before)
        dst.fromBufferAttribute(main.geometry.attributes[field],after)
        assert.equal(source.x,dst.x)
        assert.equal(source.y,dst.y)
      }
    }
  }
  landmarks[1].high.visible=false
  assert.ok(capture.intersectsFrustum(all))
  assert.equal(capture.geometry.drawRange.count,72)
  assert.equal(main.geometry.drawRange.count,108)
  main.intersectsFrustum({intersectsBox:b=>b.max.x>0})
  assert.equal(main.geometry.drawRange.count,36)
})

test('shared lights, leaf cutouts and distant buildings keep their local depth meshes and view masks',async()=>{
  const {assembleDetails}=await import('../src/architecture.js')
  const scene=new T.Group(),landmarks=[],lamps=[],leaves=[],far=[]
  const map=new T.Texture()
  for(let i=0;i<3;i++){
    const high=new T.Group(),low=new T.Group()
    scene.add(high,low)
    high.position.x=low.position.x=i*119.62
    const site={high,low,name:'Block '+i}
    landmarks.push(site)
    for(const [name,opts,target] of [
      ['Lampes',{emissive:0xffd096,emissiveIntensity:.37},lamps],
      ['Rameaux',{alphaTest:.5,map},leaves],
      ['Matte',{},far]
    ]){
      const shape=new T.BoxGeometry(1,2.7,3)
      shape.clearGroups()
      if(target===far)shape.deleteAttribute('uv')
      const a=new Uint16Array(shape.attributes.position.count*4)
      a.fill(38300+i)
      shape.setAttribute('color',new T.BufferAttribute(a,4,true))
      const part=new T.Mesh(shape,new T.MeshStandardMaterial({vertexColors:true,...opts}))
      part.material.name=site.name+' | '+name
      part.castShadow=target!==lamps
      part.receiveShadow=true
      target.push(part)
      const root=target===far?low:high
      root.add(part)
    }
    for(const root of [high,low]){
      root.updateMatrixWorld(true)
      prepareLandmark(root)
    }
    low.visible=false
  }
  const sets=assembleDetails(scene,landmarks)
  assert.equal(sets.parts.length,6)
  const all={intersectsBox:()=>true}
  for(const [i,group] of [lamps,leaves,far].entries()){
    const pair=sets.parts.filter(s=>s.material.name===group[0].material.name)
    assert.equal(pair.length,2)
    assert.ok(pair[0].layers.isEnabled(STREET_LAYER))
    assert.ok(pair[1].layers.isEnabled(CAPTURE_LAYER))
    for(const object of group){
      if(i===0)assert.equal(object.parent,null)
      else{
        assert.ok(object.parent)
        assert.ok(object.castShadow)
        assert.equal(object.layers.mask,1<<SUN_LAYER)
      }
    }
    for(const mesh of pair){
      const attributes=mesh.geometry.attributes
      let base=0
      for(const [index,part] of group.entries()){
        const p=part.geometry.attributes.position
        for(let j=0;j<p.count;j++){
          assert.equal(attributes.siteFrame.getX(base+j),index)
          assert.deepEqual(new T.Vector3().fromBufferAttribute(attributes.position,base+j),
            new T.Vector3().fromBufferAttribute(p,j))
        }
        base+=p.count
      }
      if(i===0){
        lamps[0].material.emissiveIntensity=3.82
        mesh.onBeforeRender()
        assert.equal(mesh.material.emissiveIntensity,3.82)
      }
      assert.equal(mesh.intersectsFrustum(all),i!==2)
      assert.equal(mesh.geometry.drawRange.count,i===2?0:108)
    }
  }
  landmarks[1].high.visible=false;landmarks[1].low.visible=true
  for(const mesh of sets.parts){
    assert.ok(mesh.intersectsFrustum(all))
    assert.equal(mesh.geometry.drawRange.count,mesh.material.name===far[0].material.name?36:72)
  }
})


test('untextured landmark finishes share geometry only with identical face and shading policies',()=>{
  const scene=new T.Scene(),landmarks=[]
  const values=[['Iron',.69,.43],['Paint',.28,.56],['Matte',0,.85]]
  for(let i=0;i<3;i++){
    const root=new T.Group()
    root.position.set(i*20,42,0)
    for(const side of [T.FrontSide,T.DoubleSide]){
      for(const [name,metalness,roughness] of values){
        const geometry=new T.BoxGeometry()
        geometry.clearGroups()
        const colors=new Uint16Array(geometry.getAttribute('position').count*4)
        colors.fill(39721+i)
        geometry.setAttribute('color',new T.BufferAttribute(colors,4,true))
        const material=new T.MeshStandardMaterial({name:'Langeais | '+name,vertexColors:true,metalness,roughness,side})
        const mesh=new T.Mesh(geometry,material)
        mesh.receiveShadow=true
        root.add(mesh)
      }
    }
    scene.add(root)
    root.updateMatrixWorld(true)
    prepareLandmark(root)
    landmarks.push({name:'Site '+i,high:root})
  }
  const batches=assembleArchitecture(scene,landmarks)
  assert.equal(batches.length,4)
  assert.deepEqual(new Set(batches.map(b=>b.material.side)),new Set([T.FrontSide,T.DoubleSide]))
  for(const batch of batches){
    assert.equal(batch.tiles.length,9)
    const {siteFinish,uv}=batch.geometry.attributes
    assert.ok(siteFinish)
    assert.equal(uv,undefined)
    for(const [i,tile] of batch.tiles.entries()){
      const [,metalness,roughness]=values[Math.floor(i/3)]
      for(const index of tile.indices){
        assert.equal(siteFinish.getX(index),Math.fround(metalness))
        assert.equal(siteFinish.getY(index),Math.fround(roughness))
        assert.equal(batch.geometry.attributes.color.array[index*4],39721+i%3)
      }
    }
    const half={intersectsBox:b=>b.max.x<24}
    assert.ok(batch.intersectsFrustum(half))
    assert.equal(batch.geometry.drawRange.count,6*36)
  }
})

test('only identical resolution and sampler groups share architecture layers',async t=>{
  const {architecturePages,mappedMaterial}=await import('../src/architecture-maps.js')
  const old=globalThis.OffscreenCanvas
  t.after(()=>{if(old)globalThis.OffscreenCanvas=old;else delete globalThis.OffscreenCanvas})
  globalThis.OffscreenCanvas=class{
    getContext(){
      let image
      return {drawImage(i){image=i},getImageData(){return {data:image.rgba.slice()}}}
    }
  }
  const image=(n,rgba)=>{
    const map=new T.Texture({width:n,height:1,rgba:Uint8Array.from(Array(n).fill(rgba).flat())})
    map.flipY=false
    map.wrapS=map.wrapT=T.RepeatWrapping
    return map
  }
  const make=(i,n=2)=>{
    const map=image(n,[226,194,i,255])
    map.colorSpace=T.SRGBColorSpace
    const normalMap=image(n,[132,109,245,255]),roughnessMap=image(n,[250,215,i,255])
    return new T.MeshStandardMaterial({map,normalMap,metalnessMap:roughnessMap,roughnessMap,metalness:1})
  }
  const a=make(5),b=make(29),plus=a.clone(),single=make(7,4),offset=make(6),ao=make(9)
  plus.side=T.DoubleSide
  plus.color.setScalar(1.23)
  offset.map.offset.y=.125
  ao.aoMap=ao.roughnessMap
  const shared=make(32),other=shared.clone()
  const sets=[a,b,plus,single,offset,ao,make(4),make(15),make(94),shared].map(material=>Array(2).fill({mesh:{material}}))
  sets.push([{mesh:{material:other}}])
  const pages=architecturePages(sets)
  assert.equal(pages.size,6)
  for(const entry of [offset,single,ao,shared,other])assert.equal(pages.has(entry),false)
  assert.equal(pages.get(plus).tint,1.23)
  const {maps}=pages.get(a)
  assert.equal(maps,pages.get(b).maps)
  assert.equal(pages.get(plus).index,pages.get(a).index)
  assert.equal(maps.color.image.depth,5)
  assert.equal(maps.color.colorSpace,T.SRGBColorSpace)
  assert.equal(maps.response.colorSpace,T.NoColorSpace)
  assert.equal(maps.detail.colorSpace,T.NoColorSpace)
  for(const [texture,source] of [[maps.color,b.map],[maps.detail,b.normalMap],[maps.response,b.roughnessMap]]){
    assert.deepEqual(texture.image.data.slice(8,16),source.image.rgba)
    assert.equal(texture.minFilter,source.minFilter)
    assert.equal(texture.anisotropy,source.anisotropy)
  }
  const material=mappedMaterial(a,maps)
  assert.ok(material.normalNode&&material.roughnessNode&&material.metalnessNode&&material.colorNode)
  assert.equal(material.map,null)
})
