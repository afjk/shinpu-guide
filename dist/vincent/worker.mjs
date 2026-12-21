// Kitten TTS 2 Nano (en, INT8). Only static same-origin files are fetched.
// Run in one worker so that map gestures and the audio clock stay independent.
import * as ort from '../search/ort.js'
import {tokenize} from './phonemes.mjs?v=1'

const rate=24000
const speeds={standard:1,soft:.88,clear:1.1}
const pause=3600  // 150 ms between sentences, as in the voice audition
async function read(file) {
  const response=await fetch(new URL(file,import.meta.url),{mode:'same-origin'})
  if(!response.ok)throw Error('Missing local voice asset')
  return new Uint8Array(await response.arrayBuffer())
}
async function initialize(){
  const [runtime,weights]=await Promise.all([read('../search/ort.wasm'),read('model.onnx')])
  if(weights.length!==17364795)throw Error('Incomplete model')
  ort.env.wasm.numThreads=1
  ort.env.wasm.proxy=false
  ort.env.wasm.wasmBinary=runtime
  const session=await ort.InferenceSession.create(weights,{executionProviders:['wasm']})
  ort.env.wasm.wasmBinary=undefined
  return session
}
const files=new Map([['vincent','voice.bin'],['eleanor','eleanor.bin'],['iris','iris.bin']])
const stylesBySpeaker=new Map()
function loadStyles(speaker){
  const key=files.has(speaker)?speaker:'vincent'
  if(!stylesBySpeaker.has(key)){
    const loading=read(files.get(key)).then(bytes=>{
      if(bytes.length!==510*256*4)throw Error('Incomplete voice')
      return new Float32Array(bytes.buffer)
    }).catch(error=>{
      stylesBySpeaker.delete(key) // permit retry after a failed fetch
      throw error
    })
    stylesBySpeaker.set(key,loading)
  }
  return stylesBySpeaker.get(key)
}
async function render({session,styles},tokens,speed,first){
  const n=tokens.length
  if(n<4||n>510)throw Error('Invalid speech input')
  const {waveform,durations}=await session.run({
    input_ids:new ort.Tensor('int64',BigInt64Array.from(tokens,BigInt),[1,n]),
    style:new ort.Tensor('float32',styles.slice((n-1)*256,n*256),[1,256]),
    speed:new ort.Tensor('float32',Float32Array.of(speed),[1])
  })
  // Drop only padding predicted for the two boundary tokens. Short edge
  // fades keep consecutive buffers from clicking. Keep natural word pauses.
  const samples=waveform.data,frames=Array.from(durations.data,Number)
  const step=Math.round(samples.length/frames.reduce((a,b)=>a+b,0))
  const start=first?0:Math.max(0,frames[0]-1)*step
  const end=samples.length-Math.max(0,frames.at(-1)-1)*step
  if(!step||end-start<240)throw Error('Invalid durations')
  const pcm=samples.slice(start,end)
  let peak=0
  for(const x of pcm)peak=Math.max(peak,Math.abs(x))
  if(!Number.isFinite(peak)||peak<.001)throw Error('Invalid waveform')
  const scale=.92/peak
  for(let i=0;i<pcm.length;i++)pcm[i]*=scale
  for(let i=0;i<120;i++){
    pcm[i]*=i/119
    pcm[pcm.length-1-i]*=i/119
  }
  return pcm
}

// On rapid pin changes keep only the latest request. The WASM invocation
// itself is synchronous, so yield to cancellation messages between phrases.
let current=null,running=false
const model=initialize()
model.then(()=>self.postMessage({type:'ready'}),()=>self.postMessage({type:'error'}))
const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0))
async function speak(job){
  const [session,styles]=await Promise.all([model,loadStyles(job.voice)])
  const voice={session,styles}
  if(job!==current)return
  const lines=job.text.trim().replace(/(\S+[.?!])\s+(?=[A-Z0-9“])/g,
    (match,word)=>word==='Mt.'?match:word+'\n').split(/\n+/).filter(Boolean)
  if(!lines.length)throw Error('Empty narration')
  // Validate the whole reply before playing any of it. Keep the original
  // sentence for map cues even when it needs multiple synthesis calls.
  const chunks=lines.map(line=>tokenize(line))
  for(const [index,line] of lines.entries()){
    const parts=[]
    for(const {tokens} of chunks[index]){
      if(job!==current)return
      const pcm=await render(voice,tokens,speeds[job.tone]||1,!index&&!parts.length)
      parts.push(pcm)
      await yieldTask()
    }
    if(job!==current)return
    const last=index===lines.length-1
    const pcm=new Float32Array(parts.reduce((sum,x)=>sum+x.length,last?0:pause))
    let offset=0
    for(const part of parts){pcm.set(part,offset);offset+=part.length}
    self.postMessage({type:'audio',id:job.id,rate,pcm,last,text:line},[pcm.buffer])
    if(!last)await yieldTask()
  }
}
async function drain(){
  if(running)return
  running=true
  while(current){
    const job=current
    try{await speak(job)}
    catch{if(job===current)self.postMessage({type:'error',id:job.id})}
    if(current===job)current=null
  }
  running=false
}
self.onmessage=({data})=>{
  if(data.type==='prepare')loadStyles(data.voice).catch(()=>{})
  if(data.type==='cancel'&&current?.id===data.id)current=null
  if(data.type==='speak'){current=data;drain()}
}
