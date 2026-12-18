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
const frontages=['anne_flanks','saint_jean','boyer_ouest','brosse_coeur','anne_sud','saint_jean_nord',
  'anne_bout','precept_dunois','foulques_nerra']
const choices=['all','market','bike','escale','fourchine','anne',...frontages]
if(!choices.includes(target))throw Error('Choose '+choices.join(', '))
const wants=key=>target==='all'||target===key
const out=join(root,'qa/tmp',target==='anne'?'baku-pois':'')
mkdirSync(out,{recursive:true})
const cwd=mkdtempSync(join(out,'baku-'))
console.log('Baku output',cwd)
for(const file of readdirSync(source)){
  if(file.endsWith('.js'))copyFileSync(join(source,file),join(cwd,file))
}
if(wants('escale'))copyFileSync(join(root,'src/escale-layout.js'),join(cwd,'escale-layout.js'))
if(wants('bike')){
  // Keep the original frame and rack separate from the fitted bike.
  // Read the binary blob directly, including on Windows PowerShell.
  const scene=execFileSync('git',['show','v0.9.44:blender_out/landmark_piscine.blend'],
    {cwd:root,maxBuffer:32*1024*1024})
  writeFileSync(join(cwd,'landmark_piscine_copy.blend'),scene)
}

// Short local socket paths on Windows. The private runtime also isolates
// resets, snapshots and shutdown from the artist's interactive session.
const bin=process.env.BAKU_BIN?resolve(process.env.BAKU_BIN):'ba'
const session='props'+process.pid
const env={...process.env,BAKU_SESSION:session,BAKU_RUNTIME_DIR:mkdtempSync(join(tmpdir(),'cdlm-'))}
const prefix=['--session',session]
function run(...args){
  const stdout=execFileSync(bin,[...prefix,...args],{cwd,env,encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024})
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
  console.log(execFileSync(bin,[...prefix,'--version'],{cwd,env,encoding:'utf8',windowsHide:true}).trim())
  run('session.ping')
  if(wants('market')){
    build('drape.js')
    const scale=build('build_scale.js')
    if(scale.overlaps.produce||scale.overlaps.dial)throw Error('Check scale contacts')
    const scene=build('build.js')
    console.log(scene.objects,'market meshes,',scene.triangles,'triangles')
  }
  if(wants('bike'))build('build_velo.js')
  if(wants('escale')){
    const scene=build('build_escale.js')
    console.log(scene.objects,'river and campsite meshes,',scene.triangles,'triangles')
  }
  if(wants('fourchine')){
    const {glbMetrics}=build('build_fourchine_props.js')
    for(const [name,stats] of Object.entries(glbMetrics)){
      if(stats.non_manifold_edges||stats.degenerate_tris)throw Error('Check '+name)
      console.log(name,stats.triangles,'triangles')
    }
  }
  if(wants('anne')){
    const {metrics,section,wall,joint}=build('build_anne.js')
    if(section.open_chains!==0||wall.open_chains!==0||joint.gap_mm>.5)
      throw Error('Check the masonry section and terrace bearing')
    for(const [name,stats] of Object.entries(metrics)){
      if(stats.non_manifold_edges!==0||stats.degenerate_tris!==0)throw Error('Check '+name)
      console.log(name,stats.triangles,'triangles')
    }
    run('session.open','--path',join(cwd,'anne.blend'))
    const lint=run('lint','--include-static','--near-gap-mm','5','--top','300')
    writeFileSync(join(cwd,'lint.json'),JSON.stringify(lint,null,2))
    console.log('Review static contacts in lint.json',lint.errors,'errors and',lint.warnings,'warnings')
    const sheet=(id,isolate,angles)=>run('render.contact_sheet','--path',join(cwd,id+'.png'),
      '--preset','workbench','--cols','2','--tile_width','720','--tile_height','540',
      '--isolate',JSON.stringify(isolate),'--views',JSON.stringify(angles.map(([location,target,lens],i)=>
        ({label:['Hero','Macro','Profile','Ground'][i],location,target,lens}))))
    sheet('maison',['maison_*'],[
      [[-4,-6,7],[5,12,5.63],41],[[1.32,8.7,6.12],[.32,11.38,6.53],55],
      [[-8,6,6],[4,12,5.8],23],[[6,7,.35],[5.3,12,1.31],36]])
    sheet('hermine',['hermine_*','annexe_*','terrasse_*'],[
      [[9,-19,7],[.95,0,3.8],43],[[6.55,-4.45,5],[5,-.35,5.15],54],
      [[12,-6,4.2],[1,0,3.41],29],[[9.1,-3,.29],[7.2,0,.92],35]])
  }
  for(const key of frontages)if(wants(key)){
    const {metrics}=build('build_'+key+'.js')
    for(const [name,stats] of Object.entries(metrics)){
      if(stats.non_manifold_edges!==0||stats.degenerate_tris!==0)throw Error('Check '+name)
      console.log(key,name,stats.triangles,'triangles')
    }
  }
}finally{
  run('session.shutdown')
}
