// Run the same classic scripts as the browser, with no network, storage or model.
// Each visit gets a fresh tab. All public pin numbers are 1-based, replies are 0-based.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,createContext} from 'node:vm'

const scripts=['points','dialogue','qwen/phrases','tour-stories','topic-questions','tour','conversation'].map(name=>{
  const filename='../dist/'+name+'.js'
  return new Script(readFileSync(new URL(filename,import.meta.url),'utf8'),{filename})
})
const requests={
  history:'歴史が好き',
  terrain:'地形に興味がある',
  defense:'城の守りを中心に',
  excavation:'発掘の話を聞きたい',
  scenery:'景色を見たい'
}
function visit(){
  const box=createContext({})
  box.window=box
  for(const script of scripts)script.runInContext(box)
  const tour=box.makeConversation({guide:box.guide,phrases:box.shinpuPhrases})
  function ask(text){
    const {reply}=tour.plan(text)
    assert(reply?.text?.trim(),'Expected a local reply to '+text)
    assert.doesNotMatch(reply.text,/undefined|NaN|\[object Object\]|手元の資料で確認できません/)
    assert(Number.isInteger(reply.index)&&reply.index>=-1&&reply.index<box.points.length)
    return reply
  }
  return {tour,ask,points:box.points,stories:box.shinpuStories,guide:box.guide,questions:box.shinpuQuestions}
}
const failures=[]
let count=0
function check(label,fn){
  try{fn();count++}catch(e){failures.push(label+' — '+e.message)}
}

check('Every themed stop names a real pin and links to an applicable card',()=>{
  const {stories,guide,points}=visit()
  const keys=new Set(guide.documents.map(d=>d.loc+'.'+d.key))
  const seen=new Set()
  for(const {pin,theme,key,text,invite} of stories){
    assert(Object.hasOwn(requests,theme),theme)
    const name=points[pin-1]?.name
    assert(name && text.includes(name) && invite.includes(name),theme+' / '+pin)
    assert(keys.has(key),key)
    assert(key.startsWith('0.')||key.startsWith(pin+'.'),key+' / '+pin)
    assert(!seen.has(theme+'.'+pin),'Duplicate story for '+theme+' / '+pin)
    seen.add(theme+'.'+pin)
  }
  for(let pin=1;pin<=points.length;pin++)assert(stories.some(s=>s.pin===pin),'Missing pin '+pin)
})

check('Discovery prompts refer to unique existing cards',()=>{
  const {questions,guide}=visit()
  const keys=guide.documents.map(d=>d.loc+'.'+d.key)
  assert.equal(Object.keys(questions).length,keys.length)
  assert.equal(new Set(Object.values(questions)).size,keys.length)
  for(const k of keys)assert(questions[k]?.trim(),k)
})

check('Every question opens the intended guide card at its own location',()=>{
  for(const doc of visit().guide.documents){
    const {tour,ask,questions}=visit()
    if(doc.loc)tour.select(doc.loc-1)
    const q=questions[doc.loc+'.'+doc.key]
    assert.equal(ask(q).source,doc.text,q)
  }
})
check('Starter buttons work without a pin',()=>{
  const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8')
  for(const [id,key] of [['stay','0.duration'],['moat','6.intro']]){
    const {ask,guide,questions}=visit()
    assert(html.includes('id="start-'+id+'" type="button">'+questions[key]+'</button>'))
    assert.equal(ask(questions[key]).source,guide.documents.find(d=>d.loc+'.'+d.key===key).text)
  }
})
check('A follow-up reveals a detail only on request, then offers a different pin',()=>{
  const {tour,ask,questions}=visit()
  const first=tour.select(0)
  assert(first.suggestions.includes(questions['1.detail']))
  const gate=ask(questions['1.detail'])
  assert.match(gate.text,/石/)
  assert.doesNotMatch(gate.text,/センチ/)
  assert(gate.suggestions.includes('その石、大きい？'))
  const size=ask('その石、大きい？')
  assert.match(size.text,/60センチ/)
  assert(!size.suggestions.includes(questions['1.detail']))
  assert(size.suggestions.includes('次のおすすめは？'))
  const proposal=ask('次のおすすめは？')
  assert.equal(proposal.index,0)
  assert.match(proposal.text,/乾門/)
  assert.equal(ask('行ってみたい').index,9)
})
check('Quiet visits retain optional questions without spoken invitations',()=>{
  const {tour,ask,questions}=visit()
  ask('説明だけ')
  for(const turn of [0,questions['1.detail'],'その石、大きい？',3]){
    const r=typeof turn==='number'?tour.select(turn):ask(turn)
    assert(!r.prompt)
    assert(r.suggestions.length)
    assert.equal(ask('もう一度').text,r.text)
  }
})

