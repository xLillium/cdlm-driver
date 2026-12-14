import {dot} from 'three/tsl'

// Stage-local so paired captures and photo mode see the same material graph.
// WebGL2 keeps the 0.8 reflection path even when a test URL is shared.
const driving='shade,detail,flux,glass,cache,mid,soft'
export function reflectionOptions(backend,query=globalThis.location?.search){
  const flags=new Set(backend==='WebGPU'?(new URLSearchParams(query).get('reflect')??driving).split(','):[])
  return {static:flags.has('static'),bare:flags.has('bare'),detail:flags.has('detail'),
    glass:flags.has('glass'),shade:flags.has('shade'),
    soft:flags.has('soft'),stable:flags.has('stable'),refine:flags.has('refine'),mid:flags.has('mid'),sky:flags.has('sky'),
    split:flags.has('split'),dash:flags.has('dash'),cache:flags.has('cache'),flux:flags.has('flux'),rear:flags.has('rear'),wide:flags.has('wide')}
}

// The probe stores radial range from a shared centre. Start the new ray
// at the actual point on the curved body and intersect that range sphere.
export function shellHit(ray,delta,d){
  const along=dot(ray,delta)
  const radius=d.mul(d).sub(dot(delta,delta)).add(along.mul(along))
  const t=radius.max(.005).sqrt().sub(along).max(.45)
  return delta.add(ray.mul(t)).normalize().toVar()
}
