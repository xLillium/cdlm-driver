// Vintage 1960s French camping caravan for the Loire guinguette & slipway camping.
// Blender metres, Z up, X=length (tow hitch +X), Y=width (door & main window -Y),
// Z=0 at tyre contact, origin centred at the wheel axle. One opaque VertexColors Part.
import {Part,rgb,tone,rng,tau} from './forms.js'
import {tube,lathe,sag,oak} from './atelier.js'

const {cos,sin,abs,hypot,PI}=Math
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const d=hypot(...a);return a.map(t=>t/d)}

// Closed manifold tube loop (no duplicate endpoint, no internal caps -> 0 non-manifold edges).
function closedTube(p,pts,r,col,n=5,smooth=true){
  const m=pts.length
  let x
  const rings=pts.map((o,i)=>{
    const prev=pts[(i-1+m)%m], next=pts[(i+1)%m]
    const t=unit([next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]])
    const v=x?unit(cross(t,x)):unit(cross(t,abs(t[0])<.9?[1,0,0]:[0,1,0]))
    x=cross(v,t)
    return p.ring(n,a=>{
      const c=cos(a),s=sin(a)
      return [...o.map((k,j)=>k+r*(x[j]*c+v[j]*s)),tone(col,.92+.14*(x[2]*c+v[2]*s))]
    })
  })
  p.loft(rings,smooth,true)
}

// Revolve a profile [[dy, r, shade], ...] around the Y axis (dy ascending) with outward winding.
// Phase-aligned so a=0 lands at the bottom contact patch (-Z -> exact Z = 0.0000).
function wheelLathe(p,x,y,z,profile,col,n=18){
  p.loft(profile.map(([dy,r,k=1])=>p.ring(n,a=>{
    const b=a+PI*.5, c=cos(b), s=-sin(b)
    return [x+r*c,y+dy,z+r*s,tone(col,k*(.92+.12*s))]
  })),true)
}

// Quarter-ellipse arc in (X, Z) from angle a0 to a1.
function arcXZ(cx,cz,rx,rz,a0,a1,steps){
  const pts=[]
  for(let i=0;i<=steps;i++){
    const a=a0+(a1-a0)*(i/steps)
    pts.push([cx+rx*cos(a),cz+rz*sin(a)])
  }
  return pts
}

// Side-elevation silhouette in (X, Z) ordered clockwise (+X roof, -Z front, -X floor, +Z rear)
// so lofting along ascending Y gives outward normals on every band and both side caps.
function bodyProfile(){
  const pts=[]
  pts.push([-1.84,.38,'under'])
  pts.push([-1.94,.52,'skirt'])
  pts.push([-1.96,.86,'lower'])
  // Tight 1.2 cm split pair at beltline Z = 1.22 (covered by proud zinc beltline trim)
  pts.push([-1.96,1.214,'beltL'])
  pts.push([-1.96,1.226,'beltU'])
  pts.push([-1.95,1.62,'upper'])
  for(const [x,z] of arcXZ(-1.55,1.88,.38,.42,PI,PI*.5,4))pts.push([x,z,'roof'])
  pts.push([-.82,2.345,'roof'])
  pts.push([0,2.362,'roof'])
  pts.push([.78,2.342,'roof'])
  for(const [x,z] of arcXZ(1.40,1.86,.42,.44,PI*.5,0,4))pts.push([x,z,'roof'])
  pts.push([1.86,1.56,'upper'])
  pts.push([1.90,1.226,'beltU'])
  pts.push([1.90,1.214,'beltL'])
  pts.push([1.88,.84,'lower'])
  pts.push([1.82,.52,'skirt'])
  pts.push([1.72,.38,'under'])
  pts.push([.68,.37,'under'])
  pts.push([-.74,.37,'under'])
  return pts
}

function sliceCoord(x,z,t,halfW){
  const at=abs(t),y=t*halfW
  const shoulder=Math.max(0,(z-1.92)/.44)
  const dzRoof=-.082*shoulder*Math.pow(at,3.2)
  const tuck=Math.max(0,(.68-z)/.31)
  const yEff=y*(1-.032*tuck)
  const dxEnd=-.042*Math.sign(x)*Math.pow(at,4.0)*(abs(x)>1.35?1:0)
  return [x+dxEnd,yEff,z+dzRoof]
}

