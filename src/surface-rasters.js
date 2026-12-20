// Pure, seeded CPU rasters. Run the same arithmetic on the worker and
// the fallback path. The main thread owns texture state and mip generation.
import {clamp,mix as lerp,random,smooth} from './math.js'
import {portraitRasters} from './character-rasters.js'
import {moistureField} from './valley-raster.js'
const {min,max,abs,hypot,floor,cos,sin}=Math
const zinc=0,clay=1,stone=2

// RG carry slopes, B carries the fissure depth and A the lichen colonies.
function periderm(){
  const size=512,rng=random(1657)
  const lattice=Float32Array.from({length:256*256},rng)
  function noise(x,y,w,h){
    x*=w;y*=h
    const i=Math.floor(x),j=Math.floor(y)
    const u=i&(w-1),v=(i+1)&(w-1),a=(j&(h-1))*256,b=((j+1)&(h-1))*256
    x-=i;y-=j
    x*=x*(3-2*x);y*=y*(3-2*y)
    return lerp(lerp(lattice[a+u],lattice[a+v],x),lerp(lattice[b+u],lattice[b+v],x),y)
  }
  const height=new Float32Array(size*size),data=new Uint8Array(size*size*4)
  for(let i=0;i<height.length;i++){
    const u=(i%size)/size,v=Math.floor(i/size)/size
    const warp=u+.032*noise(u,v,8,4)+.01*noise(u,v,32,16)+.004*noise(u,v,64,64)
    const plate=noise(warp,v,32,16)
    const grain=noise(warp,v,128,32)
    const fleck=noise(u,v,256,256)
    const split=Math.abs(plate+.22*grain+.058*fleck-.64)
    const groove=1/(1+310*split*split)
    height[i]=.46*plate+.27*grain+.19*noise(warp,v,256,64)+.17*fleck-.48*groove
    data[4*i+2]=255*(.69*groove+.18*(1-grain)+.13*fleck)
    data[4*i+3]=255*(.46*noise(u,v,8,8)+.31*noise(u,v,32,32)+.23*fleck)
  }
  for(let i=0;i<height.length;i++){
    const row=i&-size
    const x=height[row+((i-1)&(size-1))]-height[row+((i+1)&(size-1))]
    const y=height[(i-size)&(height.length-1)]-height[(i+size)&(height.length-1)]
    data[4*i]=clamp(128+x*152,16,240)
    data[4*i+1]=clamp(128+y*147,16,240)
  }
  return data
}

// A periodic packed tile, sampled in different metre frames. R/G are
// independent binder and patch fields, B is poured bitumen, A is grit.
function dressing(){
  const n=1024,bytes=new Uint8ClampedArray(n*n*4),rand=random(371305)
  const field=new Float32Array(n*n)
  const weights=new Float32Array(n)
  for(let channel=0;channel<2;channel++){
    field.fill(0)
    for(let f=4,amp=88;f<=512;f*=2,amp*=.69){
      const lattice=new Float32Array(f*f)
      for(let i=0;i<lattice.length;i++)lattice[i]=amp*(rand()-.5)
      const pitch=n/f
      for(let x=0;x<pitch;x++)weights[x]=smooth(0,1,x/pitch)
      for(let y=0;y<n;y++){
        const j=Math.floor(y/pitch),t=weights[y%pitch]
        const a=j*f,b=(j+1)%f*f
        let left=lattice[a]*(1-t)+lattice[b]*t
        for(let x=0,i=y*n;x<f;x++){
          const k=(x+1)%f,right=lattice[a+k]*(1-t)+lattice[b+k]*t
          for(let u=0;u<pitch;u++)field[i++]+=left+(right-left)*weights[u]
          left=right
        }
      }
    }
    for(let i=0;i<n*n;i++)bytes[4*i+channel]=128+field[i]*1.7
  }
  for(let i=0;i<n*n;i++)bytes[4*i+3]=255*rand()
  function split(x,y,heading,count,radius){
    let angle=heading
    for(let i=0;i<count;i++){
      angle+=.22*(heading-angle)+(rand()-.5)*1.13
      const length=3+rand()*9,dx=Math.cos(angle),dy=Math.sin(angle)
      const width=radius*(.54+rand()*.63)*Math.min(1,(count-i)*.23)
      for(let j=0;j<length;j++){
        const u=x+j*dx,v=y+j*dy
        for(let b=Math.floor(v)-2;b<=v+2;b++)for(let a=Math.floor(u)-2;a<=u+2;a++){
          const k=4*((b&(n-1))*n+(a&(n-1)))+2
          bytes[k]=Math.max(bytes[k],255*clamp(width+.56-Math.hypot(u-a,v-b),0,1))
        }
      }
      x+=length*dx;y+=length*dy
      if(radius>1&&rand()<.058)split(x,y,angle+(rand()<.5?-1:1),13,.64)
    }
  }
  for(let i=0;i<9;i++)split(rand()*n,rand()*n,rand()*Math.PI*2,16+rand()*38,1.08)
  return new Uint8Array(bytes.buffer)
}