for(const [theme,request] of Object.entries(requests)){
  check(theme+' / accept, replay and move on',()=>{
    const {ask,tour,points,stories}=visit()
    assert.equal(tour.interest,'')
    const first=ask(request)
    assert.equal(tour.interest,theme)
    const destinations=stories.filter(s=>s.theme===theme)
    assert(destinations.some(s=>s.pin===first.index+1),'Unrelated first stop')
    const invitation=ask('次のおすすめは？')
    assert.equal(invitation.index,first.index,'A suggestion must not move the map')
    assert.equal(ask('もう一度').text,invitation.text)
    const second=ask('行ってみたい')
    assert.notEqual(second.index,first.index)
    assert(destinations.some(s=>s.pin===second.index+1),'Unrelated second stop')
    assert(invitation.text.includes(points[second.index].name),'Arrived at a different pin')
    assert.equal(ask('もう一度').text,second.text)
    const another=ask('次のおすすめは？')
    assert.equal(another.index,second.index)
    const third=ask('行ってみたい')
    assert(another.text.includes(points[third.index].name))
    assert.equal(new Set([first.index,second.index,third.index]).size,3,'Suggested an already visited pin')
  })
}
check('Repeated history questions reveal an implicit interest',()=>{
  const {ask,tour}=visit()
  assert.match(ask('誰が築いたの？').text,/勝頼/)
  assert.equal(tour.interest,'','One question should not establish a preference')
  assert.match(ask('いつ築いたの？').text,/1581年|天正/)
  assert.match(ask('どのくらい住んでいたの？').text,/70日|七十日/)
  assert.equal(tour.interest,'history')
  ask('景色を見たい')
  assert.equal(tour.interest,'scenery','An explicit request must override a guess')
})
check('Excavation questions across different pins inform the next visit',()=>{
  const {ask,tour,stories}=visit()
  tour.select(0)
  assert.match(ask('何が見つかったの？').text,/石/)
  assert.match(ask('乾門では何が見つかったの？').text,/石|木|釘/)
  assert.equal(tour.interest,'excavation')
  assert.equal(ask('次のおすすめは？').index,9)
  const next=ask('行ってみたい')
  assert(![0,9].includes(next.index),'Returned to an already visited gate')
  assert(stories.some(s=>s.theme==='excavation'&&s.pin===next.index+1))
})
check('Switching interests changes how the same pin is described',()=>{
  const {tour,ask}=visit()
  tour.select(0)
  const history=ask(requests.history)
  assert.equal(history.index,0)
  assert.match(history.text,/勝頼|1581年|天正/)
  const dig=ask(requests.excavation)
  assert.equal(tour.interest,'excavation')
  assert.equal(dig.index,0)
  assert.match(dig.text,/石|発掘|柱/)
  assert.notEqual(dig.text,history.text)
  assert.match(ask('その石は大きい？').text,/60センチ|六十センチ/)
})
check('Replaced proposals, decline and direct navigation',()=>{
  const {ask,points}=visit()
  const start=ask(requests.history)
  const proposal=ask('次のおすすめは？')
  const replacement=ask('ほかの候補')
  assert.equal(replacement.index,start.index)
  const accepted=ask('行ってみたい')
  assert.notEqual(accepted.index,start.index)
  assert(replacement.text.includes(points[accepted.index].name))
  assert(!proposal.text.includes(points[accepted.index].name),'Alternative reused the old destination')
  const next=ask('次のおすすめは？')
  assert.equal(ask('今はいい').index,next.index)
  assert.equal(ask('4番').index,3)
})
check('A specific question supersedes a pending invitation',()=>{
  const {ask}=visit()
  ask(requests.history)
  ask('次のおすすめは？')
  const depth=ask('6番はどのくらい深い？')
  assert.equal(depth.index,5)
  assert.match(depth.text,/10メートル|十メートル/)
  assert.match(ask('水はあったの？').text,/空堀/)
  ask('次のおすすめは？')
  assert.equal(ask('東三の丸を見たい').index,12)
})
check('No cross-tab interest and reset clears an active trip',()=>{
  const {ask,tour}=visit()
  ask(requests.terrain)
  ask('次のおすすめは？')
  assert.equal(visit().tour.interest,'')
  ask('案内をリセット')
  assert.equal(tour.interest,'')
  const selected=ask('4番を教えて')
  assert.equal(selected.index,3)
  assert.equal(ask('もう一度').text,selected.text)
})
assert.deepEqual(failures,[])
console.log(count+' adaptive guide checks OK: stories, five interests, proposals, choice changes, redirects and reset')
