// Qwen3 is invoked only on explicit opt-in. This module owns one WASM worker.
// Only the pinned, public GGUF comes from Hugging Face. No prompt or browser credentials go there.
import {Wllama} from './wllama.js'
const url=name=>new URL(name,import.meta.url).href
const quiet=()=>{}
const cacheName='shinpu-qwen3-06b-q4-v2'
const size=396705472
function interrupted(signal){
  if(signal.aborted)throw new DOMException('Cancelled','AbortError')
}
async function hash(data){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
}
export async function clearModel(){
  if(globalThis.caches)await caches.delete(cacheName)
}
const source='https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf'
export async function download(signal,progress,file){
  const res=await fetch(url('model.json'),{signal})
  if(!res.ok)throw Error('Model manifest')
  const parts=await res.json()
  if(parts.length!==24||parts.reduce((acc,[n])=>n+acc,0)!==size)throw Error('Model size')
  if(file && file.size!==size)throw Error('File size')
  let cache,loaded=0,reader,remaining
  try{cache=await caches.open(cacheName)}catch{}
  const blobs=[]
  try{
    for(let i=0;i<parts.length;i++){
      interrupted(signal)
      const [length,digest]=parts[i]
      const key=url('weights/q4-'+String(i).padStart(2,'0')+'.bin?sha='+digest)
      let blob
      if(!reader&&!file){
        try{blob=await (await cache?.match(key))?.blob()}catch{}
        if(blob&&(blob.size!==length||await hash(await blob.arrayBuffer())!==digest))blob=null
      }
      if(!blob){
        if(file){
          blob=file.slice(loaded,loaded+length)
        }else{
          if(!reader){
            // Resume at the first missing verified block. Accept a normal 200
            // if the host does not honour Range, and restart from block zero.
            const opts={signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}
            if(loaded)opts.headers={Range:'bytes='+loaded+'-'}
            const response=await fetch(source,opts)
            if(!response.ok||!response.body)throw Error('Model unavailable')
            reader=response.body.getReader()
            if(response.status===200&&loaded){i=-1;loaded=0;blobs.length=0;continue}
          }
          const bytes=new Uint8Array(length)
          let pos=0
          while(pos<length){
            interrupted(signal)
            if(!remaining?.length){
              const packet=await reader.read()
              if(packet.done)throw Error('Short model')
              remaining=packet.value
            }
            const n=Math.min(remaining.length,length-pos)
            bytes.set(remaining.subarray(0,n),pos)
            pos+=n
            remaining=remaining.subarray(n)
          }
          blob=new Blob([bytes])
        }
        if(await hash(await blob.arrayBuffer())!==digest)throw Error('Model checksum')
        interrupted(signal)
        try{await cache?.put(key,new Response(blob))}catch{}
      }
      interrupted(signal)
      blobs.push(blob)
      loaded+=length
      progress(loaded/size)
    }
    return new Blob(blobs,{type:'application/octet-stream'})
  }finally{
    if(reader)await reader.cancel().catch(quiet)
  }
}
export async function openModel(signal,progress,file){
  let blob
  try{blob=await download(signal,progress,file)}catch(e){throw Error(file?'local-model':'remote-model',{cause:e})}
  interrupted(signal)
  progress('building')
  const llm=new Wllama({default:url('standard.wasm')},{
    suppressNativeLog:true,logger:{debug:quiet,log:quiet,warn:quiet,error:quiet}
  })
  llm.setCompat({wasm:url('compat.wasm')})
  let closed=false
  const close=()=>{
    if(closed)return
    closed=true
    llm.exit().catch(quiet)
  }
  signal.addEventListener('abort',close,{once:true})
  try{
    await llm.loadModel([blob],{
      n_threads:1,n_gpu_layers:0,n_ctx:512,n_batch:128,n_ubatch:64,n_parallel:1,
      warmup:false,reasoning:false,seed:1
    })
    interrupted(signal)
  }catch(e){close();throw e}finally{signal.removeEventListener('abort',close)}
  return {close,generate:options=>constrained(llm,options)}
}

// Once a generated prefix can reach just one valid sentence, all further
// characters are forced by the grammar. Skip their autoregressive decoding.
export async function constrained(llm,{allowed,abortSignal,...params}){
  const stream=new AbortController()
  const cancel=()=>stream.abort()
  interrupted(abortSignal)
  abortSignal.addEventListener('abort',cancel,{once:true})
  let prefix='',chosen
  try{
    await llm.createCompletion({...params,stream:true,abortSignal:stream.signal,onData:chunk=>{
      const text=chunk.choices?.[0]?.text
      if(!text||chosen||stream.signal.aborted)return
      prefix+=text
      const possible=allowed.filter(line=>line.startsWith(prefix))
      if(possible.length===1){
        chosen=possible[0]
        cancel()
      }else if(!possible.length)cancel()
    }})
  }catch(error){
    if(!chosen||!stream.signal.aborted)throw error
  }finally{
    abortSignal.removeEventListener('abort',cancel)
  }
  interrupted(abortSignal)
  if(!chosen)throw Error('No valid completion')
  return {choices:[{text:chosen}]}
}
