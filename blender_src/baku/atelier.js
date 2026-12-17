// Sections, fittings and cordage. All dimensions in Blender metres.
import {Part,tone,rgb,tau} from './forms.js'
const {cos,sin,hypot,abs}=Math
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const d=hypot(...a);if(d<1e-8)throw Error('Invalid section');return a.map(t=>t/d)}
const direction=(a,b)=>unit(a.map((x,j)=>b[j]-x))
export const dark=rgb(0x272723),rope=rgb(0xb99058),cream=rgb(0xeee1be)
export const bronze=rgb(0xb47c3e),oak=rgb(0x98603a),iron=rgb(0x343b3c)

// Parallel transport keeps a tube's section continuous across vertical bends.
export function tube(p,pts,r,col,n=7,smooth=true){
  let x
  const rings=pts.map((o,i)=>{
    const t=direction(pts[Math.max(0,i-1)],pts[Math.min(pts.length-1,i+1)])
    const v=x?unit(cross(t,x)):unit(cross(t,abs(t[0])<.9?[1,0,0]:[0,1,0]))
    x=cross(v,t)
    const w=Array.isArray(r)?r[i]:r
    return p.ring(n,a=>{
      const c=cos(a),s=sin(a)
      return [...o.map((k,j)=>k+w*(x[j]*c+v[j]*s)),tone(col,.93+.13*(x[2]*c+v[2]*s))]
    })
  })
  p.loft(rings,smooth)
}

export function lathe(p,x,y,z,profile,color,n=12){
  p.loft(profile.map(([h,r,k=1])=>p.ring(n,a=>[x+r*cos(a),y+r*sin(a),z+h,tone(color,k)])))
}

export function sag(p,a,b,drop,r,col,count=9){
  const pts=[]
  for(let i=0;i<=count;i++){
    const t=i/count
    pts.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])-4*drop*t*(1-t)])
  }
  tube(p,pts,r,col,5)
}

export function hoop(p,x,y,z,R,r,col,vertical=false,n=20){
  const rings=[]
  for(let i=0;i<n;i++){
    const a=tau*i/n,c=cos(a),s=sin(a)
    const dye=typeof col==='function'?col(i):col
    rings.push(p.ring(6,b=>{
      const d=R+r*cos(b),e=-r*sin(b)
      return vertical?[x+d*c,y-e,z+d*s,dye]:[x+d*c,y+d*s,z+e,dye]
    }))
  }
  p.loft(rings,true,true)
}

// A closed stack of sections normal to X. Pairs in the YZ plane run
// counter-clockwise from the lower left. Keep each side seam sharp.
export function rail(p,profile,color){
  p.loft(profile.map(([x,y,z,dy,dz])=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
    p.point(x,y+dy*u,z+dz*v,tone(color,v>0?1:.73)))),false)
}

// Make a reusable local piece in place, then transform just its points.
export function place(p,x,y,z,a,build){
  const start=p.pos.length,c=cos(a),s=sin(a)
  build()
  for(let i=start;i<p.pos.length;i+=3){
    const u=p.pos[i],v=p.pos[i+1]
    p.pos[i]=x+c*u-s*v;p.pos[i+1]=y+s*u+c*v;p.pos[i+2]+=z
  }
}

// Metric grain per face, along the longest timber axis. Reserve a
// constant UV off the tile for painted steel, glass and canvas.
function boards(mesh,p){
  const uv=new Float32Array(p.ids.length*2)
  let first=0
  for(const n of p.sizes){
    const j=4*p.ids[first],r=p.color[j],g=p.color[j+1],b=p.color[j+2]
    const wood=r>g*1.35&&g>b*1.4&&r<g*4.85&&r>.037
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
    for(let i=first;i<first+n;i++){
      const index=3*p.ids[i]
      for(let d=0;d<3;d++){
        lo[d]=Math.min(lo[d],p.pos[index+d])
        hi[d]=Math.max(hi[d],p.pos[index+d])
      }
    }
    const span=hi.map((v,k)=>v-lo[k])
    const [long,wide]=[0,1,2].sort((a,b)=>span[b]-span[a])
    for(let i=first;i<first+n;i++){
      const index=3*p.ids[i]
      uv[i*2]=wood?p.pos[index+wide]*1.18+p.pos[index+long]*.015:-32
      uv[i*2+1]=wood?p.pos[index+long]*.68:0
    }
    first+=n
  }
  const layer=mesh.uv_layers.new({name:'Oak'})
  layer.uv.foreach_set('vector',uv)
  mesh.update()
}

// Bake a labelled set with one vertex-colour material. Save only after
// validating the triangulated export, so failed edits can be rolled back.
export async function publish(parts,stem){
  await ba.session.reset({width:1280,height:800})
  const m=D.materials.new(stem)
  m.use_nodes=true
  const tree=m.node_tree,shader=tree.nodes.get('Principled BSDF')
  const col=tree.nodes.new('ShaderNodeVertexColor')
  col.layer_name='Color'
  tree.links.new(col.outputs.get('Color'),shader.inputs.get('Base Color'))
  shader.inputs.get('Roughness').default_value=.73
  for(const [part,xyz] of parts){
    const object=await part.upload(m,xyz)
    if(['Guinguette','Toue','Futreau','Amarres'].includes(part.name))boards(object.data,part)
  }
  C.view_layer.update()
  const info=await ba.export.glb({path:stem+'.glb'})
  if(info.non_manifold_edges||info.degenerate_tris)throw Error(JSON.stringify(info))
  await ba.session.save({path:stem+'.blend',compress:true})
  return info
}
