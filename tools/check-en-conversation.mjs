// English interaction contract. No browser speech APIs, model or network needed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

const box=createContext({guideLang:'en'})
box.window=box
function load(script) {
  const filename='../dist/'+script+'.js'
  runInContext(readFileSync(new URL(filename,import.meta.url),'utf8'),box,{filename})
}
for(const script of ['points','topic-questions','tour-stories','tour','guide-views']) load(script)
const jaKeys=Object.keys(box.shinpuQuestions).sort()
const sources=box.points.map(p=>p.source)
for(const script of ['en-cards','en-conversation']) load(script)
const {englishCards:cards,shinpuQuestions:questions,points}=box
assert.deepEqual(points.map(p=>p.source),sources)
assert.equal(jaKeys.length,79)
assert.deepEqual(Object.keys(questions).sort(),jaKeys)
assert.deepEqual(Object.keys(cards).sort(),jaKeys)
const start=trail=>box.makeEnglishConversation({currentTrail:()=>trail})
let tour=start()
let count=0
const ask=q=>{
  const r=tour.plan(q).reply
  assert(r?.text?.trim(),q)
  assert(Number.isInteger(r.index)&&r.index>=-1&&r.index<points.length,q)
  assert(r.suggestions.length>0,q)
  assert.equal(new Set(r.suggestions).size,r.suggestions.length,q)
  assert.doesNotMatch([r.text,...r.suggestions].join(' '),/[ぁ-ゖァ-ヶ一-龥]|undefined|NaN|\[object Object\]/,q)
  count++
  return r
}
function expect(q,id) {
  const r=ask(q)
  assert.equal(r.source,cards[id],q+' → '+r.text)
  const n=Number(id.split('.')[0])
  if(n) assert.equal(r.index,n-1,q)
  return r
}
for(const id of jaKeys){
  tour=start()
  const r=expect(questions[id],id)
  for(const suggestion of r.suggestions) {
    const reply=ask(suggestion)
    assert(!reply.unknown,suggestion)
  }
}
for(const [i,p] of points.entries()) {
  for(const field of ['intro','detail','why','look']) assert.equal(p[field],cards[(i+1)+'.'+field])
  const first=start().select(i)
  assert.equal(first.source,p.intro)
  assert.equal(first.index,i)
  assert(box.guideView(first).first)
  for(const choice of first.suggestions) {
    tour=start()
    tour.select(i)
    const r=ask(choice)
    assert.notEqual(r.text,first.text)
    assert(!r.unknown,choice)
  }
  const word='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen'.split(' ')[i]
  for(const q of [String(i+1),'#'+(i+1),'show me pin '+word,'tell me about number '+word,p.name,p.kana]) {
    const r=expect(q,(i+1)+'.intro')
    assert.equal(r.targeted,true,q)
  }
}
tour=start()
assert.match(tour.begin().text,/Katsuyori/)
assert.equal(tour.begin(),null)
expect('The first one','0.duration')
expect('Why?','0.end')
expect('And then?','0.fate')
assert.doesNotMatch(ask('How sad').text,/\?/)
expect('Who came after Katsuyori?', '0.later')
assert(ask('How long did he live here?').unknown)
expect('Who built this castle?', '0.who')
expect('When was it built?', '0.when')
expect('How long did he live here?', '0.duration')
expect('Why did he leave?', '0.end')
expect('What happened to him?', '0.fate')
expect('What did Shinpu mean?', '0.name')
expect('Where is this castle located?', '0.where')
expect('Why did they choose this location?', '0.why')
expect('Where can we see Mt. Fuji?', '5.detail')
expect('Show me the main gate', '4.intro')
expect('Who built it?', '0.who')
const r=expect('How deep is number six?', '6.detail')
assert.deepEqual(Array.from(r.pair),[5,4])
assert.equal(box.guideView(r).first.comparePins,false)
assert(box.guideView(r).first.section)
expect('Why is it curved?', '6.why')
expect('Was there any water in it?', '6.intro')
expect('What did they find at pin 10?', '10.detail')
expect('What was it named after?', '10.why')
expect('Who was enshrined here at the Fujitake shrine?', '11.intro')
expect('Who rebuilt it?', '11.detail')
expect('Why is it called Fujitake?', '11.why')
expect('Where is the well?', '15.intro')
expect('How deep is it?', '15.detail')
expect('How wide is it?', '15.look')
expect('How did the water get there?', '15.why')
for(const q of ['Who dug this well?', 'Can you drink the water?', 'Is there still water today?', 'What is the weather in Nirasaki?', 'Where can I park my car?', 'Who is the president of France?'])
  assert(ask(q).unknown,q)
