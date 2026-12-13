import * as T from 'three/webgpu'
import {loadModel,compressed} from './assets.js'
import {District} from './instances.js'
import {random} from './math.js'

// Root transforms are exported from the same survey as the colliders. One
// row is centre xyz, Lambert bearing and grade, x/y/z scale, form and tone.
export class Planting extends District {
  constructor(stage){super(stage,267,54)}
  async init(){
    const [library,bin]=await Promise.all([loadModel('palissage'),compressed('planting.bin')])
    const material=library.getObjectByName('TroeneFoliage').material
    const leaves=new T.MeshStandardNodeMaterial({
      name:'Laurier · feuilles',map:material.map,normalMap:material.normalMap,normalScale:new T.Vector2(.47,.47),
      alphaTest:.386,alphaToCoverage:true,vertexColors:true,side:T.DoubleSide,
      roughness:.824,emissive:0x101905,emissiveIntensity:.529
    })
    leaves.positionNode=this.stage.wind.sway(1.775,.071,.321)
    const core=library.getObjectByName('TroeneCore').material
    core.roughness=.91
    core.normalScale.set(.66,.66)
    for(const name of ['Troene','Charmille','Laurier','Abelia']){
      const use=(suffix,mat,n,cast)=>this.batch(library.getObjectByName(name+suffix).geometry,mat,n,cast)
      const block=use('Core',core,317,true)
      const shoots=use('Foliage',leaves,317,true)
      const field=use('Distant',core,2416,false)
      this.define([[51,block,shoots],[267,field]])
    }
    const raw=new Float32Array(bin)
    const m=new T.Matrix4(),v=new T.Vector3(),e=new T.Euler(),tint=new T.Color()
    const rng=random(797)
    for(let i=0;i<raw.length;i+=10){
      const shape=raw[i+8]
      m.makeRotationFromEuler(e.set(0,raw[i+3],raw[i+4],'YXZ'))
      m.scale(v.set(raw[i+5],raw[i+6],raw[i+7]))
      m.setPosition(raw[i],raw[i+1],raw[i+2])
      const value=raw[i+9]
      const warm=rng()
      tint.setRGB(.82+.26*warm,.937+.092*warm,1.116-.32*warm).multiplyScalar(value)
      this.add(shape,m,tint)
    }
  }
}
