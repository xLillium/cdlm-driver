import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'

export const fittingSources=[
  'landmarks.json','plaza-craft.js','residential-craft.js','streetscape-craft.js',
  'planting.js','roof-seams.js','gateway.js','terrain.js','network.js','contact.js',
  'tree-survey.js','math.js','landmark-streams.js','fitting-archive.js',
  'grass.js','road-craft.js','stone-steps.js','vehicles.js',
  'architecture.js','architecture-maps.js','commerce-craft.js','civic-craft.js','heritage-craft.js'
]

// Bind the bake to its survey inputs. Normalise source line endings for
// builds from a Windows checkout and on the production Linux builder.
export function fittingRevision(root='.'){
  const hash=createHash('sha256')
  for(const name of fittingSources)hash.update(readFileSync(join(root,'src',name),'utf8').replaceAll('\r\n','\n'))
  for(const dir of ['map','assets']){
    const base=join(root,'public',dir)
    for(const name of readdirSync(base).sort()){
      if(dir==='map'?!name.endsWith('.gz')||name==='fittings.bin.gz':
        !name.startsWith('landmark_')&&!['palissage.glb','passage.glb','woodland.glb'].includes(name))continue
      hash.update(name).update(readFileSync(join(base,name)))
    }
  }
  return hash.digest('hex').slice(0,20)
}
