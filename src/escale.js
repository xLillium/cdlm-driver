import * as T from 'three'
import {MeshStandardNodeMaterial} from 'three/webgpu'
import {attribute,diffuseColor,float,fwidth,mix,normalGeometry,positionLocal,positionWorld,texture,uv,vec3,wgslFn} from 'three/tsl'
import {canvasWeave,propFinish,propNoise} from './street-props.js'
import {lineSegment} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import {covers,piers,posts,barrels,terraceY,pontoon,caravan} from './escale-layout.js'

// Two different tangents of the north bank. The canopy and towpath follow
// the orthophoto. The mooring is downstream of the bridge, off the slip.
const angle=Math.atan(.492),deck=39.94,quay=Math.atan(.42)
function bank(x,z,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return (u,v)=>[x+c*u-s*v,z-s*u-c*v]
}
export const cafe=bank(-6.66,333.35,angle)
const port=bank(-275.65,476.5,quay)

// A zero cover is a real, vacant folding chair. Keep those anchors in
// the same local frame and at the same floor height as the six guests.
export const riverChairs=covers.flatMap(([u,v,h,left,right])=>[-1,1].map(side=>{
  const [x,z]=cafe(u+side*.548,v)
  return {x,y:deck+h,z,yaw:angle+side*Math.PI/2,seed:side<0?left:right,
    riverView:angle+Math.PI,pontoon:h===terraceY}
}))

// Between two service aisles at the Camping municipal du Lac. The
// temporary pitches use the same local axes as their collision bounds.
const lane=Math.atan2(24.775,39.725)
const camp=bank(1008.611,-518.667,lane)
const pitch=(model,u,v,rotation,bounds,h)=>{
  const [x,z]=camp(u,v),yaw=lane+rotation
  return {model,x,z,yaw,frame:bank(x,z,yaw),bounds,h}
}
export const pitches=[
  pitch('Caravane',15.14,-13.68,.083,[-1.95,1.95,-.967,.967],2.42),
  pitch('Bivouac',15.13,-17.16,-.18,[-1.25,1.24,-.41,.63],.92),
  pitch('Tente',18.19,-8.13,-.29,[-.76,.76,-1.49,1.05],1.21),
  pitch('TenteOcre',14.04,-6.52,Math.PI-.415,[-.76,.76,-1.49,1.05],1.21)
]

function rectangle(frame,a,b,d,e){
  return [frame(a,d),frame(b,d),frame(b,e),frame(a,e)]
}
function obstacle(net,frame,name,bounds,base,top){
  const ring=rectangle(frame,...bounds),obj={id:name,ring,base,top}
  ring.forEach((p,i)=>net.walls.segment(lineSegment(...p,...ring[(i+1)%4],obj),3.8))
}

