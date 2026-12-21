// Exercise a visitor's side of a multi-turn visit. No network or model required.
// Each pin's suggested replies should work even before a model has loaded.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,createContext} from 'node:vm'

const scripts=['points','dialogue','qwen/phrases','tour-stories','topic-questions','tour','conversation'].map(name=>{
  const filename='../dist/'+name+'.js'
  return new Script(readFileSync(new URL(filename,import.meta.url),'utf8'),{filename})
})
function visit(pin=0,trail=null){
  const box=createContext({})
  box.window=box
  for(const script of scripts)script.runInContext(box)
  assert.equal(box.points.length,15)
  const tour=box.makeConversation({guide:box.guide,phrases:box.shinpuPhrases,currentTrail:()=>trail})
  const first=pin?tour.select(pin-1):null
  function ask(text){
    const {reply}=tour.plan(text)
    assert(reply,'Unexpected search for '+text)
    assert(reply.text?.trim(),'Missing response for '+text)
    assert.doesNotMatch(reply.text,/undefined|NaN|\[object Object\]/)
    assert(Number.isInteger(reply.index)&&reply.index>=-1&&reply.index<box.points.length)
    return reply
  }
  return {tour,first,ask}
}

const errors=[]
{
  const {ask}=visit(1)
  assert.equal(ask('散策路を見せて').trail,'loop')
  assert.equal(ask('本丸への近道は？').trail,'short')
  assert.equal(ask('もう一度').replay,true)
  assert.match(ask('井戸跡は何番？').text,/15番/)
  assert.match(ask('この散策路は通ってもいい？').text,/現地の案内表示/)
}
{
  const {ask}=visit()
  for(const q of ['藤武神社への階段からのルートは無いかな？','石段のコースを見せて',
      '階段からのルートを見せて','藤武神社の石段から','赤い鳥居からのコースは？']){
    const r=ask(q)
    assert.equal(r.trail,'stairs')
    assert.match(r.text,/249段.*乾門.*600メートル.*未確認/)
  }
  assert.match(ask('今、石段を上ってもいい？').text,/現地の案内表示/)
  assert.equal(ask('藤武神社を見たい').index,10)
  assert.match(ask('石段は何段？').text,/249段.*おみこし/)
  assert.match(ask('勝頼も石段を上ったの？').text,/勝頼の時代.*ありません/)
  assert.doesNotMatch(visit(11,'loop').first.text,/249段/)
  for(const choice of visit(11,'stairs').first.suggestions){
    const {first,ask}=visit(11,'stairs')
    assert.equal(first.view,'stairs')
    assert.match(first.text,/249段.*勝頼も/)
    assert.match(first.source,/249段/)
    const answer=ask(choice)
    assert.match(answer.text,/勝頼の時代.*お参り/)
    assert.equal(ask('もう一度').text,answer.text)
    assert.match(ask('何段あるの？').text,/249段/)
    assert.equal(ask('本丸を見たい').index,0)
  }
}
function check(name,fn){
  try{fn()}catch(error){errors.push(name+' — '+error.message)}
}
let buttons=0
for(let pin=1;pin<=15;pin++){
  const {first}=visit(pin)
  assert.equal(first.index,pin-1)
  assert(first.text.trim()&&first.suggestions.length>0)
  assert.equal(new Set(first.suggestions).size,first.suggestions.length)
  for(const choice of first.suggestions){
    check(pin+' / '+choice,()=>{
      assert(choice.trim())
      const {ask}=visit(pin)
      const response=ask(choice)
      assert.doesNotMatch(response.text,/手元の資料で確認できません|どちらのお話ですか/)
      if(choice==='もう一度')assert.equal(response.text,first.text)
      else assert.notEqual(response.text,first.text)
      buttons++
    })
  }
}
check('Point out the mound, then explain it',()=>{
  const {first,ask}=visit(4)
  assert.match(first.text,/半円|丸い/)
  const pointer=ask('どこ？')
  assert.deepEqual(Array.from(pointer.pair||[]).sort(),[3,4])
  const answer=ask('見えた')
  assert.match(answer.text,/丸馬出|左右/)
  assert.equal(ask('もう一度').text,answer.text)
})
check('A specific question takes precedence over the guide’s prompt',()=>{
  const {ask}=visit(4)
  assert.match(ask('桝形って何？').text,/四角|土の壁/)
})
check('Well interpretation, rainwater, location, and unsupported claims',()=>{
  const {first,ask}=visit(15)
  assert.match(first.text,/井戸の跡と考え/)
  assert.match(ask('教えて').text,/雨水.*斜面/)
  assert.match(ask('いどのあとはどこにある？').text,/乾門.*二の丸|二の丸.*乾門/)
  assert.match(ask('今も水がある？').text,/確認できません/)
  assert.match(ask('この水は飲める？').text,/確認できません/)
  assert.match(ask('誰がこの井戸を掘ったの？').text,/確認できません/)
  assert.match(ask('井戸の中に降りていい？').text,/現地の案内表示/)
  assert.match(ask('お城はいつ築かれたの？').text,/1581年/)
})
check('Stone dimensions, not enclosure dimensions',()=>{
  const {ask}=visit(1)
  assert.match(ask('何が見つかったの？').text,/石/)
  const stone=ask('その石は大きい？')
  assert.match(stone.text,/60センチ|六十センチ/)
  assert.doesNotMatch(stone.text,/90メートル|150メートル/)
  assert.equal(ask('もう一度').text,stone.text)
})
check('Duration follows the person being discussed',()=>{
  const {ask}=visit()
  assert.match(ask('家康は？').text,/家康|本陣/)
  assert.doesNotMatch(ask('その人はどれくらい住んだの？').text,/70日|七十日|勝頼がここで/)
})
check('An emotional reaction should not trigger another question',()=>{
  const {ask}=visit()
  assert.match(ask('勝頼の最期は？').text,/自害|田野|3月11日/)
  const response=ask('悲しいね')
  assert.doesNotMatch(response.text,/手元の資料|確認できません|分かりません|[?？]|でしょうか。|ますか。/)
})
check('Moving to a new pin clears the previous question',()=>{
  const {tour,ask}=visit(4)
  tour.select(0)
  assert.match(ask('何が見つかったの？').text,/石/)
  tour.overview()
  assert.equal(ask('誰が築いたの？').index,-1)
})
check('Hands-free greeting, history, explanation and change of subject',()=>{
  const {tour,ask}=visit()
  assert.match(tour.begin().text,/勝頼.*守り/)
  assert.match(ask('かつよりの話！').text,/70日/)
  assert.equal(tour.begin(),null)
  assert.match(ask('なぜ？').text,/織田/)
  assert.match(ask('その後の城は？').text,/家康/)
  assert.match(ask('勝頼がいた頃は？').text,/70日/)
})
check('Hands-free short replies, pointing and redirection',()=>{
  const {tour,ask}=visit()
  tour.begin()
  assert.match(ask('まもり').text,/大手門/)
  assert.match(ask('どこ？').text,/5番/)
  assert.match(ask('うん、見えた').text,/丸馬出/)
  assert.match(ask('ここから富士山見える？').text,/富士山/)
  assert.match(ask('反対側には？').text,/八ヶ岳/)
})
check('Opt out of prompts and start over',()=>{
  const {tour,ask}=visit(4)
  ask('説明だけ')
  tour.overview()
  assert.equal(tour.begin(),null)
  assert.doesNotMatch(tour.select(3).text,/見えますか/)
  assert.match(ask('質問して').text,/守り/)
})
check('Factual response to a new question while waiting for a guess',()=>{
  const {ask}=visit()
  assert.match(ask('誰が作ったの？').text,/だと思いますか/)
  assert.match(ask('じゃあ何年くらい住んだ？').text,/70日/)
  assert.match(ask('どうしてそんなに短いの？').text,/織田/)
})
check('Listening from the path does not require visiting a marker',()=>{
  const {ask}=visit(6)
  assert.match(ask('乙女坂は車椅子でも通れますか？').text,/乙女坂.*確認できていません/)
  for(const q of ['ピンまで行く必要がある？','5番の場所に行かないとだめ？','現地にいかなくても案内が聞ける？']){
    const r=ask(q)
    assert.match(r.text,/ピンまで行く必要はありません.*番号/)
    assert.equal(r.index,5)
    assert(!r.targeted&&!r.source)
  }
  assert.match(ask('6番はどのくらい深い？').text,/10メートル/)
})
check('Visitor access questions precede search, map navigation and invitations',()=>{
  const {ask}=visit(4)
  const proposal=ask('次のおすすめは？')
  assert(proposal.suggestions.includes('地図で見る'))
  assert(!proposal.suggestions.includes('行ってみたい'))
  for(const q of ['ここは入れる？','立入禁止？','立ち入り禁止ですか？','ピンのある場所には入れない','今、勝頼をまつる神社に入れますか？','三日月堀の中を歩いていい？','5番から6番まで通れる？','どうやって入るの？','ここを見学できますか？']){
    const r=ask(q)
    assert.match(r.text,/確認できません.*現地の案内表示.*番号/,q)
    assert.equal(r.index,3)
    assert(!r.targeted&&!r.source&&!r.prompt)
  }
  assert.equal(ask('6番に行きたい').index,5)
})
check('Historical gate use and map suggestions are still available',()=>{
  const {ask}=visit(4)
  assert.match(ask('当時はどうやって入るの？').text,/丸馬出/)
  assert.match(visit(4).ask('敵はどこから入るの？').text,/左右/)
  assert.match(ask('何年に勝頼が城に入ったの？').text,/1581年/)
  const suggestion=ask('次のおすすめは？')
  const where=ask('何番？')
  assert.match(where.text,/地図で見てみますか/)
  assert.notEqual(ask('地図で見る').index,suggestion.index)
})
assert.deepEqual(errors,[])
console.log('15 pins, '+buttons+' initial choices, pointing, direct questions, references, replay, emotion and reset OK')
