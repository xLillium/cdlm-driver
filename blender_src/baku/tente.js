// Modest 2-person European cycle-touring dome tent (Loire a Velo / Camping municipal du Lac).
// Blender metres, Z up, floor Z=0 (skirt & pegs extend to -0.06 m for +/-0.04 m slope tolerance),
// -Y towards vestibule opening, origin centred under dome. One opaque VertexColors Part, no logos.
// Flysheet catenary sag calibrated against Baku CPU Blender Cloth solve (ba.bake.physics CLOTH).
import {Part,rgb,mix,tone,rng,tau} from './forms.js'
import {tube,lathe,sag} from './atelier.js'

const {cos,sin,abs,pow,sqrt,hypot,PI}=Math

// Evaluate outer dome flysheet point at azimuth a (0=+X, -PI/2=-Y opening) and elevation v in [0,1].
// Includes Cloth-calibrated inward catenary panel sag between crossed diagonal poles + subtle
// guy-out tension folds + scalloped hem clearance + front -Y vestibule brow projection.
function flyPoint(a,v,offset=0){
  const ca=cos(a), sa=sin(a)
  // Dome centre sits slightly aft (+0.10 Y) so front vestibule extends cleanly towards -Y
  const cy=.10
  // Crossed diagonal pole angles at +/-45 deg & +/-135 deg -> sin^2(2*(a - PI/4)) = cos^2(2a)
  const midPanel=cos(2*a)*cos(2*a) // 0 along poles, 1 at panel midpoint
  // Cloth-calibrated inward catenary pull (peaks ~5.4 cm around v=0.28, eases toward crown)
  const sagBell=pow(sin(PI*pow(v,.82)),1.15)
  const catenary=-.054*midPanel*sagBell
  // Subtle micro tension crease radiating from guy-out tabs
  const ripple=.006*sin(6*a+v*2.4)*sin(PI*v)

  // Base elliptical dome radii & height (2-person European touring dome: ~1.54 x 2.04 x 1.15 m)
  const elev=v*PI*.492
  let rx=(.79+catenary+ripple+offset)*cos(elev)
  let ry=(1.02+catenary+ripple+offset)*cos(elev)
  let z=1.15*sin(elev)+.032+offset*(.4+.6*sin(elev))

  // Scalloped hem ventilation arch between corner stakes (lifted +4 cm at mid-edge, staked at poles)
  const hemLift=.042*midPanel*pow(1-v,2.6)
  z+=hemLift

  let x=rx*ca
  let y=cy+ry*sa

  // Front -Y vestibule brow canopy projection (sa < 0, centred on a = -PI/2)
  if(sa<0){
    const front=pow(-sa,1.9)
    // Porch projects smoothly outward to Y ~ -1.52 near mid-height, forming a peaked rain hood
    const brow=front*sin(PI*pow(1-v,.72))*.54
    y-=brow
    z+=front*.14*sin(PI*v)*(1-v*.45)
  }
  return [x,y,z]
}

