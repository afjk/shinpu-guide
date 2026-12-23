// Test the actual opt-in, storage, snapshot, clipboard and download handlers.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const source=p=>readFileSync(new URL('../dist/'+p,import.meta.url),'utf8')
const html=source('index.html')
const store=new Map()
let reads=0,writes=0,snapshots=0,clipboard,download
const sessionStorage={
  getItem(k){reads++;return store.get(k)||null},
  setItem(k,v){writes++;store.set(k,v)},
  removeItem(k){store.delete(k)}
}
const sensitive={lat:35.7388,longitude:138.421,text:'PRIVATE',question:'PRIVATE',pcm:new Float32Array([.1]),error:'PRIVATE',url:'PRIVATE',userAgent:'PRIVATE'}
function open(search,storage=sessionStorage){
  const nodes=new Map()
  for(const [tag,key] of html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g))
    nodes.set(key,{hidden:/\bhidden\b/.test(tag),showModal(){this.open=true},close(){this.open=false}})
  function el(id){assert(nodes.has(id),id);return nodes.get(id)}
  const env=vm.createContext({location:{search},sessionStorage:storage,URLSearchParams,Blob,
    confirm:()=>true,clearTimeout(){},setTimeout(){},
    navigator:{clipboard:{async writeText(text){clipboard=text}}},
    document:{hidden:false,getElementById:el,body:{append(){}},
      createElement(){return {click(){assert.match(this.download,/^shinpu-audio-\d+\.json$/)},remove(){}}}},
    URL:{createObjectURL(blob){download=blob;return 'blob:report'}}
  })
  env.window=env
  vm.runInContext(source('audio-log.js'),env)
  const trace=env.makeAudioLog(()=>{snapshots++;return {...sensitive,id:12,clockMs:3100,ctx:'running',continuous:true}})
  return {trace,el,click:id=>el(id).onclick(),report(){
    el('open-report').onclick()
    assert(el('audio-report').open)
    return JSON.parse(el('report-json').value)
  }}
}
for(const query of ['','?feedback=0','?gps=sim','?feedback=true','?audioDebug=1']){
  const ui=open(query)
  assert(ui.el('feedback').hidden)
  assert(!ui.trace)
}
assert.equal(reads+writes,0)
const ui=open('?gps=sim&feedback=1')
assert(!ui.el('feedback').hidden)
ui.trace('PRIVATE',sensitive)
ui.trace('pcm',{...sensitive,ctx:'PRIVATE',peak:0.2,samples:2000,id:'PRIVATE'})
ui.trace('scheduled',{id:12})
ui.click('mark-silent')
assert.equal(snapshots,1)
ui.trace('recover',{id:12})
ui.trace('reset')
ui.trace('mic-route',{...sensitive,session:'playback',continuous:true})
ui.trace('mic-released',{session:'playback',continuous:true})
for(let i=0;i<300;i++)ui.trace('ended',{id:i})
const tab=open('?feedback=1')
const data=tab.report()
assert.equal(data.incidents.length,1)
assert.equal(data.recent.length,240)
assert(!data.recent.some(r=>r.event==='silent'))
const saved=data.incidents[0]
assert.equal(saved.filter(r=>r.event==='silent').length,1)
assert.equal(saved.find(r=>r.event==='silent').clockMs,3100)
assert.deepEqual(saved.slice(0,6).map(r=>r.event),['open','pcm','scheduled','silent','recover','reset'])
assert.equal(saved[1].peak,.2)
assert.equal(saved.find(r=>r.event==='mic-route').session,'playback')
assert.equal(saved.find(r=>r.event==='mic-released').continuous,true)
assert(!/PRIVATE|longitude|35\.7388|138\.421|question|userAgent|"pcm":/.test(JSON.stringify(data)))
await tab.click('report-copy')
tab.click('report-save')
assert.deepEqual(JSON.parse(clipboard),data)
assert.equal(await download.text(),clipboard)
for(let i=0;i<5;i++)tab.click('mark-silent')
assert.equal(tab.report().incidents.length,4)
store.set('unrelated','unchanged')
tab.click('report-clear')
assert.equal(store.size,1)
assert.equal(store.get('unrelated'),'unchanged')
assert.equal(open('?feedback=1').report().incidents.length,0)
const blocked=open('?feedback=1',{getItem(){throw Error()},setItem(){throw Error()}})
blocked.click('mark-silent')
assert.match(blocked.el('feedback-state').textContent,/一時記録/)
assert.equal(blocked.report().incidents.length,1)
assert.match(blocked.el('report-summary').textContent,/再読み込み/)
console.log('Opt-in only, no free-form data, bounded events, reload, memory-only warning, export and erase OK')
