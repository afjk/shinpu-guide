// Node-only local speech adapters, exercised without a microphone or network.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {setImmediate as tick} from 'node:timers/promises'

const source=readFileSync(new URL('../dist/en-speech.js',import.meta.url),'utf8')
const controls={},events={},timers=new Map()
let now=100,seq=0
function later(fn,ms){
  timers.set(++seq,{at:now+ms,fn})
  return seq
}
function wait(ms){
  const end=now+ms
  for(;;){
    const [id,t]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0]||[]
    if(!t||t.at>end)break
    now=t.at
    timers.delete(id)
    t.fn()
  }
  now=end
}
function el(id){
  return controls[id]??={innerHTML:'',classList:{toggle(){}},attrs:{},
    setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this['on'+k]=fn},
    showModal(){this.open=true},close(){this.open=false},focus(){this.onfocus()}}
}
const click=id=>el(id).onclick()
const on=(k,fn)=>events[k]=fn
const spoken=[],cues=[],errors=[],traces=[],latencies=[]
let voices=[],ready=[],completed=0,played=0,cancelled=0
const env=vm.createContext({
  isSecureContext:true,navigator:{languages:['en-GB']},performance:{now:()=>now},
  document:{getElementById:el,addEventListener:on},addEventListener:on,
  setTimeout:later,clearTimeout:id=>timers.delete(id),clearInterval,
  SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
  speechSynthesis:{addEventListener:on,getVoices:()=>voices,
    speak(u){spoken.push(u)},cancel(){cancelled++}}
})
env.window=env.top=env.self=env
vm.runInContext(source,env)
const trace=(event,fields)=>traces.push({event,fields})
const narration=env.makeDeviceNarration({status:el('engine-status'),trace,
  timing:(ms,total)=>latencies.push([ms,total]),voicesChanged:list=>ready=list})
const play=(text,opts={})=>narration.play({text,...opts,playing(){played++},
  cue:(s,i)=>cues.push([s,i]),done(){completed++},error:msg=>errors.push(msg)})
play('Welcome to Shinpu. Look for Mt. Fuji.',{voice:'b',tone:'soft',speechEnd:50})
voices=[{voiceURI:'a',lang:'en-US',localService:false,default:true},{lang:'ja-JP',localService:true}]
events.voiceschanged()
wait(500)
assert.equal(spoken.length,0)
voices.push({voiceURI:'a-local',lang:'en-US',localService:true,default:true},{voiceURI:'b',lang:'en-GB',localService:true})
events.voiceschanged()
assert.equal(ready.length,2)
assert.equal(narration.voices().length,2)
assert.equal(spoken[0].voice.voiceURI,'b')
assert.equal(spoken[0].rate,.88)
assert.equal(spoken[0].lang,'en-GB')
spoken[0].onstart()
spoken[0].onend()
spoken[1].onstart()
spoken[1].onend()
assert.deepEqual(cues,[['Welcome to Shinpu.',0],['Look for Mt. Fuji.',1]])
assert.deepEqual(latencies,[[500,550]])
assert.equal(completed,1)
assert.equal(played,1)
play('Old response.')
const old=spoken.at(-1)
play('New response.',{tone:'clear',voice:'a'})
old.onstart();old.onend();old.onerror()
assert.equal(completed,1)
assert.equal(errors.length,0)
assert.equal(cancelled,1)
assert.equal(spoken.at(-1).voice.voiceURI,'a-local')
assert.equal(spoken.at(-1).rate,1.1)
wait(6010)
assert.equal(errors.length,1,'start timeout')
play('Reset')
narration.reset()
spoken.at(-1).onend()
assert.equal(completed,1)
voices=voices.slice(0,2)
play('No eligible voices')
wait(1801)
assert.match(errors.at(-1),/English voice/)
assert.equal(spoken.length,5)
assert.equal(timers.size,0)
console.log('English TTS: installed voices, delayed population, sentence cues, speed, stale results and errors OK')

// Vincent must work with no system voice. Only opt-in or an early failure
// may send narration through the installed, local-only adapter.
const player=el('player')
let worker
env.Worker=class{
  constructor(file){assert.match(file,/^vincent\/worker/);worker=this}
  postMessage(msg){this.last=msg}
  terminate(){this.dead=true}
  emit(data){this.onmessage({data})}
}
env.navigator.audioSession={type:'auto'}
const playback=readFileSync(new URL('../dist/narration.js',import.meta.url),'utf8')
vm.runInContext(playback,env)
const status=el('engine-status')
const guide=env.makeEnglishNarration({status,player,trace})
const start=voice=>guide.play({text:'Welcome to Shinpu Castle.',voice,tone:'standard',
  playing(){},error:msg=>errors.push(msg),done:()=>guide.stop()})
