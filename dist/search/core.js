import * as ort from './ort.js'
import { createTokenizer } from './tokenizer.js'
import { assets } from './assets.js'

export const dimensions=256
export async function digest(data){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
}
export const fingerprint=docs=>digest(new TextEncoder().encode(JSON.stringify(docs)))
export const locationName=(loc,names)=>loc ? names[loc-1] : '新府城'
export const documentText=(doc,names)=>
  '検索文書: '+locationName(doc.loc,names)+' '+doc.title+' '+doc.text
export const queryText=(question,loc,names)=>
  '検索クエリ: '+locationName(loc,names)+' '+question

export async function loadEmbedder(read){
  const parts=Object.keys(assets).filter(k=>k.startsWith('ruri-'))
  const weights=new Uint8Array(parts.reduce((sum,k)=>sum+assets[k][0],0))
  let offset=0
  const downloads=parts.map(k=>{
    const at=offset
    offset+=assets[k][0]
    return read(k).then(data=>weights.set(new Uint8Array(data),at))
  })
  const [wasm,vocab]=await Promise.all([read('ort.wasm'),read('vocab.bin'),...downloads])
  const tokenize=createTokenizer(vocab)
  ort.env.wasm.numThreads=1
  ort.env.wasm.proxy=false
  ort.env.wasm.wasmBinary=new Uint8Array(wasm)
  const session=await ort.InferenceSession.create(weights,{executionProviders:['wasm']})
  ort.env.wasm.wasmBinary=undefined
  return async text=>{
    const ids=tokenize(text)
    if(ids.length>384)throw Error('Question too long')
    const tensor=v=>new ort.Tensor('int64',v,[1,ids.length])
    const output=await session.run({
      input_ids:tensor(BigInt64Array.from(ids,BigInt)),
      attention_mask:tensor(new BigInt64Array(ids.length).fill(1n))
    })
    const states=output.last_hidden_state
    const data=states.data
    if(data.length!==ids.length*dimensions)throw Error('Unexpected output shape')
    const vector=new Float32Array(dimensions)
    // All tokens are unpadded. Normalising their sum equals normalising the mean.
    for(let i=0;i<data.length;i++)vector[i%dimensions]+=data[i]
    states.dispose()
    const norm=Math.hypot(...vector)
    if(!Number.isFinite(norm)||!norm)throw Error('Invalid embedding')
    for(let i=0;i<dimensions;i++)vector[i]/=norm
    return vector
  }
}

export function nearest(vector,bank,locations,loc){
  const scores=[]
  for(let i=0;i<locations.length;i++){
    if(locations[i]!==0&&locations[i]!==loc)continue
    let score=0
    for(let d=0;d<dimensions;d++)score+=bank[i*dimensions+d]*vector[d]
    if(!Number.isFinite(score))throw Error('Invalid score')
    scores.push({id:i,score})
  }
  return scores.sort((a,b)=>b.score-a.score).slice(0,3)
}