// Softly rounded two-tone caravan shell + continuous zinc awning rails + 4-side beltline trim.
function buildShell(p,pal){
  const prof=bodyProfile()
  const halfW=.955
  const yTs=[-1,-.98,-.92,-.80,-.52,0,.52,.80,.92,.98,1]
  const r=rng(4409)

  const loops=yTs.map(t=>{
    const at=abs(t)
    return prof.map(([x,z,zone])=>{
      const [px,py,pz]=sliceCoord(x,z,t,halfW)
      let c
      if(zone==='under'){
        c=tone(pal.under,.78+.08*(1-at))
      }else if(zone==='skirt'){
        c=tone(pal.body,.70+.08*at)
      }else if(zone==='lower'||zone==='beltL'){
        const h=(pz-.45)/.77
        const pat=.82+.22*h-.05*(1-at)*(pz<1.2?1:0)+(r()-.5)*.014
        c=tone(pal.body,pat)
      }else if(zone==='beltU'||zone==='upper'){
        const h=(pz-1.22)/.88
        const pat=.89+.13*h+(r()-.5)*.012
        c=tone(pal.cream,pat)
      }else{
        const crown=1-.10*at*at
        const pat=.93+.11*crown+(r()-.5)*.012
        c=tone(pal.roof,pat)
      }
      return p.point(px,py,pz,c)
    })
  })
  p.loft(loops,true)

  // Period turquoise upper pinstripe under eaves + dark chassis skirt + zinc lower rubbing rail
  for(const s of [-1,1]){
    p.box(-.04,s*(halfW+.003),2.08,3.26,.008,.048,tone(pal.body,.94))
    p.box(-.06,s*(halfW-.016),.395,3.56,.024,.055,tone(pal.dark,.92))
    p.box(-.06,s*(halfW-.002),.435,3.58,.020,.022,pal.zinc)
  }

  // Continuous brushed-zinc corner awning rail wrapping both side silhouettes
  for(const s of [-1,1]){
    const railPts=[]
    for(let i=0;i<prof.length;i++){
      const [x,z,zone]=prof[i]
      if(zone==='under'&&abs(x)<1.6)continue
      const [px,py,pz]=sliceCoord(x,z,s*.99,halfW)
      railPts.push([px,py+s*.013,pz])
    }
    tube(p,railPts,.016,pal.zinc,5,true)
  }

  // Continuous 4-side horizontal beltline moulding (satin zinc + inset black rubber strip) at Z = 1.22
  const beltOutline=out=>{
    const w=halfW+out, xf=1.90+out, xr=-1.96-out, cr=.095
    return [
      [xr+cr,-w],[xf-cr,-w],[xf,-w+cr],[xf,w-cr],
      [xf-cr,w],[xr+cr,w],[xr,w-cr],[xr,-w+cr],
    ]
  }
  const makeBand=(z0,z1,out,col)=>{
    const pts=beltOutline(out)
    const inner=beltOutline(out-.016)
    const r0=pts.map(([x,y])=>p.point(x,y,z0,tone(col,.84)))
    const r1=pts.map(([x,y])=>p.point(x,y,z1,tone(col,1.04)))
    const i0=inner.map(([x,y])=>p.point(x,y,z0,tone(col,.76)))
    const i1=inner.map(([x,y])=>p.point(x,y,z1,tone(col,.98)))
    p.join(r0,r1,false)
    p.join(i0,r0,false)
    p.join(r1,i1,false)
    p.join(i1,i0,false)
  }
  makeBand(1.196,1.244,.019,pal.zinc)
  makeBand(1.209,1.231,.025,pal.rubber)
}

