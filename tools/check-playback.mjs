// Deterministic Web Audio lifecycle checks. check-tts.mjs exercises the real worker.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const js=readFileSync(new URL('../dist/narration.js',import.meta.url),'utf8')
let worker,context,lastBlob,revoked
const posts=[],sources=[],events=[],traces=[]
const watches=new Set()
let time=0
function tick(ms){
  time+=ms
  for(const watch of [...watches])watch()
}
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
  resumes=0
  resume(){this.resumes++;return this.state==='suspended'?Promise.reject(Error('locked')):Promise.resolve()}
  close(){this.state='closed';return Promise.resolve()}
}
const urls={createObjectURL(b){lastBlob=b;return 'blob:test'},revokeObjectURL(url){revoked=url}}
const status={},player={pause(){},load(){},removeAttribute(){}}
const env=vm.createContext({navigator:{audioSession:{type:'auto'}},performance:{now:()=>time},Worker,
  setInterval(fn,ms){assert(ms>=250);watches.add(fn);return fn},clearInterval(fn){watches.delete(fn)},
  Float32Array,URL:urls,AudioContext,Blob,setTimeout,clearTimeout})
env.window=env
vm.runInContext(js,env)
const app=env.makeNarration({player,status,timing:(ms,total)=>events.push({ms,total}),
  trace:(event,fields)=>traces.push({event,...fields})})
const traced=(event,id)=>traces.some(t=>t.event===event&&t.id===id)
const start=(text='本丸です。',cue)=>{
  app.play({text,cue,voice:'mio',tone:'standard',speechEnd:time-1050,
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
  assert.equal(watches.size,0)

  // Stalled output despite a running context. Retry once, then offer a
  // local player. The old clock must never interrupt the next request.
  context.state='running'
  const frozen=start('private question')
  packet(frozen,true,'private sentence')
  const before=context.resumes, staleEnded=sources.at(-1).onended
  const [staleInterval]=watches
  assert.equal(watches.size,1)
  assert.equal(app.snapshot().nodes,1)
  assert.equal(app.snapshot().ctx,'running')
  tick(1500);tick(1000)
  assert.equal(context.resumes,before+1)
  assert(traced('clock-stalled',frozen))
  assert.equal(events.at(-1),'playing')
  tick(500)
  assert(traced('clock-timeout',frozen))
  assert.equal(events.at(-1),'manual')
  assert.equal(context.state,'closed')
  assert.equal(watches.size,0)
  assert(sources.at(-1).stopped)
  staleEnded()
  assert.equal(events.at(-1),'manual')
  player.onplaying()
  player.onended()
  assert.equal(events.at(-1),'done')

  // A temporary interruption that recovers must not trigger another replay.
  const recovered=start()
  packet(recovered,true)
  staleInterval()
  context.state='interrupted'
  context.onstatechange()
  tick(1500)
  context.state='running'
  context.currentTime+=.1
  tick(500)
  assert(traced('clock-advanced',recovered))
  context.currentTime+=.5
  tick(1500)
  assert(!traced('clock-timeout',recovered))
  assert.equal(events.at(-1),'playing')
  sources.at(-1).onended()
  assert.equal(watches.size,0)

  const missing=start()
  packet(missing,true)
  context.currentTime+=3
  tick(3000)
  assert(traced('ended-missing',missing))
  assert.equal(events.at(-1),'done')
  assert.equal(watches.size,0)

  // Worker silence and invalid samples must not count as successful playback.
  const silent=start()
  packet(silent,true,a,24000)
  assert(traced('pcm-silent',silent))
  assert(traced('fallback',silent))
  assert.equal(watches.size,0)
  utterance.onstart()
  utterance.onend()
  const invalid=start()
  worker.emit({type:'audio',id:invalid,pcm:new Float32Array([NaN]),rate:24000,last:true})
  assert(traced('pcm-invalid',invalid))
  utterance.onerror({message:'private error'})
  assert.equal(events.at(-1),'error')

  const interruptedJob=start()
  packet(interruptedJob,false)
  const oldContext=context, staleState=context.onstatechange
  app.reset()
  assert.equal(oldContext.state,'closed')
  assert.equal(app.snapshot().ctx,'none')
  assert.equal(watches.size,0)
  assert.equal(timers.size,0)
  const replay=start()
  assert.notEqual(oldContext,context)
  const traceSize=traces.length
  staleState()
  packet(interruptedJob,true)
  assert.equal(traces.length,traceSize)
  packet(replay,true)
  assert.equal(events.at(-1),'playing')
  assert.equal(app.snapshot().chunks,1)
  sources.at(-1).onended()
  assert.equal(watches.size,0)

  // A delayed resume and previous-job timers must not switch the new job
  // into manual mode or terminate a shared, healthy synthesis worker.
  let resolveResume
  const pending=new Promise(resolve=>{resolveResume=resolve})
  context.state='suspended'
  context.resume=()=>pending
  const pendingJob=start()
  const [lateTimeout]=timers.keys()
  packet(pendingJob,true)
  const [lateManual]=timers.keys()
  app.reset()
  assert.equal(timers.size,0)
  const fresh=start()
  packet(fresh,true)
  lateTimeout();lateManual();resolveResume()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(app.snapshot().id,fresh)
  assert.equal(app.snapshot().manual,false)
  assert.equal(app.snapshot().nodes,1)
  assert(!worker.dead)
  sources.at(-1).onended()

  // While waiting for the rest of a stalled stream, preserve its buffers
  // so the manual player offers the whole answer once, from the beginning.
  const stream=start()
  packet(stream,false)
  tick(1500);tick(1500)
  assert.equal(watches.size,0)
  assert.equal(app.snapshot().manual,true)
  assert.equal(app.snapshot().complete,false)
  assert(!traced('manual',stream))
  packet(stream,true)
  assert.equal(events.at(-1),'manual')
  assert.equal(lastBlob.size,44+2*2*24000)
  player.onplaying()
  player.onended()
  assert.equal(timers.size,0)
  assert(traces.some(t=>t.event==='pcm'&&t.peak>0&&t.samples===24000))
  assert(!JSON.stringify(traces).includes('private'))
  assert(traces.every(t=>Object.values(t).every(v=>['string','number','boolean'].includes(typeof v))))
  console.log('Streaming, timing, cues, clock recovery, reset, PCM validation and local fallback OK')
}finally{app.stop()}
