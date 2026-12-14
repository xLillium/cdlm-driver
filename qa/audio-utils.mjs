import {writeFileSync} from 'node:fs'

// Stereo PCM for listening and independent ebur128/true-peak analysis.
export function writeWav(path, rate, left, right) {
  const size = left.length * 4
  const out = Buffer.alloc(44 + size)
  out.write('RIFF', 0); out.writeUInt32LE(size + 36, 4)
  out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22)
  out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 4, 28)
  out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34)
  out.write('data', 36); out.writeUInt32LE(size, 40)
  const pcm = x => Math.max(-32768, Math.min(32767, Math.round(x * 32767)))
  for (let i = 0; i < left.length; i++) {
    out.writeInt16LE(pcm(left[i]), 44 + 4*i)
    out.writeInt16LE(pcm(right[i]), 46 + 4*i)
  }
  writeFileSync(path, out)
}

export function db(samples, start = 0, end = samples.length) {
  let ss = 0, peak = 0, dc = 0, attack = 0
  for (let i = start; i < end; i++) {
    const x = samples[i]
    ss += x*x; dc += x
    peak = Math.max(peak, Math.abs(x))
    attack = Math.max(attack, Math.abs(x - (samples[i - 1] || 0)))
  }
  const decibel = x => Math.round(200 * Math.log10(Math.max(1e-8, x))) * .1
  return {rms: +decibel(Math.sqrt(ss / (end - start))).toFixed(1), peak: +decibel(peak).toFixed(1),
    dc: +(dc / (end - start)).toFixed(5), delta: +attack.toFixed(5)}
}
