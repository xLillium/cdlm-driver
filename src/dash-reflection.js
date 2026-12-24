import * as T from 'three/webgpu'
import {Fn,texture,positionViewDirection,normalViewGeometry,positionGeometry,
  highpModelViewMatrix,reflect,vec2,vec3,vec4,dot,smoothstep} from 'three/tsl'

// A top-down height and reflectance map of the actual dashboard. Reuse
// the two RIVE meshes after the steering wheel has been split off. Both
// are in metres, but the original GLB faces -X and the cabin faces -Z.
const width=384,height=256
export function dashboardMap(panel,cabin){
  const pixels=new Uint8Array(4*width*height)
  const colour=new T.Color()
  function draw(o,native){
    if(!o.isMesh||o.material.transparent||o.material.isShadowMaterial||!o.geometry.index)return
    if(native&&(!o.layers.isEnabled(0)||/^(01|02|13|20|22|23|24) /.test(o.material.name)))return
    const {index,attributes:{position:p,color:c}}=o.geometry
    const xyz=new Float32Array(p.count*3)
    const rgb=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      const lateral=native?-p.getZ(i):p.getX(i)
      const along=native?p.getX(i):p.getZ(i)
      xyz[3*i]=width*(lateral/1.44+.5)-.5
      xyz[3*i+1]=height*((along+.92)/.96)-.5
      xyz[3*i+2]=p.getY(i)
      colour.copy(o.material.color)
      if(c&&o.material.vertexColors){
        colour.r*=c.getX(i);colour.g*=c.getY(i);colour.b*=c.getZ(i)
      }
      colour.toArray(rgb,3*i)
    }
    const byte=x=>Math.round(255*Math.sqrt(Math.min(1,Math.max(0,x))))
    for(let i=0;i<index.count;i+=3){
      const a=3*index.getX(i),b=3*index.getX(i+1),c=3*index.getX(i+2)
      const x=xyz[a],y=xyz[a+1],u=xyz[b],v=xyz[b+1],s=xyz[c],t=xyz[c+1]
      const x1=Math.max(0,Math.ceil(Math.min(x,u,s))),x2=Math.min(width-1,Math.floor(Math.max(x,u,s)))
      const y1=Math.max(0,Math.ceil(Math.min(y,v,t))),y2=Math.min(height-1,Math.floor(Math.max(y,v,t)))
      if(x2<x1||y2<y1)continue
      const area=(u-x)*(t-y)-(v-y)*(s-x)
      if(Math.abs(area)<1e-6)continue
      for(let j=y1;j<=y2;j++)for(let k=x1;k<=x2;k++){
        const w=((k-x)*(t-y)-(j-y)*(s-x))/area,q=((u-x)*(j-y)-(v-y)*(k-x))/area
        const l=1-w-q
        if(Math.min(l,w,q)<-1e-6)continue
        const h=xyz[a+2]*l+xyz[b+2]*w+xyz[c+2]*q
        if(h<.54||h>.868)continue
        const off=4*(j*width+k),z=1+Math.round((h-.54)*254/.328)
        if(z<=pixels[off+3])continue
        for(let f=0;f<3;f++)pixels[off+f]=byte(rgb[a+f]*l+rgb[b+f]*w+rgb[c+f]*q)
        pixels[off+3]=z
      }
    }
  }
  for(const part of panel.children)draw(part,true)
  cabin.traverse(o=>draw(o,false))
  return {pixels,width,height}
}

// Trace only the inner windscreen. The original panes remain hidden from
// the driver so the solar tint is not applied twice. Preserve the road's
// alpha channel for wet reflections and the wipers drawn over the screen.
export function windscreenReflection(stage){
  const panel=stage.player.getObjectByName('RIVE_37_GT_Surface')
  const cabin=stage.player.getObjectByName('RIVE cabin')
  const glazing=panel?.children.find(o=>o.material?.name.startsWith('13 '))
  if(!glazing||!cabin)return
  const {pixels,width,height}=dashboardMap(panel,cabin)
  const map=new T.DataTexture(pixels,width,height)
  map.name='RIVE · dessus du tableau de bord'
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  const {index,attributes:{position:p,normal:n}}=glazing.geometry
  const faces=[]
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if((p.getX(a)+p.getX(b)+p.getX(c))/3<-.07&&
        Math.abs(n.getY(a)+n.getY(b)+n.getY(c))>1.3)faces.push(a,b,c)
  }
  if(!faces.length)throw Error('Missing front glazing')
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',p)
  geometry.setAttribute('normal',n)
  geometry.setIndex(faces)
  const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
    fog:false,forceSinglePass:true,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,
    blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  m.name='RIVE · reflet intérieur'
  const value=Fn(()=>{
    const eye=positionViewDirection,normal=normalViewGeometry
    const ray=vec4(reflect(eye.negate(),normal),0).mul(highpModelViewMatrix).xyz.toVar()
    const hit=y=>{
      const t=positionGeometry.y.sub(y).div(ray.y.negate().max(.08))
      const q=positionGeometry.add(ray.mul(t))
      return vec2(q.z.negate().div(1.44).add(.5),q.x.add(.92).div(.96))
    }
    const rough=texture(map,hit(.74)).level(1)
    const elevation=rough.a.mul(255).sub(1).div(254).mul(.328).add(.54)
    const at=hit(elevation)
    const texel=texture(map,at).level(1.45).toVar()
    const albedo=texel.rgb.pow2()
    const cos=dot(eye,normal).abs().saturate()
    const fresnel=cos.oneMinus().pow(5).mul(.9574).add(.0426)
    const border=at.sub(.5).abs()
    const covered=smoothstep(.011,.09,texel.a).mul(smoothstep(.46,.5,border.x.max(border.y)).oneMinus())
    const mask=smoothstep(.005,.04,positionGeometry.y.sub(elevation)).mul(smoothstep(.17,.43,ray.y.negate()))
    const sun=stage.optics.sunDir.y.max(0).mul(stage.optics.atmosphere.clouds.light)
    const open=stage.skylight.openness
    const sky=stage.coach.ambient.mul(open)
    const beam=stage.coach.light.mul(sun).mul(smoothstep(.28,.92,open))
    // The lit cluster warms the brows and the demister shelf ahead of it,
    // and its lamps leave a faint amber bloom on the glass above each pod.
    // Lengths are in metres, `q` runs across and aft. Never touch alpha.
    const dials=stage.player.userData.dialLight
    const lit=vec3(0).toVar()
    if(dials){
      const q=vec2(at.x.sub(.5).mul(1.44),at.y.mul(.96).sub(.92))
      const pod=(x,width)=>{
        const d=vec2(q.x.sub(x).div(width),q.y.add(.20).div(.13))
        return dot(d,d).negate().exp()
      }
      const bloom=pod(-.335,.21).add(pod(.074,.13).mul(.75))
      lit.assign(vec3(1,.52,.19).mul(bloom).mul(albedo.mul(3.4).add(.34)).mul(dials.glow))
    }
    return vec4(albedo.mul(sky.add(beam)).add(lit),fresnel.mul(covered).mul(mask))
  })()
  m.colorNode=value.rgb;m.opacityNode=value.a
  const mesh=new T.Mesh(geometry,m)
  mesh.name='RIVE · pare-brise'
  mesh.renderOrder=1;mesh.visible=false
  panel.add(mesh)
  return mesh
}
