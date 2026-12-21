// Test both local WASM workers together. No prerecorded speech, user data
// or live microphone is required for this build check.
import assert from 'node:assert/strict'
import {on} from 'node:events'
import {readFileSync} from 'node:fs'
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads'
import {guideTerms} from '../dist/en-asr/terms.mjs'

if(!isMainThread){
  globalThis.self=globalThis
  globalThis.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer)
  const dist=new URL('../dist/',import.meta.url)
  const assets=['search/ort.wasm','vincent/model.onnx','vincent/voice.bin',
    'en-asr/encoder_model_quantized.onnx','en-asr/decoder_model_merged_quantized.onnx','en-asr/vocab.json']
  let decoderRequests=0
  globalThis.fetch=async (url,options)=>{
    assert.equal(options.mode,'same-origin')
    assert(assets.some(name=>url.href===new URL(name,dist).href))
    if(workerData==='en-asr'&&url.pathname.endsWith('/decoder_model_merged_quantized.onnx')){
      // A failed initial request must be retried once without reusing the HTTP cache.
      if(++decoderRequests===1){
        assert.equal(options.cache,undefined)
        return new Response(null,{status:503})
      }
      assert.equal(decoderRequests,2)
      assert.equal(options.cache,'reload')
    }
    return new Response(readFileSync(url))
  }
  await import(new URL(workerData+'/worker.mjs',dist))
  parentPort.on('message',data=>self.onmessage({data}))
}else{
  for(const [heard,corrected] of [
    ['Who built Shimpu Castle?', 'Who built Shinpu Castle?'],
    ['Who was Takeda Katsuuri?', 'Who was Takeda Katsuyori?'],
    ['Where is Nira Sakhi?', 'Where is Nirasaki?'],
    ['Show me Fuji Taka Shrine.', 'Show me Fujitake Shrine.'],
    ['Show me Fuji Takash Rine.', 'Show me Fujitake Shrine.'],
    ['Tell me about Penn thirteen.', 'Tell me about pin thirteen.'],
    ['Tell me about Pintu.', 'Tell me about pin 2.']
  ])assert.equal(guideTerms(heard),corrected)
  for(const question of ['Mount Fuji','Who was Takeda Shingen?','Can I enter?','Pin 16','Where am I?','Goodbye.','Stop 3','I saw Pintu in town.'])
    assert.equal(guideTerms(question),question)
  const launch=kind=>{
    const w=new Worker(new URL(import.meta.url),{workerData:kind})
    const iter=on(w,'message',{signal:AbortSignal.timeout(120000)})
    return {send:data=>w.postMessage(data),next:async()=>(await iter.next()).value[0],close:()=>w.terminate()}
  }
  const tts=launch('vincent'),asr=launch('en-asr')
  try{
    assert.equal((await tts.next()).type,'ready')
    assert.equal((await asr.next()).type,'ready')
    asr.send({type:'recognize',id:1,pcm:new Int16Array(16000)})
    assert.deepEqual(await asr.next(),{type:'result',id:1,text:''})
    asr.send({type:'recognize',id:2,pcm:new Float32Array(16000)})
    assert.deepEqual(await asr.next(),{type:'error',id:2})
    let id=2
    for(const [text,pattern] of [
      ['Tell me about number eleven.',/number (11|eleven)\b/i],
      ['Who built Shinpu Castle?',/who built shinpu castle/i],
      ['Compare five and six.',/compare (5|five) and (6|six)\b/i]
    ]){
      tts.send({id:++id,text,type:'speak',tone:'standard'})
      const audio=await tts.next()
      assert.equal(audio.type,'audio')
      assert(audio.last&&audio.rate===24000)
      // 24 kHz float to 16 kHz mono, with the same interval averaging as capture.
      const pcm=new Int16Array(Math.floor(audio.pcm.length*2/3))
      for(let i=0;i<pcm.length;i++){
        const j=Math.floor(i/2)*3
        pcm[i]=Math.round((audio.pcm[j+(i%2)*2]*2+audio.pcm[j+1])*32767/3)
      }
      asr.send({type:'recognize',id:-id,pcm})
      asr.send({type:'cancel',id:-id})
      asr.send({type:'recognize',id,pcm})
      const result=await asr.next()
      assert.equal(result.id,id)
      assert.equal(result.type,'result')
      assert.match(result.text,pattern)
      console.log('Local English transcription:',result.text)
    }
    console.log('Vincent to Moonshine: transient model fetch recovery, silence, invalid PCM, cancellation, names, numbers and comparisons OK')
  }finally{await Promise.all([asr.close(),tts.close()])}
}
