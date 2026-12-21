// Run with Node 22+. Exercise the shipped worker and real models with no network or audio output.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { on } from 'node:events'
import { readFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'

if(!isMainThread){
  globalThis.self=globalThis
  globalThis.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer)
  globalThis.fetch=async input=>{
    const url=new URL(input.url||input,new URL('../dist/tts/worker.js',import.meta.url))
    assert.equal(url.protocol,'file:','TTS must work with local assets only')
    const body=readFileSync(url)
    return new Response(body,{headers:{'Content-Length':String(body.length),
      'Content-Type':url.pathname.endsWith('.wasm')?'application/wasm':'application/octet-stream'}})
  }
  await import('../dist/tts/worker.js')
  parentPort.on('message',data=>self.onmessage({data}))
}else{
  globalThis.window=globalThis
  await import('../dist/points.js')
  assert.equal(points.length,15)
  const start=performance.now()
  const worker=new Worker(new URL(import.meta.url))
  const messages=on(worker,'message',{signal:AbortSignal.timeout(90000)})
  const next=async()=>{
    const {value:[data]}=await messages.next()
    if(data.type==='error')throw Error(data.error)
    return data
  }
  let seq=0, cancelled=null
  function request(text,voice='yamato',tone='soft'){
    const id=++seq
    worker.postMessage({type:'speak',id,text,voice,tone})
    return id
  }
  async function synth(...args){
    const t0=performance.now(), id=request(...args)
    const hash=createHash('sha256')
    let first=0, duration=0, count=0, spoken=''
    while(true){
      const data=await next()
      const ms=performance.now()-t0
      // A sentence in flight may finish before the worker can service its cancel message.
      if(cancelled===data.id){
        assert(!data.last&&!count,'cancelled speech ran to completion or resumed')
        continue
      }
      assert.equal(data.id,id)
      assert.equal(data.type,'audio')
      assert(data.text,'Each audio packet includes the original sentence')
      spoken+=data.text
      const {pcm,rate,last}=data
      assert.equal(rate,24000)
      assert(pcm instanceof Float32Array && pcm.length>rate*0.1)
      if(!count)first=ms
      else assert(ms-first<duration,'next sentence arrived after previous audio ran out')
      count++
      duration+=1000*pcm.length/rate
      let energy=0,peak=0
      for(const x of pcm){energy+=x*x;peak=Math.max(peak,Math.abs(x))}
      const db=10*Math.log10(energy/pcm.length)
      assert(peak<1 && db>-32 && db<-12,'invalid PCM, peak '+peak+', RMS '+db+' dBFS')
      hash.update(pcm)
      if(last){
        assert.equal(spoken,args[0],'The map must see original names, not kana substitutions')
        return {first,duration,ms,count,digest:hash.digest('hex')}
      }
    }
  }
  try{
    assert.equal((await next()).type,'ready')
    console.log('Local worker startup (ms)',Math.round(performance.now()-start))
    const timings=[]
    let total=0,elapsed=0
    for(const point of points){
      const {first,duration,ms,count}=await synth(point.intro)
      assert.equal(count,2,point.name+' must stream both sentences')
      timings.push(first)
      total+=duration
      elapsed+=ms
      console.log(point.name,Math.round(first),'ms to first PCM,',(duration/ms).toFixed(1)+'x')
    }
    timings.sort((a,b)=>a-b)
    console.log('15 introductions, first PCM (ms) min/median/max',
      ...[timings[0],timings[Math.floor(timings.length/2)],timings.at(-1)].map(Math.round),
      'overall RTFx',(total/elapsed).toFixed(1))
    const profiles=new Set()
    for(const voice of ['mio','yamato'])for(const tone of ['standard','soft','clear']){
      const audio=await synth('新府城の風を感じてみましょう。',voice,tone)
      profiles.add(audio.digest)
    }
    assert.equal(profiles.size,6,'speaker and timbre must all produce distinct audio')
    cancelled=request(points[0].intro.repeat(4))
    worker.postMessage({type:'cancel',id:cancelled})
    await synth('次は、乾門に移ります。')
    await synth('七里岩をご覧ください。')
    await synth('藤武神社の石段は249段です。武田勝頼も、この石段を上ったと思いますか？')
    console.log('6 voices/tones, novel text, playback headroom, cancel and restart OK')
  }finally{
    await messages.return()
    await worker.terminate()
  }
}
