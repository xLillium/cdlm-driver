// Mesh vocabulary for the market. Blender metres, Z up, the customer on -Y.
// Vertex colours are linear RGBA. Colour the lower folds and contact points
// individually so everything can share the street material after export.
export const tau=2*Math.PI
const {cos,sin,pow}=Math
export function rgb(hex,k=1){
  const f=n=>n<=10?n/3294.6:pow((n/255+.055)/1.055,2.4)
  return [k*f(hex>>16),k*f((hex>>8)&255),k*f(hex&255)]
}
export function mix(a,b,t){
  const u=Math.min(1,Math.max(0,t))
  return [0,1,2].map(i=>a[i]+(b[i]-a[i])*u)
}
export const tone=(c,k)=>c.map(x=>Math.max(0,Math.min(1,x*k)))
export function rng(seed){
  let n=seed
  return ()=>{n=n*16807%2147483647;return n/2147483647}
}

export class Part {
  constructor(name){
    this.name=name
    this.pos=[];this.color=[];this.ids=[];this.sizes=[];this.smooth=[]
  }
  point(x,y,z,c){
    const id=this.pos.length/3
    this.pos.push(x,y,z)
    this.color.push(c[0],c[1],c[2],1)
    return id
  }
  face(q,smooth=false){
    this.ids.push(...q);this.sizes.push(q.length);this.smooth.push(smooth?1:0)
  }
  // Loops run counterclockwise when looking back towards the first
  // cross-section. Caps are independent flat faces.
  join(a,b,smooth=true){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      this.face([a[i],a[j],b[j],b[i]],smooth)
    }
  }
  loft(loops,smooth=true,closed=false){
    for(let k=1;k<loops.length;k++)this.join(loops[k-1],loops[k],smooth)
    if(closed)this.join(loops[loops.length-1],loops[0],smooth)
    else{
      this.face(loops[0].slice().reverse())
      this.face(loops[loops.length-1])
    }
  }
  ring(n,make){
    const points=[]
    for(let i=0;i<n;i++)points.push(this.point(...make(tau*i/n,i)))
    return points
  }
  box(x,y,z,w,d,h,col,yaw=0){
    const c=cos(yaw),s=sin(yaw)
    const rings=[-1,1].map(t=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      this.point(x+.5*(u*w*c-v*d*s),y+.5*(v*d*c+u*w*s),z+t*h*.5,tone(col,t>0?1:.78))))
    this.loft(rings,false)
  }
  async upload(material,location){
    const mesh=D.meshes.new(this.name)
    const object=D.objects.new(this.name,mesh)
    C.scene.collection.objects.link(object)
    object.location=location
    await bulk.mesh_upload({object:object.name,positions:new Float32Array(this.pos),
      face_vertices:new Int32Array(this.ids),face_sizes:new Int32Array(this.sizes),
      colors:new Float32Array(this.color),color_domain:this.domain||'POINT'})
    mesh.polygons.foreach_set('use_smooth',new Uint8Array(this.smooth))
    mesh.materials.append(material)
    mesh.update()
    return object
  }
}
