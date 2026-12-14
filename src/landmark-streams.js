import {Vector3} from 'three'

// The same transforms feed millions of colour and shadow vertices. Keep
// these three-float stores specialized to the destination buffer. Sharing
// Vector3.toArray with every array representation in the scene was costly
// on a cold JS engine. Preserve Three's exact arithmetic and attribute decode.
export function copyPositions(out,offset,attribute,matrix){
  const v=new Vector3()
  for(let i=0,k=offset*3;i<attribute.count;i++,k+=3){
    v.fromBufferAttribute(attribute,i).applyMatrix4(matrix)
    out[k]=v.x;out[k+1]=v.y;out[k+2]=v.z
  }
}

export function copyNormals(out,offset,attribute,matrix){
  const v=new Vector3()
  for(let i=0,k=offset*3;i<attribute.count;i++,k+=3){
    v.fromBufferAttribute(attribute,i).applyNormalMatrix(matrix)
    out[k]=v.x;out[k+1]=v.y;out[k+2]=v.z
  }
}

export function fillPairs(out,start,end,x,y){
  for(let i=start*2;i<end*2;i+=2){out[i]=x;out[i+1]=y}
}
