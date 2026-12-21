// Run exactly the published English worker, without a browser or a network.
import assert from 'node:assert/strict'
import {on} from 'node:events'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {isMainThread,parentPort,Worker} from 'node:worker_threads'

if(!isMainThread){
  globalThis.self=globalThis
  globalThis.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer)
  const dist=new URL('../dist/',import.meta.url)
  const assets=['search/ort.wasm','vincent/model.onnx','vincent/voice.bin','vincent/eleanor.bin','vincent/iris.bin'].map(file=>new URL(file,dist).href)
  globalThis.fetch=async (url,options)=>{
    assert.equal(options.mode,'same-origin')
    assert(assets.includes(url.href),'Unexpected TTS request')
    parentPort.postMessage({type:'fetch',url:url.pathname.split('/').at(-1)})
    return new Response(readFileSync(url))
  }
  await import('../dist/vincent/worker.mjs')
  parentPort.on('message',data=>self.onmessage({data}))
}else{
  const worker=new Worker(new URL(import.meta.url))
  const messages=on(worker,'message',{signal:AbortSignal.timeout(120000)})
  const loads=[]
  const next=async()=>{
    for(;;){
      const data=(await messages.next()).value[0]
      if(data.type==='fetch')loads.push(data.url)
      else return data
    }
  }
  const say=(id,text,tone='standard',voice='vincent')=>worker.postMessage({type:'speak',id,text,tone,voice})
  let lastHash
  async function audio(id,text,last=true){
    const msg=await next()
    assert.equal(msg.type,'audio')
    assert.equal(msg.id,id)
    assert.equal(msg.text,text)
    assert.equal(msg.last,last)
    assert.equal(msg.rate,24000)
    const pcm=msg.pcm
    assert(pcm instanceof Float32Array&&pcm.length>12000)
    assert(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<1))
    assert(pcm.filter(x=>Math.abs(x)>.01).length>1000)
    lastHash=createHash('sha256').update(Buffer.from(pcm.buffer,pcm.byteOffset,pcm.byteLength)).digest('hex')
    return pcm.length
  }
  try{
    const greeting='Welcome to Shinpu Castle.'
    const name='Takeda Katsuyori built Shinpu Castle in Nirasaki, Yamanashi.'
    say(1,name)
    worker.postMessage({type:'cancel',id:1})
    say(2,greeting+' '+name)
    assert.equal((await next()).type,'ready')
    const normal=await audio(2,greeting,false)
    await audio(2,name)
    say(3,greeting,'soft')
    const slow=await audio(3,greeting)
    say(4,greeting,'clear')
    const fast=await audio(4,greeting)
    assert(slow>normal-3600&&normal-3600>fast)
    say(5,'Unknownwordnotinguide.')
    assert.deepEqual(await next(),{type:'error',id:5})
    say(6,'Fujitake Shrine.')
    await audio(6,'Fujitake Shrine.')
    assert.equal(loads.filter(f=>f==='voice.bin').length,1)
    assert(!loads.includes('eleanor.bin')&&!loads.includes('iris.bin'))
    const hashes=new Set()
    for(const [i,voice] of ['vincent','eleanor','iris','iris','vincent'].entries()){
      say(10+i,greeting,'standard',voice)
      await audio(10+i,greeting)
      if(i<3)hashes.add(lastHash)
    }
    assert.equal(hashes.size,3,'Different voices must produce different audio')
    for(const name of ['model.onnx','ort.wasm','voice.bin','eleanor.bin','iris.bin'])
      assert.equal(loads.filter(f=>f===name).length,1,name+' fetched once')
    console.log('Kitten TTS: all three voices, lazy cached voice tables, shared model, speed, cancellation and recovery OK')
  }finally{await worker.terminate()}
}