// 2.4 mm texels. Fractured, differently oriented stones have a flat crown,
// a narrow crushed rim and a bed of fines. Pack the two slopes, diffuse
// reflectance and the brush comb separately so minification averages each.
function limestone(){
  const n=512,rand=random(371317),bytes=new Uint8ClampedArray(n*n*4)
  const height=new Float32Array(n*n),at=(x,z)=>(z&511)*n+(x&511)
  for(let z=0;z<n;z++){
    let streak=rand()
    for(let x=0;x<n;x++){
      const i=at(x,z)
      streak+=.095*(rand()-streak)
      height[i]=rand()*.21
      bytes[4*i+2]=73+rand()*74
      bytes[4*i+3]=40+streak*136+rand()*41
    }
  }
  for(let i=0;i<11600;i++){
    const x=rand()*n,z=rand()*n,r=1.1+rand()**3*4.9,a=rand()*6.28
    const c=cos(a)/r,s=sin(a)/r,k=1+rand()*.86
    const light=rand()<.094?18+rand()*44:125+rand()*123
    const top=.24+rand()*.54
    for(let j=floor(z-r);j<=z+r;j++)for(let m=floor(x-r);m<=x+r;m++){
      const u=(m-x)*c+(j-z)*s,v=((j-z)*c-(m-x)*s)*k
      const d=max(abs(u),abs(v),abs(u*.72+v*.78),abs(u*.59-v*.84))
      if(d>1)continue
      const t=at(m,j),h=top*min(1,(1-d)*3.9)
      if(height[t]>h+.07)continue
      height[t]=h+.06*u
      bytes[4*t+2]=light*(.67+.33*min(1,(1-d)*5))+rand()*16
    }
  }
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=at(x,z)*4
    bytes[i]=128+139*(height[at(x-1,z)]-height[at(x+1,z)])
    bytes[i+1]=128+139*(height[at(x,z-1)]-height[at(x,z+1)])
  }
  return new Uint8Array(bytes.buffer)
}

// Four strips, two fetches. Linear RGB + roughness, tangent XY + metal
// coverage + cavity. Guard rows keep even oblique gradients on one finish.
function trimSheet(){
  const n=256,rng=random(3718),albedo=new Uint8ClampedArray(n*n*16),relief=new Uint8ClampedArray(albedo.length)
  const field=new Float32Array(n*n)
  const at=(x,y)=>(x&255)+n*(y&255)
  for(let i=0;i<field.length;i++)field[i]=rng()-.5
  const noise=(x,y,s)=>{
    const a=floor(x/s),b=floor(y/s),u=x/s-a,v=y/s-b
    return (field[at(a,b)]*(1-u)+field[at((a+1)%(n/s),b)]*u)*(1-v)
      +(field[at(a,b+1)]*(1-u)+field[at((a+1)%(n/s),b+1)]*u)*v
  }
  for(let row=0;row<4;row++){
    const height=new Float32Array(n*n)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=at(x,y),j=4*(row*n*n+i),grain=field[i],tool=noise(x,y,4)
      const cloud=noise(x,y,32)*.65+noise(x,y,8)*.35
      const d=min(x,n-x),joint=max(0,1-d/5),bead=max(0,1-abs(d-6)/3)
      let value,rough,metal,stain=0,ao=1
      if(row===stone){
        const pore=max(0,grain-.34)*4
        stain=clamp((cloud+tool*.26-.18)*2.1,0,.49)
        value=.89+.16*grain+.16*tool+.16*cloud-.29*pore
        height[i]=.33*tool+.21*grain-.47*pore
        rough=.85+.12*grain;metal=0;ao=1-.32*pore
      }else if(row===clay){
        value=.89+.18*cloud+.13*grain+.16*tool
        height[i]=.12*grain+.24*tool-.54*joint+.12*bead
        rough=.74+.14*tool;metal=.01;ao=1-.52*joint
      }else if(row===zinc){
        value=.86+.19*cloud+.08*grain+.14*tool+.15*bead
        height[i]=.05*grain+.12*tool+.31*bead-.14*joint
        rough=.54+.17*cloud+.09*tool;metal=.64-.19*cloud;ao=1-.28*joint
      }else{
        value=.87+.17*grain+.12*tool
        height[i]=.14*grain+.05*tool
        rough=.51+.16*grain+.09*tool;metal=.48-.12*grain
      }
      albedo[j]=255*value*(1-stain*.59)
      albedo[j+1]=255*value*(1-stain*.42)
      albedo[j+2]=255*value*(1-stain*.83)
      albedo[j+3]=255*rough;relief[j+2]=255*metal;relief[j+3]=255*ao
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const j=4*(row*n*n+at(x,y))
      relief[j]=128+97*(height[at(x-1,y)]-height[at(x+1,y)])
      relief[j+1]=128+97*(height[at(x,y-1)]-height[at(x,y+1)])
    }
  }
  return [albedo,relief]
}

