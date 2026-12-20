// Keep the navigation JSON verbatim, including signed zero and decimal
// spellings. Only the six-number tree rows are replaced on the wire.
export function packWorld(source,trees){
  const text=source.toString('utf8')
  const key=/"trees"\s*:\s*\[/.exec(text)
  if(!key||!trees.every(row=>row.length===6&&row.every(Number.isFinite)))throw Error('Invalid tree survey')
  const start=key.index+key[0].length
  let end=start,depth=1
  while(depth&&end<text.length){
    const c=text[end++]
    if(c==='[')depth++
    if(c===']')depth--
  }
  if(depth)throw Error('Truncated tree survey')
  const json=Buffer.from(text.slice(0,start)+text.slice(end-1))
  const n=trees.length,fields=Buffer.alloc(24*n),exceptions=[]
  for(let c=0;c<6;c++){
    let previous=0
    for(let i=0,k=c*4*n;i<n;i++,k++){
      const value=trees[i][c],cm=Math.round(value*100)
      const delta=c<4?cm-previous:cm
      let word=0xffffffff
      if(!Object.is(value,-0)&&cm/100===value&&Math.abs(delta)<=0x7fffffff){
        word=(delta<<1)^(delta>>31)
        previous=cm
      }else exceptions.push(value)
      fields[k]=word
      fields[k+n]=word>>>8
      fields[k+2*n]=word>>>16
      fields[k+3*n]=word>>>24
    }
  }
  const header=Buffer.alloc(8),tail=Buffer.alloc(8*exceptions.length)
  header.writeUInt32LE(json.length)
  header.writeUInt32LE(n,4)
  for(const [i,x] of exceptions.entries())tail.writeDoubleLE(x,8*i)
  return Buffer.concat([header,json,fields,tail])
}
