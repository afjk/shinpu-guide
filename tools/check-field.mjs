// Exercise the shipped UI handlers with deterministic GPS readings and a fake
// clock. No real geolocation, microphone, network or persisted data.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,Script} from 'node:vm'

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8')
const html=read('index.html')
const scripts=['points','terrain','geo','arrival','field'].map(name=>
  new Script(read(name+'.js'),{filename:name+'.js'}))

class Element extends EventTarget{
  children=[];dataset={};value='';checked=false;open=false
  append(child){this.children.push(child);if(this.children.length===1)this.value=child.value}
  showModal(){this.open=true}
  close(){this.open=false;this.dispatchEvent(new Event('close'))}
  setAttribute(k,v){this[k]=String(v)}
  getAttribute(k){return this[k]??null}
  toggleAttribute(k,on){if(on)this[k]='';else delete this[k]}
  click(){assert(!this.disabled);this.onclick()}
}

function visit(search=''){
  let clock=1700000000000,seq=0
  const timers=new Map()
  function advance(ms){
    const end=clock+ms
    while(timers.size){
      const next=[...timers.values()].sort((a,b)=>a.at-b.at)[0]
      if(next.at>end)break
      clock=next.at
      next.at+=next.delay
      next.fn()
    }
    clock=end
  }
  const ids=new Map()
  for(const [tag,id] of html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g)){
    ids.set(id,Object.assign(new Element(),{hidden:/\bhidden\b/.test(tag)}))
  }
  function el(id){assert(ids.has(id),'Missing #'+id);return ids.get(id)}
  const options=[...html.matchAll(/data-accuracy="(\d+)"/g)].map(([,accuracy])=>
    Object.assign(new Element(),{dataset:{accuracy}}))
  const document=Object.assign(new EventTarget(),{
    hidden:false,createElement:()=>new Element(),getElementById:el,
    querySelectorAll:selector=>selector.includes('data-accuracy')?options:[]
  })
  const events=new EventTarget()
  const ui={
    reads:0,watches:[],active:new Set(),visits:[],busy:false,primes:0,
    advance,el,timers,
    click(key){el('walk-'+key).click()},
    accuracy(n){options.find(b=>Number(b.dataset.accuracy)===n).click()},
    hide(hidden){document.hidden=hidden;document.dispatchEvent(new Event('visibilitychange'))},
    fix(index,accuracy=5,age=0){
      const [longitude,latitude]=env.ShinpuGeo.toGPS(...env.anchors[index])
      return {coords:{longitude,latitude,accuracy},timestamp:clock-age}
    }
  }
  const gps={
    watchPosition(ok,error){
      const id=ui.watches.length // 0 must be cleared, too.
      ui.watches.push({ok,error})
      ui.active.add(id)
      return id
    },
    clearWatch(id){ui.active.delete(id)}
  }
  const map={
    setLocation(point){ui.dot=point},
    pickLocation(handler){ui.pick=handler},
    frameTrip(){},centerLocation(){}
  }
  const env=createContext({
    document,addEventListener:events.addEventListener.bind(events),
    navigator:{get geolocation(){ui.reads++;return gps}},
    icon:()=>'',URLSearchParams,location:{search},
    Date:{now:()=>clock},performance:{now:()=>clock},
    setInterval(fn,delay){
      assert(delay>0)
      timers.set(++seq,{fn,delay,at:clock+delay})
      return seq
    },
    clearInterval:id=>timers.delete(id)
  })
  env.window=env
  for(const script of scripts)script.runInContext(env)
  ui.guide=env.makeFieldGuide({
    map,busy:()=>ui.busy,prime(){ui.primes++},stopAudio(){},
    arrive(index){assert(!ui.busy,'Interrupted audio');ui.visits.push(index)}
  })
  if(!search)ui.click('open')
  assert(el('walk').open)
  assert.equal(ui.reads,0)
  return ui
}

// A simulated approach really moves the dot and waits before triggering.
{
  const v=visit()
  v.click('start')
  assert(!v.el('walk-bar').hidden)
  assert(v.primes)
  v.advance(500)
  const first={...v.dot}
  v.advance(2000)
  assert(Math.hypot(v.dot.x-first.x,v.dot.north-first.north)>1)
  v.click('pause')
  v.advance(15000)
  assert.deepEqual(v.visits,[])
  v.click('pause')
  v.advance(10000)
  assert.deepEqual(v.visits,[0])
  v.advance(15000)
  assert.deepEqual(v.visits,[0])
  v.click('next')
  v.busy=true
  v.advance(12000)
  assert.deepEqual(v.visits,[0])
  v.busy=false
  v.advance(10000)
  assert.deepEqual(v.visits,[0,1])
  v.click('end')
  assert.equal(v.dot,null)
  assert.equal(v.timers.size,0)
  assert.equal(v.reads,0)
}

