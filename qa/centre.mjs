// Follow the map's own links with the production RIVE, including the three
// one-way aisles in front of the cinema. No scripted positions after launch.
import {loadMap} from './map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {track,project} from '../src/math.js'
import {pilot} from './pilot.mjs'
import {checkWalking} from './centre-walk.mjs'
import assert from 'node:assert/strict'
const net=loadMap()
const failures=[]
function section(id,from,to){
  const w=net.byId.get(id)
  assert.ok(w&&!w.private,`Unavailable way ${id}`)
  const start=from===undefined?0:w.idx[w.ns.indexOf(from)]
  const end=to===undefined?w.route.pts.length-1:w.idx[w.ns.indexOf(to)]
  assert.ok(start!=null&&end!=null&&(!w.one||end>start),`Direction ${id}`)
  return start<end?w.route.pts.slice(start,end+1):w.route.pts.slice(end,start+1).reverse()
}
function run(name,parts,pace=.255){
  for(let i=1;i<parts.length;i++){
    const a=parts[i-1].at(-1),b=parts[i][0]
    // A mapped fork has lane offsets on the one-way arms. The parent
    // remains on the centreline. Only allow offsets at the recorded node.
    const delta=Math.hypot(a.x-b.x,a.z-b.z)
    const fork=Object.entries(net.map.forks).some(([key,[x,z]])=>
      a.way.ns.includes(+key)&&b.way.ns.includes(+key)&&
      Math.hypot(a.x-x,a.z-z)<1.71&&Math.hypot(b.x-x,b.z-z)<1.71)
    assert.ok(delta<.06||fork,`Gap in ${name}`)
  }
  const route=track(parts.flat())
  const car=new Driver(net)
  car.place(route.at(.61))
  let s=0,dist=0,curbs=0,resets=0,gap=Infinity,profile=0
  const control=pilot(route,car,pace)
  const hits=[]
  car.event=type=>{
    if(type==='reset')resets++
    if(type==='curb')curbs++
    if(['curb','collision','reset'].includes(type))hits.push([type,+car.x.toFixed(2),+car.z.toFixed(2)])
  }
  for(let i=.1;i<route.length;i+=.2){
    const p=route.at(i)
    const ground=net.sample(p.x,p.z,p.y)
    profile=Math.max(profile,Math.abs(ground.y-p.y))
    for(const obj of net.walls.at(p.x,p.z)){
      if(obj.feature.top!=null&&(p.y>obj.feature.top||p.y+1.23<obj.feature.base))continue
      const t=project(obj,p.x,p.z)
      const d=Math.hypot(p.x-obj.x-obj.dx*t,p.z-obj.z-obj.dz*t)-(obj.feature.radius||0)
      gap=Math.min(gap,d)
    }
    for(const t of net.trees.at(p.x,p.z))gap=Math.min(gap,Math.hypot(p.x-t.x,p.z-t.z)-t.r)
  }
  for(let j=0;j*STEP<Math.max(60,route.length/2.5);j++){
    const cmd=control()
    car.step(cmd)
    dist=Math.max(dist,cmd.off)
    s=cmd.s
    if(s>route.length-2.71||resets||!Number.isFinite(car.y+car.x+car.z))break
  }
  const ok=s>route.length-2.71&&!curbs&&!resets&&!car.collisions&&gap>1.17&&profile<.15
  const data={name,length:+route.length.toFixed(2),reached:+s.toFixed(2),gap:+gap.toFixed(3),
    profile:+profile.toFixed(3),off:+dist.toFixed(2),curbs,resets,collisions:car.collisions}
  console.log(JSON.stringify(data))
  if(!ok)failures.push({...data,hits:hits.slice(0,5)})
}
for(let id=1074562936;id<=1074562938;id++){
  const w=net.byId.get(id)
  assert.ok(w.one)
  const left=1074562935,right=1074562934
  const legs=id===1074562938
    ?[section(left,1949153283,w.ns[0]),section(id),section(right,w.ns.at(-1),9856121355)]
    :[section(right,9856121354,w.ns[0]),section(id),section(left,w.ns.at(-1),9856121354)]
  run('Boyer '+(id-1074562935),legs)
}
const passage=[section(1474693713),section(170595015)]
run('Rue Rabelais ↓',passage,.31)
run('Rue Rabelais ↑',passage.map(p=>[...p].reverse()).reverse(),.31)
const gate=section(184441416)
run('Cinéma est',[gate])
run('Cinéma ouest',[[...gate].reverse()])
const desc=section(109508031,469467170,469467175)
run('Descartes →',[desc])
run('Descartes ←',[[...desc].reverse()])
run('Entrée parking',[section(1074562939),section(1074562934)])
const thiers=section(39195768)
run('Rue Thiers vers la place',[thiers],.28)
run('Rue Thiers vers Tours',[[...thiers].reverse()],.28)
const square=section(109508028)
run('Place du 14 Juillet',[square],.269)
run('Place du 14 Juillet retour',[[...square].reverse()],.269)
const arcade=[section(171599806),section(356023236),section(356023244,3615044180,3689275807)]
run('Clos de la Fourche',arcade,.2)
run('Sortie du Clos',arcade.map(p=>[...p].reverse()).reverse(),.2)
run('Contre-allée',[section(171603659)],.157)
const gare=[section(109836580),section(1169365352),section(171603657),section(1314565706)]
run('Parvis de la gare',gare,.26)
run('Retour au kiosque',gare.map(p=>[...p].reverse()).reverse(),.26)
const parking=section(109836579)
run('Stationnement est',[parking],.176)
run('Stationnement ouest',[[...parking].reverse()],.176)
assert.deepEqual(failures,[])
checkWalking(net)