// Recessed caravan window with rounded rubber seal + brushed-zinc frame, 3-stop sky glass,
// drawn pleated vintage curtains & optional propped-open acrylic casement with stays.
function buildWindow(p,pal,{x,y,z,w,h,face,curtains=true,propped=false,tiltX=0}){
  const isSide=face==='side-'||face==='side+'
  const s=(face==='side+'||face==='front')?1:-1
  const halfW=w*.5, halfH=h*.5

  const pt=(u,v,d,c)=>{
    if(isSide)return p.point(x+u,y+s*d,z+v,c)
    return p.point(x+s*(d+v*tiltX),y+u,z+v,c)
  }
  const boxLoc=(u,v,d,bu,bv,bd,col)=>{
    if(isSide)p.box(x+u,y+s*d,z+v,bu,bd,bv,col)
    else p.box(x+s*(d+v*tiltX),y+u,z+v,bd,bu,bv,col)
  }

  // Shadow recess backing box sitting proud of body wall (zero z-fighting)
  boxLoc(0,0,.008,w+.03,h+.03,.016,pal.recess)

  // 3-stop sky-reflected vintage glass prism (verified outward normal on all 4 walls)
  const gW=w-.05, gH=h-.05
  const glassStops=[
    [-gH*.5,rgb(0x182a30)],
    [-gH*.05,rgb(0x28434a)],
    [gH*.5,rgb(0x5c7f88)],
  ]
  const gLoops=glassStops.map(([v,col])=>{
    const a=pt(-gW*.5,v,.015,tone(col,.85))
    const b=pt(gW*.5,v,.015,tone(col,.85))
    const c=pt(gW*.5,v,.022,col)
    const d=pt(-gW*.5,v,.022,col)
    return (face==='side-'||face==='front')?[a,d,c,b]:[a,b,c,d]
  })
  p.loft(gLoops,false)

  // Subtle warm interior wood dinette hint behind parted curtains
  boxLoc(0,gH*.05,.019,gW*.26,gH*.46,.004,rgb(0x524234))

  // Drawn pleated vintage curtains tucked to both sides with terracotta edge & tie-backs
  if(curtains){
    const nFolds=4
    const cw=Math.min(.23,w*.25), fw=cw/nFolds
    for(const side of [-1,1]){
      for(let i=0;i<nFolds;i++){
        const u=side*(gW*.5-fw*(i+.5))
        const depth=.025+(i%2?.009:.002)
        const shade=i%2?.78:1.02
        const cCol=i===nFolds-1?tone(pal.terracotta,shade):tone(pal.curtain,shade)
        boxLoc(u,-.01,depth,fw*.92,gH*.92,.010,cCol)
      }
      boxLoc(side*(gW*.5-cw*.52),-.05,.032,cw*.94,.026,.008,pal.terracotta)
    }
    boxLoc(0,gH*.41,.028,gW*.96,.065,.010,tone(pal.curtain,.92))
  }

  // Closed manifold rounded-corner rubber gasket + brushed-zinc outer frame
  const rC=.072
  const framePts=(rad,depth)=>{
    const pts=[]
    const corners=[
      [halfW-rad,halfH-rad,0,PI*.5],
      [-halfW+rad,halfH-rad,PI*.5,PI],
      [-halfW+rad,-halfH+rad,PI,PI*1.5],
      [halfW-rad,-halfH+rad,PI*1.5,tau],
    ]
    for(const [cu,cv,a0,a1] of corners){
      for(let i=0;i<=2;i++){
        const a=a0+(a1-a0)*(i/2)
        const u=cu+rad*cos(a), v=cv+rad*sin(a)
        if(isSide)pts.push([x+u,y+s*depth,z+v])
        else pts.push([x+s*(depth+v*tiltX),y+u,z+v])
      }
    }
    return pts
  }
  closedTube(p,framePts(rC,.023),.020,pal.rubber,5,true)
  closedTube(p,framePts(rC-.004,.031),.012,pal.zinc,5,true)
  boxLoc(0,halfH+.034,.022,w+.07,.016,.024,pal.zinc)

  // Propped-open hinged casement frame + slim chrome telescopic stays
  if(propped&&isSide){
    const ang=.36
    const dBot=h*sin(ang), zBot=z+halfH-h*cos(ang)
    const rim=[
      [x-halfW,y+s*.036,z+halfH],
      [x+halfW,y+s*.036,z+halfH],
      [x+halfW,y+s*(.036+dBot),zBot],
      [x-halfW,y+s*(.036+dBot),zBot],
    ]
    closedTube(p,rim,.011,pal.zinc,5,false)
    for(const su of [-1,1]){
      const ux=x+su*(halfW-.06)
      tube(p,[[ux,y+s*.028,z-halfH+.10],[ux,y+s*(.036+dBot*.78),zBot+.08]],.006,pal.chrome,5)
    }
  }
}