// Build closed watertight double-sided flysheet canopy with open right-front vestibule cutaway.
function buildFlysheet(p,pal){
  const nu=24, nv=7
  const r=rng(7123)
  // Azimuths run from the right edge of the open vestibule doorway (aStart) around the dome
  // to the left edge of the open vestibule doorway (aEnd), leaving the -Y right-front bay open!
  // a = -PI/2 is straight -Y (front). Open right-front door spans a in [-1.42, -0.74] (~39 deg).
  const aStart=-.72
  const aEnd=-1.44+tau // wraps ~319 deg smoothly around +X, +Y, -X, and left-front vestibule!

  const ringPts=(thick,isInner)=>{
    const grid=[]
    for(let iv=0;iv<=nv;iv++){
      const v=iv/nv
      const row=[]
      for(let iu=0;iu<=nu;iu++){
        const u=iu/nu
        const a=aStart+(aEnd-aStart)*u
        let [x,y,z]=flyPoint(a,v,thick)
        // Taper the open doorway cut-edge slightly upward so the entrance reads like a zipped arch
        if((iu===0||iu===nu)&&iv<nv-1){
          const arch=sin(PI*(1-v))*.08
          z+=arch*.4
        }
        // Vertex colour: warm stone-sand crown (v>=0.72), sage/custom fly below, subtle AO & folds
        const midPanel=cos(2*a)*cos(2*a)
        const base=v>=.71?pal.crown:pal.fly
        let shade
        if(isInner){
          shade=.42+.18*v-.08*midPanel
        }else{
          // Darker ground bounce at hem, darker seam valleys, sunlit lift on upper dome
          const seam=(iv===5)?-.09:0
          shade=.76+.28*pow(v,.75)-.06*midPanel*sin(PI*v)+seam+(r()-.5)*.016
        }
        row.push(p.point(x,y,z,tone(base,shade)))
      }
      grid.push(row)
    }
    return grid
  }

  const out=ringPts(0,false)
  const inn=ringPts(-.014,true)

  // Outer surface (verified outward winding: u increases CCW around +Z, v increases upward)
  for(let iv=0;iv<nv;iv++){
    for(let iu=0;iu<nu;iu++){
      p.face([out[iv][iu],out[iv][iu+1],out[iv+1][iu+1],out[iv+1][iu]],true)
      // Inner shadowed underside (reversed winding -> inward normal!)
      p.face([inn[iv][iu],inn[iv+1][iu],inn[iv+1][iu+1],inn[iv][iu+1]],true)
    }
  }
  // Stitch all 4 perimeter edges (hem iv=0, crown iv=nv, doorway jambs iu=0 & iu=nu) for 100% manifold shell!
  for(let iu=0;iu<nu;iu++){
    p.face([out[0][iu],inn[0][iu],inn[0][iu+1],out[0][iu+1]],false)
    p.face([out[nv][iu],out[nv][iu+1],inn[nv][iu+1],inn[nv][iu]],false)
  }
  for(let iv=0;iv<nv;iv++){
    p.face([out[iv][0],out[iv+1][0],inn[iv+1][0],inn[iv][0]],false)
    p.face([out[iv][nu],inn[iv][nu],inn[iv+1][nu],out[iv+1][nu]],false)
  }

  // Crown storm cap disc closing the tiny apex ring cleanly
  const capZ=1.182
  lathe(p,0,.10,capZ-.015,[[0,.10,.88],[.014,.095,1.02],[.024,.025,1.06]],pal.crown,10)

  // Rolled-back vestibule door flap lashed along the right-front doorway edge (a = aStart)
  const rollPts=[]
  for(let iv=0;iv<=5;iv++){
    const v=.08+.68*(iv/5)
    const [x,y,z]=flyPoint(aStart+.03,v,.028)
    rollPts.push([x,y,z])
  }
  tube(p,rollPts,[.034,.044,.046,.042,.034,.024],tone(pal.fly,.92),6,true)
  // Twin dark toggle-cord straps tying the rolled door flap
  for(const idx of [1,3]){
    const [x,y,z]=rollPts[idx]
    p.box(x,y,z,.095,.095,.018,pal.dark)
  }

  // Upper rear-left propped storm vent cowl (aeration haute) with dark mesh shadow slot
  const va=2.35 // rear-left upper slope
  const [vx0,vy0,vz0]=flyPoint(va-.22,.64,.005)
  const [vx1,vy1,vz1]=flyPoint(va+.22,.64,.005)
  const [tx0,ty0,tz0]=flyPoint(va-.16,.84,.008)
  const [tx1,ty1,tz1]=flyPoint(va+.16,.84,.008)
  const nx=cos(va), ny=sin(va)
  const hoodLoop=(d,k)=>[
    p.point(vx0+nx*(.085+d),vy0+ny*(.085+d),vz0+.015+d*.3,tone(pal.fly,k*.86)),
    p.point(vx1+nx*(.085+d),vy1+ny*(.085+d),vz1+.015+d*.3,tone(pal.fly,k*.86)),
    p.point(tx1+nx*(.012+d),ty1+ny*(.012+d),tz1+.01+d*.3,tone(pal.crown,k)),
    p.point(tx0+nx*(.012+d),ty0+ny*(.012+d),tz0+.01+d*.3,tone(pal.crown,k)),
  ]
  p.loft([hoodLoop(-.012,.6),hoodLoop(.006,1.02)],false)
  // Dark recessed vent mesh wedge & tiny velcro prop strut under hood
  const [mx,my,mz]=flyPoint(va,.67,.012)
  p.box(mx+nx*.02,my+ny*.02,mz+.02,.18,.08,.07,pal.mesh,va-PI*.5)
  tube(p,[[mx,my,mz],[mx+nx*.075,my+ny*.075,mz+.012]],.006,pal.dark,5)
}

