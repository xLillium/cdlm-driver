import * as T from 'three/webgpu'

// Paint room faces in centimetres, with independent transparent planes
// for furniture and lights. All are mipmapped once, never updated per view.
function atelier(w,h,res=512,rows=res){
  const c=new OffscreenCanvas(res,rows).getContext('2d')
  c.scale(res/w,rows/h)
  const rect=(x,y,a,b,ink)=>{c.fillStyle=ink;c.fillRect(x,y,a,b)}
  const line=(pts,ink,width=1)=>{
    c.beginPath()
    for(const [x,y] of pts)c.lineTo(x,y)
    c.strokeStyle=ink;c.lineWidth=width;c.stroke()
  }
  const oval=(x,y,a,b,ink)=>{
    c.fillStyle=ink;c.beginPath();c.ellipse(x,y,a,b,0,0,2*Math.PI);c.fill()
  }
  const light=(x,y,r,ink)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,ink);g.addColorStop(1,'#ffb74b00')
    rect(x-r,y-r,2*r,2*r,g)
  }
  const label=(word,x,y,size,ink)=>{
    c.font='bold '+size+'px Georgia, serif';c.textAlign='center'
    c.fillStyle=ink;c.fillText(word,x,y)
  }
  const oak=(x,y,a,b)=>{
    rect(x,y,a,b,'#724227')
    for(let i=0;i<a;i+=7){
      rect(x+i,y,5.8,b,i%5?'#975838':'#855237')
      rect(x+i,y,.92,b,'#ca965e')
    }
    rect(x-1,y-4,a+2,6,'#442818');rect(x-1,y-5,a+2,2,'#d7ad71')
  }
  const masonry=()=>{
    rect(0,0,w,h,'#b39872')
    for(let j=0;j<h/25;j++)for(let i=-1;i<w/48;i++){
      const l=i*48+j%2*24,t=j*25
      rect(l,t,47.3,24.3,['#ddc9aa','#d4bf9e','#e7d2af','#d9c5a5'][(i*7+j*j+8)%4])
      rect(l,t,47,.88,'#fff0ce')
    }
    const shade=c.createLinearGradient(0,0,0,h)
    shade.addColorStop(0,'#2c170dea');shade.addColorStop(.38,'#77543433')
    shade.addColorStop(1,'#361c12d9');rect(0,0,w,h,shade)
    oak(0,h-67,w,67)
    rect(0,0,w,14,'#482b20');rect(0,14,w,3,'#957041')
  }
  const poster=(x,y,sky,word)=>{
    rect(x-5,y-5,90,128,'#452e25');rect(x-2,y-2,84,122,'#e6bf74')
    rect(x,y,80,118,'#fff3cf');rect(x+4,y+4,72,86,sky)
    oval(x+53,y+24,13,13,'#ffdc84')
    for(let i=0;i<8;i++)oval(x+11+8*i,y+74+5*Math.sin(i),7,9,'#496344')
    rect(x+18,y+47,42,26,'#fae2ad')
    for(const [u,v] of [[15,39],[32,33],[56,41]]){
      rect(x+u,y+v,11,34,'#f9d59e')
      for(let j=0;j<3;j++)rect(x+u+4,y+v+5+j*9,2,4,'#523d33')
      c.fillStyle='#283948';c.beginPath()
      c.moveTo(x+u-2,y+v);c.lineTo(x+u+5,y+v-18);c.lineTo(x+u+13,y+v);c.fill()
    }
    rect(x+4,y+79,72,11,'#518686')
    label(word,x+40,y+105,11,'#213d46');label('VAL DE LOIRE',x+40,y+114,5,'#893c29')
    light(x+36,y+28,76,'#fff9b745')
  }
  const map=(x,y)=>{
    rect(x-5,y-5,198,122,'#5b402c');rect(x-2,y-2,192,116,'#e2af63')
    rect(x,y,188,112,'#f7e5b3')
    for(let j=1;j<48;j++){
      const a=x+9+j*73%170,b=y+8+j*57%96
      oval(a,b,3+j%9,4+j%4,'#71834956')
      line([[a-6,b],[a+3,b-3],[a+9,b+6]],'#b99665',.56)
    }
    const river=Array.from({length:48},(_,i)=>[x+i*3.96,y+54+14*Math.sin(i*.22)+5*Math.sin(i*.58)])
    line(river,'#fff8df',9);line(river,'#498b9b',5)
    for(let i=5;i<48;i+=9)oval(...river[i],3,3,'#a33d1d')
    label('LA LOIRE',x+97,y+21,13,'#3a443b')
    light(x+94,y+45,89,'#ffedac5c')
  }
  return {canvas:c.canvas,rect,line,oval,light,label,oak,masonry,poster,map}
}