// Four paired counter displays below the joinery cuts, in the same GPU
// allocation. Transparent between products so that a second, deeper
// layer of furniture can slide past them. Keep the centre door clear.
function counters(pixels,rand){
  const ctx=new OffscreenCanvas(1024,384).getContext('2d')
  const box=(x,y,w,h,paint)=>{
    ctx.fillStyle=paint
    ctx.fillRect(x,y,w,h)
  }
  const colours=['#605b3d','#ab753b','#395744','#853c32','#ddd1ae','#3a5055']
  for(let i=0;i<8;i++){
    const kind=i%4
    ctx.setTransform(1,0,0,1,256*kind,192*Math.floor(i/4))
    const levels=kind===1?[92,164]:kind===2?[103,160]:[65,114,163]
    box(6,164,244,28,'#39271f')
    for(const y of levels){
      for(let x=14;x<225;){
        const loaf=kind===1
        const w=Math.round(loaf?25+rand()*13:10+rand()*10)
        const h=Math.round(loaf?(y===92?21:44)+rand()*13:19+rand()*14)
        const c=colours[Math.floor(rand()*colours.length)]
        if(loaf){
          ctx.save()
          ctx.translate(x+w*.48,y-h*.49)
          ctx.rotate((rand()-.5)*.49)
          const crust=ctx.createRadialGradient(-w*.1,-h*.23,0,0,0,h*.59)
          crust.addColorStop(0,'#e2af6f')
          crust.addColorStop(.64,'#ba6b29')
          crust.addColorStop(1,'#552311')
          ctx.fillStyle=crust
          ctx.beginPath()
          ctx.ellipse(0,0,w*.5,h*.52,0,0,Math.PI*2)
          ctx.fill()
          ctx.clip()
          ctx.rotate(-.43)
          for(let j=-1;j<=1;j++){
            ctx.fillStyle='#ffdc94'
            ctx.beginPath()
            ctx.ellipse(-1,h*j*.20,w*.32,1.3,0,0,Math.PI*2)
            ctx.fill()
          }
          ctx.restore()
        }else{
          const shade=ctx.createLinearGradient(x,0,x+w,0)
          shade.addColorStop(0,'#2d201a')
          shade.addColorStop(.26,c)
          shade.addColorStop(1,'#271d19')
          if(kind===0){
            box(x+w*.31,y-h-10,w*.38,12,c)
            box(x+w*.29,y-h-12,w*.42,4,'#c6a463')
          }
          box(x,y-h,w,h,shade)
          box(x+2,y-h+3,1,h-6,'#ffffff50')
          box(x+1,y-h*.67,w-2,h*.37,'#d7c597')
          box(x+3,y-h*.54,w-6,1.7,'#785a38')
          if(kind===3)box(x,y-h-2,w,3,'#b99e72')
        }
        x+=w+2+Math.floor(rand()*5)
      }
      box(6,y,244,7,'#4a2d21')
      box(6,y,244,2,'#cd995e')
      box(6,y+6,244,2,'#1e1612')
    }
    for(const x of [6,246])box(x,42,4,126,'#6d5640')
  }
  pixels.set(ctx.getImageData(0,0,1024,384).data,1024*1152*4)
}

