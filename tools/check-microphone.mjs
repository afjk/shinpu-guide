// Node.js 22+. No real mic, DOM or user recordings. Pass an optional directory with
// mio/{0,1,2,3,4}.f32 at 24 kHz for a capture -> chibi-asr -> guide smoke test.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { Worker, parentPort, isMainThread } from 'node:worker_threads'
import { setImmediate as tick } from 'node:timers/promises'
if (!isMainThread) {
  globalThis.self=globalThis
  globalThis.fetch=async url=>{
    assert.equal(url.protocol,'file:')
    return new Response(readFileSync(url))
  }
  globalThis.postMessage=data=>parentPort.postMessage(data)
  await import('../dist/asr/worker.js')
  parentPort.on('message',data=>self.onmessage({data}))
} else {
  const source=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8')
  let requests=0,stops=0,request,ready,resolve,sampleRate=48000,signal,worker,posted,receiver
  const history=[],controls=new Map()
  const el=id=>{
    if(!controls.has(id))controls.set(id,{id,style:{},classList:{toggle(){}},attrs:{},
      setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},
      addEventListener(name,f){this['on'+name]=f},showModal(){this.open=true},close(){this.open=false},
      focus(){this.focused=true;this.onfocus?.()}})
    return controls.get(id)
  }
  const makeStream=()=>{const track={stop(){stops++}}
    return {getTracks:()=>[track],getAudioTracks:()=>[track]}}
  class Node {connect(){}disconnect(){}}
  class AudioContext {
    state='running';sampleRate=sampleRate
    async resume(){}
    async close(){this.state='closed'}
    createMediaStreamSource(){return new Node()}
    createScriptProcessor(){const proc=new Node();signal=samples=>proc.onaudioprocess({inputBuffer:{getChannelData:()=>samples}});return proc}
    createGain(){return Object.assign(new Node(),{gain:{}})}
  }
  const env=vm.createContext({
    performance, isSecureContext:true, addEventListener(){}, setTimeout,clearTimeout,AudioContext,Int16Array,
    navigator:{userAgent:'iPhone',mediaDevices:{getUserMedia(opts){requests++;assert(opts.audio&&!opts.video);return request()}}},
    document:{getElementById:el,featurePolicy:{allowsFeature:()=>true}},Worker:class{
      constructor(){receiver=this;worker=new Worker(new URL(import.meta.url));worker.on('message',data=>{this.onmessage({data});if(data.type==='result')resolve?.()})}
      postMessage(data,transfer){posted=data.id;worker.postMessage(data,transfer)}
      terminate(){worker.terminate()}
    }})
  env.self=env.window=env.top=env
  for(const file of ['points.js','dialogue.js','microphone.js'])vm.runInContext(source(file),env)
  let message
  const app=env.makeVoiceInput({ask:t=>history.push([t,env.guide.ask(t).text]),silence(){},note:t=>message=t})
  try{
    el('mic').onclick()
    assert.equal(requests,0)
    assert(el('privacy').open)
    request=()=>Promise.reject({name:'NotAllowedError'})
    el('agree').onclick()
    assert.equal(requests,1,'request must start in the tap handler')
    await tick()
    assert.match(el('voice-copy').textContent,/Safari/)
    assert.equal(el('mic-code').textContent,'NotAllowedError')
    el('dictate').onclick()
    assert(el('input').focused)
    assert.match(message,/キーボード/)
    env.document.featurePolicy.allowsFeature=()=>false
    el('agree').onclick()
    assert.equal(requests,1)
    assert.equal(el('mic-code').textContent,'PermissionsPolicy')
    env.document.featurePolicy.allowsFeature=()=>true
    for(const type of ['NotFoundError','NotReadableError']){
      request=()=>Promise.reject({name:type})
      el('agree').onclick(); await tick()
      assert.equal(el('mic-code').textContent,type)
      assert(!el('voice-copy').textContent.includes('マイク」を開き'))
    }
    let grant
    request=()=>new Promise(ok=>grant=ok)
    el('agree').onclick();app.stop();grant(makeStream());await tick()
    assert.equal(stops,1)
    request=()=>Promise.resolve(makeStream())
    el('mic').onclick();el('agree').onclick();await tick()
    assert.equal(el('voice-state').textContent,'聞いています')
    for(let i=0;i<165;i++)signal(new Float32Array(2048))
    assert.match(message,/声が聞こえません/)
    assert.equal(stops,2)
    assert(!posted)
    el('mic').onclick();await tick()
    el('cancel-voice').onclick()
    assert.equal(stops,3)
    assert.equal(history.length,0)
    console.log('permission, policy, keyboard, missing/busy device, late grant, silence and cancel OK')
    const folder=process.argv[2]
    if(folder){
      env.points[0].elevation=524
      const expected=[/武田勝頼/,/石/,/524/,/三日月堀/,/1581/]
      for(let i=0;i<5;i++){
        sampleRate=i%2?44100:48000
        env.guide.select(0)
        el('mic').onclick();await tick()
        const samples=new Float32Array(readFileSync(folder+'/mio/'+i+'.f32').buffer.slice(0))
        const finished=new Promise(ok=>resolve=ok)
        const before=posted
        for(let pos=0;pos<sampleRate*10&&posted===before;pos+=2048){
          const block=new Float32Array(2048)
          for(let k=0;k<2048;k++)block[k]=samples[Math.floor((pos+k)*24000/sampleRate)]||0
          signal(block)
        }
        assert.notEqual(posted,before)
        assert.equal(stops,4+i,'tracks must stop before ASR response')
        await finished
        const [q,a]=history.at(-1)
        console.log(sampleRate,q,a.slice(0,32))
        assert.match(a,expected[i])
      }
    }
    el('mic').onclick();await tick()
    signal(new Float32Array(7200).fill(0.05))
    el('finish-voice').onclick()
    const oldLength=history.length
    app.stop()
    receiver.onmessage({data:{type:'result',id:posted,text:'stale'}})
    assert.equal(history.length,oldLength)
    console.log('manual finish and stale-result cancellation OK')
  }finally{app.stop();await worker?.terminate()}
}