// Inset vintage Dutch-split entry door on -Y side with porthole, chrome L-handle & wooden camp step.
function buildDoor(p,pal){
  const dx=.58, w=.58, z0=.44, z1=1.96, yc=-.955
  const zm=.5*(z0+z1), h=z1-z0

  const doorFrame=(rad,d)=>[
    [dx-w*.5,yc-d,z0],
    ...arcXZ(dx-w*.5+rad,z1-rad,rad,rad,PI,PI*.5,2).map(([qx,qz])=>[qx,yc-d,qz]),
    ...arcXZ(dx+w*.5-rad,z1-rad,rad,rad,PI*.5,0,2).map(([qx,qz])=>[qx,yc-d,qz]),
    [dx+w*.5,yc-d,z0],
  ]
  closedTube(p,doorFrame(.075,.012),.018,pal.rubber,5,true)
  closedTube(p,doorFrame(.072,.020),.012,pal.zinc,5,true)

  // Recessed dark jamb + inset two-tone door skin + matching beltline continuity
  p.box(dx,yc-.006,zm,w-.01,.014,h-.01,pal.recess)
  p.box(dx,yc-.012,.82,w-.05,.016,.74,tone(pal.body,.94))
  p.box(dx,yc-.012,1.58,w-.05,.016,.70,tone(pal.cream,.97))
  p.box(dx,yc-.022,1.22,w-.03,.020,.038,pal.zinc)
  p.box(dx,yc-.028,1.22,w-.04,.012,.016,pal.rubber)

  // Small upper door window with pleated cream top blind
  buildWindow(p,pal,{x:dx,y:yc-.010,z:1.63,w:.34,h:.40,face:'side-',curtains:false})
  for(let i=0;i<4;i++){
    p.box(dx-.09+i*.06,yc-.034,1.76,.050,.008,.11,tone(pal.cream,i%2?.82:1.0))
  }

  // Vintage chrome L-lever door handle, escutcheon, hinges & vertical entry grab rail
  const hx=dx-.21, hz=1.13
  p.box(hx,yc-.028,hz,.046,.016,.115,pal.chrome)
  p.box(hx,yc-.037,hz-.025,.018,.006,.024,pal.dark)
  tube(p,[[hx,yc-.032,hz+.022],[hx,yc-.072,hz+.022],[hx+.095,yc-.068,hz+.016]],.009,pal.chrome,5)
  for(const hzH of [.70,1.42,1.80])p.box(dx+w*.5+.004,yc-.028,hzH,.026,.024,.065,pal.chrome)

  tube(p,[
    [dx-.38,yc-.016,1.02],[dx-.38,yc-.064,1.04],
    [dx-.38,yc-.064,1.34],[dx-.38,yc-.016,1.36],
  ],.011,pal.chrome,5)
  for(const gz of [1.02,1.36])p.box(dx-.38,yc-.018,gz,.036,.016,.036,pal.chrome)

  // Weathered oak & iron camp entry step (marchepied) resting cleanly at Z = 0.000
  const sy=yc-.16
  for(const sx of [-.20,.20]){
    tube(p,[[dx+sx,sy-.10,.008],[dx+sx,sy-.08,.195],[dx+sx,sy+.08,.195],[dx+sx,sy+.10,.008]],.011,pal.iron,5)
    p.box(dx+sx,sy,.008,.032,.22,.016,pal.rubber)
  }
  tube(p,[[dx-.20,sy,.12],[dx+.20,sy,.12]],.009,pal.iron,5)
  for(let k=0;k<3;k++)p.box(dx,sy-.085+k*.085,.208,.48,.072,.024,tone(oak,.90+k*.05))
}