// The painted atlas uses just nine cuts of joinery and one three-bay
// shop. Keep one copy of each cut. RG hold tangent slopes, B the clear
// opening, A the metal fittings. Filter coverage and relief together so
// even the four-pixel glazing bars survive down the length of the street.
function joineryMap(){
  const w=1024,h=1536
  const pixels=new Uint8ClampedArray(w*h*4)
  const relief=new Float32Array(w*1152)
  let origin
  function rect(x,y,r,b,level,bevel=0,glass=0,metal=0){
    for(let j=y;j<=b;j++)for(let i=x;i<=r;i++){
      const k=origin+j*w+i
      const d=Math.min(i-x,r-i,j-y,b-j)
      relief[k]=bevel?level*Math.min(1,(d+.5)/bevel):level
      pixels[4*k+2]=glass
      pixels[4*k+3]=metal
    }
  }
  for(let cut=0;cut<10;cut++){
    origin=cut%4*256+Math.floor(cut/4)*384*w
    if(cut<3){
      const rows=cut===0?3:4
      rect(5,6,250,378,2,4)
      rect(13,14,242,371,1.3,5)
      rect(19,20,236,364,0,0,255)
      for(const x of [20,128,235])rect(x-5,16,x+5,366,1.6,2)
      for(let j=1;j<rows;j++){
        const y=Math.floor(18+345*j/rows)
        rect(19,y-4,236,y+3,1.4,2)
      }
      if(cut===2)for(let y=19;y<258;y+=8)rect(18,y,237,y+7,1.1,2)
    }else if(cut<5){
      for(const x of [0,128]){
        rect(x+1,1,x+126,382,1.6,3)
        if(cut===3){
          for(const y of [14,202])for(let j=y;j<y+166;j+=6){
            for(let k=0;k<6;k++)rect(x+13,j+k,x+114,j+k,.15+k*.36)
          }
        }else{
          for(let i=x+12;i<x+121;i+=21)rect(i,1,i+1,382,.6)
          for(const y of [54,298])rect(x+4,y,x+122,y+17,2,2)
        }
        for(const y of [28,349])rect(x+95,y,x+127,y+5,2,1,0,167)
      }
    }else if(cut<9){
      rect(6,3,250,383,1.5,4)
      rect(15,12,241,383,1.1,4)
      for(const x of [31,129]){
        if(cut<7){
          rect(x,32,x+91,211,-2.8,9)
        }else{
          rect(x+4,37,x+87,203,-.6,0,255)
          for(let j=1;j<4;j++)rect(x,32+j*42,x+91,35+j*42,1.2,1)
          rect(x+43,32,x+46,208,1.2,1)
        }
        rect(x,232,x+91,354,-2.6,8)
      }
      rect(86,214,167,225,2.1,2,0,255)
      rect(89,217,164,222,-.8)
      rect(20,365,236,380,1.8,2,0,224)
      const x=cut%2?215:39
      for(let j=-7;j<=7;j++)for(let i=-8;i<8;i++){
        const z=1-((i+.5)**2+j*j)/64
        if(z>0)rect(x+i,214+j,x+i,214+j,1+5*Math.sqrt(z),0,0,255)
      }
    }else{
      rect(1,1,766,382,1.6,5)
      rect(6,4,761,66,2.2,4)
      for(const [x,r] of [[20,296],[307,460],[471,746]]){
        rect(x,74,r,377,2.3,5)
        rect(x+10,86,r-10,301,0,0,255)
        rect(x+9,149,r-9,154,1.3,1)
        for(let i=x+70;i<r-15;i+=68)rect(i-1,82,i+2,304,1.2,1)
        rect(x+10,312,r-10,366,1.7,5)
      }
      rect(439,205,444,263,2.8,2,0,255)
    }
  }
  // Fine vertical grain under the paint shares the relief mip chain.
  // Source Y points down the bitmap, tangent V points up the building.
  const rand=random(37791),fibres=new Float32Array(w)
  for(let i=0;i<relief.length;i++){
    const grain=fibres[i%w]=fibres[i%w]*.94+6*(rand()-.5)
    pixels[4*i]=128+grain+56*((relief[i-1]??0)-(relief[i+1]??0))
    pixels[4*i+1]=128+4*(rand()-.5)+56*((relief[i+w]??0)-(relief[i-w]??0))
  }
  counters(pixels,rand)
  return new Uint8Array(pixels.buffer)
}

