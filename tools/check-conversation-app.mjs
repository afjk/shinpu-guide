// Exercise actual app event handlers and dialogue, replacing asynchronous device/model
// boundaries only. Voice capture and acoustic timing are checked in check-continuous.mjs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

class Element extends EventTarget {
  dataset={}
  children=[]
  append(child){this.children.push(child)}
  prepend(child){this.children.unshift(child)}
  replaceChildren(){this.children=[]}
  get lastElementChild(){return this.children.at(-1)}
  get lastChild(){return this}
  setAttribute(k,v){this[k]=v}
  showModal(){this.open=true}
  click(){this.onclick()}
  focus(){this.dispatchEvent(new Event('focus'))}
  querySelector(selector){
    if(selector==='strong')return this.heading??=new Element()
    if(selector==='.replay')return this.children[0].lastElementChild
  }
}
const source=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8')
const ids=new Map()
for(const [tag,id] of source('index.html').matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g)){
  ids.set(id,Object.assign(new Element(),{hidden:/\bhidden\b/.test(tag)}))
}
function el(id){assert(ids.has(id),'missing #'+id);return ids.get(id)}
assert.equal(el('conversation').hidden,false)
const doc=Object.assign(new EventTarget(),{
  createElement:()=>new Element(),getElementById:el,querySelectorAll:()=>[],querySelector:()=>null
})
const events=new EventTarget()
let field,callbacks,audio,utterance,search,rewriting,defer=false,continuous=false,listening=false
let focused=[],locationAnswer=null,resets=0
const mic={
  get continuous(){return continuous},
  get active(){return continuous||listening},
  stop(){continuous=listening=false},
  pause(){listening=false},
  resume(){
    if(!continuous)return
    assert(!utterance&&!search&&!rewriting,'microphone reopens before the reply finishes')
    listening=true
  }
}
const box=createContext({
  document:doc,addEventListener:events.addEventListener.bind(events),
  requestAnimationFrame:fn=>fn(),
  makeFieldGuide(options){field=options;return {reset(){},mark(i){assert(i>=0)},here(){return locationAnswer}}},
  makeVoiceInput(options){callbacks=options;return mic},
  makeNarration(options){
    audio=options
    return {prime(){},reset(){resets++;utterance=null},stop(){utterance=null},play(job){
      assert(!listening&&!utterance)
      utterance=job
    }}
  },
  makeSearch:({waiting})=>({
    prepare(){},cancel(){search=null;waiting('')},
    run(text,loc,done){assert(!listening);search=done;waiting(text)}
  }),
  makeRewriter:()=>({
    cancel(){rewriting=null},close(){},
    attach(item){if(!defer)return false;assert(!listening);rewriting=item;return true}
  }),
  makeMap:()=>({
    present(answer,shouldFocus){
      if(answer.pair)focused=[...answer.pair,answer.view]
      else if(shouldFocus)focused=answer.view?[answer.index,-1,answer.view]:[answer.index]
      return text=>cues.push(text)
    },
    focus(...args){focused=args},overview(){focused=[]},togglePins(){el('pins').hidden=!el('pins').hidden}
  })
})
box.window=box
for(const name of ['points','dialogue','qwen/phrases','tour-stories','topic-questions','tour','conversation','app']){
  runInContext(source(name+'.js'),box,{filename:name+'.js'})
}
const begin=()=>{callbacks.silence();continuous=true;callbacks.started()}
const end=()=>{mic.stop();callbacks.silence()}
function say(text){
  assert(listening)
  mic.pause()
  callbacks.ask(text,123)
}
function finish(){
  assert.equal(listening,false)
  assert.equal(audio.continuous(),continuous)
  utterance.playing('再生中')
  assert(!listening)
  utterance.done()
  assert(!utterance)
  assert.equal(listening,continuous)
}
const replay=()=>el('log').lastElementChild.querySelector('.replay').click()

