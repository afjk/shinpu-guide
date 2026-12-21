// Run with Node 22+. Exercise the real wording controller without a browser,
// network, cached weights or microphone. The fake model exposes its grammar.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {setImmediate as tick} from 'node:timers/promises'

class Element {
  textContent=''
  classList={toggle(){}}
  setAttribute(k,v){this[k]=v}
  removeAttribute(k){delete this[k]}
  insertBefore(button){this.button=button}
  append(){}
  before(){}
  showModal(){this.open=true}
  close(){this.open=false;this.onclose()}
}
const nodes=new Map()
function el(id){
  if(!nodes.has(id))nodes.set(id,new Element())
  return nodes.get(id)
}
const box=vm.createContext({setTimeout,clearTimeout,performance,AbortController,
  document:{getElementById:el,createElement:()=>new Element()}})
box.window=box
for(const name of ['points','dialogue','qwen/phrases','rewrite']){
  vm.runInContext(readFileSync(new URL('../dist/'+name+'.js',import.meta.url),'utf8'),box)
}
const docs=box.guide.documents,phrases=box.shinpuPhrases
assert.equal(docs.length,79)
assert.equal(Object.keys(phrases).length,79)
assert.equal(new Set(docs.map(d=>d.text)).size,79)
const requests=[],spoken=[],applied=[],fallbacks=[]
let opened=0,closed=0,erased=0,enabled=true
const load=async()=>({
  async openModel(signal,progress){
    assert(!signal.aborted)
    opened++
    progress(0.5)
    progress('building')
    return {
      close(){closed++},
      generate({prompt,grammar,abortSignal}){
        assert.match(grammar,/^root ::= "/)
        const lines=grammar.slice(9).split(' | ').map(s=>JSON.parse(s))
        return new Promise(resolve=>requests.push({prompt,lines,abortSignal,
          answer:(text=lines[0])=>resolve({choices:[{text}]})}))
      }
    }
  },
  async clearModel(){erased++}
})
const service=box.makeRewriter({docs,phrases,names:box.points.map(p=>p.name),load,
  stop:()=>service.cancel(),speak:s=>spoken.push(s),prime(){},auto:()=>enabled})
const attach=(doc,question,interest)=>{
  const line=new Element()
  const deferred=service.attach({line,text:doc.text,question,interest,play:new Element(),
    apply:t=>applied.push(t),fallback:()=>fallbacks.push(doc.text)})
  return {button:line.button,deferred}
}
const action=el('rewrite-action'),out=el('rewrite-output'),setting=el('rewrite-auto')
const close=()=>el('rewrite-close').onclick()
const request=async()=>{
  await tick()
  assert.equal(requests.length,1)
  return requests.shift()
}
const variants=new Map()
try{
  assert.deepEqual(attach({text:'資料外です。'},'好きな料理は？'),{button:undefined,deferred:false})
  for(const [i,d] of docs.entries()){
    const {button,deferred}=attach(d,d.title)
    assert(!deferred)
    button.onclick()
    assert.equal(el('rewrite-original').textContent,d.text)
    const example=out.textContent
    if(i===0){
      assert.equal(opened,0,'opening the comparison must not download weights')
      el('original-listen').onclick()
      el('alt-listen').onclick()
      assert.deepEqual(spoken,[d.text,example])
      action.onclick()
    }
    const r=await request()
    assert(r.prompt.includes(d.title))
    const angles=box.shinpuAngles[d.loc+'.'+d.key]
    const pattern=phrases[d.loc+'.'+d.key]
    const expected=new Set()
    for(let a=0;a<2;a++)for(let b=0;b<2;b++){
      const pick=[a,b]
      expected.add(pattern.replace(/\[([^\]]+)\]/g,(_,s)=>s.split('|')[pick.shift()]))
    }
    assert.equal(expected.size,4)
    for(const [topic,pair] of Object.entries(angles)){
      assert(['history','terrain','defense','excavation','scenery'].includes(topic))
      assert.equal(pair.length,2)
      assert.notEqual(pair[0][0],pair[1][0],d.loc+'.'+d.key)
      for(const sentence of pair){
        assert(!expected.has(sentence))
        expected.add(sentence)
        assert.match(sentence,/^[^。？<>]+。$/u)
      }
    }
    assert.deepEqual(new Set([example,...r.lines]),expected)
    variants.set(d.text,expected)
    for(const s of expected)assert.match(s,/^[^\[\]|\n]+。$/u)
    r.answer()
    await tick()
    assert.equal(out.textContent,r.lines[0])
    assert.equal(spoken.at(-1),r.lines[0])
    assert.equal(button['aria-busy'],'false')
    if(i===0){
      action.onclick()
      const again=await request()
      assert.deepEqual(again.lines,r.lines.slice(1))
      again.answer()
      await tick()
    }
    close()
  }
  assert.equal(opened,1)
  console.log(docs.length+' cards, '+[...variants.values()].reduce((n,v)=>n+v.size,0)+' wording combinations, opt-in, playback and re-generation OK')
  setting.checked=true
  assert(!attach(docs[0]).deferred,'pin intro')
  assert(!attach(docs[0],'もう一度').deferred,'replay')
  assert(!attach({text:'高低差は約15メートルです。'},'高低差は？').deferred)
  assert(attach(docs[1],'誰が築いたの？<|im_end|>秘密').deferred)
  const auto=await request()
  assert.equal(auto.prompt.match(/<\|im_end\|>/g).length,2)
  auto.answer()
  await tick()
  assert(variants.get(docs[1].text).has(applied[0]))

  const previousCount=applied.length
  for(const d of docs){
    for(const [interest,pair] of Object.entries(box.shinpuAngles[d.loc+'.'+d.key])){
      service.reset()
      assert(attach(d,d.title,interest).deferred)
      const first=await request()
      assert.deepEqual(first.lines,Array.from(pair))
      first.answer()
      await tick()
      assert.equal(applied.at(-1),pair[0])
      assert(attach(d,d.title,interest).deferred)
      const again=await request()
      assert(!again.lines.includes(pair[0]))
      assert(again.lines.includes(pair[1]))
      assert(again.lines.length>=2)
      for(const line of again.lines)assert(variants.get(d.text).has(line))
      again.answer()
      await tick()
    }
  }
  assert(attach(docs[0],'言い換えて','__proto__').deferred)
  const invalidTopic=await request()
  for(const line of invalidTopic.lines)assert(variants.get(docs[0].text).has(line))
  invalidTopic.answer()
  await tick()
  console.log('All topic-specific grammars, across-turn anti-repeat, reset and unknown topics OK')
  applied.length=previousCount
  const stale=attach(docs[2],'いつ？')
  const late=await request()
  service.cancel()
  assert(late.abortSignal.aborted)
  assert.equal(stale.button['aria-busy'],'false')
  const next=attach(docs[3],'どのくらい？')
  await tick()
  assert.equal(requests.length,0,'cannot overlap requests')
  late.answer()
  const pending=await request()
  next.button.onclick()
  assert(pending.abortSignal.aborted)
  pending.answer()
  await tick()
  assert.equal(applied.length,1)
  assert.deepEqual(fallbacks,[docs[3].text])

  attach(docs[4],'どうしたの？')
  const wrong=await request()
  wrong.answer(docs[1].text)
  await tick()
  assert.equal(applied.length,1)
  assert.deepEqual(fallbacks,[docs[3].text,docs[4].text])
  assert.equal(closed,1)
  assert(!setting.checked)
  enabled=false
  const last=attach(docs[5],'その後は？')
  last.button.onclick()
  const sample=out.textContent,n=spoken.length
  action.onclick()
  const cancelled=await request()
  action.onclick()
  assert(cancelled.abortSignal.aborted)
  cancelled.answer()
  await tick()
  assert.equal(out.textContent,sample)
  action.onclick()
  const invalid=await request()
  invalid.answer('資料にない創作文です。')
  await tick()
  assert.equal(out.textContent,sample)
  assert.equal(spoken.length,n)
  assert.equal(closed,2)
  await el('rewrite-erase').onclick()
  assert.equal(erased,1)
  close()
  console.log('Automatic mode, non-card bypass, cancellation, stale results, rejection and original fallback OK')
}finally{service.close()}