// Open sunny striped canvas awning (casquette pare-soleil) over rear -X short end window.
function buildEndAwning(p,pal){
  const xWall=-1.96, zTop=1.97, proj=.58, drop=.30, awW=1.34
  const nGores=7, gw=awW/nGores, y0=-awW*.5

  p.box(xWall-.018,0,zTop+.012,.034,awW+.08,.026,pal.zinc)

  const nLen=4
  for(let g=0;g<nGores;g++){
    const ya=y0+g*gw+.0015, yb=y0+(g+1)*gw-.0015
    const baseCol=(g%2===0)?pal.awningStripe:pal.awningCream
    const loops=[]
    for(let i=nLen;i>=0;i--){
      const t=i/nLen
      const px=xWall-.02-t*proj
      const pz=zTop-t*drop-.028*sin(PI*t)
      const sh=.90+.12*(1-t*.35)
      const colTop=tone(baseCol,sh), colBot=tone(baseCol,sh*.74)
      loops.push([
        p.point(px,ya,pz-.010,colBot),
        p.point(px,yb,pz-.010,colBot),
        p.point(px,yb,pz+.005,colTop),
        p.point(px,ya,pz+.005,colTop),
      ])
    }
    p.loft(loops,false)

    // Scalloped hanging valance (lambrequin) along leading edge
    const vx=xWall-.02-proj, vz=zTop-drop, ym=.5*(ya+yb)
    const valCol=tone(baseCol,.94)
    const vLoops=[
      [p.point(vx,ym-.032,vz-.125,tone(valCol,.80)),p.point(vx,ym+.032,vz-.125,tone(valCol,.80)),
       p.point(vx-.012,ym+.032,vz-.125,tone(valCol,.80)),p.point(vx-.012,ym-.032,vz-.125,tone(valCol,.80))],
      [p.point(vx,ya+.015,vz-.095,tone(valCol,.86)),p.point(vx,yb-.015,vz-.095,tone(valCol,.86)),
       p.point(vx-.012,yb-.015,vz-.095,tone(valCol,.86)),p.point(vx-.012,ya+.015,vz-.095,tone(valCol,.86))],
      [p.point(vx,ya,vz+.004,valCol),p.point(vx,yb,vz+.004,valCol),
       p.point(vx-.012,yb,vz+.004,valCol),p.point(vx-.012,ya,vz+.004,valCol)],
    ]
    p.loft(vLoops,false)
  }

  const fx=xWall-.02-proj, fz=zTop-drop-.006
  tube(p,[[fx,y0-.02,fz],[fx,-y0+.02,fz]],.011,pal.zinc,5)
  for(const s of [-1,1]){
    const sy=s*(awW*.5-.04)
    tube(p,[[xWall-.015,sy,zTop],[fx,sy,fz]],.009,pal.zinc,5)
    tube(p,[[xWall-.015,sy,1.30],[fx+.05,sy,fz]],.009,pal.chrome,5)
    p.box(xWall-.016,sy,1.30,.028,.032,.042,pal.zinc)
  }
}