const cues=[]
el('input').value=''
assert.equal(field.busy(),false)
// The old one-shot path must never open the microphone on its own.
callbacks.ask('誰が築いたの？',123)
assert.equal(utterance.speechEnd,123)
assert(field.busy())
assert.equal(utterance.voice,'yamato')
assert.equal(utterance.tone,'soft')
finish()
assert(!continuous&&!listening)
el('all').click()
begin()
assert.equal(continuous,true)
finish()
assert(field.busy(),'Never interrupt an active conversation')
// Spoken requests recenter the actual map and restore hidden labels. Keeping
// the old utterance text in the log must not prevent selection or ASR disambiguation.
el('labels').click()
assert(el('pins').hidden)
callbacks.ask('十番を見せて。',123,'キュウバンヲミセテ')
assert.deepEqual(focused,[8])
const staleCue=utterance.cue
assert(!el('pins').hidden)
assert.equal(el('title').textContent,'西出構')
assert.equal(el('log').children.at(-2).textContent,'十番を見せて。')
finish()
say('4番のガイドをお願いします')
staleCue('前の案内',1)
utterance.cue('大手門',0)
assert.deepEqual(cues,['大手門'])
assert.deepEqual(focused,[3])
assert.match(utterance.text,/大手門/)
finish()
say('4番と10番の違いは？')
assert.deepEqual(focused.slice(0,2),[3,9])
finish()
say('4番')
assert.deepEqual(focused,[3])
finish()
say('6番はどれくらい深い？')
assert.deepEqual(focused,[5])
assert.match(utterance.text,/10メートル/)
finish()
// Quiet moments allow a visit without switching away from the moat question.
mic.canAnnounce=true
assert(!field.busy())
const suggestions=[...el('suggest').children]
field.arrive(10)
assert(!listening&&field.busy())
assert.match(utterance.text,/藤武神社/)
assert.deepEqual(focused,[5])
assert.deepEqual(el('suggest').children,suggestions)
const interruptedVisit=utterance
el('recover-now').click()
assert.equal(resets,1)
assert.equal(utterance.text,interruptedVisit.text)
interruptedVisit.done()
assert(!listening)
finish()
field.announce({title:'入口',text:'赤い鳥居です。'})
assert(!listening)
field.stopAudio()
assert(listening&&continuous)
mic.canAnnounce=false
say('水はあったの？')
assert.equal(el('title').textContent,'三日月堀')
assert.match(utterance.text,/空堀/)
finish()
locationAnswer={index:10}
say('ここは？')
assert.match(utterance.text,/藤武神社の近く/)
assert.deepEqual(focused,[10])
assert.equal(utterance.speechEnd,123)
finish()
locationAnswer={text:'5番と6番、どちらを聞きますか？'}
say('ここはどこですか')
assert.match(utterance.text,/どちら/)
assert.deepEqual(focused,[10])
finish()
say('6番')
assert.deepEqual(focused,[5])
finish()
locationAnswer={text:'今は位置を絞り込めません。'}
callbacks.ask('個々は',123,'ココワ')
assert.match(utterance.text,/位置を絞り込めません/)
finish()
say('ここをもっと詳しく')
assert.doesNotMatch(utterance.text,/位置を絞り込めません/)
finish()
locationAnswer=null
say('城の守り')
assert.equal(utterance.speechEnd,123)
finish()
say('誰が築いたの？')
const previous=utterance
el('list').children[3].click()
previous.done()
assert(!listening&&utterance!==previous)
finish()
replay()
assert(!listening)
replay() // Stop this playback early, preserving the voice conversation.
assert(listening&&!utterance)
say('これはテスト用の未知の質問です')
assert(search&&!listening&&!el('search-progress').hidden)
el('stop-search').click()
assert(!search&&listening)
say('これはテスト用の未知の質問です')
search([])
finish()
defer=true
say('誰が築いたの？')
const pending=rewriting
rewriting=null
pending.apply('武田勝頼です。')
finish()
defer=false
el('sound').click()
say('いつ築いたの？')
assert(!utterance&&listening)
el('sound').click()
finish()

// Late callbacks must neither reopen a stopped mic nor affect a new session.
replay()
const interrupted=utterance
end()
assert(!continuous&&!listening)
begin()
assert(listening&&!utterance)
replay()
interrupted.done()
assert(!listening&&utterance)
finish()
for(const leave of [
  ()=>el('input').focus(),()=>el('choose-voice').click(),()=>el('help').click(),
  ()=>{doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));doc.hidden=false},
  ()=>events.dispatchEvent(new Event('pagehide')),()=>utterance.error('試験'),
  ()=>utterance.controls(),()=>el('all').click()
]){
  if(!continuous)begin()
  if(!utterance)replay()
  const last=utterance
  leave()
  last.done()
  assert(!continuous&&!listening,String(leave))
}
el('voice-panel').hidden=true
field.arrive(0)
assert.equal(el('title').textContent,'本丸')
assert(utterance)
field.stopAudio()
assert(!utterance)
field.arrive(1)
el('list').children[2].click()
field.stopAudio()
assert(utterance,'End GPS must not interrupt a manually selected guide')
finish()
console.log('App conversation OK: one-shot, automatic turns, playback, search, rewrite, mute, restart, lifecycle')
