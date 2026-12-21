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

window.makeEnglishVoiceInput=function({ask,silence,note,prime,started,trace=()=>{}}){
  const el=id=>document.getElementById(id)
  const mic=el('mic'),chat=el('conversation'),input=el('input'),dialog=el('privacy'),agree=el('agree')
  const micIcon=el('mic-shape').innerHTML
  const stopIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v14H5z"/></svg>'
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
  const keyboard='Type your question, or use your keyboard’s microphone and tap Send.'
  const unavailable='This device can’t recognize spoken English offline in this browser. '+keyboard
  const ended='Chat ended.'
  let locale='',session=null,requestChat=false,attempt=0,agreed=false

  function ui(label='',recording=false){
    const ongoing=!!session?.continuous
    chat.textContent=ongoing?'End chat':'Chat'
    chat.setAttribute('aria-pressed',String(ongoing))
    mic.disabled=ongoing&&!recording
    mic.classList.toggle('active',!!label)
    mic.title=recording?'Finish speaking':label?'Cancel voice input':'Ask by voice'
    mic.setAttribute('aria-label',mic.title)
    el('mic-shape').innerHTML=label?stopIcon:micIcon
    el('voice-status').hidden=!label
    el('voice-state').textContent=label
    el('finish-voice').hidden=!recording
    el('meter').hidden=true // The browser does not expose raw audio levels.
  }
  function explain(title,message,button=''){
    el('voice-title').textContent=title
    el('voice-copy').textContent=message
    el('mic-code').hidden=true
    el('direct-guide').hidden=window.top===window.self
    if(!el('direct-guide').hidden)el('direct-guide').href=location.href
    agree.textContent=button
    agree.hidden=!button
    if(!dialog.open)dialog.showModal()
  }
  // Check while the consent dialog is open, so start() can run directly
  // in the subsequent button event. Never auto-install a language pack.
  async function request(continuous){
    stop();silence()
    requestChat=continuous
    const id=++attempt
    const title=continuous?'Hands-free chat':'Ask by voice'
    const unsupported=()=>explain('Use the keyboard',unavailable)
    if(!window.isSecureContext||typeof Recognition?.available!=='function')return unsupported()
    explain(title,'Checking for on-device English speech recognition…')
    try{
      if(!('processLocally' in new Recognition()))return unsupported()
      const languages=new Set([...(navigator.languages||[]).filter(l=>/^en-[a-z]{2}$/i.test(l)),'en-US','en-GB'])
      for(const lang of languages){
        const state=await Recognition.available({langs:[lang],processLocally:true})
        if(id!==attempt||!dialog.open||document.hidden)return
        if(state!=='available')continue
        locale=lang
        explain(title,continuous?
          'Allow the microphone. Speak when you see “Listening”. The guide pauses listening while it speaks. Say “End chat” to stop. Chat ends after 30 seconds of silence.':
          'Allow the microphone. Your question is sent to the guide when you finish speaking.',continuous?'Start chat':'Use microphone')
        return
      }
    }catch{}
    if(id===attempt&&dialog.open)unsupported()
  }
  function release(s){
    clearTimeout(s.timer)
    const r=s.recognition
    s.recognition=null
    try{r?.abort()}catch{}
  }
  function stop(){
    attempt++
    if(!session)return
    const s=session
    session=null
    release(s)
    trace('mic-end',{continuous:s.continuous})
    ui()
  }
  function end(message){
    stop();silence()
    if(message)note(message)
  }
  function fail(s,code){
    if(session!==s)return
    trace('mic-error')
    stop()
    agreed=false
    if(code==='language-not-supported'||code==='local')return explain('Use the keyboard',unavailable)
    const permission=code==='not-allowed'||code==='service-not-allowed'||code==='NotAllowedError'
    explain('Voice input unavailable',permission?
      'Check the microphone permissions in your browser and device settings. '+keyboard:
      'Check your microphone and try again. '+keyboard,'Try again')
  }
  function pause(){
    const s=session
    if(!s?.continuous)return stop()
    release(s)
    s.phase='waiting'
    trace('mic-pause',{continuous:true})
    ui()
    s.timer=setTimeout(()=>{if(session===s)end(ended)},120000)
  }
  function resume(){
    const s=session
    if(!s?.continuous||s.phase!=='waiting')return
    clearTimeout(s.timer)
    s.phase='guard'
    s.timer=setTimeout(()=>listen(s),450)
  }
  function finish(){
    const s=session
    if(s?.phase!=='listening')return
    clearTimeout(s.timer)
    s.phase='decoding'
    trace('mic-decode',{continuous:s.continuous})
    ui('Recognizing…')
    s.timer=setTimeout(()=>fail(s,'timeout'),5000)
    try{s.recognition.stop()}catch{fail(s,'stop')}
  }
  function listen(s){
    if(session!==s)return
    if(document.hidden)return stop()
    const idle=()=>end('Chat ended after 30 seconds of silence.')
    if(s.deadline&&performance.now()>=s.deadline)return idle()
    s.phase='starting'
    s.heard=false
    s.audioStart=null
    const current=r=>session===s&&s.recognition===r
    try{
      const r=s.recognition=new Recognition()
      if(!('processLocally' in r)||!locale)return fail(s,'local')
      r.lang=locale
      r.processLocally=true
      if(r.processLocally!==true)return fail(s,'local')
      r.continuous=false
      r.interimResults=false
      let speechEnd
      const missed=()=>{
        if(!current(r))return
        if(!s.continuous){stop();note('I didn’t catch that. Please try again.');return}
        if(s.deadline&&performance.now()>=s.deadline)return idle()
        if(!s.deadline)s.deadline=performance.now()+30000
        pause();resume()
      }
      r.onstart=()=>{
        if(!current(r))return
        agreed=true
        trace('mic-ready',{continuous:s.continuous})
        clearTimeout(s.timer)
        // Ask for permission during the original tap. Only greet once permission
        // is granted, with the recognition session closed for the whole reply.
        if(s.greet){
          s.greet=false
          pause()
          started()
          return
        }
        if(s.continuous&&!s.deadline)s.deadline=performance.now()+30000
        s.phase='listening'
        s.timer=setTimeout(s.continuous?idle:finish,s.continuous?Math.max(0,s.deadline-performance.now()):12500)
        trace('mic-listen',{continuous:s.continuous})
        ui('Listening…',true)
      }
      r.onaudiostart=()=>{if(current(r))s.audioStart=performance.now()}
      r.onsoundstart=()=>{if(current(r))s.heard=true}
      r.onspeechstart=()=>{
        if(!current(r)||s.phase!=='listening')return
        s.heard=true
        clearTimeout(s.timer)
        s.timer=setTimeout(finish,12500)
      }
      r.onspeechend=()=>{if(current(r)){s.heard=true;speechEnd=performance.now()}}
      r.onresult=e=>{
        if(!current(r))return
        const result=e.results[e.resultIndex||0]
        if(!result?.isFinal)return
        const text=result[0]?.transcript?.trim()
        if(!text)return missed()
        if(s.continuous&&/^(?:(?:end|stop|quit)(?: (?:the )?(?:chat|conversation|guide))?|goodbye)[.!?]*$/i.test(text))return end(ended)
        s.deadline=0
        pause()
        ask(text,speechEnd)
      }
      r.onerror=e=>{
        if(!current(r))return
        if(e.error==='no-speech')missed()
        else fail(s,e.error)
      }
      r.onend=missed
      ui('Starting microphone…')
      s.timer=setTimeout(()=>fail(s,'timeout'),30000)
      r.start()
    }catch(e){fail(s,e.name)}
  }
  function start(continuous){
    stop();silence()
    const s=session={continuous,greet:continuous&&!!started}
    trace('mic-request',{continuous})
    prime?.()
    listen(s)
  }
  mic.onclick=()=>{
    if(session)return session.phase==='listening'?finish():stop()
    if(agreed)start(false)
    else request(false)
  }
  chat.onclick=()=>session?.continuous?end(ended):request(true)
  agree.onclick=()=>{if(dialog.open&&!agree.hidden){dialog.close();start(requestChat)}}
  el('cancel').onclick=()=>{attempt++;dialog.close()}
  el('cancel-voice').onclick=()=>session?.continuous?end(ended):stop()
  el('finish-voice').onclick=finish
  el('dictate').onclick=()=>{dialog.close();stop();input.focus();note(keyboard)}
  input.addEventListener('focus',()=>{stop();silence()})
  input.addEventListener('input',()=>{if(el('note').textContent===keyboard)note('')})
  window.addEventListener('pagehide',stop)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  ui()
  return {stop,pause,resume,get active(){return !!session},get continuous(){return !!session?.continuous},
    get canAnnounce(){
      const s=session
      return !!s?.continuous&&s.phase==='listening'&&s.audioStart!=null&&!s.heard&&performance.now()-s.audioStart>=1600
    }
  }
}
