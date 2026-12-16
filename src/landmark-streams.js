import {Vector3} from 'three'

// The same transforms feed millions of colour and shadow vertices. Keep
// these three-float stores specialized to the destination buffer. Sharing
// Vector3.toArray with every array representation in the scene was costly
// on a cold JS engine. Preserve Three's exact arithmetic and attribute decode.
export function copyPositions(out,offset,attribute,matrix){
  const e=matrix.elements,p=attribute.array
  if(attribute.itemSize===3&&!attribute.normalized&&!attribute.isInterleavedBufferAttribute&&
    e[3]===0&&e[7]===0&&e[11]===0&&e[15]===1){
    for(let i=0,k=offset*3;i<p.length;i+=3,k+=3){
      const x=p[i],y=p[i+1],z=p[i+2]
      out[k]=e[0]*x+e[4]*y+e[8]*z+e[12]
      out[k+1]=e[1]*x+e[5]*y+e[9]*z+e[13]
      out[k+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
    }
    return
  }
  const v=new Vector3()
  for(let i=0,k=offset*3;i<attribute.count;i++,k+=3){
    v.fromBufferAttribute(attribute,i).applyMatrix4(matrix)
    out[k]=v.x;out[k+1]=v.y;out[k+2]=v.z
  }
}

export function copyNormals(out,offset,attribute,matrix){
  if(attribute.itemSize===3&&!attribute.normalized&&!attribute.isInterleavedBufferAttribute){
    const e=matrix.elements,p=attribute.array
    for(let i=0,k=offset*3;i<p.length;i+=3,k+=3){
      const x=p[i],y=p[i+1],z=p[i+2]
      const a=e[0]*x+e[3]*y+e[6]*z,b=e[1]*x+e[4]*y+e[7]*z,c=e[2]*x+e[5]*y+e[8]*z
      const gain=1/(Math.sqrt(a*a+b*b+c*c)||1)
      out[k]=a*gain;out[k+1]=b*gain;out[k+2]=c*gain
    }
    return
  }
  const v=new Vector3()
  for(let i=0,k=offset*3;i<attribute.count;i++,k+=3){
    v.fromBufferAttribute(attribute,i).applyNormalMatrix(matrix)
    out[k]=v.x;out[k+1]=v.y;out[k+2]=v.z
  }
}

export function fillPairs(out,start,end,x,y){
  for(let i=start*2;i<end*2;i+=2){out[i]=x;out[i+1]=y}
}
