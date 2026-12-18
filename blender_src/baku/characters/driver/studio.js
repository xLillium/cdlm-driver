// Run in the isolated Baku session via build.ps1.
const {root,shot,preview}=params
const walker=shot==='walker', hero=shot==='helmet', hands=shot==='gloves'
const key=walker?'walker':'driver'
const folder=root+'/qa/tmp/baku-chars/driver/'
await ba.session.open({path:params.pattern?folder+key+'-pattern.blend':(preview?folder:root+'/blender_out/')+'vehicle_'+key+'.blend'})
const loc=(location,target,lens)=>({location,target,lens})
const target=walker?[0,0,.89]:[-.195,0,.207]
let views=walker?[[-4,0,.97],[4,0,1.01],[0,-4,1.02],[0,4,.97]].map(p=>loc(p,target,69)):
  hero?[loc([-.584,-.51,.817],[.069,0,.547],83)]:
  hands?[loc([-.918,-.383,.475],[-.094,0,.259],53)]:
  [[-1.82,-1.23,.91],[-.177,-2.14,.42],[1.39,1.31,1.05],[-1.85,1.13,.53]].map(p=>loc(p,target,60))
const name=hero?'helmet_closeup':hands?'gloves_harness_closeup':key+'_contact_sheet'
const size=hero?[1512,1256]:hands?[1540,1120]:walker?[675,1170]:[920,940]
const [tile_width,tile_height]=size.map(x=>preview?Math.round(x*.56):x)
const path=folder+(preview?'draft_':'')+name+'.png'
const r=await ba.render.contact_sheet({path,views,tile_width,tile_height,cols:walker?4:Math.min(2,views.length),
 label_position:'none',preset:preview?'workbench':'scene',device:preview?'AUTO':'GPU',samples:hero||hands?18:12})
return {path,time:r.elapsed_ms,engine:r.engine,warnings:r.warnings}
