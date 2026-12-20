import {clamp,dist,smooth,angle} from './math.js'
import {normalize,metres} from './navigation.js'
const el=id=>document.getElementById(id)
const tau=2*Math.PI
const land='#173035', water='#205065',ink='#0a1c24',light='#fff9e9',gold='#ffd08a'
function trace(line,close=false){
  const path=new Path2D()
  for(let i=0;i<line.length;i++){
    const [x,z]=line[i]
    if(!i)path.moveTo(x,z)
    else path.lineTo(x,z)
  }
  if(close)path.closePath()
  return path
}
function stroke(c,p,col,w,dash=null){
  c.strokeStyle=col;c.lineWidth=w
  if(dash)c.setLineDash(dash)
  c.stroke(p)
  if(dash)c.setLineDash([])
}
function circle(c,x,y,r,fill,border=null,w=1){
  c.beginPath();c.arc(x,y,r,0,tau)
  if(fill){c.fillStyle=fill;c.fill()}
  if(border){c.strokeStyle=border;c.lineWidth=w;c.stroke()}
}
function arrow(c,x,y,yaw,size=1){
  c.save();c.translate(x,y);c.rotate(-yaw);c.scale(size,size)
  c.beginPath();c.moveTo(0,-13);c.lineTo(9,10);c.lineTo(0,6);c.lineTo(-9,10);c.closePath()
  c.lineWidth=3;c.strokeStyle='#091e26';c.stroke();c.fillStyle=light;c.fill()
  c.restore()
}
const newCanvas=(size,height=size)=>{
  const c=document.createElement('canvas')
  c.width=size;c.height=height
  return c
}

