// Loaded only for ?qa&wetView=... on WebGPU. The HDR pass writes one texel
// per output pixel. The final pass can inspect it after camera processing,
// without resampling the depth buffer or feeding false colour into history.
import {Fn,uniform,property,textureLoad,outputStruct,screenCoordinate,ivec2,uv,vec3,vec4,dot,mix} from 'three/tsl'
import {wetViews} from './transport.js'

const legends={
  source:'Green · screen hit    Blue · fallback    Teal · mixed',
  confidence:'Black → white · confidence from 0 to 1',
  surface:'Violet → gold · final reflection weight from 0 to 0.89',
  roughness:'Cyan → coral · sky roughness from 0.145 to 0.38',
  rejection:'Green · retained    Blue · no hit    Red · depth    Gold · edge    Purple · surface'
}
export class WetInspector {
  constructor(name,query=globalThis.location?.search){
    this.mode=uniform(wetViews.indexOf(name),'int')
    const raw=new URLSearchParams(query).get('wetSplit')
    const percent=raw?.trim()&&Number.isFinite(+raw)?Math.max(0,Math.min(+raw,100)):50
    this.split=uniform(percent/100)
    this.evidence=property('vec4','wetEvidence')
  }
  output(scene){
    // Keep the output struct at the root of the RTT, outside the lighting Fn.
    return outputStruct(scene,this.evidence)
  }
  classify(data,depth,edge,eligibility){
    // Name the factor losing the most confidence. A ray with no candidate
    // keeps code zero. Ties prefer depth, then the edge fade.
    const weakest=depth.min(edge).min(eligibility)
    data.w.assign(weakest.greaterThanEqual(.99).select(1,
      weakest.equal(depth).select(2,weakest.equal(edge).select(3,4))))
  }
  display(scene,target){
    this.map=target.textures[1]
    this.map.name='Wet reflection evidence'
    return Fn(()=>{
      const sample=scene.toVar()
      const a=textureLoad(this.map,ivec2(screenCoordinate.xy)).toVar()
      const blue=vec3(.14,.46,1),green=vec3(.1,.94,.46)
      const channels={
        source:mix(blue,green,a.x.mul(.95)),
        confidence:vec3(a.x),
        surface:mix(vec3(.29,.12,.58),vec3(1,.83,.21),a.z.div(.89).clamp()),
        roughness:mix(vec3(.05,.9,.95),vec3(1,.36,.25),a.y.sub(.145).div(.235).clamp()),
        rejection:a.w.equal(0).select(blue,a.w.equal(1).select(green,
          a.w.equal(2).select(vec3(1,.15,.13),a.w.equal(3).select(vec3(1,.77,.07),vec3(.8,.3,1)))))
      }
      let view=channels.source
      for(let i=1;i<wetViews.length;i++)view=this.mode.equal(i).select(channels[wetViews[i]],view)
      const grey=dot(sample.rgb,vec3(.2126,.7152,.0722)).mul(.38)
      const diagnostic=a.x.lessThan(0).select(vec3(grey),view)
      return vec4(uv().x.lessThan(this.split).select(sample.rgb,diagnostic),1)
    })()
  }
  controls(){
    const host=document.createElement('div')
    host.style.cssText='position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:10000;max-width:96vw'
    const panel=host.attachShadow({mode:'open'})
    panel.innerHTML=`<style>
      section{border:1px solid #76909180;border-radius:10px;padding:9px 14px;color:#f4f4e7;background:#091921ed;
        font:13px/1.5 system-ui;min-width:min(360px,80vw);color-scheme:dark;pointer-events:auto}
      label{display:flex;gap:10px;align-items:center}select{font:inherit;text-transform:capitalize}
      input{min-width:60px;flex:1;accent-color:#fed281}small{display:block;white-space:pre-wrap;margin-top:6px}
    </style><section><label>Wet road <select aria-label="Reflection view"></select>
    <input type="range" min="0" max="100" value="50" aria-label="Normal view percentage"></label><small></small></section>`
    const select=panel.querySelector('select'),slider=panel.querySelector('input')
    slider.value=this.split.value*100
    for(const name of wetViews)select.add(new Option(name,name))
    select.selectedIndex=this.mode.value
    select.onchange=()=>{
      this.mode.value=select.selectedIndex
      panel.querySelector('small').textContent=legends[select.value]
    }
    select.onchange()
    slider.oninput=()=>{this.split.value=slider.valueAsNumber/100}
    for(const type of ['keydown','keyup','pointerdown','pointermove','pointerup','wheel'])
      host.addEventListener(type,e=>e.stopPropagation())
    document.body.append(host)
  }
}
