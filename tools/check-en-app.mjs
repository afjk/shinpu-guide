// Load the page's actual classic scripts in order. Stub only device boundaries
// and DOM methods. A Japanese ASR/search/TTS worker must never start in English.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

const source=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8')
const html=source('index.html')
const scripts=Array.from(html.matchAll(/<script src="([^"?]+)/g),m=>m[1])
class Element extends EventTarget {
  dataset={}
  children=[]
  classList={toggle(){}}
  childNodes=[]
  setAttribute(name,value){this[name]=String(value)}
  getAttribute(name){return this[name]}
  toggleAttribute(name,on){this[name]=on}
  append(...kids){this.children.push(...kids)}
  add(child){this.append(child)}
  prepend(child){this.children.unshift(child)}
  remove(){this.removed=true}
  replaceChildren(...kids){this.children=kids}
  get lastElementChild(){return this.children.at(-1)}
  get lastChild(){return this}
  querySelector(selector){return selector==='strong'?this.children[0]:null}
  click(){this.onclick()}
  showModal(){this.open=true}
  close(){this.open=false}
  focus(){this.dispatchEvent(new Event('focus'))}
  blur(){}
}

function mount(query,language='ja-JP',saved,onlyLanguage=false,device={}) {
  const elements=[],ids=new Map(),settings=new Map([['shinpu.lang',saved],['shinpu.voice','yamato']])
  if(device.legacyVoice)settings.set('shinpu.en.voice.v2',device.legacyVoice)
  if(device.savedVoice)settings.set('shinpu.en.voice.v3',device.savedVoice)
  if(device.savedTone)settings.set('shinpu.en.speed',device.savedTone)
  for(const [,tag,body] of html.matchAll(/<([a-z][^<>]*)>([^<]*)/g)){
    const el=new Element()
    el.hidden=/\bhidden\b/.test(tag)
    for(const [,name,value] of tag.matchAll(/([a-z-]+)="([^"]*)"/g)){
      el.setAttribute(name,value)
      if(name.startsWith('data-'))el.dataset[name.slice(5)]=value
    }
    for(const key of ['data-en-only','data-ja-only'])if(tag.includes(key))el.setAttribute(key,'')
    if(el.id)ids.set(el.id,el)
    el.childNodes=[{nodeType:3,data:body}]
    el.textContent=body
    elements.push(el)
  }
  const get=id=>{assert(ids.has(id),'missing #'+id);return ids.get(id)}
  let newURL,selected,presented
  const env=new EventTarget()
  const location=Object.assign(new URL('https://example.org/shinpu-guide/'+query),{assign:url=>newURL=new URL(url)})
  const doc=Object.assign(new EventTarget(),{
    documentElement:new Element(),hidden:false,
    createElement:()=>new Element(),getElementById:get,
    querySelector:s=>s.startsWith('#pins ')&&selected!=null?{textContent:String(selected+1)}:null,
    querySelectorAll:s=>elements.filter(e=>!e.removed&&e.getAttribute(s.slice(1,-1))!=null)
  })
  const box=createContext({
    URL,URLSearchParams,location,navigator:{language},document:doc,
    speechSynthesis:device.synth,Worker:device.worker,
    SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
    localStorage:{getItem:k=>settings.get(k),setItem:(k,v)=>settings.set(k,v)},
    addEventListener:env.addEventListener.bind(env),requestAnimationFrame:fn=>fn(),
    Option:class {constructor(label,value){this.label=label;this.value=value}},
    setTimeout,clearTimeout,clearInterval,performance
  })
  box.window=box
  const run=file=>runInContext(source(file),box,{filename:file})
  run(scripts[0])
  const result={box,newURL:()=>newURL,settings,get,lang:doc.documentElement.lang,
    presented:()=>presented,has:id=>ids.has(id),tones:()=>elements.filter(e=>e.dataset.tone),voices:()=>elements.filter(e=>e.dataset.voice)}
  if(onlyLanguage)return result
  for(const file of scripts.slice(1)){
    if(file==='app.js'){
      box.makeMap=()=>({present(answer){selected=answer.index;presented=answer},overview(){selected=null},
        setTrail(){},refreshControls(){},setHeading(){}})
    }
    run(file)
  }
  return result
}
assert.equal(mount('','en-GB',null,true).lang,'en')
assert.equal(mount('','ja-JP',null,true).lang,'ja')
assert.equal(mount('?lang=zz','en-US','ja',true).lang,'ja')
assert.equal(mount('?lang=ja','en-GB','en',true).lang,'ja')
const {get,box,lang,presented,newURL,settings}=mount('?lang=en&season=spring&route=stairs&gps=sim&pin=11&feedback=1')
assert.equal(lang,'en')
assert.equal(get('language').textContent,'日本語')
assert.equal(get('garden').childNodes[0].data,'Map')
assert.equal(get('walk-open')['aria-haspopup'],'dialog')
assert.equal(get('input').placeholder,'Ask a question')
assert.equal(get('sound')['aria-label'],'Automatic narration')
assert.equal(get('list').children.length,15)
assert.equal(get('start-moat').textContent,box.shinpuQuestions['6.intro'])
assert.equal(get('walk-stop').children.length,17)
assert.equal(get('feedback').hidden,false)
assert.equal(get('walk-trial').hidden,false)
assert.equal(get('walk-stop').value,'10')
assert.equal(get('walk-course').value,'stairs')
assert.match(get('walk-route-note').textContent,/torii/)
get('walk-dismiss').click()
get('sound').click()
get('start-moat').click()
assert.equal(get('title').textContent,'Crescent Moat')
assert.match(get('log').lastElementChild.textContent,/dry moat/)
get('suggest').children[0].click()
assert.equal(get('log').children.length,4)
const ask=text=>{
  const input=get('input')
  input.value=text
  input.oninput()
  get('question').onsubmit({preventDefault(){}})
  return get('log').lastElementChild.textContent
}
assert.match(ask('Tell me about number eleven'),/Fujitake Shrine/)
assert.match(ask('Where am I?'),/Fujitake Shrine/)
assert.match(ask('Who built this castle?'),/Katsuyori/)
assert.match(ask('Compare 5 and 6'),/Bastion/)
assert.deepEqual([...presented().pair],[4,5])
assert.match(ask('Show the shortcut'),/Bailey/)
assert.match(get('trail-label').textContent,/Short/)
get('list').children[10].click()
get('language').click()
assert.equal(newURL().searchParams.get('lang'),'ja')
assert.equal(newURL().searchParams.get('stop'),'11')
assert.equal(newURL().searchParams.get('season'),'spring')
assert.equal(newURL().searchParams.get('gps'),'sim')
assert.equal(settings.get('shinpu.lang'),'ja')
assert.equal(settings.get('shinpu.voice'),'yamato')
const shared=mount('?lang=en&stop=15')
assert.equal(shared.get('title').textContent,'Well Site')
assert.equal(shared.get('walk-trial').hidden,true)
assert.equal(shared.get('feedback').hidden,true)
assert.equal(shared.get('walk').open,undefined)
assert.equal(shared.get('language').lang,'ja')
assert.equal(shared.get('english-narrator').hidden,false)
assert(!shared.has('device-voices')&&!shared.has('english-voice'))
shared.get('mic').click()
assert.equal(shared.get('agree').textContent,'Use microphone')
assert.equal(shared.get('agree').hidden,false)
shared.get('agree').click()
assert.equal(shared.get('agree').hidden,true)
assert.match(shared.get('voice-copy').textContent,/keyboard/)

