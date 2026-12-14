import {DriveSynth} from './synth.js'

class RiveProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.synth = new DriveSynth(sampleRate)
    this.port.onmessage = ({data}) => this.synth.message(data)
  }
  process(inputs, outputs) {
    this.synth.render(outputs)
    return true
  }
}

registerProcessor('rive37', RiveProcessor)
