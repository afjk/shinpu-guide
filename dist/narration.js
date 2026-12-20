// Web Audio streams the sentences produced in a local Worker. A blocked AudioContext
// can still play the same PCM using the built-in player after a second tap.
window.makeNarration=function({player,status,timing,continuous=()=>false}) {
  let engine=null,ready=false,context=null,active=null,sequence=0,initTimer
  const label=text=>status.textContent=text
  function boot(){
    if(engine)return true
    label('音声合成を準備中…　初回は約11 MB')
    try{
      const worker=engine=new Worker('tts/worker.js?v=10',{type:'module'})
      initTimer=setTimeout(()=>failed(worker),45000)
      worker.onerror=worker.onmessageerror=()=>failed(worker)
      worker.onmessage=({data})=>{
        if(engine!==worker)return
        if(data.type==='ready'){
          clearTimeout(initTimer);ready=true
          label('端末内で音声合成')
          return
        }
        if(data.type==='error'&&data.id==null){failed(worker);return}
        const job=active
        if(!job||data.id!==job.id||job.fallback)return
        if(data.type==='error'){fallback(job);return}
        if(data.type==='audio')receive(job,data)
      }
      return true
    }catch{
      label('音声合成を準備できませんでした')
      return false
    }
  }
  function failed(worker){
    if(!worker||engine!==worker)return
    clearTimeout(initTimer)
    worker.terminate()
    engine=null;ready=false
    label('音声合成を準備できませんでした')
    if(active)fallback(active)
  }
  function audioSession(type){
    try{if(navigator.audioSession)navigator.audioSession.type=type}catch{}
  }
  // Must be invoked directly from a tap, including the start of a microphone question.
  function prime(){
    try{
      if(!context||context.state==='closed'){
        const Audio=window.AudioContext||window.webkitAudioContext
        context=new Audio()
      }
      if(context.state!=='running')context.resume().catch(()=>{})
      const source=context.createBufferSource()
      source.buffer=context.createBuffer(1,1,context.sampleRate)
      source.connect(context.destination)
      source.onended=()=>source.disconnect()
      source.start()
    }catch{}
  }
  function stopSources(job){
    clearTimeout(job.cueTimer)
    for(const source of job.nodes){
      source.onended=null
      try{source.stop()}catch{}
      source.disconnect()
    }
    job.nodes.clear()
  }
  function stop(){
    const job=active
    if(!job)return
    active=null
    clearTimeout(job.timer);clearTimeout(job.resumeTimer)
    if(!job.complete)engine?.postMessage({type:'cancel',id:job.id})
    stopSources(job)
    if(job.url){
      player.onplaying=player.onended=player.onerror=player.ontimeupdate=null
      player.pause();player.removeAttribute('src');player.load()
      URL.revokeObjectURL(job.url)
    }
    if(job.utterance){
      window.speechSynthesis?.cancel()
      label(ready?'端末内で音声合成':'音声合成を準備できませんでした')
    }
    audioSession(continuous()?'play-and-record':'auto')
  }
  function fallback(job){
    if(active!==job||job.fallback)return
    job.fallback=true
    clearTimeout(job.timer);clearTimeout(job.resumeTimer)
    if(job.started){job.error('読み上げが中断されました。もう一度お試しください。');return}
    // Never pass text to a remote TTS provider. Only a local Japanese voice is eligible.
    const fail=()=>{if(active===job)job.error('音声を準備できませんでした。通信を確認し、もう一度お試しください。')}
    try{
      const synth=window.speechSynthesis
      const voice=synth.getVoices().find(v=>v.localService&&/^ja(-|$)/i.test(v.lang))
      if(!voice){fail();return}
      const u=job.utterance=new SpeechSynthesisUtterance(job.text)
      u.lang='ja-JP';u.voice=voice
      u.onstart=()=>{
        if(active!==job)return
        clearTimeout(job.timer)
        label('端末の標準音声で再生中')
        job.playing('端末の標準音声で読み上げています。')
        if(active===job)job.cue?.(job.text,0)
      }
      u.onend=()=>{if(active===job)job.done()}
      u.onerror=fail
      job.timer=setTimeout(fail,6000)
      synth.speak(u)
    }catch{fail()}
  }
  // Worker messages can run several sentences ahead. Timeouts just wake us
  // up: consult the audio clock again after interruptions or backgrounding.
  function syncCue(job){
    if(active!==job||!job.cue||job.fallback)return
    clearTimeout(job.cueTimer)
    if(job.manual&&(player.paused||player.seeking))return
    const now=job.manual?player.currentTime:context.currentTime
    let i=job.chunks.length-1
    while(i>=0&&!(job.chunks[i].at<=now))i--
    const next=job.chunks[i+1]
    if(next?.at!=null){
      const rate=job.manual?player.playbackRate||1:1
      job.cueTimer=setTimeout(()=>syncCue(job),Math.max(16,1000*(next.at-now)/rate))
    }
    if(i>=0&&job.cueIndex!==i){
      job.cueIndex=i
      job.cue(job.chunks[i].text,i)
    }
  }
  function wav(chunks){
    const length=chunks.reduce((sum,chunk)=>sum+chunk.pcm.length,0)
    const buffer=new ArrayBuffer(44+2*length), view=new DataView(buffer)
    const string=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i))}
    const u32=(at,n)=>view.setUint32(at,n,true)
    const u16=(at,n)=>view.setUint16(at,n,true)
    string(0,'RIFF');u32(4,36+length*2);string(8,'WAVEfmt ')
    u32(16,16);u16(20,1);u16(22,1);u32(24,24000);u32(28,48000)
    u16(32,2);u16(34,16);string(36,'data');u32(40,length*2)
    let at=44
    for(const {pcm} of chunks)for(const value of pcm){
      view.setInt16(at,Math.round(value*32767),true)
      at+=2
    }
    return new Blob([buffer],{type:'audio/wav'})
  }
  function manual(job){
    if(active!==job||job.url)return
    job.manual=true
    clearTimeout(job.resumeTimer)
    stopSources(job)
    if(!job.complete)return
    let offset=0
    for(const chunk of job.chunks){
      chunk.at=offset+chunk.onset
      offset+=chunk.pcm.length/24000
    }
    job.url=URL.createObjectURL(wav(job.chunks))
    player.onplaying=()=>{
      if(active!==job)return
      player.ontimeupdate=()=>syncCue(job)
      job.playing('')
      syncCue(job)
    }
    player.onended=()=>{if(active===job)job.done()}
    player.onerror=()=>{if(active===job)job.error('再生できませんでした。もう一度お試しください。')}
    player.src=job.url
    label('端末内で音声合成')
    job.controls()
  }
  function schedule(job){
    if(active!==job||job.fallback||job.manual)return
    if(!context||context.state==='closed'){manual(job);return}
    if(context.state!=='running'){
      if(!job.resumeTimer){
        job.resumeTimer=setTimeout(()=>manual(job),850)
        try{context.resume().then(()=>{
          if(context.state==='running'&&active===job&&!job.manual){
            clearTimeout(job.resumeTimer);job.resumeTimer=null;schedule(job)
          }
        },()=>manual(job))}catch{manual(job)}
      }
      return
    }
    try{
      while(job.next<job.chunks.length){
        const chunk=job.chunks[job.next++],{pcm,onset}=chunk
        const buffer=context.createBuffer(1,pcm.length,24000)
        buffer.copyToChannel(pcm,0)
        const source=context.createBufferSource()
        source.buffer=buffer
        source.connect(context.destination)
        source.onended=()=>{
          source.disconnect()
          job.nodes.delete(source)
          if(active===job&&job.complete&&!job.nodes.size&&job.next===job.chunks.length)job.done()
        }
        job.nodes.add(source)
        const at=Math.max(context.currentTime+0.008,job.until)
        source.start(at)
        chunk.at=at+onset
        job.until=at+buffer.duration
        if(!job.started){
          job.started=true
          const when=performance.now()+1000*(Math.max(0,at-context.currentTime)+onset)
          label('端末内で音声合成')
          timing(Math.round(when-job.start),job.speechEnd==null?null:Math.round(when-job.speechEnd))
          job.playing('')
        }
      }
    }catch{return manual(job)}
    syncCue(job)
  }
  function receive(job,{pcm,rate,last,text}){
    if(rate!==24000||!(pcm instanceof Float32Array)||!pcm.length){fallback(job);return}
    clearTimeout(job.timer)
    const onset=Math.max(0,pcm.findIndex(v=>Math.abs(v)>0.003))/rate
    job.chunks.push({pcm,onset,text})
    job.complete=last
    if(!last)job.timer=setTimeout(()=>failed(engine),15000)
    if(job.manual)manual(job)
    else schedule(job)
  }
  function play(options){
    stop()
    const job=active={...options,id:++sequence,start:performance.now(),chunks:[],nodes:new Set(),next:0,until:0}
    audioSession(continuous()?'play-and-record':'playback')
    prime()
    if(!boot()){fallback(job);return}
    const worker=engine
    job.timer=setTimeout(()=>failed(worker),ready?15000:50000)
    const {id,text,voice,tone}=job
    try{worker.postMessage({type:'speak',id,text,voice,tone})}
    catch{failed(worker)}
  }
  boot()
  return {play,stop,prime}
}