// Waterproof bathtub groundsheet (extends down to Z = -0.055 m for +/-0.04 m ground slope tolerance)
// + recessed dark inner tent dome with arched half-unzipped mesh door & sleeping bag peek.
function buildInnerAndFloor(p,pal){
  const cy=.10, n=16
  // Closed bathtub floor prism: bottom buried at Z = -0.055 m, ground at Z = 0, tub rim at Z = +0.11 m
  const tubRing=(z,sc,k)=>p.ring(n,a=>[.73*sc*cos(a),cy+.95*sc*sin(a),z,tone(pal.tub,k)])
  p.loft([tubRing(-.055,.98,.58),tubRing(.005,1.0,.78),tubRing(.11,.99,1.02)],false)

  // Compact dark waterproof porch ground tarp under open -Y vestibule (also skirted to -0.048 m)
  const tarpLoop=(z,k)=>[
    [-.64,-1.44],[.62,-1.44],[.68,-.82],[-.68,-.82],
  ].map(([x,y])=>p.point(x,y,z,tone(pal.tarp,k)))
  p.loft([tarpLoop(-.048,.58),tarpLoop(.012,.92)],false)

  // Recessed dark breathable inner tent dome (visible cleanly through the open vestibule!)
  const nu=16, nv=5
  const innerLoops=[]
  for(let iv=0;iv<=nv;iv++){
    const v=iv/nv
    const elev=v*PI*.48
    const rScale=cos(elev)
    const z=.10+.96*sin(elev)
    innerLoops.push(p.ring(nu,a=>{
      const ca=cos(a), sa=sin(a)
      // Deep shadow on the front -Y open doorway face to imply open dark mesh interior
      const isDoor=sa<-.65&&v<.72
      const col=isDoor?pal.cavity:tone(pal.inner,.76+.24*v)
      return [.67*rScale*ca,cy+.88*rScale*sa,z,col]
    }))
  }
  p.loft(innerLoops,true)

  // Contrasting muted-ochre arched zipper seam & half-rolled inner mesh flap around -Y door
  const zipPts=[]
  for(let i=0;i<=8;i++){
    const t=i/8, ang=PI*t
    zipPts.push([.42*cos(ang),-.77-.02*sin(ang),.16+.58*sin(ang)])
  }
  tube(p,zipPts,.008,pal.zipper,5,true)
  // Dark interior floor sleeping-bag corner peeking out just inside the open door
  p.box(.06,-.66,.12,.48,.34,.08,tone(pal.bag,.84),.18)
}

// Crossed diagonal arch poles + front vestibule brow pole + silver ferrules + pegs & guy-lines.
function buildPolesAndRigging(p,pal){
  // 2 Crossed diagonal external arch poles running from buried corner grommets over crown hub
  for(const diag of [PI*.25,PI*.75]){
    const pts=[]
    const steps=14
    for(let i=0;i<=steps;i++){
      const s=-1+2*(i/steps) // -1 to +1 across dome
      const a=s<0?diag+PI:diag
      const v=1-abs(s)
      if(i===0||i===steps){
        const [x,y]=flyPoint(a,0,.018)
        pts.push([x,y,-.055]) // pole pin grounded cleanly for +/-0.04 m terrain
      }else{
        pts.push(flyPoint(a,v,.016))
      }
    }
    tube(p,pts,.0095,pal.pole,5,true)
    // Bright anodized silver pole-joint ferrule sleeves
    for(const idx of [3,7,11]){
      const [x,y,z]=pts[idx]
      const [x2,y2,z2]=pts[Math.min(steps,idx+1)]
      tube(p,[[x,y,z],[x+(x2-x)*.35,y+(y2-y)*.35,z+(z2-z)*.35]],.0125,pal.silver,5)
    }
  }

  // Front vestibule brow arch pole supporting the -Y rain porch (grounded to -0.055 m on both sides)
  const browPts=[]
  for(let i=0;i<=10;i++){
    const t=i/10, ang=PI*(1-t)
    const x=.74*cos(ang)
    const z=i===0||i===10?-.055:.93*sin(ang)+.04
    const y=-1.10-.24*sin(ang)
    browPts.push([x,y,z])
  }
  tube(p,browPts,.009,pal.pole,5,true)
  p.box(0,-1.34,.97,.055,.040,.032,pal.dark) // brow ridge clip

  // Helper: angled anodized aluminum tent peg driven to Z = -0.06 m leaning away from tent
  const peg=(x,y,yaw)=>{
    const dx=cos(yaw), dy=sin(yaw)
    tube(p,[[x-dx*.035,y-dy*.035,-.060],[x+dx*.045,y+dy*.045,.072]],.0075,pal.silver,5)
    // Hooked top head & red pull-cord loop
    tube(p,[[x+dx*.045,y+dy*.045,.072],[x+dx*.020,y+dy*.020,.085]],.0065,pal.orange,5)
  }

  // 4 Corner body stake pegs + dark webbing tension loops
  for(const a of [PI*.25,PI*.75,-PI*.75,-PI*.25]){
    const [hx,hy,hz]=flyPoint(a,0,.008)
    const px=hx+cos(a)*.12, py=hy+sin(a)*.12
    tube(p,[[hx,hy,hz+.01],[px,py,.025]],.006,pal.dark,5)
    peg(px,py,a)
  }

  // 4 Diagonal storm guy-lines (mid-pole tabs -> angled pegs ~0.62 m out) + orange line tensioners
  for(const a of [PI*.25,PI*.75,-PI*.75,-PI*.25]){
    const [tx,ty,tz]=flyPoint(a,.46,.018)
    const gx=tx+cos(a)*.66, gy=ty+sin(a)*.66
    p.box(tx,ty,tz,.036,.036,.024,pal.dark) // sewn guy-out webbing patch
    sag(p,[tx,ty,tz],[gx,gy,.032],.012,.0038,pal.guy,6)
    // Anodized burnt-orange line-lock tensioner midway down the guy-line
    const mx=tx+(gx-tx)*.55, my=ty+(gy-ty)*.55, mz=tz+(.032-tz)*.55-.008
    p.box(mx,my,mz,.034,.014,.016,pal.orange,a)
    peg(gx,gy,a)
  }

  // Front -Y vestibule peak guy-line & stake peg
  const [fx,fy,fz]=[-.04,-1.44,.82]
  const px=-.04, py=-1.98
  sag(p,[fx,fy,fz],[px,py,.030],.014,.0038,pal.guy,6)
  p.box(px,-1.74,.38,.014,.034,.016,pal.orange)
  peg(px,py,-PI*.5)
}

