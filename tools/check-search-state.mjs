// Control worker delivery to check overlap, cancellation and load failure.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const workers=[],answers=[],progress=[]
class Stub {
  posts=[]
  constructor(){workers.push(this)}
  postMessage(data){this.posts.push(data)}
  emit(data){this.onmessage({data})}
  terminate(){this.dead=true}
}
const box=vm.createContext({Worker:Stub,setTimeout,clearTimeout})
box.window=box
for(const name of ['points','dialogue','semantic']){
  vm.runInContext(readFileSync(new URL('../dist/'+name+'.js',import.meta.url),'utf8'),box)
}
const {guide,points}=box
const opts={names:points.map(p=>p.name),docs:guide.documents,
  report:()=>{},waiting:msg=>progress.push(msg)}
const service=box.makeSearch(opts)
function submit(q){
  const p=guide.plan(q)
  assert(p.searchable)
  service.run(q,p.loc,cards=>answers.push(guide.finish(p,cards)))
}
guide.select(0)
assert.match(guide.plan('誰が築いたの？').reply.text,/勝頼/)
assert.equal(workers.length,0)
guide.select(0)
service.prepare()
submit('大手門の中の四角いのは何？')
assert.equal(workers.length,1)
const [w]=workers
assert.equal(w.posts[0].type,'init')
w.emit({type:'progress',loaded:1,total:2})
assert.match(progress.at(-1),/50%/)
service.cancel()
assert.equal(guide.ask('もう一度').text,points[0].intro)
w.emit({type:'ready'})
assert.equal(w.posts.length,1)
guide.select(3)
submit('門の中の四角いのは何？')
const first=w.posts.at(-1)
assert.equal(first.loc,4)
assert.equal(first.type,'query')
service.cancel()
guide.select(4)
submit('ここから山が見えたりする？')
const second=w.posts.at(-1)
assert.equal(second.loc,5)
const matches=[{id:opts.docs.findIndex(d=>d.loc===5&&d.key==='detail'),score:.95},{id:0,score:.9}]
w.emit({type:'match',id:first.id,matches})
assert.equal(answers.length,0)
w.emit({type:'match',id:second.id,matches})
assert.equal(answers[0].text,points[4].detail)
assert.equal(guide.plan('もう一度').reply.text,points[4].detail)
submit('ここから山が見えたりする？')
w.onerror()
assert(w.dead)
assert.match(answers[1].text,/確認できません/)
submit('ここから山が見えたりする？')
assert.equal(workers.length,1)
assert.match(answers[2].text,/確認できません/)
assert.match(guide.plan('誰が築いたの？').reply.text,/勝頼/)
guide.overview()
assert.equal(guide.plan('このお城を作らせた武将は？').loc,0)
console.log('On-demand load, pin change, stale results, speech replay, failure and fallback OK')
