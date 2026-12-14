// Install only in a diagnostic run, after the car and map are ready.
// Record CPU submission costs on the same timeline as each presentation.
// Timings are inclusive. Do not sum a pass and its children.
export function instrumentDrive(game){
  const {stage,car,ui,traffic,residents,civilians,rail,model,observation}=game
  const {renderer,visibility,surfaces,views,water,optics}=stage
  const {backend}=renderer
  const labels=[],restore=[]
  const rows=[]
  const next=new Float64Array(64)
  const field=name=>labels.push(name)-1
  function wrap(object,key,callback){
    const original=object?.[key]
    if(typeof original!=='function')return
    const own=Object.hasOwn(object,key)
    object[key]=callback(original)
    restore.push(()=>{if(own)object[key]=original;else delete object[key]})
  }
  function time(label,obj,key='update'){
    const i=field(label)
    wrap(obj,key,fn=>function(...args){
      const t=performance.now()
      const v=fn.apply(this,args)
      next[i]+=performance.now()-t
      return v
    })
  }
  time('traffic',traffic,'step')
  time('driver',car,'step')
  time('car',model)
  time('tyres',model,'ground')
  time('environment',stage)
  time('sky',optics.atmosphere)
  time('spray',stage.mist)
  time('mist',stage.mist,'render')
  time('traffic models',civilians)
  time('train',rail,'draw')
  time('residents',residents)
  time('mirrors',observation,'mirrors')
  time('sound',game.sound)
  time('water',water)
  time('coach',stage.coach)
  time('visibility',visibility)
  time('region',stage.region)
  time('optics',optics,'render')
  time('ui',ui,'draw')
  time('sun',stage.sun.shadow,'updateMatrices')
  time('matrix',stage.scene,'updateMatrixWorld')
  time('submit',backend,'finishRender')
  time('attributes',backend,'updateAttribute')
  time('textures',backend,'updateTexture')
  const uniformCalls=field('uniformCalls'),uniformBytes=field('uniformBytes')
  const sharedCalls=field('sharedCalls'),objectCalls=field('objectCalls')
  wrap(backend,'updateBinding',fn=>function(binding,...args){
    if(binding.isUniformBuffer){
      next[uniformCalls]++
      next[uniformBytes]+=binding.buffer?.byteLength||0
      next[binding.groupNode?.shared?sharedCalls:objectCalls]++
    }
    return fn.call(this,binding,...args)
  })
  const sources=new Map()
  for(const s of [...surfaces,...views]){
    sources.set(s.geometry.index,s.name)
  }
  const bytes=field('bytes'),uploads=field('uploads'),survey=field('surveyBytes'),others=field('otherBytes')
  const top={}
  wrap(backend,'updateAttribute',fn=>function(attr,...rest){
    const v=attr.isInterleavedBufferAttribute?attr.data:attr
    let size=v.array?.byteLength||0
    if(v.updateRanges?.length){
      size=0
      for(const range of v.updateRanges)size+=range.count*v.array.BYTES_PER_ELEMENT
    }
    const label=sources.get(v)
    next[bytes]+=size
    next[uploads]++
    next[label?survey:others]+=size
    if(label)top[label]=(top[label]||0)+size
    return fn.call(this,attr,...rest)
  })
  const changes=field('areaUpdate'),walls=field('walls')
  let previous=visibility.revision
  return {
    labels,rows,top,
    record(){
      next[changes]=previous===visibility.revision?0:1
      previous=visibility.revision;next[walls]=visibility.count
      const sample=new Array(labels.length)
      for(let j=0;j<labels.length;j++)sample[j]=Math.round(next[j]*100)/100
      rows.push(sample)
      next.fill(0)
    },
    close(){for(const f of restore.reverse())f()}
  }
}