// Insert walk surfaces before the first grass tile is seeded. Keep the
// middle of the towpath clear between the steps and the smaller deck.
export function riverside(net,guests){
  function platform(bounds,h){
    const ring=rectangle(cafe,...bounds),x=ring.map(p=>p[0]),z=ring.map(p=>p[1])
    net.floors.rect(Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z),{ring,plane:[0,0,deck+h]})
  }
  function wall(bounds,h=1.1){
    obstacle(net,cafe,'Guinguette',bounds,deck-.88,deck+h)
  }
  platform([-6,6,-2.5,2.5],0)
  // The headroom and shower planes require counterclockwise world XZ.
  const ring=rectangle(cafe,-6.27,6.27,-2.65,2.65).reverse()
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
  net.ceilings.rect(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs),
    {ring,ceiling:deck+2.581},7)
  for(let i=0;i<3;i++)platform([-6,6,-2.795-i*.295,-2.5-i*.295],-.14*(i+1))
  platform(pontoon,terraceY)
  wall([-1.38,5.66,-.12,2.32])
  wall([-5.85,5.85,2.21,2.36])
  for(const x of [-5.79,5.79])wall([x-.084,x+.084,-2.26,2.26])
  for(const x of piers)wall([x-.084,x+.084,-2.365,-2.195],2.7)
  for(const x of [-5.38,5.38])wall([x-.23,x+.23,-2.26,-1.78],.5)
  for(const [x,y,h] of covers)wall([x-.813,x+.813,y-.426,y+.426],h+.84)
  for(const seat of riverChairs)if(seat.seed)guests.push({seat:{...seat},actor:null})
  for(const [x,y,h] of barrels)wall([x-.36,x+.36,y-.36,y+.36],h+.99)
  for(const [x,y] of posts)wall([x-.072,x+.072,y-.072,y+.072],3.08)
  wall([-4.13,.05,-12.52,-12.46],.49)
  for(const x of [-4.12,.04])wall([x-.035,x+.035,-12.49,-8.51],.49)
  wall([-2.47,-2.14,-10.65,-10.33],2.2)
  const [x,y]=caravan
  wall([x-1.97,x+1.97,y-.966,y+.966],2.2)
  wall([x+1.97,x+3.01,y-.25,y+.25],.4)
  for(const {model,x,z,frame,bounds,h} of pitches){
    const y=net.height(x,z)
    obstacle(net,frame,model,bounds,y-.3,y+h)
    if(model==='Caravane')obstacle(net,frame,model,[1.95,3.01,-.25,.25],y-.3,y+.51)
  }
}

// One painted fascia and one chalk menu share their texture and draw.
function lettering(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=768
  const p=canvas.getContext('2d')
  p.textAlign='center';p.textBaseline='middle'
  const ivory='#fff3cf',gold='#ecb759'
  function type(text,x,y,font,color=ivory,width=970){
    p.fillStyle=color;p.font=font;p.fillText(text,x,y,width)
  }
  p.fillStyle='#153734';p.fillRect(0,0,1024,176)
  p.strokeStyle=gold;p.lineWidth=3;p.strokeRect(12,9,1000,152)
  type('LA GUINGUETTE',512,69,'bold 90px Georgia, serif',ivory,776)
  type('L A N G E A I S    •    L O I R E',512,129,'bold 30px Georgia, serif',gold)
  for(const x of [72,952]){
    p.fillStyle=gold
    p.beginPath();p.moveTo(x-31,97);p.lineTo(x,39);p.lineTo(x,97);p.fill()
    p.beginPath();p.moveTo(x+6,53);p.lineTo(x+32,97);p.lineTo(x+6,97);p.fill()
    p.beginPath();p.moveTo(x-41,104);p.lineTo(x+41,104);p.lineTo(x+24,118);p.lineTo(x-24,118);p.fill()
  }
  p.fillStyle='#242e2d';p.fillRect(0,180,524,588)
  p.strokeRect(13,198,488,550)
  type('À la carte',256,259,'italic bold 77px Georgia, serif',gold)
  for(const [i,t] of ['Planches à partager','Fromages de Loire','Rillettes de Tours','Limonade • Jus de fruits','Café  &  thé glacé'].entries()){
    type(t,256,364+i*76,'italic 44px Georgia, serif',ivory,436)
  }
  const pos=[],uv=[],indices=[]
  function sign(x,y,z,w,h,left,top,width,height){
    const i=pos.length/3
    for(const side of [-.5,.5])for(const up of [-.5,.5]){
      pos.push(x+side*w,z+up*h,-y)
      uv.push((left+(.5+side)*width)/1024,1-(top+(.5-up)*height)/768)
    }
    indices.push(i,i+2,i+1,i+1,i+2,i+3)
  }
  sign(0,-2.675,2.564,3.54,.574,0,0,1024,170)
  sign(1.11,1.818,1.686,1.076,1.216,0,186,514,580)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const m=new T.Mesh(g,new T.MeshStandardMaterial({map,roughness:.84}))
  m.receiveShadow=true;m.name='Ardoises'
  return m
}