guide.prepare('vincent')
worker.emit({type:'ready'})
assert.match(status.textContent,/Vincent/)
start('vincent')
const first=worker.last
assert.equal(first.type,'speak')
assert.equal(spoken.length,5)
guide.stop()
assert.equal(worker.last.type,'cancel')
worker.emit({type:'error',id:first.id})
assert.equal(spoken.length,5)
voices.push({voiceURI:'english',lang:'en-US',localService:true})
events.voiceschanged()
assert.match(status.textContent,/Vincent/)
start('vincent')
worker.onerror()
assert(worker.dead)
assert.equal(spoken.length,6)
assert.equal(spoken.at(-1).voice.voiceURI,'english')
spoken.at(-1).onend()
start('english')
assert.equal(spoken.length,7)
spoken.at(-1).onend()
start('vincent')
assert.equal(worker.last.type,'speak')
guide.reset()
worker.emit({type:'ready'})
assert.equal(timers.size,0)
console.log('Vincent default, cancellation, voice choice, local fallback and retry OK')

const questions=[],recordings=[],checks=[]
let note='',available='unavailable',greetings=0
function voiceInput(){
  return env.makeEnglishVoiceInput({trace,ask:text=>questions.push(text),note:s=>{note=s},
    silence(){note=''},started(){greetings++}})
}
let mic=voiceInput()
click('mic')
assert(el('privacy').open&&el('agree').hidden)
assert.match(el('voice-copy').textContent,/keyboard/)
click('dictate')
assert.match(note,/keyboard/)
class Recognition{
  static async available(opts){checks.push(opts);return available}
  processLocally=false
  start(){recordings.push(this)}
  abort(){this.aborted=true}
  stop(){this.stopped=true}
  answer(text){this.onresult({results:[Object.assign([{transcript:text}],{isFinal:true})]})}
}
env.SpeechRecognition=Recognition
mic=voiceInput()
click('mic')
await tick()
assert(el('agree').hidden&&el('privacy').open)
assert(checks.every(c=>c.processLocally&&c.langs.length===1))
assert.equal(recordings.length,0)
click('cancel')
available='available'
click('mic')
click('cancel')
await tick()
assert(!el('privacy').open)
assert.equal(recordings.length,0)
click('mic')
await tick()
assert(!el('agree').hidden)
click('agree')
let r=recordings.at(-1)
assert(r.processLocally&&r.lang==='en-GB')
r.onstart()
click('finish-voice')
assert(r.stopped)
r.answer('Castle question')
r.answer('Stale result')
assert.deepEqual(questions,['Castle question'])
assert(!mic.active)
click('conversation')
await tick()
click('agree')
assert.equal(greetings,0)
recordings.at(-1).onstart()
assert(recordings.at(-1).aborted,'mic paused before speaking')
assert.equal(greetings,1)
assert(mic.continuous)
function resume(){
  const n=recordings.length
  mic.resume()
  wait(449)
  assert.equal(recordings.length,n)
  wait(1)
  r=recordings.at(-1)
  assert(r.processLocally)
  r.onstart()
  r.onaudiostart()
}
resume()
assert(!mic.canAnnounce)
wait(1600)
assert(mic.canAnnounce)
r.onsoundstart()
assert(!mic.canAnnounce)
r.answer('Who built it?')
assert(mic.continuous&&r.aborted)
resume()
mic.pause()
r.answer('Cancelled on arrival')
resume()
r.answer('End chat.')
assert.deepEqual(questions,['Castle question','Who built it?'])
assert(!mic.active)
assert.equal(timers.size,0)
click('conversation')
await tick()
click('agree')
recordings.at(-1).onstart()
resume()
wait(10000)
r.onerror({error:'no-speech'})
resume()
wait(20000)
assert(!mic.active)
assert.match(note,/30 seconds/)
click('mic')
r=recordings.at(-1)
r.onerror({error:'not-allowed'})
assert(el('privacy').open)
assert.match(el('voice-copy').textContent,/permission/)
click('agree')
r=recordings.at(-1)
events.pagehide()
assert(r.aborted&&!mic.active)
assert.equal(timers.size,0)
assert(!/who built|castle question|shinpu/i.test(JSON.stringify(traces)))
console.log('English ASR: local-only, keyboard fallback, consent, voice turns, arrival, no-speech, denied and cleanup OK')
