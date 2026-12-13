import * as T from 'three/webgpu'

// PBR glazing looks into modelled rooms. Only purpose-built bulbs and a
// subset of the upstairs windows light up, leaving the shutters opaque.
export class ShopLights {
  sources = []
  wire(model) {
    model.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      const key=m.name.split(' | ').at(-1)
      m.side=T.DoubleSide
      if(key==='Vitrine'){
        m.transparent=true
        m.opacity=.235
        m.depthWrite=false
        m.metalness=.29
        m.roughness=.08
        m.envMapIntensity=1.84
        o.castShadow=false
        o.renderOrder=2
      }
      if(key==='Type'){
        m.alphaTest=.39
        m.map.anisotropy=12
        o.castShadow=false
        m.side=T.DoubleSide
      }
      if(['Tuffeau','Enduit','Mineral'].includes(key))m.color.multiplyScalar(1.23)
      if(['Lampes','Nuit','Piece'].includes(key)){
        m.emissive.setHex(key==='Lampes'?0xffd096:key==='Nuit'?0xffb86a:0xe8934d)
        this.sources.push([m,key==='Lampes'?3.45:key==='Nuit'?.358:.131,key==='Lampes'?.37:.007])
      }
      if(key==='Iron')m.side=T.DoubleSide
    })
  }
  update(stage) {
    const t=Math.min(1,stage.hour+.36*stage.dusk+.28*stage.rain)
    for(const [m,p,base] of this.sources)m.emissiveIntensity=base+p*t
  }
}