function room(kind,w,h,depth){
  const attic=kind==='attic',vault=kind==='vault'
  const res=attic?128:vault?384:512
  const side=atelier(depth,h,res),top=atelier(w,depth,res),floor=atelier(w,depth,res)
  const back=atelier(w,h,res)
  side.masonry()
  if(!attic)side.poster(depth*.33,68,'#417780','LOIRE')
  top.rect(0,0,w,depth,'#ae8050')
  floor.rect(0,0,w,depth,'#4e372b')
  for(let i=0;i<w;i+=36)for(let j=0;j<depth;j+=36){
    floor.rect(i,j,35,35,(i+j)%72?'#9a7354':'#c7a781')
  }
  for(let j=0;j<depth;j+=74){
    top.rect(0,j,w,17,'#513023');top.rect(0,j+14,w,2,'#855c39')
  }
  floor.light(w*.57,depth*.43,180,vault?'#ffca8866':'#fff0d766')
  back.masonry()
  const {rect,light,line,poster,map,label}=back
  if(vault){
    for(const x of [105,310,504]){
      rect(x-70,106,140,210,'#37261f')
      back.oval(x,107,70,72,'#37261f')
      rect(x-58,117,116,169,'#674530')
      for(let i=0;i<16;i++){
        const a=i/16*Math.PI
        line([[x+74*Math.cos(a),107-74*Math.sin(a)],[x+88*Math.cos(a),107-88*Math.sin(a)]],'#ffe5b6',1.8)
      }
      rect(x-62,112,124,5,'#d6a855')
      for(let j=0;j<4;j++)rect(x-58,143+j*34,116,5,'#342019')
      light(x,131,117,'#f8a53b93')
    }
    poster(397,89,'#8e4839','TOURAINE')
    for(let i=0;i<4;i++)for(let j=0;j<7;j++){
      const x=480+j*11,y=146+i*34
      rect(x+2,y-23,3,7,'#bea467');rect(x,y-17,7,14,i%2?'#362a1b':'#303623')
      rect(x+1,y-12,5,6,'#d7c59f')
    }
    label('ACCUEIL',310,97,16,'#f8da88')
  }else if(attic){
    rect(0,0,w,h,'#806d58')
    for(let i=0;i<w;i+=12)rect(i,0,1.5,h,'#4e4034')
    for(const x of [84,286]){
      light(x,76,108,'#ffe9c9');light(x,76,43,'#fffdf3')
      line([[x-85,140],[x-24,0]],'#341e15',12)
    }
  }else{
    for(const x of [25,305,572,835,1060])rect(x,0,12,h,'#4e3424')
    poster(86,75,'#297b8d','LANGEAIS');poster(188,75,'#b94d2f','CHÂTEAUX')
    map(363,79)
    poster(593,79,'#226d73','LA LOIRE');poster(739,73,'#a04232','TOURAINE')
    poster(959,76,'#335978','LANGEAIS');poster(853,76,'#bc7335','VILLANDRY')
    for(const x of [130,455,689,934])light(x,74,177,'#fff3db5e')
  }
  const cube=new T.CubeTexture([side.canvas,side.canvas,top.canvas,floor.canvas,back.canvas,back.canvas])
  cube.name='Loire · '+kind
  cube.colorSpace=T.SRGBColorSpace;cube.anisotropy=8;cube.needsUpdate=true
  return cube
}

function layer(draw){
  const a=atelier(1100,280,1024,256)
  draw(a)
  const map=new T.CanvasTexture(a.canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function foyerArt(){
  const counter=layer(({rect,oak,oval,label,line})=>{
    oak(246,180,326,100)
    rect(241,171,336,9,'#463635');rect(241,171,336,3,'#ffdfa2')
    rect(346,194,134,40,'#203c3d');label('ACCUEIL',413,220,17,'#f0d998')
    for(const x of [275,444]){
      rect(x,139,49,29,'#253335');rect(x+17,168,12,4,'#41362a')
      rect(x+1,140,47,1,'#c7c1ae');rect(x+19,167,10,5,'#827458')
    }
    oval(370,168,8,4,'#b9934d');rect(369,162,2,4,'#d9b469')
    rect(361,169,18,3,'#493522');rect(337,163,19,8,'#dbc7ab')
    for(const x of [131,664,895]){
      oak(x,142,81,138)
      for(let j=0;j<4;j++){
        for(let i=0;i<4;i++){
          const a=x+3+i*19,b=119+j*36+(i*j+x)%5
          rect(a,b,17,28,['#ddd3ab','#a4583a','#256177','#dfa84b','#82955c'][(i+j+x)%5])
          rect(a+2,b+3,13,2,'#fff2d6')
          line([[a,b+18],[a+8,b+12],[a+14,b+16]],'#384744',5)
          rect(a+3,b+14,4,6,'#ecdbb8');rect(a+8,b+10,3,9,'#f3d9a8')
          rect(a,b+20,17,5,'#1f27284a')
        }
        rect(x-2,143+j*36,85,5,'#4d3021');rect(x-2,143+j*36,85,1,'#d6b77f')
      }
    }
    // Olive in a terracotta pot, just inside the last exhibition bay.
    rect(941,238,34,42,'#884323');rect(937,232,42,9,'#bb6941')
    for(let i=0;i<44;i++){
      const x=956+Math.sin(27*i)*(18+i*.52),y=221-i*2.15
      line([[958,234],[951,183],[x,y]],'#54432d',1.8)
      for(let j=0;j<6;j++)oval(x+11*Math.cos(j),y+9*Math.sin(j),7,3,j%2?'#667141':'#38472d')
    }
  })
  const pendants=layer(({rect,oval,light})=>{
    for(const x of [102,250,302,372,451,657,824,989]){
      const y=82+(x%5)*3
      rect(x-1,0,2,y,'#2d2420');oval(x,y,14,12,'#80502b')
      rect(x-15,y,30,6,'#bb883e');oval(x,y+6,15,4,'#fff7c3')
      light(x,y+9,36,'#ffda78b5');oval(x,y+7,10,5,'#fffed9')
    }
  })
  return {office:room('office',1100,280,318),vault:room('vault',620,315,310),
    attic:room('attic',360,160,210),counter,pendants}
}