// Ignore a saved legacy system voice even when macOS provides many choices.
// Keep the user's saved speed and Japanese preferences.
let voiceAccess=0,request,worker,prepared
const synth={
  getVoices(){voiceAccess++;return Array.from({length:60},(_,i)=>({voiceURI:'local-'+i,lang:'en-US',localService:true}))},
  addEventListener(){voiceAccess++},speak(){voiceAccess++},cancel(){voiceAccess++}
}
class Worker{
  constructor(url){assert.match(url,/vincent\/worker/);worker=this}
  postMessage(data){if(data.type==='speak')request=data;else if(data.type==='prepare')prepared=data.voice}
}
const mac=mount('?lang=en','en-US',null,false,{synth,worker:Worker,legacyVoice:'local-52',savedVoice:'local-52',savedTone:'soft'})
assert.equal(prepared,'vincent')
worker.onmessage({data:{type:'ready'}})
mac.get('choose-voice').click()
assert(!mac.has('device-voices')&&!mac.has('english-voice'))
assert.equal(mac.get('english-narrator').hidden,false)
assert.equal(mac.tones().find(b=>b.dataset.tone==='soft')['aria-pressed'],'true')
mac.get('test-audio').click()
assert.equal(request.voice,'vincent')
assert.equal(request.tone,'soft')
mac.tones().find(b=>b.dataset.tone==='clear').click()
assert.equal(request.voice,'vincent')
assert.equal(request.tone,'clear')
assert.equal(mac.settings.get('shinpu.en.speed'),'clear')
assert.equal(mac.settings.get('shinpu.voice'),'yamato')
const button=name=>mac.voices().find(b=>b.dataset.voice===name)
for(const voice of ['eleanor','iris','vincent']){
  button(voice).click()
  assert.equal(request.voice,voice)
  assert.equal(button(voice)['aria-pressed'],'true')
  assert.equal(mac.settings.get('shinpu.en.voice.v3'),voice)
  assert.equal(request.tone,'clear')
}
const restored=mount('?lang=en','en-US',null,false,{synth,worker:Worker,savedVoice:'iris'})
assert.equal(prepared,'iris')
worker.onmessage({data:{type:'ready'}})
assert.equal(restored.voices().find(b=>b.dataset.voice==='iris')['aria-pressed'],'true')
restored.get('test-audio').click()
assert.equal(request.voice,'iris')
restored.get('close-voices').click()
assert.equal(voiceAccess,0)
mac.get('close-voices').click()
console.log('English page boot, language priorities, pin links, field simulation, trails, text, three guide voices and mic fallback OK')
