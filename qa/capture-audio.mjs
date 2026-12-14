import {writeWav, db} from './audio-utils.mjs'

// A tap after the live mix's peak guard. The independent capture worklet is
// ONLY installed in listening tests: never include this in a frame-time run.
export async function beginCapture(page) {
  await page.evaluate(async () => {
    const sound = window.langeais.sound
    await sound.ready
    if (!sound.mix) throw Error(sound.fault || 'Activate audio with a gesture first')
    const {ctx} = sound
    const code = `
      class Tap extends AudioWorkletProcessor {
        constructor() {
          super()
          this.raw = new Float32Array(32768)
          this.index = 0
        }
        process(inputs) {
          const pair = inputs[0]
          if (!pair.length) return true
          for (let i=0; i<pair[0].length; i++) {
            this.raw[this.index++] = pair[0][i]
            this.raw[this.index++] = (pair[1] || pair[0])[i]
            if (this.index === this.raw.length) {
              this.port.postMessage(this.raw, [this.raw.buffer])
              this.raw = new Float32Array(32768)
              this.index = 0
            }
          }
          return true
        }
      }
      registerProcessor('qa-sink', Tap)
    `
    const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}))
    try { await ctx.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
    const tap = new AudioWorkletNode(ctx, 'qa-sink', {numberOfOutputs:0})
    const chunks = []
    tap.port.onmessage = event => chunks.push(event.data)
    window.take = {tap, chunks}
    sound.mix.output.connect(tap)
  })
}

export async function finishCapture(page, file) {
  const {rate, encoded} = await page.evaluate(() => {
    const {tap,chunks} = window.take, sound = window.langeais.sound
    sound.mix.output.disconnect(tap)
    tap.port.close()
    delete window.take
    return {rate:sound.ctx.sampleRate, encoded:chunks.map(chunk => {
      const bytes = new Uint8Array(chunk.buffer)
      let body=''
      for (let i=0;i<bytes.length;i+=8192) body+=String.fromCharCode(...bytes.subarray(i,i+8192))
      return btoa(body)
    })}
  })
  const raw = Buffer.concat(encoded.map(s => Buffer.from(s,'base64')))
  const left=new Float32Array(raw.length/8), right=left.slice()
  let silent=0, gap=0
  for(let i=0; i<left.length; i++) {
    left[i]=raw.readFloatLE(i*8); right[i]=raw.readFloatLE(i*8+4)
    if(!Number.isFinite(left[i]+right[i])) throw Error('Non-finite samples at '+i)
    if (Math.abs(left[i])+Math.abs(right[i]) < 1e-8) gap=Math.max(gap,++silent)
    else silent=0
  }
  writeWav(file,rate,left,right)
  return {rate, frames:left.length, silentMs:Math.round(gap * 10000 / rate) * .1,
    left:db(left), right:db(right)}
}
