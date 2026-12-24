import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const root=new URL('../',import.meta.url)
const text=path=>readFileSync(new URL(path,root),'utf8')
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}
const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}

const residents=[...'abcdef'].map(letter=>{
  const raw=readFileSync(new URL(`public/assets/vehicle_local_${letter}.glb`,root)),size=raw.readUInt32LE(12)
  const src=JSON.parse(raw.toString('utf8',20,20+size))
  // Every stream of these files is tightly packed on a four byte boundary.
  const read=i=>{
    const a=src.accessors[i],v=src.bufferViews[a.bufferView],T=types[a.componentType],n=a.count*width[a.type]
    const start=raw.byteOffset+28+size+v.byteOffset
    return new T(raw.buffer.slice(start,start+n*T.BYTES_PER_ELEMENT))
  }
  const [near,far]=src.meshes.map(m=>m.primitives[0]),names=src.skins[0].joints.map(i=>src.nodes[i].name)
  const get=key=>read(near.attributes[key])
  return {letter,names,index:read(near.indices),far:read(far.indices),p:get('POSITION'),n:get('NORMAL'),
    rgb:get('COLOR_0'),dye:get('_DYE'),uv:get('TEXCOORD_0'),joint:get('JOINTS_0'),weight:get('WEIGHTS_0')}
})
const code=text('src/character-craft.js'),model=text('blender_src/vehicle_people.py')
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const WOOL=1,DENIM=2,HAIR=7
const pick=(r,test)=>{
  const out=[]
  for(let i=0;i<r.p.length/3;i++)
    if(test(Math.abs(r.p[3*i]),r.p[3*i+1],r.p[3*i+2],r.dye[4*i+1],r.names[r.joint[4*i]]))out.push(i)
  return out
}
const skin=band=>band===3||band===5||band===6

test('six portraits stay on the shared skin and inside both budgets',()=>{
  for(const r of residents){
    assert.ok(r.index.length/3>50000&&r.index.length/3<=60000,`${r.letter} portrait ${r.index.length/3}`)
    assert.ok(r.far.length/3<=7450,`${r.letter} street ${r.far.length/3}`)
    for(let i=0;i<r.weight.length;i+=4)
      assert.equal(r.weight[i]+r.weight[i+1]+r.weight[i+2]+r.weight[i+3],255,r.letter)
    for(let i=0;i<r.n.length;i+=3)
      assert.ok(Math.abs(Math.hypot(r.n[i],r.n[i+1],r.n[i+2])-1)<.01,r.letter+' normal')
  }
})

test('skin is flesh, not terracotta, on all six faces',()=>{
  for(const r of residents){
    // The forehead has neither blush, beard nor hair. The ratios are of
    // linear light. The orange faces ran from 3.7 to 6.0 in red to blue.
    const brow=pick(r,(a,y,z,band)=>skin(band)&&a<.03&&y>1.632&&y<1.648&&z<-.06)
    assert.ok(brow.length>30,r.letter)
    const [red,green,blue]=[0,1,2].map(k=>mean(brow.map(i=>r.rgb[4*i+k]/65535)))
    assert.ok(red/green>1.2&&red/green<2.3,`${r.letter} red to green ${red/green}`)
    assert.ok(red/blue>1.4&&red/blue<3.6,`${r.letter} red to blue ${red/blue}`)
    assert.ok(red<.85,r.letter)
  }
  // Street figures find their skin by its exact colour in both files.
  const hex=code.match(/const complexions = \[([^\]]*)\]/)[1].split(',').map(Number)
  const fits=[...model.match(/^FITS=\[[\s\S]*?^\]/m)[0].matchAll(/^ {4}\(([^)]*)\)/gm)].map(m=>Number(m[1].split(',')[5]))
  assert.deepEqual(hex,fits)
})

test('hair begins as a shade in the skin and ends in fine separate tips',()=>{
  for(const r of residents.filter(r=>r.letter!=='c')){
    const luma=list=>mean(list.map(i=>.2126*r.rgb[4*i]+.7152*r.rgb[4*i+1]+.0722*r.rgb[4*i+2]))
    const bare=pick(r,(a,y,z,band)=>skin(band)&&a<.022&&y>1.630&&y<1.645&&z<-.05)
    const roots=pick(r,(a,y,z,band)=>skin(band)&&a<.022&&y>1.686&&z<-.03)
    assert.ok(roots.length>5,r.letter)
    assert.ok(luma(roots)<luma(bare)*.72,`${r.letter} has a hard hairline`)
  }
  for(const r of residents.filter(r=>'df'.includes(r.letter))){
    // The cut fringe hung over a hundred points of hair in this band, above
    // the brows and below the hairline. Swept locks leave the forehead open.
    const hair=pick(r,(a,y,z,band)=>band===HAIR&&a<.06&&y>1.648&&y<1.668&&z<-.055)
    assert.ok(hair.length<30,`${r.letter} ${hair.length} points of hair on the forehead`)
  }
})

test('sleeves and trousers buckle at the joints where a tube would be smooth',()=>{
  for(const r of residents){
    // On a tube the normal never leaves the horizontal by much.
    const tilt=list=>Math.sqrt(mean(list.map(i=>r.n[3*i+1]**2)))
    const elbow=pick(r,(a,y,z,band,bone)=>band===WOOL&&/^(Upper|Fore)/.test(bone)&&y>1.04&&y<1.18)
    const knee=pick(r,(a,y,z,band,bone)=>band===DENIM&&/^(Thigh|Calf)/.test(bone)&&y>.42&&y<.58)
    assert.ok(elbow.length>250&&knee.length>200,`${r.letter} ${elbow.length} ${knee.length}`)
    assert.ok(tilt(elbow)>.20,`${r.letter} elbow ${tilt(elbow)}`)
    assert.ok(tilt(knee)>.13,`${r.letter} knee ${tilt(knee)}`)
    // Folds shade the cloth softly. Nothing is drawn in black.
    const shade=elbow.map(i=>r.dye[4*i+2]).sort((a,b)=>a-b)
    assert.ok(shade[Math.floor(shade.length*.02)]>70,`${r.letter} fold ${shade[Math.floor(shade.length*.02)]}`)
  }
})

test('the weave is measured round the limbs in metres',()=>{
  for(const r of residents){
    const arm=pick(r,(a,y,z,band,bone)=>band===WOOL&&/^(Upper|Fore)/.test(bone))
    const u=arm.map(i=>r.uv[2*i]/65535)
    const girth=Math.max(...u)-Math.min(...u)
    assert.ok(girth>.2&&girth<.32,`${r.letter} ${girth}`)
    for(const i of arm)assert.equal(Math.floor(r.uv[2*i+1]*8/65536),WOOL,r.letter)
  }
  assert.match(code,/vec2\(uv\(\)\.x, p\.y\)/)
})

test('the portrait shader keeps its bindings and a dry, soft skin',()=>{
  assert.equal([...code.matchAll(/\btexture\(/g)].length,4)
  for(const [,body] of code.matchAll(/wgslFn\(`([^`]*)`/g))assert.doesNotMatch(body,/\bpow\s*\(/)
  const [,rough]=code.match(/rough = (\.\d+) \+ \.\d+\*glint \+ \.\d+\*clamp\(melange/)
  assert.ok(+rough>=.42&&+rough<=.58)
  const [r,g,b]=code.match(/tone\*vec3f\(([^)]*)\),\(\.\d+\+/)[1].split(',').map(Number)
  assert.ok(r/g<1.5&&r/b<1.9,'the skin is pulled towards orange')
})
