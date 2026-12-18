// Input curves are station-to-station guides in each panel's own rest frame.
const {root,key}=params
const stage=root+'/qa/tmp/baku-chars/driver/'
await ba.session.open({path:stage+key+'-pattern.blend'})
const brushes=JSON.parse(fs.read('qa/tmp/baku-chars/driver/'+key+'.json'))
const changes=[]
for (const [object,strokes] of Object.entries(brushes)){
  const r=await ba.mesh.sculpt_strokes({object,space:'object',strokes,recalc_normals:true})
  if (!r.vertices_affected || r.max_displacement_mm>19) throw Error(object+' / inspect folds '+JSON.stringify(r))
  changes.push({object,n:r.strokes_applied,vertices:r.vertices_affected,mm:r.max_displacement_mm})
}
fs.write('qa/tmp/baku-chars/driver/'+key+'-strokes.json',JSON.stringify(changes,null,2))
await ba.session.save({path:stage+key+'-sculpt.blend'})
return changes
