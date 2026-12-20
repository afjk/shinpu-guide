import {open,readFile} from 'node:fs/promises'
import {download} from '../dist/qwen/engine.js'
import assert from 'node:assert/strict'
const f=await open(process.argv[2])
const parts=JSON.parse(await readFile(new URL('../dist/qwen/model.json',import.meta.url),'utf8'))
const cache=new Map()
globalThis.caches={open:async()=>({match:key=>cache.has(key)?new Response(cache.get(key)):undefined,put:async(key,res)=>{cache.set(key,await res.blob())}})}
const requests=[]
globalThis.fetch=async(url,opts)=>{
 if(url.endsWith('model.json'))return Response.json(parts)
 assert(url.startsWith('https://huggingface.co/unsloth/'))
 assert.equal(opts.credentials,'omit')
 assert.equal(opts.referrerPolicy,'no-referrer')
 const start=Number(opts.headers?.Range?.slice(6,-1)||0)
 requests.push(start)
 let pos=start
 const stream=new ReadableStream({
  async pull(controller){
   let b=new Uint8Array(1281377)
   const {bytesRead:n}=await f.read(b,0,b.length,pos)
   if(n===0){controller.close();return}
   controller.enqueue(b.subarray(0,n));pos+=n
  }
 })
 return new Response(stream,{status:start?206:200})
}
const a=new AbortController()
await assert.rejects(download(a.signal,p=>{if(p>.14)a.abort()}))
assert.equal(cache.size,4)
const s=new AbortController().signal
const actual=await download(s,()=>{})
assert.equal(actual.size,396705472)
assert.deepEqual(requests,[0,67108864])
assert.equal(cache.size,24)
await download(s,()=>{})
assert.equal(requests.length,2)
const bad=new Blob(['oops'])
await assert.rejects(download(s,()=>{},bad))
const file=await (await import('node:fs')).openAsBlob(process.argv[2])
assert.equal((await download(s,()=>{},file)).size,396705472)
await f.close()
console.log('Aborted, resumed with Range, verified full stream across block boundaries, offline cache and rejected wrong file OK')