// The oak tile carries the broad saw marks. Metric fibres follow the grain
// of the top and side charts. The fractional board number shifts the dye.
const sawnOak=wgslFn(`
fn sawnOak(st: vec2f, board: f32, oak: f32, px: f32, wet: f32) -> mat3x3f {
  let tone = fract(board*.618034);
  let curl = propNoise(st*vec2f(2.4,12.)+vec2f(tone));
  let phase = st.y*372.+7.*curl+1.6*sin(st.x*8.+board);
  let ring = sin(.295*phase+curl)*(1.-smoothstep(.01,.047,px));
  let fibre = (.064*sin(phase)+.036*sin(2.6*phase+curl))*(1.-smoothstep(.002,.013,px));
  let hue = mix(vec3f(1.065,1.018,.932),vec3f(.901,.98,1.132),tone);
  let dye = hue*oak*(1.+.069*ring+fibre-.157*wet);
  return mat3x3f(dye,vec3f(0.),vec3f(.694+.059*ring+.07*(curl-.5)-.103*wet,
    0.,.162*ring+1.37*fibre+.32*(oak-1.)));
}`,[propNoise])

// Each iron band shares its runoff field with the oak directly below it.
// Sample around the unit circle so the stains don't wander with the bulge.
const cooperage=wgslFn(`
fn cooperage(q: vec3f, wood: bool, oak: f32, px: f32, wet: f32) -> mat3x3f {
  let dir = normalize(q.xz);
  let a = atan2(dir.y,dir.x);
  let stave = a*3.183099;
  let y = q.y;
  let hoop = select(select(.0725,.2705,y>.137),select(.6985,.8965,y>.771),y>.397);
  let run = hoop-y;
  let source = propNoise(dir*21.+vec2f(hoop*8.));
  let dots = propNoise(vec2f(54.*a,122.*y));
  let fine = 1.-smoothstep(.004,.023,px);
  let streak = smoothstep(.59,.82,source)*(1.-smoothstep(.018,.07+.095*source,run));
  if (!wood) {
    let rim = smoothstep(.014,.024,abs(run));
    let fleck = smoothstep(.61,.88,dots+.09*rim)*fine;
    let rust = saturate(.62*fleck+.47*streak);
    let wave = sin(9.*a+hoop*27.)*sin(57.*y+4.*dir.x);
    let pigment = mix(vec3f(.159,.066,.021),vec3f(.052,.018,.009),fleck);
    return mat3x3f(vec3f(1.+.33*rim-.82*rust),pigment*rust,
      vec3f(.47-.092*rim+.263*rust-.062*wet,.78-.64*rust,.59*wave-.094*fleck));
  }
  let oakLayer = sawnOak(vec2f(y,.326*a),floor(stave),oak,px,wet);
  let seam = (1.-smoothstep(.006,.056,abs(stave-round(stave))))*(1.-smoothstep(.005,.028,px));
  let drip = streak*smoothstep(.011,.026,run)*(.61+.39*dots);
  let base = 1.-smoothstep(.001,.117,y);
  let hue = oakLayer[0]*(1.-.33*seam-.25*base-.53*drip);
  return mat3x3f(hue,vec3f(.073,.017,.004)*drip,oakLayer[2]+vec3f(.12*drip,0.,-.64*seam));
}`,[propNoise,sawnOak])

