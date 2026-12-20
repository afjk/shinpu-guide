// Deterministic Web Audio lifecycle checks. check-tts.mjs exercises the real worker.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const js=readFileSync(new URL('../dist/narration.js',import.meta.url),'utf8')
let worker,context,lastBlob,revoked
const posts=[],sources=[],events=[]
class Worker {
  constructor(){worker=this}
  emit(data){this.onmessage({data})}
  postMessage(data){posts.push(data)}
  terminate(){this.dead=true}
}
class Source {
  connect(){}
  disconnect(){this.disconnected=true}
  stop(){this.stopped=true}
  start(time){if(time!=null){this.time=time;sources.push(this)}}
}
class AudioContext {
  state='running'
  sampleRate=48000
  currentTime=4
  constructor(){context=this}
  createBuffer(ch,n,sr){return {duration:n/sr,copyToChannel(a){assert.equal(n,a.length)}}}
  createBufferSource(){return new Source()}
  resume(){return this.state==='suspended'?Promise.reject(Error('locked')):Promise.resolve()}
}
const urls={createObjectURL(b){lastBlob=b;return 'blob:test'},revokeObjectURL(url){revoked=url}}
const status={},player={pause(){},load(){},removeAttribute(){}}
const env=vm.createContext({navigator:{audioSession:{type:'auto'}},performance,Worker,
  Float32Array,URL:urls,AudioContext,Blob,setTimeout,clearTimeout})
env.window=env
vm.runInContext(js,env)
const app=env.makeNarration({player,status,timing:(ms,total)=>events.push({ms,total})})
const start=(text='本丸です。',cue)=>{
  app.play({text,cue,voice:'mio',tone:'standard',speechEnd:performance.now()-1050,
    done:()=>{events.push('done');app.stop()},playing:()=>events.push('playing'),
    controls:()=>events.push('manual'),error:()=>{events.push('error');app.stop()}})
  return posts.at(-1).id
}
const packet=(id,last,text='本丸です。',silence=0)=>worker.emit({
  type:'audio',id,last,text,pcm:new Float32Array(24000).fill(.1,silence),rate:24000
})
try{
  const first=start()
  worker.emit({type:'ready'})
  app.stop()
  packet(first,true)
  assert.equal(sources.length,0)
  assert.equal(posts.at(-1).type,'cancel')
  const next=start()
  packet(next,false)
  assert.equal(events.at(-1),'playing')
  assert(events[0].total-events[0].ms>=1049)
  assert.equal(sources.length,1)
  packet(next,true)
  assert.equal(sources[1].time,sources[0].time+1)
  sources[0].onended()
  assert.equal(events.at(-1),'playing')
  sources[1].onended()
  assert.equal(events.at(-1),'done')
  assert.equal(env.navigator.audioSession.type,'auto')
  const old=start()
  packet(old,false)
  const newer=start()
  assert(sources.at(-1).stopped)
  packet(old,true)
  assert.equal(sources.length,3)
  packet(newer,true)
  assert.equal(sources.length,4)
  app.stop()
  assert(sources.every(s=>s.disconnected))
  context.state='suspended'
  const blocked=start()
  packet(blocked,false)
  await new Promise(resolve=>setImmediate(resolve))
  packet(blocked,true)
  assert.equal(events.at(-1),'manual')
  assert.equal(lastBlob.type,'audio/wav')
  const wav=Buffer.from(await lastBlob.arrayBuffer())
  assert.equal(wav.subarray(0,4).toString(),'RIFF')
  assert.equal(wav.readUInt32LE(24),24000)
  assert.equal(wav.readUInt32LE(40),2*24000*2)
  player.onplaying()
  player.onended()
  assert.equal(revoked,'blob:test')
  context.state='running'
  start()
  worker.onerror()
  assert.equal(events.at(-1),'error')
  assert(worker.dead)
  const retry=start()
  worker.emit({type:'ready'})
  packet(retry,true)
  assert.equal(events.at(-1),'playing')
  app.stop()

  // Drive only the playback clock, independently of synthesis and wall time.
  const timers=new Map(), cues=[]
  env.setTimeout=(fn,delay)=>{timers.set(fn,delay);return fn}
  env.clearTimeout=fn=>timers.delete(fn)
  function wake(){
    assert.equal(timers.size,1)
    const [fn]=timers.keys()
    timers.delete(fn)
    fn()
  }
  const cue=(text,index)=>cues.push([text,index])
  const a='本丸です。',b='三日月堀です。'
  const live=start(a+b,cue)
  packet(live,false,a,2400)
  packet(live,true,b,4800)
  const [firstChunk,secondChunk]=sources.slice(-2)
  context.currentTime=firstChunk.time+.05
  wake()
  assert.deepEqual(cues,[],'Do not move at synthesis or during leading silence')
  context.currentTime=firstChunk.time+.11
  wake()
  assert.deepEqual(cues,[[a,0]])
  wake() // OS interrupted playback; the audio clock has not advanced.
  assert.deepEqual(cues,[[a,0]])
  context.currentTime=secondChunk.time+.21
  wake()
  assert.deepEqual(cues,[[a,0],[b,1]])
  assert.equal(timers.size,0)
  const interrupted=start(a,cue)
  packet(interrupted,true,a)
  const [stale]=timers.keys()
  app.stop()
  assert.equal(timers.size,0)
  context.currentTime+=2
  stale()
  assert.equal(cues.length,2)

  context.state='suspended'
  cues.length=0
  const locked=start(a+b,cue)
  packet(locked,false,a)
  await new Promise(resolve=>setImmediate(resolve))
  packet(locked,true,b,2400)
  assert.equal(events.at(-1),'manual')
  assert.deepEqual(cues,[])
  player.currentTime=0
  player.onplaying()
  assert.deepEqual(cues,[[a,0]])
  player.paused=true
  wake()
  assert.equal(timers.size,0)
  player.paused=false
  player.onplaying()
  player.currentTime=1.12
  player.ontimeupdate()
  assert.deepEqual(cues,[[a,0],[b,1]])
  player.currentTime=.1
  player.ontimeupdate()
  assert.deepEqual(cues.at(-1),[a,0])
  player.onended()
  assert.equal(player.ontimeupdate,null)
  assert.equal(timers.size,0)

  let utterance
  env.SpeechSynthesisUtterance=class {}
  env.speechSynthesis={getVoices:()=>[{localService:true,lang:'ja-JP'}],speak:u=>{utterance=u},cancel(){}}
  cues.length=0
  const local=start(a+b,cue)
  worker.emit({type:'error',id:local})
  assert.deepEqual(cues,[])
  utterance.onstart()
  assert.deepEqual(cues,[[a+b,0]])
  utterance.onend()
  assert.equal(timers.size,0)
  console.log('Streaming schedule, timing, stop, retry and playback cues for Web Audio, WAV and local speech OK')
}finally{app.stop()}
