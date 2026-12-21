// Numbered voice commands should use the same tour and map navigation as a tap.
// Supply recognizer text and kana directly so the suite needs no mic or model.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,createContext} from 'node:vm'

const scripts=['points','dialogue','qwen/phrases','tour-stories','topic-questions','tour','conversation'].map(name=>{
  const filename='../dist/'+name+'.js'
  return new Script(readFileSync(new URL(filename,import.meta.url),'utf8'),{filename})
})
function visit(){
  const box=createContext({})
  box.window=box
  for(const script of scripts)script.runInContext(box)
  const tour=box.makeConversation({guide:box.guide,phrases:box.shinpuPhrases})
  function ask(text,kana=''){
    const {reply}=tour.plan(text,kana)
    assert(reply?.text?.trim(),'Expected immediate reply to '+text)
    return reply
  }
  return {tour,ask,box}
}
const failures=[]
let count=0
function check(label,fn){
  try{fn();count++}catch(e){failures.push(label+' — '+e.message)}
}
function command(n,text,kana='',begin=false){
  check((begin?'opening / ':'')+text,()=>{
    const {tour,ask,box}=visit()
    if(begin)tour.begin()
    const r=ask(text,kana)
    assert.equal(r.index,n-1)
    assert.equal(r.targeted,true)
    assert.equal(r.source||r.text,box.points[n-1].intro)
    assert(r.suggestions.length)
  })
}
const kanji='一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五'.split(' ')
for(let n=1;n<=15;n++){
  command(n,String(n))
  command(n,n+'番！')
  command(n,kanji[n-1]+'番。')
}
for(const args of [
  [14,'番号14番'],[4,'4番の解説を聞きたい'],[9,'十番を見せて','キュウバンヲミセテ'],
  [10,'十番を見せて','ジュウバンヲミセテ'],[9,'中盤に移動して。','チュウバンニイドウシテ'],
  [4,'よんばん'],[14,'じゅうよんばん'],[15,'じゅうごばん'],[15,'１５番を見せて。'],[9,'キューバン！','キューバン'],
  [9,'吸盤','キューバン'],[6,'６番を教えて。'],[10,'十番に移動して。'],
  [8,'八番まで移動して。'],[12,'12番を見せて。'],[14,'14番の場所は？'],
  [2,'二番の説明をお願い。'],[3,'3番に行きたい！'],[5,'ごばんは何？'],
  [7,'7番を案内して。'],[9,'9番について教えて。'],[11,'11番のピン。'],
  [13,'13番の説明！'],[14,'14番を開いて。'],
  [13,'13分！','ジュウサンン'],[4,'ピン番号よ！','ピンバンゴウヨン'],[10,'7番から10番へ行って'],
  [1,'一番！','イチバン',true],[2,'2番。','ニバン',true]
])command(...args)

check('eleven and one do not collide',()=>{
  const {ask}=visit()
  assert.equal(ask('十一番の見どころは？').index,10)
  assert.match(ask('十番の名前の由来は？').text,/北西/)
})
check('well diameter and excavation findings are never interchanged',()=>{
  const {ask}=visit()
  const well=ask('井戸跡は何番？')
  assert.equal(well.index,14)
  assert.match(well.text,/15番/)
  assert.match(ask('15番の直径は何メートル？').text,/25メートル/)
  const depth=ask('十五番の深さは？')
  assert.equal(depth.index,14)
  assert.match(depth.text,/4メートル.*底.*(?:届|たどり着|見え).*ません/)
  assert.doesNotMatch(depth.text,/深さは4メートル|25メートル/)
})
check('numbered comparisons use terrain elevations when loaded',()=>{
  const {ask,box}=visit()
  box.points[0].elevation=524
  box.points[1].elevation=518
  const r=ask('1番と2番の高低差は？')
  assert.match(r.text,/6メートル/)
  assert.deepEqual(Array.from(r.pair),[0,1])
})
check('cancelling a targeted search keeps the last selected pin',()=>{
  const {tour,ask}=visit()
  tour.select(3)
  const plan=tour.plan('6番のくぼみって下をのぞき込んだらどんな感じ？')
  assert.equal(plan.loc,6)
  assert.equal(ask('桝形って何？').index,3)
  const r=tour.finish(tour.plan('6番のくぼみって下をのぞき込んだらどんな感じ？'),[])
  assert.equal(r.index,5)
  assert.equal(r.targeted,true)
  assert.match(ask('水はあったの？').text,/空堀/)
})
check('choice words still address the guide',()=>{
  const {tour,ask}=visit()
  tour.begin()
  assert.match(ask('一つ目').text,/70日/)
})
check('point and reveal after a spoken selection',()=>{
  const {tour,ask}=visit()
  tour.begin()
  assert.match(ask('4番').text,/半円|丸い/)
  assert.deepEqual(Array.from(ask('どこ？').pair||[]).sort(),[3,4])
  assert.match(ask('見えた').text,/丸馬出|左右/)
})
check('a specific question takes priority over the introduction',()=>{
  const {ask}=visit()
  ask('4番')
  const r=ask('6番はどのくらい深い？','ロクバンワドノクライフカイ？')
  assert.equal(r.index,5)
  assert.equal(r.targeted,true)
  assert.match(r.text,/10メートル|十メートル/)
})
check('a question with two numbered locations',()=>{
  const {ask}=visit()
  const r=ask('4番と10番の違いは？','ヨンバントジュウバンノチガイワ？')
  assert.deepEqual(Array.from(r.pair||[]).sort(),[3,9])
  assert.match(r.text,/大手門/)
  assert.match(r.text,/乾門/)
})
check('semantic search follows the requested pin',()=>{
  const {tour,box}=visit()
  tour.select(3)
  const plan=tour.plan('6番のくぼみって下をのぞき込んだらどんな感じ？')
  assert.equal(plan.loc,6)
  assert.match(plan.query,/三日月堀/)
  const id=key=>box.guide.documents.findIndex(d=>d.loc===6&&d.key===key)
  const r=tour.finish(plan,[{id:id('detail'),score:0.99},{id:id('why'),score:0.8}])
  assert.equal(r.index,5)
  assert.equal(r.targeted,true)
  assert.match(r.text,/10メートル|十メートル/)
})
for(const text of ['16番','一番の見どころは？','一番高いところは？','70日','13分']){
  check('no false move / '+text,()=>{
    const {tour}=visit()
    tour.select(3)
    const {reply,loc}=tour.plan(text)
    assert.equal(reply?reply.index+1:loc,4)
  })
}
check('repeat and proper names',()=>{
  const {tour,ask}=visit()
  const initial=tour.select(3)
  assert.equal(ask('もう1回').text,initial.text)
  const r=ask('二の丸')
  assert.equal(r.index,1)
  assert.match(r.text,/二の丸|本丸の西/)
})
assert.deepEqual(failures,[])
console.log(count+' numbered pin tests OK: 1–15, kana, opening choices, follow-ups, comparison, search, non-commands')
