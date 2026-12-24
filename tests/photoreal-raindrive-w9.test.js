import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix4,Vector3} from 'three/webgpu'
import {bareFlanks,fitHedges,hedgeTones,turned} from '../src/foliage-craft.js'
import {rainwash} from '../src/town-craft.js'

const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')

test('no reachable patch of a clipped flank stays bald, and covered ones gain nothing',()=>{
  const n=side=>new Vector3(0,0,side)
  // One lonely shoot per side leaves nearly the whole module open.
  const seats=[-1,1].map(s=>({p:new Vector3(0,.7,.44*s),n:n(s)}))
  const added=bareFlanks(seats)
  assert.ok(added.length>40)
  for(const side of [-1,1]){
    const all=seats.concat(added).filter(s=>s.n.z*side>.6)
    for(let x=-1;x<=1;x+=.05)for(let y=.12;y<=1.28;y+=.05)
      assert.ok(Math.min(...all.map(s=>Math.hypot(s.p.x-x,s.p.y-y)))<.27,`hole at ${side} ${x} ${y}`)
  }
  for(const {p} of added){
    assert.ok(Math.abs(p.x)<1.2&&p.y>0&&p.y<1.35)
    assert.equal(Math.abs(p.z),.44)
  }
  assert.equal(bareFlanks(seats.concat(added)).length,0)
  assert.equal(bareFlanks([]).length,0)
})

test('about half of the hedge modules turn round without moving their joints or slope',()=>{
  const rows=[]
  for(let i=0;i<400;i++){
    const matrix=new Matrix4().makeRotationZ(.09).premultiply(new Matrix4().makeRotationY(.7))
    matrix.setPosition(i*2.4,3,i*.37)
    rows.push({x:matrix.elements[12],z:matrix.elements[14],group:i%4,matrix})
  }
  const before=rows.map(r=>r.matrix.clone()),cells=new Map([[0,rows]])
  fitHedges({plants:{cells},batches:[]})
  let flips=0
  const joints=m=>[-1.2,1.2].map(x=>new Vector3(x,0,0).applyMatrix4(m)).sort((a,b)=>a.x-b.x)
  cells.get(0).forEach((row,i)=>{
    const flip=row.matrix.elements[0]*before[i].elements[0]<0
    if(row.group>1)return assert.ok(!flip,'free-growing shrubs keep their survey')
    flips+=flip
    assert.equal(flip,turned(row.x,row.z))
    assert.ok(row.matrix.determinant()>0,'a mirrored module would turn its leaves inside out')
    const a=joints(before[i]),b=joints(row.matrix)
    a.forEach((p,k)=>assert.ok(p.distanceTo(b[k])<1e-6))
  })
  assert.ok(flips>70&&flips<130,`${flips} of 200`)
})

test('hedge pigments run from olive to a yellower new shoot over a darker foot',()=>{
  const {olive,flush,foot,hollow}=hedgeTones,luma=c=>.2126*c[0]+.7152*c[1]+.0722*c[2]
  assert.ok(luma(flush)>1.5*luma(olive))
  assert.ok(flush[0]/flush[2]>1.4*olive[0]/olive[2])
  assert.ok(foot>.25&&foot<.7&&hollow>0&&hollow<.6)
  // Linear albedo of the brightest nursery leaf stays physical.
  assert.ok(Math.max(...flush)*.4<1)
})

test('rain darkens lime render without tinting its shade',()=>{
  const {cast,foot,streak,soak,eave,film}=rainwash
  // Everything at once, on a soaked wall. The shader clamps at .58.
  const worst=Math.min(.58,foot[0]+foot[1]+streak[0]*.45+streak[1]+soak)
  const left=cast.map(c=>1-c*worst)
  assert.ok(left.every(v=>v>.38&&v<1))
  assert.ok(Math.max(...left)/Math.min(...left)<1.08,'a stain must stay neutral')
  assert.ok(eave[0]>.3&&eave[1]>eave[0]&&film>0&&film<.4)
})

test('the driving gloves leave the race suit and follow the hide of the car',()=>{
  const rive=source('rive-craft.js'),people=source('character-craft.js')
  // The people shader claims parts by finish name. Any other name is CABIN.
  assert.match(people,/const textile = name === 'VertexTextile'/)
  assert.match(people,/\(kind \?\? CABIN\)/)
  const renamed=rive.match(/part\.material\.name = '([^']+)'/)[1]
  assert.ok(!/^(Vertex|Lacquer|PaintedStripe|Brass|Visor)/.test(renamed))
  const glove=rive.slice(rive.indexOf('fn riveGlove('),rive.indexOf('// 2 over, 2 under.'))
  for(const [,base] of glove.matchAll(/pow\(([^,]+),/g))assert.match(base,/^saturate\(|^max\(/)
  // Supple dark leather: above the old void, well under the saddle hide.
  const [,r,g,b]=glove.match(/mix\(vec3f\(([\d.]+),([\d.]+),([\d.]+)\)/).map(Number)
  assert.ok(r>g&&g>b&&r>.02&&r<.07)
})

test('the wave adds no texture binding to the walls, hedges or cabin',()=>{
  const loads=[['town-craft.js',/new T\.(?:Data|Canvas)\w*Texture\(/g,2],
    ['rive-craft.js',/new T\.(?:Data|Canvas)\w*Texture\(/g,1],
    ['foliage-craft.js',/new T\.(?:Data|Canvas)\w*Texture\(/g,2]]
  for(const [file,pattern,count] of loads)assert.equal(source(file).match(pattern).length,count,file)
})