// Front gas locker, rear signal lights & red triangular reflectors, corner grab handles, roof vent.
function buildFixtures(p,pal){
  // Front rounded gas-bottle locker (coffre a gaz) mounted above drawbar nose (+X)
  const gx0=1.85, gx1=2.22, gw=.44
  const gloops=[[gx0,gw,.44,.94],[gx1-.04,gw-.03,.46,.91],[gx1,gw-.09,.50,.85]].map(([x,w,z0,z1],idx)=>{
    const k=idx===0?.86:1.0
    return [
      p.point(x,-w,z0,tone(pal.cream,.78*k)),p.point(x,w,z0,tone(pal.cream,.78*k)),
      p.point(x,w,z1,tone(pal.cream,1.02*k)),p.point(x,-w,z1,tone(pal.cream,1.02*k)),
    ]
  })
  p.loft(gloops,false)
  p.box(2.04,0,.925,.34,.84,.024,tone(pal.body,.94))
  p.box(2.225,0,.78,.024,.065,.040,pal.chrome)

  // Rear chrome-bezel signal pods, red triangular trailer reflectors & blank enamel plate
  const rx=-1.965
  for(const s of [-1,1]){
    const ly=s*.74
    p.box(rx-.016,ly,.69,.042,.155,.072,pal.chrome)
    p.box(rx-.034,ly-s*.032,.69,.020,.072,.054,pal.tailRed)
    p.box(rx-.034,ly+s*.036,.69,.020,.058,.054,pal.amber)
    const tz=.54, tw=.068, th=.115
    const tri=(dx,sc,c)=>[
      p.point(rx-dx,ly-tw*sc,tz-th*.38*sc,c),
      p.point(rx-dx,ly+tw*sc,tz-th*.38*sc,c),
      p.point(rx-dx,ly,tz+th*.62*sc,c),
    ]
    p.loft([tri(.024,1.06,pal.rubber),tri(.004,1.12,pal.rubber)],false)
    p.loft([tri(.034,.78,pal.reflRed),tri(.022,.86,tone(pal.tailRed,.85))],false)
  }
  p.box(rx-.010,0,.55,.020,.44,.11,pal.plate)
  p.box(rx-.006,0,.55,.014,.46,.126,pal.dark)
  for(const sy of [-.14,.14])p.box(rx-.022,sy,.63,.032,.048,.024,pal.chrome)

  // Front white marker lamps & lower reflectors (+X)
  for(const s of [-1,1]){
    p.box(1.76,s*.78,2.04,.040,.048,.058,pal.chrome)
    p.box(1.78,s*.78,2.04,.022,.034,.040,pal.plate)
    p.box(1.88,s*.74,.58,.028,.062,.042,pal.plate)
  }

  // 4 Corner chrome maneuvering grab handles
  for(const [hx,dir] of [[-1.96,-1],[1.89,1]]){
    for(const s of [-1,1]){
      const y=s*.77
      tube(p,[[hx,y-.06,.95],[hx+dir*.052,y-.05,.96],[hx+dir*.052,y+.05,1.01],[hx,y+.06,1.02]],.010,pal.chrome,5)
      p.box(hx+dir*.008,y-.06,.95,.016,.028,.028,pal.chrome)
      p.box(hx+dir*.008,y+.06,1.02,.016,.028,.028,pal.chrome)
    }
  }

  // Refrigerator exterior louver vents on -Y side below kitchen window
  for(const vz of [.72,1.04]){
    p.box(1.34,-.962,vz,.34,.018,.13,pal.zinc)
    for(let i=-2;i<=2;i++)p.box(1.34,-.972,vz+i*.022,.30,.008,.009,pal.dark)
  }

  // Popped-up vintage cream roof skylight (lanterneau) & brushed-aluminum flue mushroom cap
  const lx=-.14, lz=2.362
  p.box(lx,0,lz+.022,.56,.56,.050,pal.zinc)
  p.box(lx,0,lz+.074,.62,.62,.036,tone(pal.cream,1.03))
  p.box(lx,0,lz+.098,.54,.54,.018,tone(pal.roof,1.05))
  for(const sx of [-.22,.22])for(const sy of [-.22,.22]){
    tube(p,[[lx+sx,sy,lz+.03],[lx+sx,sy,lz+.075]],.007,pal.chrome,5)
  }
  lathe(p,.74,.32,2.345,[[0,.048,.85],[.06,.042,.95],[.075,.092,1.05],[.105,.076,1.0],[.118,.018,1.02]],pal.zinc,10)
}

