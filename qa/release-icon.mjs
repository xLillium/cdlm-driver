import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'

// Standalone release galleries and direct SVG visits request the root
// icon even though the game itself already references the vector badge.
const source=readFileSync('public/mark.svg').toString('base64')
const sizes=[16,32,48,64,128]
const header=Buffer.alloc(6+16*sizes.length)
header.writeUInt16LE(1,2)
header.writeUInt16LE(sizes.length,4)
const pages=[header]
const browser=await chromium.launch({channel:'chromium',headless:true})
try{
  const page=await browser.newPage()
  let offset=header.length
  for(const [i,n] of sizes.entries()){
    const data=await page.evaluate(async({source,n})=>{
      const c=document.createElement('canvas'),img=new Image()
      img.src='data:image/svg+xml;base64,'+source
      await img.decode()
      c.width=c.height=n
      c.getContext('2d').drawImage(img,0,0,n,n)
      return c.toDataURL('image/png').split(',')[1]
    },{source,n})
    const part=Buffer.from(data,'base64')
    const decoded=PNG.sync.read(part)
    assert.equal(decoded.width,n)
    assert.equal(decoded.data[3],0)
    assert.ok(decoded.data[(n*n/2+n/2)*4+3]>245)
    const p=6+16*i
    header[p]=header[p+1]=n
    header.writeUInt16LE(1,p+4)
    header.writeUInt16LE(32,p+6)
    header.writeUInt32LE(part.length,p+8)
    header.writeUInt32LE(offset,p+12)
    pages.push(part);offset+=part.length
  }
  writeFileSync('public/favicon.ico',Buffer.concat(pages))
  console.log('RIVE 37',sizes,'px',offset,'bytes')
}finally{await browser.close()}
