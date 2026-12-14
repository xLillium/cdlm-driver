import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

// Both sides are scene captures. No extra grading or source photography.
// A short street walk on the web, plus all thirty pairs in the archive.
const [before,after]=process.argv.slice(2)
const out=process.env.QA_OUT||'public/releases/v0.6.3'
const frames='qa/tmp/patine-frames'
const featured='cave marche soupiraux banque balcon galerie boucher halles escalier pave'.split(' ')
const versions=['v0.6.2','v0.6.3']
const reports=[before,after].map(path=>JSON.parse(readFileSync(join(path,'report.json'))))
const {rows}=reports[0]
for(const report of reports){
  assert.equal(report.rows.length,30)
  assert.equal(report.width,1920)
  assert.equal(report.height,1080)
  assert.equal(report.backend,'WebGPU')
  assert.deepEqual(report.errors,[])
  assert.deepEqual(report.warnings,[])
  for(const [i,row] of report.rows.entries()){
    for(const k of ['id','location','quaternion','name','utc','fov','altitude'])assert.deepEqual(row[k],rows[i][k])
  }
}
function encode(...args){
  const ff=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','1',
    '-filter_threads','1','-filter_complex_threads','1',...args],{windowsHide:true,stdio:'inherit'})
  assert.equal(ff.status,0)
}
mkdirSync(out,{recursive:true})
const webp=(file,q)=>['-frames:v','1','-c:v','libwebp','-quality',String(q),file]
for(const [i,path] of [before,after].entries()){
  const folder=join(frames,versions[i])
  mkdirSync(folder,{recursive:true})
  const side=i?'b':'a'
  for(const {id} of rows){
    const src=join(path,id+'.png')
    if(featured.includes(id)){
      const args=['-i',src,'-vf','scale=1536:-2:flags=lanczos',...webp(join(out,id+'-'+side+'.webp'),84)]
      if(i)args.push('-vf','scale=272:-2:flags=lanczos',...webp(join(out,id+'-s.webp'),76))
      encode(...args)
    }
    if(!process.argv.includes('--web-only'))encode('-i',src,...webp(join(folder,id+'.webp'),91))
  }
}
function pair(id,crop,label){
  const view='crop='+crop+',scale=900:-2:flags=lanczos'
  encode('-i',join(before,id+'.png'),'-i',join(after,id+'.png'),
    '-filter_complex','[0:v]'+view+'[a];[1:v]'+view+'[b];[a][b]hstack=inputs=2',
    '-frames:v','1','-q:v','2',join(out,label+'.jpg'))
}
pair('cave','1160:948:330:98','portes')
pair('boucher','1080:810:780:270','atelier')
encode('-i',join(after,'pave.png'),'-vf','scale=1440:-2:flags=lanczos','-frames:v','1','-q:v','2',join(out,'rive.jpg'))
console.log(rows.length*2,'WebGPU frames and',featured.length,'stops')