export function contactRaster(strokes){
  const size=2048,bytes=new Uint8Array(size*size*4)
  function stroke(origin,slot,channel,x,z,u,v,r,strength=1){
    const l=origin[0],t=origin[1]
    if(min(x,u)>l+128+r||max(x,u)<l-r||min(z,v)>t+128+r||max(z,v)<t-r)return
    const dx=u-x,dz=v-z,inv=1/(dx*dx+dz*dz||1)
    const offset=(slot&1)*1024+(slot>>1)*1024*size
    const end=min(1023,floor((max(z,v)+r-t)*8)),right=min(1023,floor((max(x,u)+r-l)*8))
    for(let j=max(0,floor((min(z,v)-r-t)*8));j<=end;j++){
      for(let i=max(0,floor((min(x,u)-r-l)*8));i<=right;i++){
        const a=l+(i+.5)/8-x,b=t+(j+.5)/8-z,h=clamp((a*dx+b*dz)*inv,0,1)
        const d=hypot(a-h*dx,b-h*dz)
        if(d>r)continue
        const k=4*(offset+i+j*size)+channel
        bytes[k]=max(bytes[k],strength*255*(1-smooth(r*.11,r,d)))
      }
    }
  }
  for(const args of strokes)stroke(...args)
  return bytes
}

// The archive retains colour, normal and (sometimes) roughness, not
// displacement. Recover the eroded joint network from local contrast on
// the actual chart. A dark replacement stone is not itself a depression.
export function stoneHeight(green,n,style){
  const at=(x,y)=>(y+n)%n*n+(x+n)%n
  const joint=new Float32Array(n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x
    if(style==='walkway'){
      // Saw cuts in the poured pavement, much shallower than granite.
      const a=(x+.5)/n*3,b=(y+.5)/n*2
      const d=Math.min(Math.abs(a-Math.round(a))/3,Math.abs(b-Math.round(b))/2)
      joint[i]=1-smooth(.0005,.0029,d)
    }else if(style==='kerb'){
      // The four one-metre stones in this chart have coarse granite
      // speckle. Only accept depressions near the actual end cuts.
      const u=(x+.5)*4/n
      joint[i]=(1-smooth(.006,.021,Math.abs(u-Math.round(u))))*(1-smooth(119,168,green[i]))
    }else{
      const across=(green[at(x-6,y)]+green[at(x+6,y)])*.5
      const along=(green[at(x,y-6)]+green[at(x,y+6)])*.5
      const delta=Math.max(across,along)-green[i]
      joint[i]=smooth(13,style==='calade'?56:35,delta)
    }
  }
  // Soften the chips and roll the stone lips. Convolve periodically so
  // the depth and its gradient agree at the texture boundary as well.
  function blur(src,r){
    const dst=new Float32Array(src.length)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=y*n+x
      dst[i]=src[i]*.5+(src[at(x-r,y)]+src[at(x+r,y)]+src[at(x,y-r)]+src[at(x,y+r)])*.125
    }
    return dst
  }
  const fine=blur(blur(joint,1),1),wide=blur(blur(blur(fine,2),3),4)
  for(let i=0;i<fine.length;i++)fine[i]=clamp(fine[i]*.85+wide[i]*.69,0,1)
  const out=new Uint8ClampedArray(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x
    out[4*i]=128+139*(fine[at(x+1,y)]-fine[at(x-1,y)])
    out[4*i+1]=128+139*(fine[at(x,y+1)]-fine[at(x,y-1)])
    out[4*i+2]=255*fine[i]
    out[4*i+3]=255*joint[i]
  }
  return new Uint8Array(out.buffer)
}

function heightRaster(map){
  const n=map.name==='walkway'||map.name==='kerb'?512:768
  const canvas=new OffscreenCanvas(n,n)
  const ctx=canvas.getContext('2d')
  // BitmapLoader has already inverted the rows. TextureLoader leaves
  // this to the uploader, so mirror that path for the derived map.
  if(map.flipY){ctx.translate(0,n);ctx.scale(1,-1)}
  ctx.drawImage(map.image,0,0,n,n)
  const pixels=ctx.getImageData(0,0,n,n).data
  const green=new Uint8Array(n*n)
  for(let i=0;i<green.length;i++)green[i]=pixels[i*4+1]
  return stoneHeight(green,n,map.name)
}

export function surfaceRasters(job){
  if(job?.terrain)return {moisture:moistureField(job.terrain)}
  if(job?.strokes)return contactRaster(job.strokes)
  if(job?.maps)return Object.fromEntries(job.maps.map(map=>[map.name,heightRaster(map)]))
  return {bark:periderm(),road:dressing(),rock:limestone(),trim:trimSheet(),joinery:joineryMap(),portraits:portraitRasters()}
}