const terraceFinish=wgslFn(`
fn terraceFinish(p: vec3f, ny: f32, chart: vec2f, oak: f32, px: f32, wet: f32,
                 keg: vec3f, table: vec3f) -> mat3x3f {
  let wood = chart.x > -24.;
  let r = length(keg.xz);
  if (r>.183 && r<.376 && keg.y>.004 && keg.y<.957) {
    return cooperage(keg,wood,oak,px,wet);
  }
  if (!wood) { return mat3x3f(vec3f(1.),vec3f(0.),vec3f(.72,0.,0.)); }
  let top = ny>.87;
  let cafe = top && abs(table.y-.74)<.003 && abs(table.x)<.35 && abs(table.z)<.43;
  let bar = top && abs(p.y-1.107)<.002 && p.z<.11 && p.z>-.92;
  let river = p.z>7.;
  let height = select(p.y,p.y+.44,river);
  let deck = top && abs(height)<.002;
  // 27 deck boards, 23 pontoon boards, eight boards across each café
  // table. The counter is one broad top with six edge-glued strips.
  var board = 0.;
  var gap = 0.;
  if (deck || cafe || bar) {
    var across = select((p.z+2.5)*5.4,(p.z-8.35)*5.348837,river);
    if (cafe) { across = (table.z+.424)/.106; }
    if (bar) { across = (p.z+.911)*5.905512; }
    board = floor(across);
    let edge = abs(across-round(across));
    gap = (1.-smoothstep(.013,.072,edge))*(1.-smoothstep(.006,.035,px));
  }
  let st = select(chart,chart.yx,abs(ny)>.61);
  let layer = sawnOak(st,board,oak,px,wet);
  var dye = layer[0]*(1.-.19*gap);
  var deposit = vec3f(0.);
  var surface = layer[2]+vec3f(.086*gap,0.,-.83*gap);
  let patina = propNoise(p.xz*7.7);
  if (bar || cafe) {
    let q = select(table.xz,vec2f(p.x-.83*round(p.x/.83),p.z-.105),bar);
    let seed = propNoise(vec2f(p.x-q.x,p.z-q.y)*4.7);
    let centre = vec2f(.17-.34*seed,select(.164*sin(12.*seed),-.161-.22*seed,bar));
    let delta = q-centre;
    let radius = .031+.009*seed;
    let fade = 1.-smoothstep(.003,.019,px);
    let arc = propNoise(p.xz*79.);
    let ring = (1.-smoothstep(.001,.0035+px*.41,abs(length(delta)-radius)))
      * (.23+.77*arc)*fade*select(.87,smoothstep(.14,.41,seed),bar);
    let reach = select(.347-abs(q.x),-q.y,bar);
    let rub = (1.-smoothstep(.02,.208,reach))*(.48+.52*patina);
    dye *= (vec3f(1.)-vec3f(.204,.288,.34)*ring)*(1.+.054*rub);
    surface.x += .093*ring-.174*rub-.057;
  } else if (height<.23) {
    let pier = vec2f(abs(abs(p.x)-3.865)-1.935,abs(p.z)-2.28);
    let post = abs(p.xz-vec2f(-2.04,10.5))-vec2f(2.08,1.99);
    let foot = (1.-smoothstep(.071,.274,length(select(pier,post,river))))
      * (1.-smoothstep(.018,.22,abs(height)));
    let moss = max(.81*gap,foot)*(.4+.6*patina);
    dye *= vec3f(1.)-vec3f(.52,.38,.53)*moss;
    deposit = vec3f(.009,.018,.005)*moss;
    surface.x += .086*moss;
  }
  return mat3x3f(dye,deposit,surface);
}`,[sawnOak,cooperage,propNoise])

