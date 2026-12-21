// Node-only local speech adapters, exercised without a microphone or network.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const source=readFileSync(new URL('../dist/en-speech.js',import.meta.url),'utf8')
const controls={},events={},timers=new Map()
let seq=0
function el(id){
  return controls[id]??={innerHTML:'',classList:{toggle(){}},attrs:{},
    setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this['on'+k]=fn},
    showModal(){this.open=true},close(){this.open=false},focus(){this.onfocus()}}
}
const on=(k,fn)=>events[k]=fn
const errors=[],requests=[]
let access=0,worker
const env=vm.createContext({
  isSecureContext:true,navigator:{languages:['en-GB'],audioSession:{type:'auto'}},performance:{now:()=>100},
  document:{getElementById:el,addEventListener:on},addEventListener:on,
  setTimeout(fn,ms){timers.set(++seq,{fn,ms});return seq},
  clearTimeout:id=>timers.delete(id),clearInterval,
  SpeechSynthesisUtterance:class{constructor(){throw Error('OS voice called')}},
  speechSynthesis:{
    getVoices(){access++;return [{voiceURI:'legacy',lang:'en-US',localService:true}]},
    speak(){access++},cancel(){access++},addEventListener(){access++}
  }
})
env.window=env.top=env.self=env
vm.runInContext(source,env)
vm.runInContext(readFileSync(new URL('../dist/narration.js',import.meta.url),'utf8'),env)
env.Worker=class{
  constructor(file){assert.match(file,/^vincent\/worker/);worker=this}
  postMessage(msg){requests.push(msg)}
  terminate(){this.dead=true}
  emit(data){this.onmessage({data})}
}
const status=el('engine-status')
const guide=env.makeEnglishNarration({status,player:el('player')})
const start=(voice,tone='standard')=>guide.play({text:'Welcome to Shinpu Castle.',voice,tone,
  playing(){},error:msg=>errors.push(msg),done:()=>guide.stop()})
guide.prepare('eleanor')
assert.deepEqual({...requests.at(-1)},{type:'prepare',voice:'eleanor'})
worker.emit({type:'ready'})
assert.match(status.textContent,/Kitten TTS/)
start('legacy')
const first=requests.at(-1)
assert.equal(first.type,'speak')
assert.equal(first.voice,'vincent')
guide.stop()
assert.equal(requests.at(-1).type,'cancel')
worker.emit({type:'error',id:first.id})
assert.equal(errors.length,0)
start('vincent')
worker.onerror()
assert(worker.dead)
assert.match(errors.at(-1),/Vincent could not play/)
assert.equal(guide.snapshot().id,0)
assert.equal(timers.size,0)
assert.equal(access,0)
start('legacy','soft')
worker.emit({type:'ready'})
assert.equal(requests.at(-1).voice,'vincent')
assert.equal(requests.at(-1).tone,'soft')
worker.emit({type:'error',id:requests.at(-1).id})
assert.equal(errors.length,2)
assert.equal(guide.snapshot().id,0)
assert.equal(timers.size,0)
start('iris','clear')
assert.equal(requests.at(-1).voice,'iris')
assert.equal(requests.at(-1).tone,'clear')
start('eleanor')
assert.equal(requests.at(-1).voice,'eleanor')
worker.emit({type:'error',id:requests.at(-1).id})
assert.match(errors.at(-1),/Eleanor could not play/)
guide.reset()
assert.equal(timers.size,0)
assert.equal(access,0)
// Failure to construct a worker must also leave only text and retry.
env.Worker=class{constructor(){throw Error('Worker unavailable')}}
worker.onerror()
start('legacy')
assert.match(errors.at(-1),/Vincent could not play/)
assert.equal(access,0)
assert.equal(timers.size,0)
console.log('Three local voices, saved legacy voice ignored, cancel, errors and retry OK; no system voice access')
