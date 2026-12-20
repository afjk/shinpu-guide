// Deliver mono PCM in small blocks. Never copy microphone samples to the output.
class QuestionCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.chunk=new Float32Array(1024)
    this.position=0
  }
  process(inputs) {
    const channel=inputs[0]?.[0]
    if(channel)for(const sample of channel){
      this.chunk[this.position++]=sample
      if(this.position===this.chunk.length){
        this.port.postMessage(this.chunk,[this.chunk.buffer])
        this.chunk=new Float32Array(1024)
        this.position=0
      }
    }
    return true
  }
}
registerProcessor('question-capture',QuestionCapture)