// Modest Loire a Velo cycle-touring details tucked neatly inside the open -Y porch.
function buildTouringGear(p,pal){
  // Rolled closed-cell foam sleeping mat (warm muted ochre + 2 dark compression straps)
  const mx=-.36, my=-1.14, rMat=.088
  const rollProf=(len,rad,col)=>p.loft([
    [-len*.5,rad,.82],[-len*.46,rad,.96],[0,rad*1.02,1.02],[len*.46,rad,.96],[len*.5,rad,.82],
  ].map(([du,r,k])=>p.ring(12,a=>{
    const ca=cos(a), sa=sin(a)
    // Oriented roughly along X with slight casual camping angle (~14 deg)
    const yaw=.24, cy=cos(yaw), sy=sin(yaw)
    const lx=du, ly=r*ca, lz=.012+r+r*sa
    return [mx+lx*cy-ly*sy,my+lx*sy+ly*cy,lz,tone(col,k*(.90+.14*sa))]
  })),true)
  rollProf(.52,rMat,pal.mat)
  // Twin dark webbing compression straps wrapping the rolled mat
  for(const off of [-.15,.15]){
    const yaw=.24, cy=cos(yaw), sy=sin(yaw)
    const sx=mx+off*cy, syy=my+off*sy
    p.box(sx,syy,.012+rMat,.026,rMat*2.08,rMat*2.08,pal.dark,yaw)
  }

  // Compact waterproof touring drybag / bike pannier roll tucked on left porch corner
  const bx=-.46, by=-.92
  lathe(p,bx,by,-.030,[
    [0,.12,.68],[.05,.145,.82],[.18,.155,.94],[.34,.142,1.0],[.42,.11,.94],[.45,.04,.86],
  ],pal.drybag,11)
  // Folded roll-top closure bar & plastic clip buckle
  p.box(bx,by,.43,.20,.055,.042,pal.dark,.35)
  p.box(bx,by,.455,.055,.036,.024,pal.orange,.35)

  // Small brushed-aluminum camping mug (quart) sitting beside the rolled mat
  const cx=-.04, cyy=-1.16
  lathe(p,cx,cyy,.008,[
    [0,.040,.78],[.015,.043,.92],[.086,.044,1.04],[.090,.038,.85],[.020,.036,.52],
  ],pal.silver,10)
  tube(p,[[cx+.042,cyy,.026],[cx+.070,cyy,.032],[cx+.070,cyy,.072],[cx+.042,cyy,.078]],.0045,pal.silver,5)
}

export function tente(flyHex=0x3b6d5a){
  const p=new Part('Tente')
  const pal={
    fly:rgb(flyHex),
    crown:rgb(0xd4c8a6),
    tub:rgb(0x272b2d),
    tarp:rgb(0x2d3234),
    inner:rgb(0x2b3337),
    cavity:rgb(0x121619),
    mesh:rgb(0x1b2024),
    pole:rgb(0x464d52),
    silver:rgb(0xbec4c6),
    dark:rgb(0x222526),
    guy:rgb(0xd8c996),
    orange:rgb(0xc85528),
    zipper:rgb(0xc29b4a),
    bag:rgb(0x7c4832),
    mat:rgb(0xc48b3f),
    drybag:rgb(0x36576c),
  }

  buildInnerAndFloor(p,pal)
  buildFlysheet(p,pal)
  buildPolesAndRigging(p,pal)
  buildTouringGear(p,pal)

  return p
}
