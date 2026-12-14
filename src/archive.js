// Some hosts apply HTTP content decoding to .gz files, others leave their
// payload untouched. Peek at two actual bytes, even on a split header, then
// stream the original chunks into the inflater. Large surveys no longer
// need a second contiguous copy of their compressed input on the JS heap.
export async function archiveBytes(response){
  if(response.headers.get('Content-Encoding')==='gzip'){
    const raw=await response.arrayBuffer()
    const bytes=new Uint8Array(raw)
    if(bytes[0]!==31||bytes[1]!==139)return raw
    // Double-wrapped by an HTTP compression layer.
    return new Response(new Response(raw).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  }
  const reader=response.body?.getReader()
  if(!reader)return response.arrayBuffer()
  const chunks=[]
  let size=0
  while(size<2){
    const {value,done}=await reader.read()
    if(done)break
    if(value.length)chunks.push(value)
    size+=value.length
  }
  const first=chunks[0]
  const gzip=first?.[0]===31&&(first.length>1?first[1]:chunks[1]?.[0])===139
  const body=new ReadableStream({
    start(controller){
      for(const chunk of chunks)controller.enqueue(chunk)
    },
    async pull(controller){
      const {value,done}=await reader.read()
      if(done)controller.close()
      else controller.enqueue(value)
    },
    cancel:reason=>reader.cancel(reason)
  })
  return new Response(gzip?body.pipeThrough(new DecompressionStream('gzip')):body).arrayBuffer()
}
