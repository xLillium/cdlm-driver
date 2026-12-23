import test from 'node:test'
import assert from 'node:assert/strict'
import {limewash,ashlar,slating} from '../src/town-craft.js'

const smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)}
const sweep=(lo,hi,n=64)=>Array.from({length:n+1},(_,i)=>lo+(hi-lo)*i/n)

test('the lime wash never turns a pale wall violet',()=>{
  const {limit,base,ochre,chalk,body}=limewash
  for(const cast of sweep(-limit,limit)){
    const [r,g,b]=base.map((v,i)=>v+ochre[i]*Math.max(0,cast)+chalk[i]*Math.max(0,-cast))
    // Ordered red, green, blue: ivory to ochre, with no cool or magenta end.
    assert.ok(r>=g&&g>=b,`cast ${cast}: ${[r,g,b]}`)
    assert.ok(b>.8&&r<1.1)
  }
  assert.ok(body[0]>body[1]&&body[1]>body[2])
})

test('an ashlar changes tone without becoming bluer than its quarry',()=>{
  for(const x of sweep(0,1,16))for(const y of sweep(0,1,16)){
    const [r,g,b]=ashlar.tone.map((v,i)=>1+v*(x-.5)+ashlar.ochre[i]*y)
    assert.ok(b<=r+.016,`${x} ${y}`)
    assert.ok(Math.min(r,g,b)>.84&&Math.max(r,g,b)<1.09)
  }
})

test('a slate roof keeps its mean tone when the courses stop resolving',()=>{
  // Integrate the shader's drawn relief over one slate and the course
  // lottery, at the smallest pixel footprint.
  const {overlap,lap,lip,rise,joint,gap,mean}=slating
  const n=400,aa=.004,course=.75
  let sum=0
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const y=(j+.5)/n-.5,x=(i+.5)/n
    const over=smooth(-aa,aa,y)
    const shade=over*(1-smooth(.014,aa+lap,y))
    const light=(1-over)*smooth(-aa-rise,0,y)
    const cleft=1-smooth(0,gap,Math.min(x,1-x))
    sum+=course*(lip*light-overlap*shade-joint*cleft)
  }
  assert.ok(Math.abs(sum/n/n+mean)<.004,`mean relief ${sum/n/n}`)
  assert.ok(1-overlap-joint-mean>.1)
})
