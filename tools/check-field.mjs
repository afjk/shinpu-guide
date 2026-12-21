// Exercise the shipped UI handlers with deterministic GPS readings and a fake
// clock. No real geolocation, microphone, network or persisted data.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,Script} from 'node:vm'

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8')
const html=read('index.html')
const frame=html.match(/<iframe [^>]*id="walk-away-map"[^>]*>/)?.[0]
assert(frame&&!/\bsrc=/.test(frame),'No Google request before a confirmed off-site fix')
assert.match(frame,/geolocation 'none'/)
for(const [id,placeId] of [['castle','ChIJ3eCXcpMMHGAReIvxAmZS9NQ'],['parking','ChIJX-1S1ZIMHGARbGcDTRZkWMQ']]){
  const tag=html.match(new RegExp('<a id="walk-'+id+'"[^>]+>'))[0]
  const url=new URL(tag.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&'))
  assert.equal(url.origin+url.pathname,'https://www.google.com/maps/dir/')
  assert.equal(url.searchParams.get('api'),'1')
  assert(url.searchParams.get('destination').includes('韮崎市'))
  assert.equal(url.searchParams.get('destination_place_id'),placeId)
  assert.equal(url.searchParams.get('travelmode'),id==='parking'?'driving':null)
  assert(!url.searchParams.has('origin'))
  assert.match(tag,/rel="noopener noreferrer"/)
}
const scripts=['points','terrain','geo','arrival','trails','field'].map(name=>
  new Script(read(name+'.js'),{filename:name+'.js'}))

class Element extends EventTarget{
  children=[];dataset={};value='';checked=false;open=false
  append(child){this.children.push(child);if(this.children.length===1)this.value=child.value}
  showModal(){this.open=true}
  close(){this.open=false;this.dispatchEvent(new Event('close'))}
  setAttribute(k,v){this[k]=String(v)}
  removeAttribute(k){delete this[k]}
  getAttribute(k){return this[k]??null}
  toggleAttribute(k,on){if(on)this[k]='';else delete this[k]}
  click(){assert(!this.disabled);this.onclick()}
}

function visit(search='',onLine=true){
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
  for(const [tag,id,content] of html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>([^<]*)/g)){
    ids.set(id,Object.assign(new Element(),{hidden:/\bhidden\b/.test(tag),textContent:content.trim()}))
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
    reads:0,watches:[],active:new Set(),visits:[],briefs:[],busy:false,primes:0,dot:null,
    advance,el,timers,
    click(key){el('walk-'+key).click()},
    select(key,value){
      const control=el('walk-'+key)
      control.value=String(value)
      control.onchange()
    },
    accuracy(n){options.find(b=>Number(b.dataset.accuracy)===n).click()},
    hide(hidden){document.hidden=hidden;document.dispatchEvent(new Event('visibilitychange'))},
    distance(index){
      const [x,north]=env.anchors[index]
      return Math.hypot(ui.dot.x-x,ui.dot.north-north)
    },
    fix(index,accuracy,age){return ui.position(...env.anchors[index],accuracy,age)},
    position(x,north,accuracy=5,age=0){
      const [longitude,latitude]=env.ShinpuGeo.toGPS(x,north)
      return {coords:{longitude,latitude,accuracy},timestamp:clock-age}
    }
  }
  const gps={
    watchPosition(ok,error){
      const id=ui.watches.length // 0 must be cleared, too.
      ui.watches.push({ok,error})
      ui.active.add(id)
      if(ui.immediate)ok(ui.immediate)
      return id
    },
    clearWatch(id){ui.active.delete(id)}
  }
  const map={
    setLocation(point){ui.dot=point},
    pickLocation(handler){ui.pick=handler},
    setTrail(path){ui.trail=path},
    frameTrip(a,b,via){ui.via=via},centerLocation(){}
  }
  const env=createContext({
    document,addEventListener:events.addEventListener.bind(events),
    navigator:{onLine,get geolocation(){ui.reads++;return gps}},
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
  ui.courses=env.shinpuTrails
  ui.guide=env.makeFieldGuide({
    map,busy:()=>ui.busy,prime(){ui.primes++},stopAudio(){},
    announce(info){assert(!ui.busy);ui.briefs.push(info)},
    arrive(index,info){assert(!ui.busy,'Interrupted audio');ui.visits.push(index);if(info)ui.briefs.push(info)}
  })
  const trial=new URLSearchParams(search).get('gps')==='sim'
  assert.equal(el('walk').open,trial)
  assert(!el('walk-away').open)
  assert(!el('walk-away-map').src)
  assert(el('walk-bar').hidden)
  assert(el('walk-choices').hidden)
  assert.equal(timers.size,0)
  if(!trial)ui.click('open')
  assert(el('walk').open)
  assert.equal(el('walk-trial').hidden,!trial)
  assert.equal(el('walk-trial-help').hidden,!trial)
  if(!trial){
    for(const id of ['start','pick','restart','next']){
      assert(el('walk-'+id).onclick==null,id+' should be inactive')
    }
  }
  assert.equal(ui.reads,0)
  return ui
}

// The buttons retain pin order even when only a subset is visible.
function nearby(v){
  assert(!v.el('walk-choices').hidden)
  const buttons=v.el('walk-options').children
  assert.equal(buttons.length,15)
  assert.deepEqual(buttons.flatMap((b,i)=>b.hidden?[]:[i+1]),[5,6])
  return buttons
}

// Only the exact opt-in link enables the trial. Opening or dismissing the
// settings dialog must never read geolocation on a normal visit.
for(const query of ['', '?pin=6&offset=30', '?gps=1', '?gps=simulate', '?mode=sim']){
  const v=visit(query)
  v.click('dismiss')
  v.advance(5000)
  assert(!v.el('walk').open)
  assert.equal(v.reads,0)
  assert.equal(v.timers.size,0)
}

// A simulated approach really moves the dot and waits before triggering.
{
  const v=visit('?gps=sim')
  assert.equal(v.el('walk-offset').value,'10')
  v.click('start')
  assert(!v.el('walk-bar').hidden)
  assert(!v.el('walk-away-map').src)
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
  assert.equal(v.distance(0),10)
  v.advance(15000)
  assert.deepEqual(v.visits,[0])
  v.click('next')
  v.busy=true
  v.advance(12000)
  assert.deepEqual(v.visits,[0])
  v.busy=false
  v.advance(10000)
  assert.deepEqual(v.visits,[0,1])
  assert.equal(v.distance(1),10)
  v.click('end')
  assert.equal(v.dot,null)
  assert.equal(v.timers.size,0)
  assert.equal(v.reads,0)
}

// A shared 30 m preview stops east of pin 6 without triggering a guide.
// Choosing a nearby explanation leaves the simulated position unchanged.
{
  const v=visit('?gps=sim&pin=6&offset=30')
  assert.equal(v.el('walk-stop').value,'5')
  assert.equal(v.el('walk-offset').value,'30')
  assert(v.el('walk-auto').disabled)
  v.click('start')
  v.advance(15000)
  assert.deepEqual(v.visits,[])
  assert.deepEqual([v.dot.x,v.dot.north],[604,69])
  assert.match(html,/ここで聞く/)
  const buttons=nearby(v).slice()
  v.advance(1000)
  nearby(v).forEach((button,i)=>assert.equal(button,buttons[i]))
  buttons[4].click()
  assert.deepEqual(v.visits,[4])
  v.advance(10000)
  assert.deepEqual([v.dot.x,v.dot.north],[604,69])
  assert.deepEqual(v.visits,[4])
  v.click('settings')
  v.select('offset',10)
  assert(!v.el('walk-auto').disabled)
  v.click('start')
  v.advance(10000)
  assert.equal(v.distance(5),10)
  assert.deepEqual(v.visits,[4,5])
  v.click('end')
  assert(v.el('walk-choices').hidden)
  assert.equal(v.reads,0)
}

// No 30 m stop should land in a different feature's auto-guide area.
for(let pin=1;pin<=15;pin++){
  const v=visit('?gps=sim&offset=30&pin='+pin)
  v.click('start')
  v.advance(12000)
  assert.equal(v.distance(pin-1),30)
  assert.deepEqual(v.visits,[])
  assert(!v.el('walk-choices').hidden)
  assert(!v.el('walk-options').children[pin-1].hidden)
  v.click('end')
  assert.equal(v.reads,0)
}

// Changing the offset in the dialog disables chaining. A map tap midway
// between pins 5 and 6 lets the listener choose, with no automatic narration.
{
  const v=visit('?gps=sim')
  v.el('walk-auto').checked=true
  v.select('stop',5)
  v.select('offset',30)
  assert(v.el('walk-auto').disabled)
  v.click('start')
  v.advance(15000)
  assert.deepEqual([v.dot.x,v.dot.north],[604,69])
  assert.deepEqual(v.visits,[])
  nearby(v)
  v.click('settings')
  v.click('pick')
  v.pick({x:572,north:82})
  v.advance(10000)
  assert.deepEqual(v.visits,[])
  nearby(v)[5].click()
  assert.deepEqual(v.visits,[5])
  assert.deepEqual([v.dot.x,v.dot.north],[572,82])
  v.click('end')
  assert.equal(v.reads,0)
}

// Low precision suspends guidance. A manual placement uses the same dwell rule.
{
  const v=visit('?gps=sim')
  v.accuracy(30)
  v.click('start')
  v.advance(15000)
  assert.equal(v.dot.accuracy,30)
  assert(v.el('walk-choices').hidden)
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
  assert(v.el('walk-choices').hidden)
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

// A shared simulation link opens configuration only. Walk all 15 stops in
// compressed time, holding departure while the previous guide is speaking.
{
  const v=visit('?gps=sim')
  assert.equal(v.timers.size,0)
  assert.equal(v.el('walk-stop').children.filter(o=>+o.value>=0).length,15)
  v.el('walk-auto').checked=true
  v.click('start')
  v.advance(10000)
  const first=[v.dot.x,v.dot.north]
  v.busy=true
  v.advance(20000)
  assert.deepEqual(v.visits,[0])
  assert.deepEqual([v.dot.x,v.dot.north],first)
  assert.equal(v.distance(0),10)
  v.busy=false
  for(let i=0;i<250;i++){
    const before=v.visits.length
    v.advance(1000)
    if(v.visits.length>before)assert.equal(v.distance(v.visits.at(-1)),10)
  }
  assert.deepEqual([...v.visits].sort((a,b)=>a-b),Array.from({length:15},(_,i)=>i))
  assert.equal(v.reads,0)
  v.click('end')
}
{
  const v=visit('?gps=sim')
  v.click('start')
  v.guide.mark(0)
  v.advance(15000)
  assert.deepEqual(v.visits,[])
  v.guide.reset()
  v.advance(6000)
  assert.deepEqual(v.visits,[0])
  v.click('end')
}

// Live fixes expose the same choices, never directions. Hide the old choices
// as soon as accuracy degrades, a fix expires, or the watch is suspended.
{
  const v=visit()
  v.click('live')
  const watch=v.watches[0]
  watch.ok(v.position(604,69))
  assert.doesNotMatch(v.el('walk-state').textContent,/まで\s*約?\s*\d+\s*m|到着/)
  nearby(v)
  watch.ok(v.position(604,69,30))
  assert(v.el('walk-choices').hidden)
  watch.ok(v.position(604,69))
  nearby(v)
  v.advance(13000)
  assert(v.el('walk-choices').hidden)
  watch.ok(v.position(572,82))
  v.advance(5500)
  assert.deepEqual(v.visits,[])
  nearby(v)[4].click()
  assert.deepEqual(v.visits,[4])
  assert.deepEqual([v.dot.x,v.dot.north],[572,82])
  watch.ok(v.position(604,69))
  nearby(v)
  v.click('pause')
  assert(v.el('walk-choices').hidden)
  v.click('end')
  assert(v.el('walk-choices').hidden)
}

// A live watch must release the sensor when hidden. Late updates cannot start
// a guide, even when the user has moved on to another session.
{
  const v=visit('?gps=sim')
  v.click('live')
  assert.equal(v.active.size,1)
  const watch=v.watches[0]
  watch.ok(v.fix(0,5,20000))
  v.advance(6500)
  assert.deepEqual(v.visits,[])
  watch.ok(v.fix(0))
  v.advance(5000)
  assert.doesNotMatch(v.el('walk-state').textContent,/到着/)
  v.advance(500)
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
  const v=visit('?gps=sim')
  v.click('live')
  const watch=v.watches[0]
  watch.error({code:1})
  assert(!v.el('walk-away').open)
  assert.equal(v.active.size,0)
  v.click('settings')
  v.click('start')
  watch.ok(v.fix(5))
  watch.error({code:1})
  v.advance(10000)
  assert.deepEqual(v.visits,[0])
  v.click('end')
}

// An off-site fix ends the watch, including watch ID 0, before the notice.
// Neither a delayed fix nor a delayed error can affect the next watch.
let fixedMap
for(const farAway of [false,true]){
  const v=visit()
  const outside=v.position(-25,200)
  if(farAway){
    // A cached reading may arrive before the caller obtains the watch ID.
    outside.coords={longitude:139.767,latitude:35.681,accuracy:100}
    v.immediate=outside
  }
  v.click('live')
  v.immediate=null
  const watch=v.watches[0]
  if(!farAway){
    assert(!v.el('walk-bar').hidden)
    watch.ok(v.position(604,69))
    nearby(v)
    watch.ok(outside)
  }
  assert(v.el('walk-away').open)
  assert.equal(v.el('walk-away-text').textContent,'現地ガイドは、新府城跡でご利用いただけます。')
  const map=v.el('walk-away-map')
  assert(!map.hidden)
  assert.match(map.src,/^https:\/\/www\.google\.com\/maps\/embed\?pb=/)
  assert(map.src.includes('0x601c0c937297e0dd:0xd4f4526602f18b78'))
  fixedMap??=map.src
  assert.equal(map.src,fixedMap,'Map must never depend on the visitor’s position')
  assert(v.el('walk-bar').hidden)
  assert(v.el('walk-choices').hidden)
  assert(!v.el('walk-open').hidden)
  assert.equal(v.active.size,0)
  assert.equal(v.timers.size,0)
  assert.equal(v.dot,null)
  v.click('away-close')
  assert(!v.el('walk-away').open)
  assert(!map.src)
  v.click('open')
  v.click('live')
  watch.ok(v.position(-25,200))
  watch.ok(v.fix(5))
  watch.error({code:1})
  v.advance(6000)
  assert(!v.el('walk-away').open)
  assert.deepEqual(v.visits,[])
  assert.deepEqual([...v.active],[1])
  v.watches[1].ok(v.fix(0))
  v.advance(5500)
  assert.deepEqual(v.visits,[0])
  assert(!map.src)
  v.click('end')
  assert.equal(v.active.size,0)
  assert.equal(v.timers.size,0)
}

// Offline, keep the notice and access information without a broken frame.
{
  const v=visit('',false)
  v.click('live')
  v.watches[0].ok(v.position(-25,200))
  assert(v.el('walk-away').open)
  assert(v.el('walk-away-map').hidden)
  assert(!v.el('walk-away-map').src)
  assert.equal(v.active.size,0)
}

// A stale, malformed or uncertain fix is not proof that someone is away.
// Keep listening so a fresh on-site fix can start a guide.
{
  const v=visit()
  v.click('live')
  const watch=v.watches[0]
  const invalid=v.position(-25,200)
  invalid.coords.longitude=NaN
  const readings=[
    v.position(-25,200,5,20000), invalid, v.position(-5,200,10),
    v.position(-6,608,10), v.position(-25,200,-1)
  ]
  for(const reading of readings){
    watch.ok(reading)
    v.advance(500)
    assert(!v.el('walk-away').open)
    assert(!v.el('walk-away-map').src)
    assert(!v.el('walk-bar').hidden)
    assert(v.el('walk-choices').hidden)
    assert.equal(v.active.size,1)
  }
  for(const code of [2,3]){
    watch.error({code})
    assert(!v.el('walk-away').open)
    assert.equal(v.active.size,1)
  }
  watch.ok(v.fix(0))
  v.busy=true
  v.advance(5500)
  assert.deepEqual(v.visits,[])
  v.busy=false
  v.advance(500)
  assert.deepEqual(v.visits,[0])
  v.click('end')
}

// Denied permission leaves settings available for a live retry on the
// ordinary site. Hidden tabs require an explicit resume and a fresh fix.
{
  const v=visit()
  v.click('live')
  v.watches[0].error({code:1})
  assert(!v.el('walk-away').open)
  assert(!v.el('walk-away-map').src)
  assert.equal(v.active.size,0)
  assert.equal(v.timers.size,0)
  v.click('settings')
  assert(v.el('walk').open)
  assert(v.el('walk-trial').hidden)
  v.click('live')
  v.watches[1].ok(v.fix(0))
  v.advance(4500)
  v.hide(true)
  v.hide(false)
  assert.equal(v.active.size,0)
  v.click('pause')
  v.watches[1].ok(v.position(-25,200))
  v.advance(6000)
  assert(!v.el('walk-away').open)
  assert.deepEqual(v.visits,[])
  v.watches[2].ok(v.fix(1))
  v.advance(5500)
  assert.deepEqual(v.visits,[1])
  v.click('end')
}
// A route link only turns on the drawing. It must never enable the simulator,
// request a location or start voice playback without a separate action.
{
  const v=visit('?route=stairs')
  assert.equal(v.guide.trailId,'stairs')
  assert.equal(v.trail,v.courses.stairs.path)
  v.click('dismiss')
  for(const id of ['loop','short','stairs']){
    v.el('trail-open').click()
    v.el('trail-'+id).click()
    assert.equal(v.guide.trailId,id)
    assert.equal(v.trail,v.courses[id].path)
    assert.equal(v.el('trail-'+id).getAttribute('aria-pressed'),'true')
  }
  v.el('trail-open').click()
  v.el('trail-clear').click()
  assert.equal(v.guide.trailId,undefined)
  assert(!v.trail)
  assert.equal(v.reads,0)
  assert.equal(v.primes,0)
  assert.deepEqual(v.visits,[])
}
for(const [name,stops,finish] of [
  ['loop',[9,10,7,14,8,5,4,13,3,1,2,15],'城内一周を終えました'],
  ['short',[9,10,7,15,2,1],'本丸に着きました'],
  ['stairs',[11,1,2,15,7,10],'乾門に着きました']
]){
  const v=visit('?gps=sim&route='+name)
  const course=v.courses[name]
  assert.match(html,new RegExp('<option value="'+name+'"[^>]*>'))
  assert.equal(v.el('walk-course').value,name)
  assert(v.el('walk-auto').checked&&v.el('walk-pin-fields').hidden)
  assert(!v.el('walk-route-note').hidden)
  assert.match(v.el('walk-route-note').textContent,name==='stairs'?/鳥居.*249段.*乾門/:/西出構/)
  assert.equal(v.trail,course.path)
  v.click('start')
  v.advance(750)
  const first={...v.dot}
  v.click('pause')
  v.advance(15000)
  assert.deepEqual({...v.dot},first)
  v.click('pause')
  v.busy=true
  v.advance(18000)
  assert.deepEqual(v.visits,[])
  v.busy=false
  v.advance(5500)
  assert.deepEqual(v.visits,[stops[0]-1])
  const segment=course.legs[1]
  assert.equal(v.via,segment.path)
  v.advance(2500)
  assert(v.via.length>10,'follow the route bends between the first two stops')
  const expected=segment.sample(2500/segment.duration)
  assert(Math.hypot(v.dot.x-expected.x,v.dot.north-expected.north)<.01)
  v.advance(320000)
  assert.deepEqual(v.visits.map(i=>i+1),stops)
  assert(v.el('walk-next').disabled)
  assert.equal(v.el('walk-state').textContent,finish)
  assert.equal(v.dot.x,course.path.at(-1).x)
  assert.equal(v.dot.north,course.path.at(-1).north)
  v.click('settings')
  v.click('restart')
  v.advance(course.legs[0].duration+5500)
  assert.equal(v.visits.at(-1),stops[0]-1)
  v.click('settings')
  v.select('course','')
  v.select('stop',14)
  v.click('start')
  v.advance(9500)
  assert.equal(v.visits.at(-1),14)
  assert.equal(v.distance(14),10)
  v.click('end')
  assert.equal(v.reads,0)
  assert.equal(v.timers.size,0)
}
// Switching to the shrine route updates the starting point. A later request
// to view a different course clears the old simulated position and timer.
{
  const v=visit('?gps=sim&route=short')
  v.select('course','stairs')
  assert.doesNotMatch(v.el('walk-route-note').textContent,/西出構/)
  v.click('start')
  assert.equal(v.trail,v.courses.stairs.path)
  assert.equal(v.via,v.courses.stairs.legs[0].path)
  v.guide.showTrail('stairs')
  assert(v.dot)
  v.guide.showTrail('short')
  assert.equal(v.guide.trailId,'short')
  assert.equal(v.trail,v.courses.short.path)
  assert.equal(v.dot,null)
  assert.equal(v.timers.size,0)
  assert.equal(v.reads,0)
}
// Feed the stairs into the live watcher at walking speed, including the
// crossing with the belt. The shrine must only trigger above the steps.
{
  const v=visit('?route=stairs')
  v.click('live')
  const watch=v.watches[0]
  watch.ok(v.position(557,408,12))
  v.advance(5500)
  assert.deepEqual(v.visits,[])
  for(const leg of v.courses.stairs.legs){
    const seconds=Math.ceil(leg.length)
    for(let i=0;i<=seconds;i++){
      const {x,north}=leg.sample(i/seconds)
      watch.ok(v.position(x,north,12))
      v.advance(1000)
    }
    v.advance(5500)
  }
  assert.deepEqual(v.visits.map(i=>i+1),[11,1,2,15,7,10])
  v.click('end')
}
{
  const v=visit()
  v.click('live')
  const watch=v.watches[0]
  watch.ok(v.position(496,532.5))
  v.advance(5500)
  assert.deepEqual(v.visits,[7])
  watch.ok(v.position(246,415))
  v.advance(5500)
  assert.deepEqual(v.visits,[7,14])
  watch.ok(v.position(570,95))
  v.advance(5500)
  assert.deepEqual(v.visits,[7,14,4])
  assert(!v.el('walk-options').children[5].hidden,'hear about the moat from the bank')
  watch.ok(v.fix(5))
  v.advance(5500)
  assert.deepEqual(v.visits,[7,14,4])
  v.click('end')
}
console.log('GPS field guide OK: all three routes, opt-in trial, 10/30 m stops, nearby choices, dwell, speech, off-site map, directions, live retry and cleanup')

// No location lookup outside the field session. A question must use the
// latest reliable fix, not the last stop, and consume only that automatic visit.
{
  const v=visit()
  assert.equal(v.guide.here(),null)
  assert.equal(v.reads,0)
  v.click('live')
  assert.match(v.guide.here().text,/確認できません/)
  const w=v.watches[0]
  w.ok(v.position(470,395))
  assert.equal(v.guide.here().index,10)
  v.advance(5300)
  assert.deepEqual(v.visits,[])
  assert.equal(v.guide.here().index,10,'manual repeat after explicit question')
  w.ok(v.position(572,82))
  assert.match(v.guide.here().text,/5番.*6番.*どちら|6番.*5番.*どちら/)
  w.ok(v.position(570,95,30))
  assert.match(v.guide.here().text,/絞り込めません/)
  w.ok(v.fix(5))
  assert.equal(v.guide.here().index,5,'a manual-only pin can answer here')
  v.advance(12250)
  assert.match(v.guide.here().text,/絞り込めません/)
  w.ok(v.position(750,30))
  assert.match(v.guide.here().text,/登録された見どころがありません/)
  v.click('pause')
  assert.match(v.guide.here().text,/確認できません/)
  v.click('end')
  assert.equal(v.guide.here(),null)
}
for(const [id,match] of [['stairs',/赤い鳥居.*石段.*乙女坂.*後/],['north',/散策路.*大手門.*別/]]){
  const v=visit('?gps=sim&entry='+id)
  assert.equal(v.el('walk-options').children.length,15)
  assert(v.el('walk-offset').disabled)
  v.click('start')
  v.advance(4750)
  assert.equal(v.briefs.length,0)
  v.busy=true
  v.advance(5000)
  assert.equal(v.briefs.length,0)
  v.busy=false
  v.advance(250)
  assert.equal(v.briefs.length,1)
  assert.match(v.briefs[0].text,match)
  assert.match(v.guide.here().text,match)
  assert.doesNotMatch(v.briefs[0].text,/段差なし|階段なし|車いす|通行可/)
  v.click('pause');v.click('pause')
  v.advance(10000)
  assert.equal(v.briefs.length,1)
  assert.equal(v.reads,0)
  v.click('end')
}
{
  const v=visit()
  v.click('live')
  const w=v.watches[0]
  w.ok(v.position(581,412,30))
  v.advance(5500)
  assert(!v.briefs.length)
  v.busy=true
  w.ok(v.position(581,412))
  v.advance(5500)
  w.ok(v.position(470,395))
  v.busy=false
  v.advance(5500)
  assert(!v.briefs.length,'discard pending arrivals after walking away')
  assert.deepEqual(v.visits,[10])
  w.ok(v.position(581,412))
  v.advance(5500)
  assert.equal(v.briefs.length,1)
  assert.match(v.briefs[0].text,/乙女坂/)
  v.click('end')
}
console.log('Entrance previews, unnumbered prompts, precise, stale, ambiguous and changing locations OK')
