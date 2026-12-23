// Deterministic half-duplex tests. No live microphone, credentials, downloads or real waits.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {setImmediate as tick} from 'node:timers/promises'

let now=0, n=0, calls=0, greetings=0, silences=0, message, grant, track, ctx, proc, worker
const timers=new Map(), controls={}, events={}, questions=[], jobs=[]
function later(fn,ms){
  timers.set(++n,{fn,at:now+ms})
  return n
}
function wait(ms){
  const end=now+ms
  for(;;){
    const [id,next]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0]||[]
    if(!next||next.at>end)break
    timers.delete(id)
    now=next.at
    next.fn()
  }
  now=end
}
function el(id){
  return controls[id]??={style:{},classList:{toggle(){}},attrs:{},
    setAttribute(k,v){this.attrs[k]=v}, getAttribute(k){return this.attrs[k]},
    addEventListener(name,fn){this['on'+name]=fn},focus(){this.onfocus()},
    showModal(){this.open=true},close(){this.open=false}}
}
class Node{ connect(){} disconnect(){} }
class AudioContext{
  constructor(){ctx=this}
  state='running'; sampleRate=48000; audioWorklet={addModule:async()=>{}}
  async resume(){this.state='running'}
  async close(){this.state='closed'}
  createMediaStreamSource(){return new Node()}
  createGain(){return Object.assign(new Node(),{gain:{}})}
}
class AudioWorkletNode extends Node{
  constructor(){super();proc=this}
  port={close(){this.closed=true}}
}
class Worker{
  constructor(){worker=this}
  postMessage({id,pcm}){jobs.push({id,pcm})}
  terminate(){this.closed=true}
}
function stream(){
  const t=track={enabled:true,stopped:false,stop(){this.stopped=true}}
  return {getTracks:()=>[t],getAudioTracks:()=>[t]}
}
const on=(key,f)=>events[key]=f
const env=vm.createContext({
  location:{search:'?audio=legacy'},isSecureContext:true,AudioContext,AudioWorkletNode,Worker,performance:{now:()=>now},
  setTimeout:later,clearTimeout:id=>timers.delete(id),addEventListener:on,
  navigator:{userAgent:'iPhone',audioSession:{type:'auto'},mediaDevices:{
    getUserMedia(opts){
      calls++
      assert(opts.audio&&!opts.video)
      return new Promise(resolve=>{grant=()=>resolve(stream())})
    }
  }},document:{getElementById:el,addEventListener:on}
})
env.window=env.top=env.self=env
vm.runInContext(readFileSync(new URL('../dist/microphone.js',import.meta.url),'utf8'),env)
const app=env.makeVoiceInput({
  started(){greetings++;env.navigator.audioSession.type='play-and-record'},
  ask(t){questions.push(t)},silence(){silences++},note(t){message=t}
})
const click=id=>el(id).onclick()
function begin(){
  const before=calls
  click('conversation')
  assert(el('privacy').open)
  assert.match(el('voice-copy').textContent,/案内.*30秒/)
  assert.equal(calls,before)
  click('agree')
  assert.equal(calls,before+1)
  assert(app.continuous)
  assert.equal(el('conversation').getAttribute('aria-pressed'),'true')
}
function feed(blocks,value=0){
  const data=new Float32Array(1024).fill(value)
  for(let i=0;i<blocks;i++)proc.port.onmessage({data})
}
function say(){feed(20,0.08);feed(40)}
function answer(text,id=jobs.at(-1).id,kana=''){
  worker.onmessage({data:{type:'result',id,text,kana}})
}
function listen(){
  app.resume()
  wait(449)
  assert(!track.enabled)
  say()
  wait(1)
  assert(track.enabled)
  assert.equal(el('voice-state').textContent,'聞いています')
}
function off(){
  assert(!app.continuous&&track.stopped)
  assert.equal(el('conversation').textContent,'会話モード')
  assert.equal(el('conversation').getAttribute('aria-pressed'),'false')
  assert(!el('mic').disabled)
  assert.equal(ctx.state,'closed')
  assert.equal(env.navigator.audioSession.type,'auto')
  assert.equal(timers.size,0)
}
click('conversation');click('cancel')
assert(!app.continuous&&!calls)
begin();grant();await tick()
assert.equal(greetings,1)
assert(!track.enabled)
say();listen()
assert.equal(jobs.length,0,'no speaker echo')
assert(!app.canAnnounce)
feed(900)
assert(app.canAnnounce,'quiet microphone can yield to a visit')
feed(1,.08)
assert(!app.canAnnounce,'a single voiced frame already blocks an arrival')
say()
assert(!app.canAnnounce,'do not interrupt recognition')
assert.equal(jobs.length,1)
assert(jobs[0].pcm.length<16000*1.2,'trim long leading silence')
assert(!track.enabled)
say();answer('誰が建てたの？')
assert(!track.enabled)
say();answer('二重送信')
assert.deepEqual(questions,['誰が建てたの？'])
listen();say()
assert.equal(jobs.length,2)
assert.notEqual(jobs[0].id,jobs[1].id)
answer('遅延した応答',jobs[0].id)
answer('もっと詳しく')
assert.deepEqual(questions,['誰が建てたの？','もっと詳しく'])
assert.equal(calls,1,'one permission request across turns')
listen();say();answer('おしまい。');off()
assert.equal(questions.length,2)
console.log('consent, two automatic turns, echo gate, pre-roll, stale results and spoken exit OK')

// A pin is selected while the user is granting permission.
begin();app.pause();grant();await tick();wait(1000)
assert.equal(greetings,1)
assert(!track.enabled)
listen();say();app.pause();answer('もう古い返答')
assert.equal(questions.length,2)
app.resume();wait(100);app.pause();wait(500)
assert(!track.enabled)
listen();feed(10)
wait(30000);off();assert.match(message,/30秒/)
begin();app.pause();app.resume();grant();await tick()
assert.equal(greetings,1)
wait(450);assert(track.enabled)
say();answer('');wait(450)
assert(track.enabled)
say();answer('会話モードを終了。');off()
begin();grant();await tick()
const before=silences
click('conversation');off()
assert.equal(silences,before+1)
begin();app.stop();grant();await tick();off()
console.log('pending permission, pin interruption, idle timeout, retry and immediate exit OK')

for(const reason of ['input','visibilitychange','pagehide','cancel-voice','track','ASR']){
  begin();grant();await tick();listen();say()
  if(reason==='input')el('input').focus()
  else if(reason==='visibilitychange'){
    env.document.hidden=true
    events.visibilitychange()
    env.document.hidden=false
  }else if(reason==='pagehide')events.pagehide()
  else if(reason==='track')track.onended()
  else if(reason==='ASR')worker.onerror()
  else click(reason)
  answer('キャンセル済み')
  assert.equal(questions.length,2)
  off()
  if(el('privacy').open)click('cancel')
}
click('mic');grant();await tick()
assert(track.enabled&&!app.continuous)
say();assert(track.stopped)
answer('一問だけ')
assert.equal(questions.at(-1),'一問だけ')
off()
console.log('keyboard, hidden page, device/ASR failure cleanup and one-shot rollback OK')
