import * as T from 'three/webgpu'
import {attribute,normalMap,texture,uv,vec2,vec4} from 'three/tsl'

// Keep all three Blender maps, including the original colour spaces and
// channel layouts. Packing metalness into sRGB alpha rounded mip levels
// differently and darkened long-range stonework on both backends.
const regular=t=>t?.isTexture&&!t.isDataTexture&&!t.isCompressedTexture&&!t.isArrayTexture&&
  t.image?.width>0&&t.type===T.UnsignedByteType&&t.format===T.RGBAFormat&&t.matrixAutoUpdate&&
  t.channel===0&&!t.flipY&&!t.premultiplyAlpha&&t.wrapS===T.RepeatWrapping&&t.wrapT===T.RepeatWrapping&&
  t.magFilter===T.LinearFilter&&t.minFilter===T.LinearMipmapLinearFilter&&t.generateMipmaps&&
  t.offset.x===0&&t.offset.y===0&&t.rotation===0&&t.repeat.x===1&&t.repeat.y===1
function eligible(m){
  if(!regular(m.map)||!regular(m.normalMap)||!regular(m.roughnessMap)||
    m.roughnessMap!==m.metalnessMap||m.aoMap||m.bumpMap||m.displacementMap||m.envMap||m.lightMap||
    m.normalMapType!==T.TangentSpaceNormalMap||m.map.colorSpace!==T.SRGBColorSpace||
    m.normalMap.colorSpace||m.roughnessMap.colorSpace||m.color.g!==m.color.r||m.color.b!==m.color.r||
    m.metalness!==1||m.roughness!==1||m.opacity!==1)return false
  const {width,height}=m.map.image
  return width>0&&height>0&&[m.normalMap,m.roughnessMap].every(t=>
    t.image.width===width&&t.image.height===height&&t.anisotropy===m.map.anisotropy)
}

function atlas(images,name,source){
  const {width,height}=source.image
  const array=new T.DataArrayTexture(images,width,height,images.length/(4*width*height))
  array.name='Langeais · '+name+' '+width
  array.wrapS=source.wrapS;array.wrapT=source.wrapT
  array.minFilter=source.minFilter;array.magFilter=source.magFilter
  array.anisotropy=source.anisotropy
  array.colorSpace=source.colorSpace
  array.generateMipmaps=true
  array.needsUpdate=true
  return array
}

function pages(members){
  const first=members[0],{width,height}=first.map.image
  const ctx=new OffscreenCanvas(width,height).getContext('2d',{alpha:false,willReadFrequently:true})
  if(!ctx)return null
  const bytes=4*width*height
  const base=new Uint8Array(bytes*members.length)
  const detail=new Uint8Array(bytes*members.length)
  const response=new Uint8Array(bytes*members.length)
  const read=t=>{
    ctx.drawImage(t.image,0,0)
    return ctx.getImageData(0,0,width,height).data
  }
  for(const [i,m] of members.entries()){
    base.set(read(m.map),i*bytes)
    detail.set(read(m.normalMap),i*bytes)
    response.set(read(m.roughnessMap),i*bytes)
  }
  return {
    color:atlas(base,'teinte',first.map),
    detail:atlas(detail,'relief',first.normalMap),
    response:atlas(response,'matière',first.roughnessMap)
  }
}

// Both winding policies can sample the same array of images. One layer
// per set of three original maps, regardless of site, tint and face mode.
export function architecturePages(groups,heritage=false){
  const sizes=new Map(),layers=new Map()
  if(typeof OffscreenCanvas!=='function')return layers
  // Don't duplicate images still bound individually at a one-off site.
  const loose=new Set()
  for(const parts of groups.values())if(parts.length<2)loose.add(parts[0].mesh.material.map)
  for(const parts of groups.values()){
    const m=parts[0].mesh.material
    if(!eligible(m)||loose.has(m.map))continue
    // Leaded glass needs the live sky samplers instead of the masonry
    // field. Keep it independent even if more 512 px maps arrive.
    if(heritage&&m.name.endsWith(' | Plomb'))continue
    const {width,height}=m.map.image
    const key=[width,height,m.map.anisotropy].join('/')
    let size=sizes.get(key)
    if(!size)sizes.set(key,size={entries:[],rows:[]})
    let index=size.entries.findIndex(a=>a.map===m.map&&a.normalMap===m.normalMap&&a.roughnessMap===m.roughnessMap)
    if(index===-1)index=size.entries.push(m)-1
    size.rows.push({m,index})
  }
  // Bound staging memory when new landmarks are added. Small families
  // save few submissions across the two winding policies.
  let remaining=192*1024*1024
  for(const [key,{entries,rows}] of sizes){
    const {width,height}=entries[0].map.image
    const bytes=entries.length*width*height*12
    if(entries.length<5||entries.length>64||bytes>remaining)continue
    const maps=pages(entries)
    if(!maps)continue
    if(heritage)maps.kinds=entries.map(m=>m.name.split(' | ').at(-1))
    remaining-=bytes
    for(const {m,index} of rows)layers.set(m,{key,maps,index,tint:m.color.r})
  }
  return layers
}

export function mappedMaterial(source,maps){
  const m=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,source)
  m.map=m.normalMap=m.metalnessMap=m.roughnessMap=null
  m.name='Val de Loire | Parements '+maps.color.image.width
  const style=attribute('siteLayer','vec2').toVarying().setInterpolation('flat')
  const base=texture(maps.color,uv()).depth(style.x.toInt())
  const finish=texture(maps.detail,uv()).depth(style.x.toInt())
  m.colorNode=vec4(base.rgb.mul(style.y),1)
  const response=texture(maps.response,uv()).depth(style.x.toInt())
  m.metalnessNode=response.b
  m.roughnessNode=response.g
  m.normalNode=normalMap(finish,vec2(source.normalScale.x,source.normalScale.y))
  return m
}
