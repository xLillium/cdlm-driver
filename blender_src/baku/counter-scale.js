import {Part,tone} from './forms.js'

// Keep the sculpt and all its editable finishes in the source file.
// The in-game dial omits the glass so it can join the opaque batch.
// Each component of this model is already authored at the scale's origin.
export function makeScale(objects){
  const scale=new Part('Balance')
  for(let j=0;j<objects.length;j++){
    const ob=objects[j]
    if(ob.name==='Dial_Glass')continue
    const me=ob.data,n=me.vertices.length,f=me.polygons.length,v=me.loops.length
    const xyz=new Float32Array(n*3),norm=new Float32Array(n*3)
    const indices=new Int32Array(v),sizes=new Int32Array(f),smooth=new Uint8Array(f)
    me.vertices.foreach_get('co',xyz)
    me.vertices.foreach_get('normal',norm)
    me.loops.foreach_get('vertex_index',indices)
    me.polygons.foreach_get('loop_total',sizes)
    me.polygons.foreach_get('use_smooth',smooth)
    const mat=me.materials[0],m=mat.diffuse_color,base=[m[0],m[1],m[2]]
    const first=scale.pos.length/3
    for(let i=0;i<xyz.length;i+=3){
      const nz=norm[i+2]
      // Give the turned metal rims a cool reflection above the horizon
      // and pick up the shade of the counter below the lip.
      const k=mat.metallic>.4?.66+.44*nz+.48*Math.pow(Math.sin(nz*6.4+1),8):1
      scale.point(xyz[i],xyz[i+1],xyz[i+2],tone(base,k))
    }
    for(let i=0;i<indices.length;i++)scale.ids.push(first+indices[i])
    scale.sizes.push(...sizes)
    scale.smooth.push(...smooth)
  }
  return scale
}