// Historic staining stays fixed to the hull through the rocking cycle.
// Only the freshly wetted fringe tracks the sloping live river plane.
const riverFinish=wgslFn(`
fn riverFinish(p: vec3f, ny: f32, chart: vec2f, oak: f32, px: f32, wet: f32, level: f32) -> mat3x3f {
  let wood = chart.x > -24.;
  let st = select(chart,chart.yx,abs(ny)>.61);
  var layer = mat3x3f(vec3f(1.),vec3f(0.),vec3f(.63,0.,0.));
  if (wood) { layer = sawnOak(st,1.,oak,px,wet); }
  let cloud = propNoise(p.xz*4.4);
  let grain = propNoise(vec2f(p.x+.71*p.z,p.y)*66.);
  let water = p.y+.073*(cloud-.5)+.028*(grain-.5);
  let algae = (1.-smoothstep(.016,.132,water))*(.52+.48*grain);
  let silt = (1.-smoothstep(.003,.035,abs(water-.076)))*(.23+.77*cloud);
  let damp = 1.-smoothstep(.003,.063,level);
  let top = smoothstep(.61,.96,ny)*smoothstep(.26,.39,p.y)*(1.-smoothstep(.82,1.27,p.y));
  let silver = select(0.,top*(.43+.57*cloud),wood);
  let scrape = smoothstep(.61,.87,propNoise(vec2f(p.x*7.,p.y*131.+p.z*17.)))
    * smoothstep(.27,.44,p.y)*(1.-smoothstep(.72,1.33,p.y))*(1.-smoothstep(.006,.034,px));
  let dye = layer[0]*(1.-.46*algae-.23*damp-.2*silver-.13*scrape);
  let trace = vec3f(.044,.058,.018)*algae + vec3f(.107,.075,.039)*silt
    + vec3f(.068,.086,.093)*silver + vec3f(.113,.084,.048)*scrape;
  return mat3x3f(dye,trace,layer[2]+vec3f(.096*algae+.075*silver-.211*damp,0.,.18*algae-.23*scrape));
}`,[sawnOak,propNoise])

// The existing oak tile and pendant pools also work on the WebGL2 backend.
function timber(stage,terrace){
  const m=new MeshStandardNodeMaterial({vertexColors:true,roughness:.72})
  const sample=stage.oak?texture(stage.oak,uv()).g.mul(5.96).clamp(.41,1.61):float(1)
  if(stage.backend==='WebGPU'){
    const p=positionLocal
    const args=[p,normalGeometry.y,uv(),mix(float(1),sample,.48),fwidth(p).length(),stage.optics.wetness]
    if(terrace){
      const relative=([x,z,y])=>p.sub(vec3(x,y,-z))
      const pontoon=p.z.greaterThan(7)
      const keg=pontoon.select(relative(barrels[2]),p.x.greaterThan(2).select(relative(barrels[1]),relative(barrels[0])))
      const table=pontoon.select(p.z.greaterThan(10.5).select(relative(covers[3]),relative(covers[2])),
        p.x.greaterThan(-3.65).select(relative(covers[1]),relative(covers[0])))
      propFinish(m,terraceFinish(...args,keg,table))
    }else{
      const level=positionWorld.y.sub(positionWorld.x.mul(RIVER_SLOPE)).sub(RIVER_LEVEL)
      propFinish(m,riverFinish(...args,level))
    }
  }else if(stage.oak){
    m.colorNode=vec3(mix(float(1),sample,uv().x.greaterThan(-24).toFloat().mul(.48)))
  }
  if(terrace){
    // Pool the pendants into a local falloff on the bar and boards. The
    // river deck has a separate circuit along its two strings of lights.
    const p=positionLocal
    const lobe=(v,k)=>v.dot(v).mul(k).add(1).reciprocal()
    const near=p.x.add(4.05).div(2.84).round().clamp(0,3).mul(2.84).sub(4.05)
    const lamp=lobe(p.sub(vec3(near,2.28,.61)),.64)
    const strings=lobe(vec3(p.x.add(2.04),p.y.sub(2.23),p.z.sub(10.49).mul(.64)),.43)
    const shade=p.z.sub(6.7).clamp().mul(p.y.sub(.65).clamp())
    const spill=lamp.mul(1.11).add(strings.mul(.82)).mul(shade.mul(-.91).add(1))
    const dimmer=stage.optics.night.add(stage.optics.dusk.mul(.61)).clamp()
    m.emissiveNode=diffuseColor.rgb.mul(vec3(1,.594,.246)).mul(spill).mul(dimmer)
  }
  return m
}

