// The same indexed triangles used by the renderer are the physics surface.
// A compact two-pass cell index avoids building a million JS objects.
const SCALE=1/4
const classes={ground:1,road:2,path:3,paving:4,footway:4,cobbles:5,gravel:6,cycleway:7,parking:8,sidewalk:4}
export function geometryParts(data){
  const prefix=new DataView(data).getUint32(0,true)
  const rows=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,prefix)))
  return rows.map(g=>{
    const {v,i}=g,base=4+prefix+g.o
    const pos=new Float32Array(data,base,3*v)
    const uv=new Float32Array(data,base+v*12,2*v)
    const normal=new Int8Array(data,base+v*20,4*v)
    const color=new Uint8Array(data,base+v*24,4*v)
    const index=new (v<65536?Uint16Array:Uint32Array)(data,base+v*28,i)
    return {g,pos,uv,normal,color,index}
  })
}
export class SurfaceIndex {
  constructor(parts,extent=null){
    if(!extent){
      const wide=parts.some(t=>t.g.m==='ground'&&(t.g.c[0]<-1600||t.g.c[0]>1600))
      extent=wide?[-3500,-2700,2800,1700]:[-1500,-1500,1500,1500]
    }
    const [west,north,east,south]=extent
    const GRID=this.nx=(east-west)*SCALE
    const rows=this.nz=(south-north)*SCALE
    this.west=west;this.north=north
    const sx=x=>Math.min(GRID-1,Math.max(0,Math.floor((x-west)*SCALE)))
    const sz=z=>Math.min(rows-1,Math.max(0,Math.floor((z-north)*SCALE)))
    const tiles=this.tiles=parts.filter(({g})=>classes[g.m])
    const cells=this.cells=new Uint32Array(GRID*rows+1)
    // Four one-metre bins per axis packed in one byte. Expand for the
    // barycentric tolerance (two weights can be negative). Keep the
    // original four-metre cell membership, including its clamped edges.
    let pool=null,masks
    const bins=(lo,hi,base)=>{
      const pad=(hi-lo)*.000021+1e-7
      const first=Math.max(0,Math.min(3,Math.floor(lo-base-pad)))
      const last=Math.max(0,Math.min(3,Math.floor(hi-base+pad)))
      return (15<<first)&(15>>>(3-last))
    }
    for(let pass=0;pass<2;pass++){
      for(let k=0;k<tiles.length;k++){
        if(k>=4096)throw Error('Collision tile limit exceeded')
        const part=tiles[k],{g,pos:p,index:f}=part
        part.code=classes[g.m]
        if(f.length>=2**20)throw Error('Collision index out of range')
        for(let i=0;i<f.length;i+=3){
          const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3
          const l=Math.min(p[a],p[b],p[c]),r=Math.max(p[a],p[b],p[c])
          const t=Math.min(p[a+2],p[b+2],p[c+2]),bottom=Math.max(p[a+2],p[b+2],p[c+2])
          const x0=sx(l),x1=sx(r),z0=sz(t),z1=sz(bottom)
          for(let z=z0;z<=z1;z++){
            const row=z*GRID
            if(!pass){
              for(let j=row+x0;j<=row+x1;j++)cells[j]++
              continue
            }
            const mask=bins(t,bottom,north+4*z)<<4
            for(let x=x0;x<=x1;x++){
              const slot=--cells[row+x]
              pool[slot]=(k<<20)|i
              masks[slot]=mask|bins(l,r,west+4*x)
            }
          }
        }
      }
      if(!pass){
        for(let i=1;i<cells.length;i++)cells[i]+=cells[i-1]
        pool=this.pool=new Uint32Array(cells[cells.length-1])
        masks=this.masks=new Uint8Array(pool.length)
      }
    }
  }
  lookup(x,z,height,out=null){
    const {cells,pool,masks,tiles,nx,nz,west,north}=this
    const col=Math.min(nx*4-1,Math.max(0,Math.floor(x-west)))
    const row=Math.min(nz*4-1,Math.max(0,Math.floor(z-north)))
    const cell=(col>>2)+nx*(row>>2)
    const bits=(1<<(col&3))|(16<<(row&3))
    let best=Infinity,top=-10000,code=0
    for(let j=cells[cell],end=cells[cell+1];j<end;j++){
      if((masks[j]&bits)!==bits)continue
      const key=pool[j],tile=tiles[key>>>20],p=tile.pos,f=tile.index,i=key&0xfffff
      const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3
      const u=p[b]-p[a],v=p[c]-p[a],r=p[b+2]-p[a+2],s=p[c+2]-p[a+2]
      const den=u*s-v*r
      if(Math.abs(den)<1e-8)continue
      const dx=x-p[a],dz=z-p[a+2]
      const m=(s*dx-v*dz)/den
      if(m<-.00001||m>1.00001)continue
      const n=(u*dz-r*dx)/den
      if(n<-.00001||n+m>1.00001)continue
      const y=p[a+1]+m*(p[b+1]-p[a+1])+n*(p[c+1]-p[a+1])
      // A reference height distinguishes the top of a bridge from the street
      // below. With no reference, prefer the highest physical surface.
      const cost=height==null?-y:Math.max(0,Math.abs(y-height)-.29)
      if(cost<best||cost===best&&y>top){top=y;best=cost;code=tile.code}
    }
    if(!code)return null
    if(!out)return {y:top,code}
    out.y=top;out.code=code
    return out
  }
}
