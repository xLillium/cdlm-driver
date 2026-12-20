import {BufferAttribute} from 'three'
import {ReflectionGeometry} from './reflection-geometry.js'

const field=new ReflectionGeometry()
self.onmessage=({data})=>{
  if(data){
    for(const [label,pos,index,color,base,matrix,minimum,close] of data){
      const attr=color&&new BufferAttribute(color.array,color.itemSize,color.normalized)
      field.source(label,new BufferAttribute(pos,3),index,attr,base,matrix,minimum,close)
    }
    self.postMessage(null)
  }else{
    const packed=field.pack()
    self.postMessage(packed,Object.values(packed).map(a=>a.buffer))
  }
}
