'use strict';
const $=id=>document.getElementById(id)
const paths={
 locate:'M3 11 21 3 13 21 11 13Z',
 walk:'M14 3a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0 M5 13l2-4 5-2 3 4 4 1 M12 7l-2 7 4 3 1 5 M10 14l-2 4-4 3',
 settings:'M4 7h9m4 0h3M4 17h3m4 0h9M17 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 play:'M6 4 19 12 6 20Z',pause:'M7 5v14M17 5v14',next:'M9 5l7 7-7 7',
 pin:'M20 10C20 16 12 22 12 22S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 audio:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 4q8 8 0 16',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6M22 9l-6 6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3q-2 1.2-2 2.7M12 17v.2',
 fit:'M3 9V4h5M16 4h5v5M3 15v5h5M16 20h5v-5M8 12h8M12 8v8',
 move:'M2 12h20M12 2v20M5 9l-3 3 3 3M19 9l3 3-3 3M9 5l3-3 3 3M9 19l3 3 3-3',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5M12 18v5M1 12h5M18 12h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 1 0 14 0M12 18v4M9 22h6',
 send:'M5 12l7-7 7 7M12 5v15',close:'M5 5l14 14M19 5 5 19',stop:'M5 5h14v14H5z'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon))
let active=-1,auto=true,voice=null,lastPlayback=null
const note=t=>$('note').textContent=t
const player=$('player'), testButton=$('test-audio')
const english=window.guideLang==='en'
const socialEnabled=!english&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('social')!=='0'
const social=window.makeSocialConversation?.({enabled:socialEnabled,status:note})||{canHandle:()=>false,prepare(){},cancel(){},close(){},busy:false}
const castleName=english?'Shinpu Castle':'新府城跡'
const voiceKey=english?'shinpu.en.voice.v3':'shinpu.voice'
const toneKey=english?'shinpu.en.speed':'shinpu.tone'
const voiceTest=english?'Welcome to Shinpu Castle. '+window.englishCards['0.intro']:'新府城跡へようこそ。気になる場所を選んでください。'
const audioState=()=>({...narration.snapshot(),mic:voiceInput.active,continuous:voiceInput.continuous,auto,hidden:document.hidden})
const trace=window.makeAudioLog?.(audioState)
const narration=(english?makeEnglishNarration:makeNarration)({
 player,status:$('engine-status'),continuous:()=>voiceInput.continuous,mediaPlayback:()=>voiceInput.mediaPlayback,trace,
 timing(ms,total){
   $('tts-delay').textContent=english?'Started in '+ms+' ms':'再生まで 約'+ms+' ms'
   if(total!=null){
     $('reply-delay').textContent=english?'Last voice reply in '+(total/1000).toFixed(2)+' s':'直近の音声質問　話し終わりから約'+(total/1000).toFixed(2)+'秒'
     $('reply-delay').hidden=false
   }
 }
})
const allowedVoices=english?window.englishGuideVoices:['mio','yamato']
const voiceOptions=[...document.querySelectorAll('[data-voice]')].filter(b=>allowedVoices.includes(b.dataset.voice))
const toneOptions=[...document.querySelectorAll('[data-tone]')]
const toneHints=english?{
 standard:'Normal reading speed.',soft:'A little slower for easier listening.',clear:'A slightly faster reading speed.'
}:{
 standard:'もとの声の高さと抑揚です。',
 soft:'少し低めで、穏やかな響きです。',
 clear:'抑揚をつけ、言葉の輪郭を際立たせます。'
}
let narrator=english?'vincent':'yamato',tone=english?'standard':'soft',lastAnswer=''
try{
 const savedTone=localStorage.getItem(toneKey)
 const savedVoice=localStorage.getItem(voiceKey)
 if(allowedVoices.includes(savedVoice))narrator=savedVoice
 if(toneOptions.some(b=>b.dataset.tone===savedTone))tone=savedTone
}catch{}
if(english)narration.prepare(narrator)
const example=()=>$('chat').hidden||!lastAnswer?voiceTest:lastAnswer
function updateVoice(){
 for(const b of voiceOptions)b.setAttribute('aria-pressed',b.dataset.voice===narrator)
 for(const b of toneOptions)b.setAttribute('aria-pressed',b.dataset.tone===tone)
 $('tone-hint').textContent=toneHints[tone]
}
function picker(open,stopTest=true){
 $('voice-panel').hidden=!open
 $('choose-voice').setAttribute('aria-expanded',open)
 if(!open&&stopTest&&voice?.button===testButton)silence()
 if(open){
   if(voiceInput.continuous){stopListening();silence()}
   const inChat=!$('chat').hidden&&lastAnswer
   $('voice-hint').textContent=english?(inChat?'Choose a voice or speed to replay the last answer.':'Choose a voice or speed to hear a welcome message.'):inChat?'同じ案内を、選んだ声で聞き比べられます。':'話者や声質を選ぶと、あいさつが流れます。'
 }
}
$('choose-voice').onclick=()=>picker($('voice-panel').hidden)
$('close-voices').onclick=()=>{picker(false);$('choose-voice').focus()}
document.addEventListener('click',e=>{
 if(!$('voice-panel').hidden&&!$('voices').contains(e.target)&&!$('feedback').contains(e.target)&&!$('audio-report').contains(e.target))picker(false)
})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('voice-panel').hidden)$('close-voices').click()})
function choose(speaker,style){
 narrator=allowedVoices.includes(speaker)?speaker:(english?'vincent':'yamato')
 tone=style
 try{
   localStorage.setItem(voiceKey,narrator)
   localStorage.setItem(toneKey,tone)
 }catch{}
 updateVoice()
 silence()
 speak(example(),testButton)
}
for(const b of voiceOptions)b.onclick=()=>choose(b.dataset.voice,tone)
for(const b of toneOptions)b.onclick=()=>choose(narrator,b.dataset.tone)
updateVoice()
function playback(b,state){
 const label=english?(state==='loading'?'Loading…':state==='playing'?'Stop':b===testButton?'Preview':'Replay'):
   state==='loading'?'準備中…':state==='playing'?'停止':b===testButton?'音声テスト':(b.dataset.listen||'もう一度聞く')
 b.innerHTML=(state?icon('stop'):icon('audio'))+label
}
// English answers are resolved synchronously by the English card matcher.
// Do not load Japanese model weights, index or rewriting tools in this mode.
const search=english?{cancel(){},prepare(){}}:makeSearch({
 docs:guide.documents,names:points.map(p=>p.name),
 report:msg=>{$('search-status').textContent=msg},
 waiting:msg=>{
   $('search-progress').hidden=!msg
   $('search-wait').textContent=msg
 }
})
$('stop-search').onclick=()=>{search.cancel();voiceInput.resume()}
const rewrite=english?{cancel(){},close(){},attach(){return false}}:makeRewriter({
 docs:guide.documents,names:points.map(p=>p.name),phrases:shinpuPhrases,
 stop:()=>{stopListening();silence()},speak,prime:()=>narration.prime(),auto:()=>auto
})
if(!english){
 playback($('original-listen'),false)
 playback($('alt-listen'),false)
}
function silence(){
 social.cancel()
 rewrite.cancel()
 search.cancel()
 narration.stop()
 if(voice)playback(voice.button,false)
 voice=null
 $('media-bar').hidden=true
 note('')
}
function stopListening(){voiceInput.stop()}
function speak(text,button,speechEnd,cue){
 const same=voice?.button===button
 voiceInput.pause();silence()
 if(same)return voiceInput.resume()
 const item=lastPlayback=voice={button,text}
 $('tts-delay').textContent=''
 playback(button,'loading')
 narration.play({
   text,voice:narrator,tone,speechEnd,
   cue:cue&&((sentence,index)=>{if(voice===item)cue(sentence,index)}),
   done:()=>{if(voice===item){silence();voiceInput.resume()}},
   playing:msg=>{if(voice===item){playback(button,'playing');note(msg)}},
   error:msg=>{if(voice===item){
       if(!english)stopListening()
       silence()
       picker(false)
       note(msg)
       if(english)voiceInput.resume()
     }},
   controls:()=>{
     if(voice!==item)return
     stopListening()
     picker(false,false)
     playback(button,'playing')
     $('media-bar').hidden=false
     note(english?'Tap Play below to hear the guide.':'下の再生ボタンをタップしてください。')
   }
 })
}
playback(testButton,false)
testButton.onclick=()=>speak(example(),testButton)
function recoverAudio(){
 trace?.('recover',audioState())
 const text=lastPlayback?.text||example()
 const button=lastPlayback?.button||(!$('chat').hidden&&currentEntry)||testButton
 const fromVisit=voice&&voice===fieldVoice
 silence()
 narration.reset()
 speak(text,button)
 if(fromVisit)fieldVoice=voice
}
$('recover-audio').onclick=$('recover-now').onclick=recoverAudio
$('close-player').onclick=silence
$('sound').onclick=()=>{
 auto=!auto;$('sound').setAttribute('aria-pressed',auto)
 trace?.('sound',{auto})
 $('sound').innerHTML=icon(auto?'audio':'mute')+'<span>'+(english?(auto?'Sound on':'Sound off'):'音声'+(auto?'オン':'オフ'))+'</span>'
 if(!auto){silence();voiceInput.resume()}
 else if(!voice){
   if(!$('chat').hidden)$('log').lastElementChild.querySelector('.replay')?.click()
 }
}
const currentTrail=()=>field.trailId
const talk=english?makeEnglishConversation({currentTrail}):makeConversation({guide,phrases:shinpuPhrases,currentTrail})
if(english){
 $('start-stay').textContent=shinpuQuestions['0.duration']
 $('start-moat').textContent=shinpuQuestions['6.intro']
}
$('start-stay').onclick=()=>ask(shinpuQuestions['0.duration'])
$('start-moat').onclick=()=>ask(shinpuQuestions['6.intro'])
const map=makeMap($('map'),selectPoint)
const camera=$('guide-camera')
try{camera.checked=localStorage.getItem('shinpu.camera')!=='off'}catch{}
camera.onchange=()=>{
 try{localStorage.setItem('shinpu.camera',camera.checked?'on':'off')}catch{}
}
let currentEntry=null
$('labels').onclick=()=>{ map.togglePins();$('labels').setAttribute('aria-pressed',!$('pins').hidden) }
$('north').onclick=map.north;$('reset').onclick=map.reset
$('pan').onclick=()=>{let p=map.pan();$('pan').setAttribute('aria-pressed',p);$('hint').textContent=english?(p?'Pan mode · Drag to move':$('hint').dataset.en):p?'移動モード　ドラッグで位置を調整':'ドラッグで回転　右ドラッグで移動　ホイールで拡大'}
$('plus').onclick=()=>map.zoom(1.22);$('minus').onclick=()=>map.zoom(1/1.22)
$('help').onclick=()=>{stopListening();silence();$('info').showModal()}
$('focus').onclick=()=>active<0?map.reset():map.focus(active)
$('all').onclick=()=>{talk.overview();active=-1;stopListening();silence();lastPlayback=null;note('');$('cover').hidden=false;$('chat').hidden=true;map.overview()}
const sources=new Map()
points.forEach((p,i)=>{
 const b=document.createElement('button')
 b.innerHTML='<b>'+String(i+1)+'</b>'+p.name;b.onclick=()=>selectPoint(i);$('list').append(b)
 b.onpointerenter=e=>{if(e.pointerType==='mouse')map.preview(i)}
 b.onfocus=()=>{if(b.matches(':focus-visible'))map.preview(i)}
 b.onpointerleave=b.onblur=()=>map.preview(-1)
 sources.set(p.source,[...(sources.get(p.source)||[]),p.name])
})
for(let [url,names] of sources){const a=document.createElement('a');a.textContent=english?names.join(', ')+' (in Japanese)':names.join('・')+'の資料';a.target='_blank';a.rel='noopener';a.href=url;$('sources').append(a)}
function entry(text,user){
 const e=document.createElement('div');e.className='entry'+(user?' user':'');e.textContent=text;$('log').append(e);return e
}
// A passing landmark is an aside. Keep the previous topic, its follow-up
// buttons, the selected pin and the camera intact for the next turn.
function announce({title=english?'Your location':'現在地',text},question,speechEnd){
 voiceInput.pause();silence()
 if($('chat').hidden){
   $('cover').hidden=true;$('chat').hidden=false
   $('title').textContent=english?'On-site guide':'現地ガイド';$('kana').textContent=''
   $('suggest').replaceChildren()
 }
 if(question)entry(question,true)
 const e=entry(text),line=document.createElement('div'),button=document.createElement('button')
 const heading=document.createElement('strong')
 heading.textContent=title
 line.className='playback';line.append(heading);line.append(button);e.prepend(line)
 button.className='replay'
 button.onclick=()=>speak(text,button)
 playback(button,false)
 requestAnimationFrame(()=>{$('log').scrollTop=$('log').scrollHeight})
 if(auto)speak(text,button,speechEnd)
 else{lastPlayback={text,button};voiceInput.resume()}
 if(!question)fieldVoice=voice
}
function respond(answer,question,speechEnd){
 const {index,text,suggestions,pair,view,source,prompt,contextual,replay}=answer
 voiceInput.pause();silence()
 if(answer.resetInterest){rewrite.reset?.();field.reset()}
 if(index>=0&&(answer.opening||answer.targeted||!question))field.mark(index)
 lastAnswer=text
 const wasClosed=$('chat').hidden
 $('cover').hidden=true;$('chat').hidden=false
 const p=points[index]
 $('title').textContent=p?.name||castleName;$('kana').textContent=p?.kana||(english?'Nirasaki, Yamanashi':'しんぷじょうあと')
 if((pair||answer.targeted)&&$('pins').hidden)$('labels').click()
 const shouldFocus=!!(answer.targeted||!question||active!==index||wasClosed||view)
 const cue=map.present(answer,shouldFocus,auto,camera.checked)
 if(answer.trail&&!replay)field.showTrail(answer.trail)
 active=index
 if(question)entry(question,true)
 const e=entry(text),line=document.createElement('div'),button=document.createElement('button')
 const label=answer.trail?(english?'Trails':'散策路'):p?.name||castleName
 const title=document.createElement('strong')
 title.textContent=english?label:label+'の案内'
 line.className='playback';line.append(title);line.append(button);e.prepend(line)
 button.className='replay'
 const body=e.lastChild,heading=line.querySelector('strong')
 let spoken=text
 currentEntry=button
 lastPlayback={text,button}
 button.onclick=()=>{
   // Replaying a past answer must not hijack the current conversation's map.
   const replayCue=!answer.trail&&button===currentEntry&&voice?.button!==button&&!$('chat').hidden?
     map.present({...answer,text:spoken},true,true,camera.checked):null
   speak(spoken,button,undefined,replayCue)
 }
 playback(button,false)
 $('suggest').replaceChildren()
 for(let q of suggestions){let b=document.createElement('button');b.textContent=q;b.onclick=()=>ask(q);$('suggest').append(b)}
 $('suggest').scrollLeft=0
 const scroll=()=>requestAnimationFrame(()=>{$('log').scrollTop=$('log').scrollHeight})
 scroll()
 const deferred=rewrite.attach({text:source||text,interest:answer.interest||talk.interest,question:contextual||replay?undefined:question,line,play:button,
   apply:result=>{
     result+=prompt||''
     talk.setSpoken(answer,result)
     spoken=lastAnswer=result
     lastPlayback={text:result,button}
     body.textContent=result
     heading.textContent='AIの言い換え'
     scroll()
     if(auto)speak(result,button,speechEnd,cue);else voiceInput.resume()
   },
   fallback:()=>{if(auto)speak(text,button,speechEnd,cue);else voiceInput.resume()}
 })
 if(!deferred){if(auto)speak(text,button,speechEnd,cue);else voiceInput.resume()}
}
function selectPoint(i){if($('pins').hidden)$('labels').click();respond(talk.select(i))}
function ask(text,speechEnd,kana,skipSocial=false){
 text=text.trim()
 if(!text)return
 const here=s=>/^(?:いま|今)?(?:ここ|此処|この場所|現在地|げんざいち|今いる場所|いまいるばしょ)(?:は|わ|って|のこと|について|を)?(?:どこ|何|なに|なん|どんな場所|どんなところ|何の場所|どのへん|教えて|案内して|説明して)?(?:なの|か|ですか|なんですか|かな|ください|なのかな)?$/.test(
   s.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\p{P}\p{Z}\s]/gu,''))
 const atLocation=english?
   /^(?:where (?:am i|are we)(?: now| right now)?|what(?: is|s) (?:here|nearby|around me|this place)|tell me about (?:here|this place)|my location)$/.test(text.toLowerCase().replace(/[’'?.!,]/g,'').trim().replace(/\s+/g,' ')):
   here(text)||(kana&&here(kana))
 if(atLocation){
   const local=field.here()
   if(local){
     if(local.index==null)return announce(local,text,speechEnd)
     const answer=talk.select(local.index)
     const prefix=english?'You’re near '+points[local.index].name+'. ':'今は'+points[local.index].name+'の近くです。'
     return respond({...answer,text:prefix+answer.text,targeted:true,contextual:true},text,speechEnd)
   }
 }
 // A social observation is an aside, with no navigation, factual claims,
 // source rewriting, or changes to the selected guide topic.
 if(!skipSocial&&social.canHandle(text)){
   voiceInput.pause();silence()
   if(auto)narration.prime()
   social.ask(text).then(result=>{
     if(result.cancelled)return
     if(!result.text)return ask(text,speechEnd,kana,true)
     lastAnswer=result.text
     announce({title:'会話',text:result.text},text,speechEnd)
   })
   return
 }
 social.cancel()
 const plan=talk.plan(text,kana)
 if(plan.reply)return respond(plan.reply,text,speechEnd)
 voiceInput.pause();silence()
 if(auto)narration.prime()
 search.run(plan.query||text,plan.loc,matches=>respond(talk.finish(plan,matches),text,speechEnd))
}
$('input').oninput=()=>{
 $('send').disabled=!$('input').value.trim()
 if(!$('send').disabled)search.prepare()
}
$('question').onsubmit=e=>{e.preventDefault();let text=$('input').value;$('input').value='';$('send').disabled=true;$('input').blur();ask(text)}
const voiceInput=(english?makeEnglishVoiceInput:makeVoiceInput)({
 ask,silence,note,prime:()=>{if(auto)narration.prime()},prepareSearch:search.prepare,trace,
 started(){
   const first=talk.begin()
   if(first)respond(first)
   else voiceInput.resume()
 }
})
// Yield during speech, ASR, synthesis and manual operations. The mic can
// lend a quiet window to a short visit without ending the conversation.
let fieldVoice=null
const field=makeFieldGuide({
 map,
 busy:()=>!!(voice||(voiceInput.active&&!voiceInput.canAnnounce)||rewrite.busy||social.busy||!$('search-progress').hidden||
   document.activeElement===$('input')||$('input').value.trim()||
   !$('voice-panel').hidden||document.querySelector('dialog[open]')),
 prime:()=>{if(auto)narration.prime()},
 announce,
 arrive(index,info){
   if(info)return announce(info)
   if(voiceInput.continuous){
     const p=points[index]
     if(english)announce({title:'Nearby · '+p.name,text:'You’re near '+p.name+'. '+p.intro.split(/(?<=[.!?])\s/)[0]})
     else announce({title:'現地ガイド　'+p.name,text:p.name+'の近くです。'+p.intro.split('。')[0]+'。'})
   }else{selectPoint(index);fieldVoice=voice}
 },
 stopAudio(){
   if(fieldVoice&&voice===fieldVoice){silence();voiceInput.resume()}
   fieldVoice=null
 }
})
$('input').addEventListener('focus',()=>{if(voiceInput.continuous){stopListening();silence()}})
document.addEventListener('visibilitychange',()=>{
 trace?.(document.hidden?'hidden':'visible',audioState())
 if(document.hidden){stopListening();silence();social.close()}
 else social.prepare()
})

window.addEventListener('pagehide',()=>{trace?.('pagehide',audioState());stopListening();silence();rewrite.close();social.close()})

// Opening a shared stop or changing languages never starts audio by itself.
if(window.guideLang){
 const stop=Number(new URLSearchParams(location.search).get('stop'))
 if(Number.isInteger(stop)&&stop>=1&&stop<=points.length){
   auto=false
   selectPoint(stop-1)
   auto=true
 }
}

// Start background loading as soon as the guide scripts have initialized.
window.addEventListener('pageshow',()=>social.prepare())
social.prepare()