class Chart {
  constructor(map){
    this.map=map
    // Hypsometric tints are computed from the same NGF elevations as the tyres.
    const [west,north,east,south]=map.extent
    const width=(east-west)/4,height=(south-north)/4
    this.region=[west,north,east-west,south-north]
    const relief=this.relief=newCanvas(width,height)
    const c=relief.getContext('2d')
    const raw=c.createImageData(width,height)
    for(let i=0;i<width*height;i++){
      const n=(i%width)*2+Math.floor(i/width)*2*map.width
      const h=map.ground[n]*.01
      const shade=clamp(1+.0017*(map.ground[n]-(map.ground[n+2]??map.ground[n])),.87,1.12)
      const hill=smooth(46,91,h)
      const vegetation=map.surface[n]===4?1:0
      const contour=Math.abs(h/5-Math.round(h/5))<.035&&h>47?.82:1
      const rgb=[23+hill*12-vegetation*8,46+hill*15+vegetation*7,52+hill*4]
      for(let j=0;j<3;j++)raw.data[i*4+j]=rgb[j]*shade*contour
      raw.data[i*4+3]=255
    }
    c.putImageData(raw,0,0)
    this.buildings=new Path2D()
    for(const b of map.map.buildings)this.buildings.addPath(trace(b.pts,true))
    // Reuse the surveyed deck, coping and court rings. These are map
    // symbols only. Pool water doesn't belong to the lake flood mask.
    this.apron=new Path2D();this.pool=new Path2D();this.court=new Path2D()
    for(const q of map.map.quarters??[]){
      for(const f of q.floors){
        if(f.symbol==='apron')this.apron.addPath(trace(f.ring,true))
        if(f.symbol==='court')this.court.addPath(trace(f.ring,true))
      }
      for(const s of q.solids)if(s.symbol==='pool')this.pool.addPath(trace(s.ring,true))
    }
    this.waterways=new Path2D();this.river=new Path2D();this.foot=new Path2D();this.rail=new Path2D()
    for(const w of map.map.waters){
      this.waterways.addPath(trace(w.outer,true))
      for(const h of w.inner)this.waterways.addPath(trace(h,true))
    }
    for(const r of map.map.roumer)this.river.addPath(trace(r))
    for(const w of map.map.paths)if(!w.private)this.foot.addPath(trace(w.pts))
    for(const w of map.map.rail)if(w.main)this.rail.addPath(trace(w.pts))
    this.border=new Path2D()
    for(const ring of map.map.commune??[])this.border.addPath(trace(ring,true))
    this.motorway=new Path2D()
    for(const w of map.map.motorway??[])this.motorway.addPath(trace(w.pts))
    this.classes=Array.from({length:5},()=>new Path2D())
    for(const w of map.map.ways){
      const k=w.private?0:w.kind==='service'?1:w.kind==='primary'?4:w.kind==='secondary'||w.kind==='tertiary'?3:2
      this.classes[k].addPath(trace(w.p))
    }
    const resolution=Math.min(1,4096/(east-west))
    this.base=newCanvas(Math.round((east-west)*resolution),Math.round((south-north)*resolution))
    const b=this.base.getContext('2d',{alpha:false})
    b.scale(this.base.width/(east-west),this.base.height/(south-north))
    b.translate(-west,-north)
    this.draw(b,1,true)
  }
  draw(c,scale,mini=false){
    c.fillStyle=land;c.fillRect(...this.region)
    c.drawImage(this.relief,...this.region)
    c.lineJoin=c.lineCap='round'
    c.fillStyle=water;c.fill(this.waterways,'evenodd')
    stroke(c,this.waterways,'#32738b',Math.max(1.35,.8/scale))
    stroke(c,this.river,'#347e97',Math.max(5,2.4/scale))
    if(mini||scale>.48){
      c.fillStyle='#66716a';c.fill(this.apron)
      c.fillStyle='#29869f';c.fill(this.pool)
      c.fillStyle='#3d6960';c.fill(this.court)
      stroke(c,this.pool,'#86c0c8',Math.max(.43,.85/scale))
      stroke(c,this.court,'#76908a',Math.max(.4,.8/scale))
    }
    c.fillStyle=mini?'#516468':'#40555a';c.fill(this.buildings)
    if(scale>.48)stroke(c,this.foot,'#617c78',Math.max(1.4,1/scale),[3,4])
    if(!mini&&scale<1)stroke(c,this.border,'#f9c5744f',1.8/scale,[4/scale,7/scale])
    stroke(c,this.motorway,ink,Math.max(11,2/scale))
    stroke(c,this.motorway,'#9b9180',Math.max(7,.85/scale))
    stroke(c,this.rail,ink,Math.max(4,2/scale))
    stroke(c,this.rail,'#938c7f',Math.max(1.05,.8/scale),[4,5])
    const shades=['#4b6267','#75858a','#b3c0be','#d5d9ce','#f7eed9']
    const mins=[.65,.96,1.52,2.35,3.8],meters=[2.5,3.2,4.9,6.1,7.5]
    for(let k=0;k<5;k++){
      const width=Math.max(mins[k]/scale,meters[k])
      stroke(c,this.classes[k],ink,width+Math.min(3,1.5/scale))
      stroke(c,this.classes[k],shades[k],width)
    }
  }
  route(c,nav,unit){
    if(!nav.route)return
    c.beginPath()
    const first=nav.route.at(nav.progress)
    c.moveTo(first.x,first.z)
    for(let i=first.i+1;i<nav.route.pts.length;i++){
      const p=nav.route.pts[i];c.lineTo(p.x,p.z)
    }
    c.strokeStyle='#103a43';c.lineWidth=unit*8;c.stroke()
    c.strokeStyle='#34e5d4';c.lineWidth=unit*4.8;c.stroke()
  }
  walk(c,goal,unit){
    c.save()
    c.lineJoin=c.lineCap='round'
    c.beginPath()
    for(const p of goal.onFoot)c.lineTo(p.x,p.z)
    c.lineWidth=unit*5;c.strokeStyle='#10282cdc';c.stroke()
    c.setLineDash([unit,unit*5])
    c.lineWidth=unit*2.7;c.strokeStyle=gold;c.stroke()
    c.restore()
  }
}

