import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

// Standalone pictures for the release and the capture archive. No colour
// grading here. The full stereo pairs stay lossless for window-depth.mjs.
const [before,after]=process.argv.slice(2)
const out=process.env.QA_OUT||'public/releases/v0.6.2'
const tmp='qa/tmp/volets-frames'
mkdirSync(out,{recursive:true})
const reports=[before,after].map(path=>JSON.parse(readFileSync(join(path,'report.json'))))
const {rows}=reports[0]
assert.equal(rows.length,42)
for(const [i,row] of reports[1].rows.entries()){
  for(const k of ['id','location','quaternion','name','utc','fov','altitude'])assert.deepEqual(row[k],rows[i][k])
}
function encode(...args){
  const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{windowsHide:true,stdio:'inherit'})
  assert.equal(r.status,0)
}
for(const [dir,version] of [[before,'v0.6.1'],[after,'v0.6.2']]){
  const folder=join(tmp,version)
  mkdirSync(folder,{recursive:true})
  for(const {id} of rows){
    encode('-i',join(dir,id+'.png'),'-frames:v','1','-c:v','libwebp','-quality','90',join(folder,id+'.webp'))
  }
}
for(const id of ['roumer','soir']){
  encode('-i',join(after,id+'.png'),'-frames:v','1','-q:v','2',join(out,id+'.jpg'))
}
const inputs=['livres','comptoir','chambre','salon'].flatMap(id=>[before,after].map(dir=>join(dir,id+'-1.png')))
const filters=inputs.map((_,i)=>'['+i+':v]crop=772:988:574:46,scale=386:494:flags=lanczos[p'+i+']')
for(let i=0;i<2;i++)filters.push([0,2,4,6].map(k=>'[p'+(k+i)+']').join('')+'hstack=inputs=4[r'+i+']')
filters.push('[r0][r1]vstack=inputs=2')
encode(...inputs.flatMap(f=>['-i',f]),'-filter_complex',filters.join(';'),'-frames:v','1','-q:v','2',join(out,'details.jpg'))
console.log(rows.length*2,'WebGPU stills and 3 release plates')
