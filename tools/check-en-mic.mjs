// English capture tests with a simulated iPhone at 44.1 kHz. No Web Speech API,
// real recording, model fetch or permission prompt is needed for these checks.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {setImmediate as tick} from 'node:timers/promises'

const els={},handlers={},timers=new Map(),messages=[],asked=[],trace=[]
let now=0,seq=0,permissions=0,starts=0,track,port,worker,note,deny=true
function advance(ms){
  const end=now+ms
  for(;;){
    const [id,timer]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0]||[]
    if(!timer||timer.at>end)break
    timers.delete(id)
    now=timer.at
    timer.fn()
  }
  now=end
}
const el=id=>els[id]??={style:{},classList:{toggle(){}},
  setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},
  addEventListener(k,f){this['on'+k]=f},focus(){this.onfocus()},
  showModal(){this.open=true},close(){this.open=false}}
const click=id=>el(id).onclick()
const on=(k,f)=>handlers[k]=f
class Node{connect(){} disconnect(){}}
class AudioContext{
  state='running'
  sampleRate=44100
  audioWorklet={async addModule(file){assert.match(file,/^asr\/capture\.js/) }}
  async resume(){}
  async close(){this.state='closed'}
  createMediaStreamSource(){return new Node()}
  createGain(){return Object.assign(new Node(),{gain:{}})}
}
class AudioWorkletNode extends Node{
  constructor(){super();port=this.port={close(){this.closed=true}}}
}
class Worker{
  constructor(file,options){
    assert.match(file,/^en-asr\/worker\.mjs/)
    assert.equal(options.type,'module')
    worker=this
  }
  postMessage(data){messages.push(data)}
  emit(data){this.onmessage({data})}
  terminate(){this.closed=true}
}
const env=vm.createContext({
  isSecureContext:true,AudioContext,AudioWorkletNode,Worker,Int16Array,
  performance:{now:()=>now},addEventListener:on,
  setTimeout(fn,ms){timers.set(++seq,{fn,at:now+ms});return seq},
  clearTimeout:id=>timers.delete(id),
  document:{getElementById:el,addEventListener:on},
  navigator:{userAgent:'iPhone',mediaDevices:{
    async getUserMedia(options){
      ++permissions
      assert(options.audio&&!options.video)
      if(deny)throw {name:'NotAllowedError'}
      const t=track={enabled:true,stop(){this.stopped=true}}
      return {getTracks:()=>[t],getAudioTracks:()=>[t]}
    }
  }}
})
env.window=env.top=env.self=env
vm.runInContext(readFileSync(new URL('../dist/microphone.js',import.meta.url),'utf8'),env)
const app=env.makeEnglishVoiceInput({
  started(){starts++},ask(text){asked.push(text)},note(msg){note=msg},silence(){},
  trace:(name,info)=>trace.push([name,info])
})
function blocks(n,value=0){
  const data=new Float32Array(1024).fill(value)
  for(let i=0;i<n;i++)port.onmessage({data})
}
function listen(){
  app.resume()
  advance(449)
  assert(!track.enabled)
  advance(1)
  assert(track.enabled)
  assert.equal(el('voice-state').textContent,'Listening…')
}
function speak(){
  const n=messages.length
  blocks(20,.08)
  blocks(35)
  assert.equal(messages.length,n+1)
  const {type,pcm,id}=messages.at(-1)
  assert.equal(type,'recognize')
  assert(pcm instanceof Int16Array)
  assert(pcm.length>=16000*.6&&pcm.length<16000*1.2)
  assert(!track.enabled||track.stopped)
  return id
}
const answer=(id,text)=>worker.emit({type:'result',id,text})

click('mic')
assert.equal(permissions,0)
assert.equal(el('agree').textContent,'Use microphone')
click('agree')
assert.equal(permissions,1,'Permission requested synchronously on tap')
await tick()
assert.match(el('voice-copy').textContent,/Safari/)
assert(!worker)
click('dictate')
assert.match(note,/keyboard/)
deny=false
click('conversation')
assert.match(el('voice-copy').textContent,/End chat.*30 seconds/)
click('agree')
await tick()
assert.equal(permissions,2)
assert.equal(starts,1)
assert(!track.enabled)
blocks(30,.09)
listen()
blocks(100)
assert(app.canAnnounce)
const first=speak()
assert(!app.canAnnounce)
assert.match(el('voice-state').textContent,/Loading English/)
worker.emit({type:'ready'})
assert.equal(el('voice-state').textContent,'Recognizing…')
answer(first,'Who built Shinpu Castle?')
blocks(40,.09)
assert.equal(messages.length,1)
listen()
const second=speak()
answer(first,'Late result')
answer(second,'Tell me about number six.')
assert.deepEqual(asked,['Who built Shinpu Castle?','Tell me about number six.'])
assert.equal(permissions,2)
listen()
const interrupted=speak()
app.pause()
assert.equal(messages.at(-1).type,'cancel')
assert.equal(messages.at(-1).id,interrupted)
answer(interrupted,'Cancelled')
listen()
answer(speak(),'End chat.')
assert.equal(asked.length,2)
assert(!app.active&&track.stopped&&port.closed)
assert.equal(note,'Chat ended.')
assert.equal(el('conversation').textContent,'Chat')
click('mic')
await tick()
const one=speak()
assert(track.stopped)
answer(one,'Where am I?')
assert.equal(asked.at(-1),'Where am I?')
assert(!app.active)
click('mic')
await tick()
const old=speak()
handlers.pagehide()
assert.equal(messages.at(-1).type,'cancel')
assert.equal(messages.at(-1).id,old)
answer(old,'Cancelled')
assert.equal(asked.length,3)
click('mic')
await tick()
worker.onerror()
assert.match(el('voice-copy').textContent,/English model/)
assert(!app.active&&track.stopped&&worker.closed)
assert.equal(timers.size,0)
assert(!/Shinpu|Where am I|number six|Late result/i.test(JSON.stringify(trace)))
console.log('English mic: local worker, consent, denial, 16 kHz PCM, two turns, echo gate, cancellation, exit and recovery OK')