export class Atlas {
  constructor(nav,action){
    this.nav=nav;this.net=nav.net;this.action=action
    this.chart=new Chart(this.net)
    this.canvas=el('mapView')
    this.mini=el('compass').getContext('2d')
    const shade=this.vignette=this.mini.createRadialGradient(0,0,160,0,0,202)
    shade.addColorStop(0,'#00000000');shade.addColorStop(1,'#00071180')
    this.list=nav.places;this.selection=nav.places[0];this.query=el('query')
    this.query.addEventListener('input',()=>{
      const q=normalize(this.query.value)
      this.list=this.nav.search(q)
      const names=new Set()
      this.list=this.list.filter(a=>{
        if(names.has(a.name))return false
        names.add(a.name);return true
      })
      this.select(this.list[0]??null,!!q)
      this.entries()
      el('places').scrollTop=0
    })
    this.query.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();this.query.blur();action('pause')}
      if(e.key==='Enter'){this.query.blur();action('route')}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();this.shift(e.key==='ArrowDown'?1:-1)}
      e.stopPropagation()
    })
    const canvas=this.canvas
    let pan=null
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();this.zoom(Math.exp(-e.deltaY*.0012),e.clientX,e.clientY)
    },{passive:false})
    canvas.addEventListener('pointerdown',e=>{
      canvas.setPointerCapture(e.pointerId)
      pan={x:this.x,z:this.z,a:e.clientX,b:e.clientY,moved:false}
    })
    canvas.addEventListener('pointermove',e=>{
      if(!pan)return
      const dx=e.clientX-pan.a,dy=e.clientY-pan.b
      if(Math.abs(dx)+Math.abs(dy)>4)pan.moved=true
      if(!pan.moved)return
      const [x0,z0,x1,z1]=this.net.map.bounds
      this.x=clamp(pan.x-dx/this.scale,x0,x1)
      this.z=clamp(pan.z-dy/this.scale,z0,z1)
      this.queue()
    })
    canvas.addEventListener('pointerup',e=>{
      if(pan&&!pan.moved){
        const x=this.x+(e.clientX-this.cx)/this.scale,z=this.z+(e.clientY-this.cy)/this.scale
        // Several neighbouring shopfronts can fit in the same touch radius.
        let hit,nearest=12/this.scale
        for(const p of this.nav.places){
          const d=Math.hypot(p.x-x,p.z-z)
          if(d<nearest){hit=p;nearest=d}
        }
        const target=hit??this.nav.pin(x,z)
        if(target)this.select(target,false)
      }
      pan=null
    })
    canvas.addEventListener('pointercancel',()=>pan=null)
  }
  open(player){
    this.player=player
    this.x=Math.abs(player.x)>940?player.x:0;this.z=Math.abs(player.z)>1000?player.z:-85
    this.query.value=''
    this.list=this.nav.places
    this.resize(true)
    const walking=player!==this.nav.car&&this.nav.footGoal&&dist(player,this.nav.footGoal)<75
    this.select(this.nav.goal??this.nav.footGoal??this.selection??this.list[0],walking)
    this.entries()
    el('clear').hidden=!this.nav.route&&!this.nav.footGoal
  }
  resize(center=false){
    const panel=document.querySelector('.mapPanel').getBoundingClientRect()
    const vertical=panel.width>innerWidth*.85
    this.w=innerWidth-(vertical?0:panel.width)
    this.h=innerHeight-(vertical?panel.height:0)
    this.cx=innerWidth-this.w/2;this.cy=this.h/2
    const ratio=this.ratio=Math.min(2,devicePixelRatio)
    this.canvas.width=innerWidth*ratio
    this.canvas.height=innerHeight*ratio
    this.min=Math.min(this.w/(this.chart.region[2]+230),this.h/(this.chart.region[3]+230))
    if(center)this.scale=Math.min(this.w/2270,this.h/2400)
    this.queue()
  }
  entries(){
    const area=el('places')
    area.replaceChildren()
    for(const p of this.list){
      const b=document.createElement('button')
      b.dataset.place=p.id
      b.textContent=p.name
      const small=document.createElement('small')
      small.textContent=(p.visit?'Visit · ':'')+metres(dist(this.player,p))
      b.appendChild(small)
      b.classList.toggle('selected',p===this.selection)
      b.addEventListener('click',()=>this.select(p))
      area.append(b)
    }
    if(!this.list.length)area.textContent='No streets found'
  }
  shift(delta){
    if(!this.list.length)return
    const index=this.list.indexOf(this.selection)
    this.select(this.list[(index+delta+this.list.length)%this.list.length])
    el('places').querySelector('.selected')?.scrollIntoView({block:'nearest'})
  }
  select(p,center=true){
    this.selection=p
    if(center&&p){
      this.x=p.x;this.z=p.z
      const zoom=p.visit?Math.min(6.2,this.w/150,this.h/150):Math.min(this.w/730,this.h/660)
      this.scale=Math.max(this.scale,zoom)
    }
    for(const b of el('places').children)b.classList.toggle('selected',b.dataset.place===p?.id)
    const end=p?.access??p
    const route=p&&dist(this.nav.car,end)>10?this.net.routeTo(this.nav.car,p):null
    this.preview=route
    const detail=p?[p.visit,route?metres(route.length):dist(this.nav.car,end)<10?'Here':'Local access',p.access?'Walk from '+p.access.name:Math.round(p.y)+' m elev.',p.way.one?'One way':null].filter(Boolean).join('   ·   '):''
    el('placeName').textContent=p?.name||'Choose a point on the map'
    el('placeDetail').textContent=detail
    document.querySelector('[data-do=travel]').disabled=!p
    document.querySelector('[data-do=route]').disabled=!route
    this.queue()
  }
  zoom(mult,px=this.cx,py=this.cy){
    const prev=this.scale;this.scale=clamp(prev*mult,this.min,6.2)
    this.x+=(px-this.cx)*(1/prev-1/this.scale)
    this.z+=(py-this.cy)*(1/prev-1/this.scale)
    const [x0,z0,x1,z1]=this.net.map.bounds
    this.x=clamp(this.x,x0,x1);this.z=clamp(this.z,z0,z1)
    this.queue()
  }
  centre(){
    this.x=this.player.x;this.z=this.player.z;this.scale=1.6;this.queue()
  }
  queue(){
    if(!this.queued)this.queued=requestAnimationFrame(()=>{this.queued=0;this.draw()})
  }
  draw(){
    const c=this.canvas.getContext('2d')
    c.setTransform(this.ratio,0,0,this.ratio,0,0)
    const {x,z,scale,cx,cy,nav,player}=this
    if(!player)return
    const px=u=>cx+(u-x)*scale,py=v=>cy+(v-z)*scale
    c.fillStyle='#0c2229';c.fillRect(0,0,innerWidth,innerHeight)
    c.save();c.translate(cx,cy);c.scale(scale,scale);c.translate(-x,-z)
    this.chart.draw(c,scale)
    if(this.preview)this.chart.route(c,{route:this.preview,progress:0},.8/scale)
    else this.chart.route(c,nav,.8/scale)
    if(this.selection?.onFoot)this.chart.walk(c,this.selection,1/scale)
    c.restore()
    c.textAlign='center';c.textBaseline='middle'
    c.lineJoin='round'
    const label=(title,x,y,col=light)=>{
      c.lineWidth=3.8;c.strokeStyle='#10282cdc';c.strokeText(title,x,y)
      c.fillStyle=col;c.fillText(title,x,y)
    }
    const blocked=[]
    const space=(x,y,w)=>{
      if(x-w/2<cx-this.w/2+6||x+w/2>innerWidth-5||y<12||y>this.h-16)return false
      if(blocked.some(p=>Math.abs(p.y-y)<20&&Math.abs(p.x-x)<(p.w+w)/2+7))return false
      blocked.push({x,y,w});return true
    }
    const sel=this.selection
    if(sel){
      const u=px(sel.x),v=py(sel.z)
      if(sel.onFoot)circle(c,px(sel.access.x),py(sel.access.z),4,gold,ink,1)
      c.font='600 15px "Segoe UI",sans-serif'
      const width=c.measureText(sel.name).width+26
      if(space(u,v-27,width)){
        c.fillStyle=gold;c.beginPath();c.roundRect(u-width/2,v-43,width,30,4);c.fill()
        c.fillStyle=ink;c.fillText(sel.name,u,v-28)
      }
      circle(c,u,v,10,ink,gold,2.2);circle(c,u,v,4.5,gold)
    }
    c.font='600 13px "Segoe UI",sans-serif'
    for(const p of nav.places){
      if(p===sel)continue
      const u=px(p.x),v=py(p.z)
      if(p.visit&&scale>1.3){
        // Open doorway at street scale. Keep the town overview uncluttered.
        circle(c,u,v,8.5,ink,gold,1.5)
        c.fillStyle=gold;c.fillRect(u-3.5,v-5,7,10)
        c.fillStyle=ink;c.fillRect(u-1.6,v-3,3.3,8)
      }else circle(c,u,v,4.7,gold,ink,1.8)
      if(space(u,v-15,c.measureText(p.name).width))label(p.name,u,v-15)
    }
    if(scale>.75){
      c.font='500 12px "Segoe UI",sans-serif'
      for(const p of nav.streets){
        if(p.name===sel?.name)continue
        const u=px(p.x),v=py(p.z)
        const len=c.measureText(p.name).width
        if(p.way.route.length*scale<len*.79||!space(u,v,len))continue
        label(p.name,u,v,'#cee1df')
      }
    }
    if(scale>3.1){
      c.font='500 10px "Segoe UI",sans-serif'
      for(const q of nav.addresses){
        if(q.id===sel?.id)continue
        const u=px(q.x),v=py(q.z)
        if(u<0||u>innerWidth||v<0||v>this.h)continue
        if(space(u,v,q.n.length*6))label(q.n,u,v,'#d7c8a9')
      }
    }
    if(scale>1.3)for(const w of this.net.map.ways){
      if(!w.one||!w.route||w.private)continue
      for(let s=Math.min(20,w.route.length*.5);s<w.route.length;s+=52){
        const p=w.route.at(s)
        c.save();c.translate(px(p.x),py(p.z));c.rotate(-p.yaw)
        c.beginPath();c.moveTo(-2.8,2);c.lineTo(0,-2);c.lineTo(2.8,2);c.lineWidth=1.6;c.strokeStyle='#25343b';c.stroke();c.restore()
      }
    }
    if(scale<1.6){
      c.font='italic 20px Georgia, serif'
      const u=px(-490),v=py(716)
      if(space(u,v,90))label('La Loire',u,v,'#add5e3')
    }
    const u=px(player.x),v=py(player.z)
    circle(c,u,v,19,'#37d8cf44','#39dad0',1.8)
    arrow(c,u,v,player.yaw,1.03)
    if(player!==nav.car)circle(c,px(nav.car.x),py(nav.car.z),6,light,ink,2)
    c.font='700 14px "Segoe UI",sans-serif'
    label('N',innerWidth-45,29);arrow(c,innerWidth-45,55,0,.72)
    const metres=[10,20,50,100,200,500].find(q=>q*scale>=61)||500
    const d=metres*scale,ox=cx-this.w/2+30,oy=this.h-38
    c.strokeStyle=light;c.lineWidth=2;c.beginPath();c.moveTo(ox,oy-5);c.lineTo(ox,oy);c.lineTo(ox+d,oy);c.lineTo(ox+d,oy-5);c.stroke()
    c.font='500 12px "Segoe UI",sans-serif';label(metres+' m',ox+d/2,oy-13)
  }
  hud(player,heading,dt){
    const c=this.mini,nav=this.nav
    const r=215
    const walking=player!==nav.car
    const goal=nav.goal??nav.footGoal
    const trail=walking&&goal?.onFoot&&!goal.n&&dist(player,goal.access)<100
    // Keep both the parked car and the entrance in view, close enough to
    // resolve short changes of direction at the base of the château steps.
    const scale=trail?clamp(163/Math.max(1,dist(player,goal),dist(player,nav.car)),1.93,11)
      :1.48-.5*smooth(0,35,Math.abs(player.speed))+(walking?.45:0)
    c.clearRect(0,0,r*2,r*2);c.save();c.translate(r,r)
    circle(c,0,0,198,'#031521cc','#fffbec96',3);c.clip()
    c.save()
    c.rotate(heading);c.scale(scale,scale);c.translate(-player.x,-player.z)
    c.globalAlpha=.87;c.drawImage(this.chart.base,...this.chart.region);c.globalAlpha=1
    c.lineCap=c.lineJoin='round'
    if(trail)this.chart.walk(c,goal,2.65/scale)
    else this.chart.route(c,nav,2.1/scale)
    if(walking)circle(c,nav.car.x,nav.car.z,8/scale,light,ink,3/scale)
    if(nav.goal||trail){
      const end=walking?goal:goal.access??goal
      circle(c,end.x,end.z,12/scale,gold,ink,3/scale)
    }
    c.restore()
    circle(c,0,0,trail?19:29,'#38d3bd38','#70e7df94',2)
    arrow(c,0,0,player.yaw-heading,trail?1.54:2.18)
    circle(c,0,0,201,this.vignette)
    c.restore()
    const nx=r+Math.sin(heading)*191,nz=r-Math.cos(heading)*191
    circle(c,nx,nz,21,light)
    c.font='bold 23px Arial';c.fillStyle=ink;c.textBaseline='middle';c.textAlign='center';c.fillText('N',nx,nz+1)
  }
}
