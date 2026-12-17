// Optional Blender authoring tools. No Baku process is used by the game,
// Vite, the regular landmark bake, or CI. Leave outputs in qa/tmp for review.
import {execFileSync} from 'node:child_process'
import {copyFileSync,mkdirSync,mkdtempSync,readdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const source=join(root,'blender_src/baku')
const target=process.argv[2]??'all'
if(!['all','market','bike'].includes(target))throw Error('Use market, bike or all')
const out=join(root,'qa/tmp')
mkdirSync(out,{recursive:true})
const cwd=mkdtempSync(join(out,'baku-'))
console.log('Baku output',cwd)
for(const file of readdirSync(source)){
  if(file.endsWith('.js'))copyFileSync(join(source,file),join(cwd,file))
}
if(target!=='market'){
  // Keep the original frame and rack separate from the fitted bike.
  // Read the binary blob directly, including on Windows PowerShell.
  const scene=execFileSync('git',['show','v0.9.44:blender_out/landmark_piscine.blend'],
    {cwd:root,maxBuffer:32*1024*1024})
  writeFileSync(join(cwd,'landmark_piscine_copy.blend'),scene)
}

// Short local socket paths on Windows. The private runtime also isolates
// resets, snapshots and shutdown from the artist's interactive session.
const bin=process.env.BAKU_BIN?resolve(process.env.BAKU_BIN):'ba'
const env={...process.env,BAKU_SESSION:'props',BAKU_RUNTIME_DIR:mkdtempSync(join(tmpdir(),'cdlm-'))}
function run(...args){
  const stdout=execFileSync(bin,args,{cwd,env,encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024})
  const reply=JSON.parse(stdout)
  if(reply.error)throw Error(reply.error.message)
  return reply.result??reply
}
function build(file){
  const result=run('script',file,'--root',cwd)
  writeFileSync(join(cwd,file+'.json'),JSON.stringify(result,null,2))
  console.log(file,'OK')
  return result
}
try{
  if(target!=='bike'){
    build('drape.js')
    const scale=build('build_scale.js')
    if(scale.overlaps.produce||scale.overlaps.dial)throw Error('Check scale contacts')
    const scene=build('build.js')
    console.log(scene.objects,'market meshes,',scene.triangles,'triangles')
  }
  if(target!=='market')build('build_velo.js')
}finally{
  run('session.shutdown')
}