// Wheels with curved wheel-arch flares, steel rims, chrome baby-moon hubcaps, axle & mudflaps.
function buildRunningGear(p,pal){
  const rWheel=.285, yWheel=.855
  tube(p,[[0,-.84,rWheel],[0,.84,rWheel]],.036,pal.iron,6)
  for(const s of [-1,1]){
    const yArch=s*.955
    const archPts=[]
    for(let i=0;i<=8;i++){
      const a=PI*(1-i/8)
      archPts.push([.365*cos(a),yArch+s*.022,.36+.31*sin(a)])
    }
    tube(p,archPts,.022,pal.zinc,5,true)
    const wLoop=d=>{
      const ring=[]
      for(let i=0;i<=8;i++){
        const a=PI*(1-i/8)
        ring.push(p.point(.345*cos(a),yArch+s*d,.368+.29*sin(a),pal.recess))
      }
      return s>0?ring:ring.reverse()
    }
    p.loft([wLoop(-.008),wLoop(.007)],false)

    // Vintage 13-inch rubber tyre kissing Z = 0.000 exactly
    const wy=s*yWheel
    wheelLathe(p,0,wy,rWheel,[
      [-.078,.172,.68],[-.082,.215,.76],[-.078,.268,.84],
      [-.054,.285,.92],[.054,.285,.92],[.078,.268,.84],
      [.082,.215,.76],[.078,.172,.68],
    ],pal.tyre,18)

    // Cream-painted pressed-steel rim + domed chrome baby-moon hubcap
    const rimProf=s>0?[
      [-.055,.176,.75],[.030,.176,.94],[.055,.166,1.02],
      [.042,.125,.88],[.052,.105,.96],[.054,.012,.92],
    ]:[
      [-.054,.012,.92],[-.052,.105,.96],[-.042,.125,.88],
      [-.055,.166,1.02],[-.030,.176,.94],[.055,.176,.75],
    ]
    wheelLathe(p,0,wy,rWheel,rimProf,pal.rim,14)

    const capProf=s>0?[
      [.045,.104,.84],[.064,.098,1.04],[.084,.062,1.10],[.090,.010,1.06],
    ]:[
      [-.090,.010,1.06],[-.084,.062,1.10],[-.064,.098,1.04],[-.045,.104,.84],
    ]
    wheelLathe(p,0,wy,rWheel,capProf,pal.chrome,14)

    p.box(-.355,wy,.22,.016,.18,.24,pal.rubber)
  }
}

// Galvanized A-frame drawbar, ball coupler, overrun gaiter, handbrake, jockey wheel/jack & 4 stabilizers.
function buildChassisAndHitch(p,pal){
  for(const s of [-1,1]){
    p.box(-.06,s*.58,.335,3.52,.055,.075,pal.galv)
    tube(p,[[1.52,s*.52,.34],[2.30,s*.24,.36],[2.94,s*.032,.38]],.034,pal.galv,5,false)
  }
  p.box(2.26,0,.355,.07,.48,.055,pal.galv)
  p.box(2.74,0,.375,.28,.14,.045,pal.galv)

  for(let i=0;i<5;i++){
    p.box(2.73+i*.032,0,.392,.024,.068+(i%2?.012:0),.068+(i%2?.012:0),pal.rubber)
  }
  p.box(2.96,0,.392,.14,.072,.072,pal.iron)
  lathe(p,3.03,0,.355,[[0,.034,.75],[.04,.044,.95],[.078,.038,1.02],[.092,.014,.95]],pal.iron,8)
  tube(p,[[2.95,0,.42],[2.92,0,.53],[2.84,0,.56]],.011,pal.chrome,5)

  tube(p,[[2.62,.04,.40],[2.50,.05,.68]],.012,pal.iron,5)
  tube(p,[[2.52,.05,.62],[2.48,.05,.72]],.017,pal.rubber,5)
  sag(p,[2.54,-.04,.37],[2.96,-.04,.36],.12,.007,pal.tailRed,6)
  sag(p,[2.24,.06,.36],[2.82,.05,.38],.14,.008,pal.dark,6)

  // Wind-down Jockey Wheel / Jack (roue jockey) on -Y side of drawbar, kissing Z = 0.000
  const jx=2.48, jy=-.15, rJ=.095
  p.box(jx,jy+.04,.38,.075,.095,.085,pal.iron)
  tube(p,[[jx,jy,.13],[jx,jy,.80]],.024,pal.galv,6)
  tube(p,[[jx,jy,.80],[jx-.11,jy-.06,.82],[jx-.11,jy-.06,.90]],.009,pal.chrome,5)
  lathe(p,jx-.11,jy-.06,.84,[[0,.014,.9],[.065,.016,1.02],[.072,.008,.95]],pal.tailRed,7)
  for(const s of [-1,1])p.box(jx-.025,jy+s*.032,.12,.028,.010,.09,pal.galv)
  wheelLathe(p,jx-.03,jy,rJ,[
    [-.024,.045,.75],[-.026,.088,.88],[-.014,.095,.95],
    [.014,.095,.95],[.026,.088,.88],[.024,.045,.75],
  ],pal.tyre,12)
  wheelLathe(p,jx-.03,jy,rJ,[[-.027,.048,.90],[.027,.048,.90]],pal.zinc,8)

  // 4 Corner wind-down diagonal scissor stabilizers (verins) resting on timber blocks at Z = 0.000
  for(const [sx,sy,dir] of [[-1.66,-.70,-1],[-1.66,.70,-1],[1.46,-.68,1],[1.46,.68,1]]){
    const fx=sx+dir*.18
    p.box(sx,sy,.34,.14,.09,.04,pal.iron)
    tube(p,[[sx-dir*.12,sy,.32],[sx+dir*.26,sy,.32]],.010,pal.galv,5)
    for(const dy of [-.024,.024])tube(p,[[sx-dir*.06,sy+dy,.33],[fx,sy+dy,.024]],.012,pal.galv,5)
    tube(p,[[sx+dir*.16,sy,.32],[fx-.04*dir,sy,.16]],.010,pal.iron,5)
    p.box(fx,sy,.022,.11,.09,.014,pal.galv)
    p.box(fx,sy,.008,.16,.13,.016,tone(oak,.82))
  }
}

