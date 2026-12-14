// A GLB in public/assets is invisible until the playable world lists it.
// Check the actual map used by the browser against the exported site geometry.
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=dirname(dirname(fileURLToPath(import.meta.url)))
const source=join(root,'blender_src')
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const which=process.argv[2]??(process.env.LANGEAIS_EXTENT==='wide'?'data/wide/release':'public/map')
const map=JSON.parse(gunzipSync(readFileSync(join(root,which,'world.json.gz'))))
const exports=readdirSync(source).filter(s=>/^quartier_.*\.json$/.test(s))
const sites=new Map((map.quarters??[]).map(q=>[q.asset,q]))
const footprints=new Set(map.buildings.map(b=>b.id))
const owners=new Set()
assert(exports.length>0,'Missing Blender site exports')
assert.equal(sites.size,map.quarters?.length,'Missing or duplicate neighbourhood in '+which)
for(const file of exports){
  const site=read(join(source,file))
  const id=site.asset
  const registered=sites.get(id)
  assert(registered,`${which} omits ${id}. Rebuild affected map layers and publish with scripts/release_map.py.`)
  for(const field of ['position','range','buildings','solids','floors']){
    assert.deepEqual(registered[field],site[field],`${which} contains stale ${id} ${field}`)
  }
  for(const n of site.buildings){
    assert(footprints.has('batiment.'+n),`Missing BD TOPO footprint ${n}`)
    assert(!owners.has(n),`Duplicate replacement of ${n}`)
    owners.add(n)
  }
  for(const suffix of ['','_lod']){
    const base='landmark_'+id+suffix
    const info=read(join(root,'qa/landmarks',base+'.json'))
    assert.equal(statSync(join(root,'public/assets',base+'.glb')).size,info.bytes,base+' size mismatch')
    assert.deepEqual(info.position,site.position,base+' origin mismatch')
    assert.deepEqual(info.buildings,site.buildings,base+' footprint mismatch')
    if(!suffix){
      assert.equal(info.solids,site.solids.length,base+' obstacle count')
      assert.equal(info.walkPlanes,site.floors.length,base+' floor count')
    }
  }
}
assert.equal(sites.size,exports.length,'Unexpected number of published neighbourhoods')
console.log(which,sites.size,'neighbourhoods and',owners.size,'replacement buildings registered')