const flysheet=wgslFn(`
fn flysheet(p: vec3f, rgb: vec3f, px: f32, wet: f32) -> mat3x3f {
  // Dyed canvas and ecru linings. Leave the grey poles and ferrules alone.
  let peak = max(rgb.r,max(rgb.g,rgb.b));
  if (peak-min(rgb.r,min(rgb.g,rgb.b))<max(.037,.21*peak)) {
    return mat3x3f(vec3f(1.),vec3f(0.),vec3f(.61,0.,0.));
  }
  return canvasWeave(vec2f(p.x+.45*p.z,p.y-.67*p.z),p.y-.038,px,wet);
}`,[canvasWeave])

export class LoireStop{
  constructor(net,stage,material,parts){
    const {scene}=stage
    function add(name,mat=material){
      const o=new T.Mesh(parts[name],mat)
      o.name=name
      o.castShadow=o.receiveShadow=name!=='Festons'
      scene.add(o)
      return o
    }
    const kiosk=add('Guinguette',timber(stage,true))
    const [x,z]=cafe(0,0)
    kiosk.position.set(x,deck,z)
    kiosk.rotation.y=angle
    stage.woodland.coppice.clearPatch({x,z},16,(u,v)=>{
      const dx=u-x,dz=v-z,c=Math.cos(angle),s=Math.sin(angle)
      const l=dx*c-dz*s,w=-dx*s-dz*c
      return l>pontoon[0]&&l<pontoon[1]&&w>pontoon[2]&&w<pontoon[3]
    })
    this.bulbs=new T.MeshBasicMaterial({vertexColors:true})
    const signs=lettering()
    signs.material.emissiveMap=signs.material.map
    signs.material.emissive.set(0xffcc88)
    this.signs=signs.material
    scene.add(signs)
    for(const o of [add('Festons',this.bulbs),signs]){
      o.position.copy(kiosk.position);o.rotation.y=angle
    }
    const campCloth=stage.backend==='WebGPU'?propFinish(new MeshStandardNodeMaterial({name:'Bivouac · toile'}),
      flysheet(positionLocal,attribute('color','vec3'),fwidth(positionLocal).length(),stage.optics.wetness)):material
    // Fit the wheels to the camber and the drawbar to its jockey wheel.
    function seat(name,frame,yaw){
      const o=add(name,name==='Caravane'?material:campCloth),[x,z]=frame(0,0)
      const sample=(u,v)=>net.height(...frame(u,v))
      const l=sample(0,.855),r=sample(0,-.855),y=(l+r)/2
      const slope=name==='Caravane'?(sample(2.45,-.15)-y)/2.45:(sample(.8,0)-sample(-.8,0))/1.6
      o.position.set(x,y-.008,z)
      o.rotation.set(Math.atan((l-r)/1.71),yaw,Math.atan(slope),'YXZ')
    }
    seat('Caravane',bank(...cafe(...caravan),angle),angle)
    for(const {model,frame,yaw} of pitches)seat(model,frame,yaw)
    const hull=timber(stage,false)
    function boat(name,u,v,yaw){
      const [x,z]=port(u,v),o=add(name,hull)
      o.position.set(x,RIVER_LEVEL+RIVER_SLOPE*x,z)
      o.rotation.set(0,quay+yaw,0,'YXZ')
      return o
    }
    this.toue=boat('Toue',0,0,0)
    this.futreau=boat('Futreau',-10.3,1.6,-.16)
    boat('Amarres',0,0,0)
  }
  update(t,stage){
    // Pivot at the waterline. The lines stay seated on the wooden pins.
    const a=this.toue,b=this.futreau
    a.rotation.x=.0036*Math.sin(t*.87)
    a.rotation.z=.00135*Math.cos(t*1.152)
    b.rotation.x=.0102*Math.sin(t*1.43+.64)
    b.rotation.z=.0034*Math.cos(t*1.089+.31)
    this.signs.emissiveIntensity=.33*stage.hour+.18*stage.dusk
    this.bulbs.color.setScalar(.91+stage.hour*3.1+stage.dusk*1.72)
  }
}
