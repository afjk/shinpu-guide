'use strict'
// Vincent uses the same PCM playback, gesture unlock, map cues and recovery
// path as the Japanese guide. A user may also opt into an installed voice.
window.makeEnglishNarration=function(options){
  let current
  const labels=new Map()
  function channel(name){
    return {set textContent(label){
      labels.set(name,label)
      if(current===name)options.status.textContent=label
    }}
  }
  const device=makeDeviceNarration({...options,status:channel('device')})
  const guide=window.makeNarration({...options,status:channel('vincent'),english:true})
  const engine=()=>current==='device'?device:guide
  function select(name){
    current=name
    options.status.textContent=labels.get(name)||'Vincent'
  }
  const installed=voice=>voice!=='vincent'&&device.voices().some(v=>v.voiceURI===voice)
  function prepare(voice){
    select(installed(voice)?'device':'vincent')
    if(current==='vincent')guide.prepare()
  }
  function play(job){
    engine().stop()
    if(installed(job.voice)){
      select('device')
      return device.play(job)
    }
    select('vincent')
    guide.play({...job,unavailable(){
      // Switch only before the first sound. No remote or implicit voices.
      select('device')
      device.play({...job,voice:'',playing:()=>job.playing('Vincent is unavailable. Using an English voice on this device.'),
        error:()=>job.error('Vincent could not load. Check your connection and tap Replay, or follow the text.')})
    }})
  }
  return {play,prepare,voices:device.voices,stop:()=>engine().stop(),
    prime:()=>engine().prime(),snapshot:()=>engine().snapshot(),
    reset(){guide.reset();device.reset()}}
}

function makeDeviceNarration({status,timing,continuous=()=>false,trace=()=>{},voicesChanged}){
  const synth=window.speechSynthesis
  const rates={standard:1,soft:.88,clear:1.1}
  let active=null, sequence=0
  function voices(){
    try{return synth.getVoices().filter(v=>v.localService===true&&/^en(?:[-_]|$)/i.test(v.lang))}
    catch{return []}
  }
  function snapshot(){
    const job=active
    return {id:job?.id||0,ready:!!voices().length,elapsedMs:job?Math.round(performance.now()-job.start):0,
      chunks:job?.index||0,complete:!!job?.complete,continuous:!!job&&continuous()}
  }
  function record(event){trace(event,snapshot())}
  function label(list){
    status.textContent=list.length?'On-device voice':'No local English voice'
  }
  function stop(){
    const job=active
    if(!job)return
    record('stop')
    active=null
    clearTimeout(job.timer)
    if(job.utterance&&!job.complete)try{synth.cancel()}catch{}
  }
  function fail(job,message){
    if(job!==active)return
    record('tts-error')
    stop()
    job.error(message||'Could not play audio. Tap Replay to try again.')
  }
  function next(job){
    if(job!==active)return
    clearTimeout(job.timer)
    const text=job.sentences[job.index]
    if(!text){
      job.complete=true
      record('ended')
      active=null
      job.done()
      return
    }
    try{
      const u=job.utterance=new window.SpeechSynthesisUtterance(text)
      u.voice=job.speaker
      if(u.voice?.localService!==true)return fail(job)
      u.lang=job.speaker.lang
      u.rate=rates[job.tone]||1
      const current=()=>active===job&&job.utterance===u
      u.onstart=()=>{
        if(!current())return
        clearTimeout(job.timer)
        job.timer=setTimeout(()=>fail(job),Math.max(20000,text.length*220))
        record('scheduled')
        if(!job.index){
          const t=performance.now()
          timing?.(Math.round(t-job.start),job.speechEnd==null?null:Math.round(t-job.speechEnd))
          job.playing('')
        }
        if(current())job.cue?.(text,job.index)
      }
      u.onend=()=>{if(current()){job.index++;next(job)}}
      u.onerror=()=>{if(current())fail(job)}
      job.timer=setTimeout(()=>fail(job),6000)
      synth.speak(u)
    }catch{fail(job)}
  }
  function start(job,list){
    if(job!==active||job.speaker||!list.length)return
    job.speaker=list.find(v=>job.voice&&v.voiceURI===job.voice)||list.find(v=>v.default)||list[0]
    next(job)
  }
  function refresh(){
    const list=voices()
    label(list)
    voicesChanged?.(list)
    if(active)start(active,list)
  }
  function prime(){
    try{if(synth?.paused)synth.resume()}catch{}
    label(voices())
  }
  function play(options){
    stop()
    const sentences=options.text.trim()
      .replace(/(\S+[.?!])\s+(?=[A-Z0-9“])/g,(match,word)=>word==='Mt.'?match:word+'\n').split('\n')
    const job=active={...options,id:++sequence,start:performance.now(),index:0,sentences}
    record('play')
    prime()
    const list=voices()
    if(list.length)return start(job,list)
    // Browsers may initially return an empty list, even on a user gesture.
    // Do not let synthesis pick an implicit (possibly remote) default.
    const unavailable=()=>fail(job,'Add an English voice in your device settings, or follow the text on screen.')
    if(!synth?.getVoices||!window.SpeechSynthesisUtterance)return unavailable()
    job.timer=setTimeout(()=>{
      start(job,voices())
      if(!job.speaker)unavailable()
    },1800)
  }
  synth?.addEventListener?.('voiceschanged',refresh)
  label(voices())
  return {play,stop,prime,snapshot,voices,reset(){record('reset');stop();refresh()}}
}