export function caravane(bodyHex=0x226a73){
  const p=new Part('Caravane')
  const pal={
    body:rgb(bodyHex),
    cream:rgb(0xede3cb),
    roof:rgb(0xf2ead7),
    zinc:rgb(0xbec3c4),
    chrome:rgb(0xd7dcde),
    galv:rgb(0x888f92),
    rim:rgb(0xe8dec3),
    under:rgb(0x282c2c),
    dark:rgb(0x222526),
    rubber:rgb(0x1f2122),
    tyre:rgb(0x232524),
    recess:rgb(0x161c1e),
    iron:rgb(0x3a4042),
    curtain:rgb(0xf0e1be),
    terracotta:rgb(0xb85636),
    awningStripe:rgb(0xd89b3c),
    awningCream:rgb(0xf3e8ce),
    tailRed:rgb(0xb62520),
    reflRed:rgb(0xd62d26),
    amber:rgb(0xdf8822),
    plate:rgb(0xeae6d8),
  }

  buildShell(p,pal)

  // -Y visible path side: large propped dinette window + small kitchen window + inset door & camp step
  buildWindow(p,pal,{x:-.80,y:-.955,z:1.58,w:1.18,h:.58,face:'side-',curtains:true,propped:true})
  buildWindow(p,pal,{x:1.34,y:-.955,z:1.59,w:.54,h:.52,face:'side-',curtains:true})
  buildDoor(p,pal)

  // +Y far side: matching dinette + forward kitchenette windows for full 360-deg camping reuse
  buildWindow(p,pal,{x:-.78,y:.955,z:1.58,w:1.22,h:.58,face:'side+',curtains:true})
  buildWindow(p,pal,{x:.84,y:.955,z:1.58,w:.92,h:.56,face:'side+',curtains:true})

  // Rear -X short end panoramic window + open sunny striped canvas awning
  buildWindow(p,pal,{x:-1.955,y:0,z:1.58,w:1.12,h:.58,face:'rear',curtains:true})
  buildEndAwning(p,pal)

  // Front +X canted panoramic window above gas locker & drawbar
  buildWindow(p,pal,{x:1.86,y:0,z:1.58,w:1.06,h:.54,face:'front',curtains:true,tiltX:-.11})

  buildFixtures(p,pal)
  buildRunningGear(p,pal)
  buildChassisAndHitch(p,pal)

  return p
}