// Low precision suspends guidance. A manual placement uses the same dwell rule.
{
  const v=visit()
  v.accuracy(30)
  v.click('start')
  v.advance(15000)
  assert.equal(v.dot.accuracy,30)
  assert.deepEqual(v.visits,[])
  v.click('settings')
  v.accuracy(5)
  v.click('start')
  v.advance(5500)
  assert.deepEqual(v.visits,[0])
  v.click('settings')
  v.click('pick')
  v.pick(null)
  v.advance(10000)
  assert.deepEqual(v.visits,[0])
  v.pick({x:574,north:69})
  v.advance(4750)
  assert.deepEqual(v.visits,[0])
  v.advance(1000)
  assert.deepEqual(v.visits,[0,5])
  v.click('settings')
  assert.equal(v.el('walk-stop').value,'-1')
  assert(v.el('walk-auto').disabled)
  v.accuracy(30)
  v.click('start')
  v.advance(5500)
  assert.equal(v.dot.accuracy,30)
  assert.equal(v.dot.x,574)
  assert.equal(v.dot.north,69)
  assert.match(v.el('walk-state').textContent,/精度不足/)
  v.click('settings')
  v.accuracy(5)
  v.click('restart')
  v.advance(5500)
  assert.deepEqual(v.visits,[0,5,5])
  v.click('next')
  v.advance(9500)
  assert.deepEqual(v.visits,[0,5,5,0])
  v.guide.stop()
  assert.equal(v.reads,0)
}

// A shared simulation link opens configuration only. Walk all 14 stops in
// compressed time, holding departure while the previous guide is speaking.
{
  const v=visit('?gps=sim')
  assert.equal(v.timers.size,0)
  assert.equal(v.el('walk-stop').children.length,14)
  v.el('walk-auto').checked=true
  v.click('start')
  v.advance(10000)
  v.busy=true
  v.advance(20000)
  assert.deepEqual(v.visits,[0])
  assert.equal(v.dot.x,410)
  v.busy=false
  v.advance(250000)
  assert.deepEqual([...v.visits].sort((a,b)=>a-b),Array.from({length:14},(_,i)=>i))
  assert.equal(v.reads,0)
  v.click('end')
}
{
  const v=visit()
  v.click('start')
  v.guide.mark(0)
  v.advance(15000)
  assert.deepEqual(v.visits,[])
  v.guide.reset()
  v.advance(6000)
  assert.deepEqual(v.visits,[0])
  v.click('end')
}

// A live watch must release the sensor when hidden. Late updates cannot start
// a guide, even when the user has moved on to another session.
{
  const v=visit()
  v.click('live')
  assert.equal(v.active.size,1)
  const watch=v.watches[0]
  watch.ok(v.fix(0,5,20000))
  v.advance(6500)
  assert.deepEqual(v.visits,[])
  watch.ok(v.fix(0))
  v.advance(5500)
  assert.deepEqual(v.visits,[0])
  v.hide(true)
  assert.equal(v.active.size,0)
  v.hide(false)
  v.click('pause')
  assert.equal(v.active.size,1)
  const fresh=v.watches[1]
  watch.ok(v.fix(1))
  v.advance(6000)
  assert.deepEqual(v.visits,[0])
  fresh.ok(v.fix(1))
  v.advance(1000)
  v.click('settings')
  v.click('start')
  assert.equal(v.active.size,0)
  fresh.ok(v.fix(5))
  v.advance(10000)
  assert.deepEqual(v.visits,[0,0])
  v.guide.stop()
  fresh.ok(v.fix(1))
  v.advance(10000)
  assert.deepEqual(v.visits,[0,0])
  assert.equal(v.active.size,0)
  assert.equal(v.dot,null)
}
{
  const v=visit()
  v.click('live')
  const watch=v.watches[0]
  watch.error({code:1})
  assert.equal(v.active.size,0)
  v.click('settings')
  v.click('start')
  watch.ok(v.fix(5))
  watch.error({code:1})
  v.advance(10000)
  assert.deepEqual(v.visits,[0])
  v.click('end')
}
console.log('GPS field guide OK: permission-free travel, pause, dwell, accuracy, tap placement, speech, live watch and cancellation')
