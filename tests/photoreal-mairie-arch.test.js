import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseGlb} from '../pipeline/landmarks.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
// Budget from the original exports, independent of regenerated Blender reports.
for(const [site,hero,lod] of [['pellet',141526,18066],['mairie',38538,4154]]){
  for(const low of [false,true]){
    const name='landmark_'+site+(low?'_lod':'')
    test(name+' retains the surveyed pivot, material batches and geometry budget',()=>{
      const {doc,bin}=parseGlb(read('public/assets/'+name+'.glb'))
      const report=JSON.parse(read('qa/landmarks/'+name+'.json'))
      assert.deepEqual(doc.nodes,[{mesh:0,name}])
      assert.equal(doc.meshes.length,1)
      const parts=doc.meshes[0].primitives
      assert.equal(parts.length,low?1:site==='pellet'?14:13)
      assert.deepEqual(parts.map(p=>doc.materials[p.material].name).sort(),[...report.materials].sort())
      assert.equal(doc.images?.length??0,report.embeddedMaps)
      for(const v of doc.bufferViews)assert.ok((v.byteOffset??0)+v.byteLength<=bin.length)
      let triangles=0
      const positions=[]
      for(const p of parts){
        const index=doc.accessors[p.indices],a=p.attributes
        const pos=doc.accessors[a.POSITION]
        positions.push(pos)
        assert.equal(p.mode??4,4)
        assert.equal(index.count%3,0)
        triangles+=index.count/3
        for(const attribute of [a.NORMAL,a.COLOR_0,...(low?[]:[a.TEXCOORD_0])]){
          assert.equal(doc.accessors[attribute].count,pos.count)
        }
      }
      assert.ok(triangles>0&&triangles<=(low?lod*1.05:hero*1.4),String(triangles))
      // Blender's metre coordinates become (X,Z,-Y) in glTF.
      const [x,y,z]=report.minXYZ,[u,v,w]=report.maxXYZ
      assert.deepEqual([0,1,2].map(i=>Math.min(...positions.map(p=>p.min[i]))),[x,z,-v])
      assert.deepEqual([0,1,2].map(i=>Math.max(...positions.map(p=>p.max[i]))),[u,w,-y])
    })
  }
}
