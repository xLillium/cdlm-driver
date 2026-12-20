// Corners are duplicated by UV seams, split normals and material groups in
// the colour meshes. Collapse only bit-identical depth positions. A direct
// mapped cache trades a few missed matches for bounded memory, even over
// the whole town. Writing to the compact prefix cannot affect unread data.
export function weldDepth(xyz){
  const bits=new Int32Array(xyz.buffer,xyz.byteOffset,xyz.length)
  const lookup=new Uint32Array(1<<18),mapping=new Uint32Array(xyz.length/3)
  let length=0
  for(let i=0,j=0;i<xyz.length;i+=3,j++){
    const x=bits[i],y=bits[i+1],z=bits[i+2]
    const tag=(Math.imul(x,0x91e10da5)^Math.imul(y,0x6c8e9cf5)^Math.imul(z,0xb5297a4d))>>>14
    const id=lookup[tag]-1,k=id*3
    if(id>=0&&bits[k]===x&&bits[k+1]===y&&bits[k+2]===z){
      mapping[j]=id
    }else{
      const k=3*length
      bits[k]=x;bits[k+1]=y;bits[k+2]=z
      mapping[j]=length
      lookup[tag]=++length
    }
  }
  return {points:xyz.slice(0,3*length),mapping}
}
