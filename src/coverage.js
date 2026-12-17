const {ceil,min,max,floor}=Math

// Keep the worker's rows in one buffer. A zero offset means unoccupied.
// The previous index needed a separate typed array view per occupied tile.
export function groundCoverage(packed,[west,north,east,south]){
  const stride=ceil((east-west)/4)
  const offsets=new Uint32Array(stride*ceil((south-north)/4))
  for(let i=0;i<packed.length;i+=33)offsets[packed[i]]=i+1
  function covered(a,b,c,d,all){
    for(let j=c>>5;j<=d>>5;j++)for(let i=a>>5;i<=b>>5;i++){
      const start=offsets[j*stride+i]
      if(!start){
        if(all)return false
        continue
      }
      const mask=(-1<<max(0,a-i*32))&(-1>>>max(0,i*32+31-b))
      for(let k=max(c-j*32,0);k<=min(d-j*32,31);k++){
        const bits=packed[start+k]&mask
        if(all?bits!==mask:bits)return !all
      }
    }
    return all
  }
  // Only skip a whole grass cell when every possible root is blocked.
  // Include its far edge to allow for rounding to the GPU's float32 grid.
  function sealed(x,z,size){
    if(x<west||z<north||x+size>=east||z+size>=south)return false
    return covered(floor((x-west)*8),floor((x+size-west)*8),floor((z-north)*8),floor((z+size-north)*8),true)
  }
  return {covered,sealed}
}

// Conservative XZ coverage, including narrow edges between the grass
// probes. One 32-bit row per 1/8 m in occupied 4 m cells. Build it while
// the source triangles still exist, then retain only the occupied bits.
// A projecting coping or an upper bridge deck reserves its footprint too.
export function coverage(extent){
  const [west,north,east,south]=extent,nx=ceil((east-west)/4),nz=ceil((south-north)/4)
  const cells=new Array(nx*nz),keys=[]
  function span(x0,x1,z){
    const j=z>>5
    if(j<0||j>=nz)return
    for(let i=max(0,x0>>5);i<=min(nx-1,x1>>5);i++){
      const key=j*nx+i
      if(!cells[key]){keys.push(key);cells[key]=new Uint32Array(32)}
      const rows=cells[key]
      rows[z&31]|=(-1<<max(0,x0-i*32))&(-1>>>max(0,i*32+31-x1))
    }
  }
  // Sweep from the lowest vertex to the highest. The middle vertex
  // is an extra extremum only in the row crossed by the bend.
  function triangle(x,z,u,v,a,b){
    if(z>v){let t=x;x=u;u=t;t=z;z=v;v=t}
    if(v>b){let t=a;a=u;u=t;t=b;b=v;v=t}
    if(z>v){let t=x;x=u;u=t;t=z;z=v;v=t}
    const lo=floor(z),hi=floor(b)
    if(hi-lo<3||max(x,u,a)-min(x,u,a)<2){
      const l=floor(min(x,u,a)),r=floor(max(x,u,a))
      for(let j=lo;j<=hi;j++)span(l,r,j)
      return
    }
    const long=(a-x)/(b-z),lower=(u-x)/(v-z||1),upper=(a-u)/(b-v||1)
    let e=x,f=x
    for(let j=lo;j<=hi;j++){
      const t=min(j+1,b),g=x+long*(t-z),h=t<v?x+lower*(t-z):a+upper*(t-b)
      const m=j===floor(v)?u:e
      span(floor(min(e,f,g,h,m)),floor(max(e,f,g,h,m)),j)
      e=g;f=h
    }
  }
  function scan(q,idx){
    const count=idx?.length??q.length/3
    for(let i=0;i<count;i+=3){
      const a=3*(idx?idx[i]:i),b=3*(idx?idx[i+1]:i+1),c=3*(idx?idx[i+2]:i+2)
      triangle((q[a]-west)*8,(q[a+2]-north)*8,(q[b]-west)*8,(q[b+2]-north)*8,
        (q[c]-west)*8,(q[c+2]-north)*8)
    }
  }
  function pack(quads=[]){
    // Include parked vehicles before transferring the final row buffer.
    for(let i=0;i<quads.length;i+=8){
      const x=quads[i],z=quads[i+1],u=quads[i+4],v=quads[i+5]
      triangle(x,z,quads[i+2],quads[i+3],u,v)
      triangle(x,z,u,v,quads[i+6],quads[i+7])
    }
    const packed=new Uint32Array(keys.length*33)
    for(let i=0;i<keys.length;i++){
      packed[i*33]=keys[i]
      packed.set(cells[keys[i]],i*33+1)
    }
    return packed
  }
  return {scan,triangle,cells,pack}
}