for(const q of ['Can I walk to pin 6?', 'Can we enter the moat?', 'Is the trail open today?', 'Is the loop safe?', 'Can I go down the steps?']){
  assert.match(ask(q).text,/can’t confirm current access/,q)
}
assert.match(ask('Is Otomezaka wheelchair accessible?').text,/can’t confirm/)
assert.match(ask('Did Katsuyori climb the stairs?').text,/weren’t here/)
assert.match(ask('How many steps are there?').text,/249/)
for(const [q,id] of [['Show the loop','loop'],['Show the shortcut','short'],['Show the shrine steps','stairs']]){
  const r=ask(q)
  assert.equal(r.trail,id)
  assert.match(r.text,/unverified/)
  assert.equal(ask('repeat that').text,r.text)
}
tour=start('stairs')
const shrine=tour.select(10)
assert.equal(shrine.view,'stairs')
assert.match(shrine.text,/249/)
assert.match(ask('What number is the well?').text,/15/)
assert.deepEqual(Array.from(ask('Compare 5 and 6').pair),[4,5])
assert.deepEqual(Array.from(ask('Compare pins eight and nine').pair),[7,8])
assert.deepEqual(Array.from(ask('What is the difference between the Main Gate and Northwest Gate?').pair),[3,9])
assert.match(ask('pin sixteen').text,/1 through 15/)
assert.match(ask('show pin 0').text,/1 through 15/)
assert.match(ask('compare pin 3 and pin 4 and pin 5').text,/two places/)
tour.overview()
for(const q of ['1582','10 meters','5 days','two hours','70 days'])
  assert.equal(ask(q).index,-1)
expect('Who built it?', '0.who')
assert.equal(ask('next').targeted,true)
assert(ask('I like archaeology').targeted)
assert.equal(ask('reset').resetInterest,true)
tour=start()
for(const q of ['Where is Tokyo?', 'How big is the moon?', 'When was Takeda Katsuyori born?', 'How long did construction take?', 'Why are cats cute?'])
  assert(ask(q).unknown,q)
tour.select(5)
expect('Yes please', '6.detail')
expect('Tell me more about that', '6.why')
expect('What is a moat?', '0.moat')
expect('Tell me about the main bailey of this castle', '1.intro')
expect('Can you show me the southern entrance please?', '4.intro')
expect('Where did the castle get its name?', '0.name')
assert.match(ask('Is it possible to walk around the moat?').text,/current access/)
points[0].elevation=524
points[1].elevation=518
const comparison=ask('What’s the height difference between 1 and 2?')
assert.match(comparison.text,/6 meters/)
assert.equal(comparison.section,true)
assert.equal(box.guideView(comparison).first.section,true)
assert.equal(ask('Compare 1 and 2').section,false)
assert.equal(ask('Compare the elevations of pin 1 and 2').section,true)
assert.deepEqual(Array.from(comparison.pair),[0,1])
for(const topic of ['history','defenses','archaeology','terrain','views']){
  tour=start()
  assert(ask('Tell me about '+topic).targeted,topic)
  assert(ask('What’s next?').targeted)
}
console.log('English guide, 79 cards, 15 pins and '+count+' turns OK.')
