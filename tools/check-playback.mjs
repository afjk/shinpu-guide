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
const start=(text='本丸です。')=>{
  app.play({text,voice:'mio',tone:'standard',speechEnd:performance.now()-1050,
    done:()=>{events.push('done');app.stop()},playing:()=>events.push('playing'),
    controls:()=>events.push('manual'),error:()=>{events.push('error');app.stop()}})
  return posts.at(-1).id
}
const packet=(id,last)=>worker.emit({type:'audio',id,last,pcm:new Float32Array(24000).fill(.1),rate:24000})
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
  console.log('Streaming schedule, timing, stale audio, stop, blocked context, WAV player, retry OK')
}finally{app.stop()}
