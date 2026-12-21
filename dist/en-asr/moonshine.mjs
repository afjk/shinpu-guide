// Moonshine Tiny (English, quantized). Both sessions run inside the ASR
// worker. Only model assets are fetched. PCM and transcripts stay local.
import * as ort from '../search/ort.js'

const hashes={
  '../search/ort.wasm':'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  'encoder_model_quantized.onnx':'c6fc4b7bc5af75c0591fd157a1f3829b533d18e9769a888fd95a62e470dd4f4a',
  'decoder_model_merged_quantized.onnx':'eed87831c3a6103534aae7d47a5d485025c659a1323901513961c39fe8a1a367',
  'vocab.json':'608ca83fc874507e0ff72d0505dc39d9cc95b100e0ce979dbc1625aedd94b532'
}
const assetCodes={
  '../search/ort.wasm':'EnglishRuntime',
  'encoder_model_quantized.onnx':'EnglishEncoder',
  'decoder_model_merged_quantized.onnx':'EnglishDecoder',
  'vocab.json':'EnglishVocab'
}
class AsrLoadError extends Error {
  constructor(code,cause){super(code,{cause});this.code=code}
}
async function read(file){
  let last
  for(let attempt=0;attempt<2;attempt++){
    const options={mode:'same-origin',...(attempt?{cache:'reload'}:{})}
    try{
      const response=await fetch(new URL(file,import.meta.url),options)
      if(!response.ok)throw new AsrLoadError(assetCodes[file]+'HTTP'+response.status)
      const bytes=new Uint8Array(await response.arrayBuffer())
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
      if(hash!==hashes[file])throw new AsrLoadError(assetCodes[file]+'Integrity')
      return bytes
    }catch(error){last=error}
  }
  throw new AsrLoadError(last?.code||assetCodes[file]+'Fetch',last)
}

// SentencePiece-style spaces and UTF-8 byte fallback for the pinned tokenizer.
// IDs 0, 1 and 2 are special, as are all timestamp IDs above the vocabulary.
function decode(ids,pieces){
  let text=''
  const utf8=new TextDecoder()
  for(let i=0;i<ids.length;){
    const token=ids[i]
    if(token>=3&&token<259){
      const bytes=[]
      while(ids[i]>=3&&ids[i]<259)bytes.push(ids[i++]-3)
      text+=utf8.decode(Uint8Array.from(bytes))
    }else{
      if(token>=259&&token<pieces.length)text+=pieces[token]
      i++
    }
  }
  return text.replaceAll('▁',' ').trim()
}

function looping(tokens){
  const n=tokens.length
  for(let length=1;length<=8&&4*length<=n;length++){
    let i=n-1
    while(i>=n-3*length&&tokens[i]===tokens[i-length])i--
    if(i<n-3*length)return true
  }
  return false
}

async function load(){
  // Avoid holding both downloaded model buffers while WASM starts on mobile.
  const json=await read('vocab.json')
  const pieces=JSON.parse(new TextDecoder().decode(json))
  ort.env.wasm.numThreads=1
  ort.env.wasm.proxy=false
  ort.env.wasm.wasmBinary=await read('../search/ort.wasm')
  const options={executionProviders:['wasm']}
  let encoder
  try{
    const enc=await read('encoder_model_quantized.onnx')
    encoder=await ort.InferenceSession.create(enc,options)
  }catch(error){throw error instanceof AsrLoadError?error:new AsrLoadError('EnglishEncoderInit',error)}
  finally{ort.env.wasm.wasmBinary=undefined}
  try{
    const dec=await read('decoder_model_merged_quantized.onnx')
    const decoder=await ort.InferenceSession.create(dec,options)
    return {encoder,decoder,pieces}
  }catch(error){
    try{await encoder.release()}catch{}
    throw error instanceof AsrLoadError?error:new AsrLoadError('EnglishDecoderInit',error)
  }
}

export async function initialize(){
  const {encoder,decoder,pieces}=await load()
  const flag=value=>new ort.Tensor('bool',Uint8Array.of(value),[1])
  const first=flag(0),cached=flag(1)
  const blank=new ort.Tensor('float32',new Float32Array(0),[1,8,0,36])
  const caches=decoder.inputNames.filter(name=>name.startsWith('past_key_values.')).map(input=>({
    input,output:input.replace('past_key_values.','present.'),cross:input.includes('.encoder.')
  }))

  return async function transcribe(samples,cancelled=()=>false){
    // Mono 16 kHz, normalized to [-1,1]. The UI caps utterances at 12 s.
    if(!(samples instanceof Float32Array)||samples.length<2400||samples.length>13*16000)return ''
    let min=1,max=-1
    for(const x of samples){min=Math.min(min,x);max=Math.max(max,x)}
    if(!(max-min>.002)||!Number.isFinite(max-min)||cancelled())return ''
    const input_values=new ort.Tensor('float32',samples,[1,samples.length])
    const {last_hidden_state}=await encoder.run({input_values})
    const feed={encoder_hidden_states:last_hidden_state}
    for(const {input} of caches)feed[input]=blank
    const tokens=[]
    const limit=Math.ceil(samples.length*9/16000)+8
    let id=1 // decoder_start_token_id
    for(let i=0;i<limit;i++){
      // Yield to queued cancellation/replacement messages during greedy decoding.
      if(i%4===0)await new Promise(resolve=>setTimeout(resolve,0))
      if(cancelled())return ''
      feed.input_ids=new ort.Tensor('int64',BigInt64Array.of(BigInt(id)),[1,1])
      feed.use_cache_branch=i?cached:first
      const result=await decoder.run(feed)
      const logits=result.logits.data
      id=0
      for(let j=1;j<logits.length;j++)if(logits[j]>logits[id])id=j
      if(id===2)return decode(tokens,pieces)
      tokens.push(id)
      if(looping(tokens))return ''
      // The merged decoder emits cross-attention keys/values only on step 0.
      for(const {input,output,cross} of caches)if(!cross||!i)feed[input]=result[output]
    }
    return '' // Truncated or runaway generation should not trigger an action.
  }
}
