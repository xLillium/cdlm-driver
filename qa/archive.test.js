import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {archiveBytes} from '../src/archive.js'

function split(bytes){
  return new Response(new ReadableStream({
    start(controller){
      controller.enqueue(new Uint8Array(0))
      controller.enqueue(bytes.slice(0,1))
      controller.enqueue(bytes.slice(1,8))
      controller.enqueue(bytes.slice(8))
      controller.close()
    }
  }))
}
test('already-decoded and split-header bundles produce identical bytes',async()=>{
  for(const sample of [new Uint8Array(),Uint8Array.of(31),Uint8Array.from({length:1048579},(_,i)=>(i*31)&255)]){
    for(const input of [sample,gzipSync(sample)]){
      const raw=await archiveBytes(split(input))
      assert.deepEqual(new Uint8Array(raw),sample)
    }
  }
})
test('stream errors and truncated gzip surveys reach the loading error panel',async()=>{
  await assert.rejects(archiveBytes(split(gzipSync('château').subarray(0,-3))))
  await assert.rejects(archiveBytes(new Response(new ReadableStream({
    start(controller){controller.error(Error('connection interrupted'))}
  }))),/connection interrupted/)
})


test('native HTTP decoding accepts raw and double-encoded survey responses',async()=>{
  const data=Uint8Array.of(42,8,1,7)
  const headers={'Content-Encoding':'gzip'}
  for(const payload of [data,gzipSync(data)]){
    const raw=await archiveBytes(new Response(payload,{headers}))
    assert.deepEqual(new Uint8Array(raw),data)
  }
})
