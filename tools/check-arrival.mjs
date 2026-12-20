// Exercise the public 1–14 pin order with a simulated millisecond clock.
import assert from 'node:assert/strict'
globalThis.window=globalThis
await import('../dist/terrain.js')
await import('../dist/arrival.js')
const at=(pin,time=0,accuracy=4,dx=0,dy=0)=>{
  const [x,north]=anchors[pin-1]
  return {x:x+dx,north:north+dy,accuracy,time}
}
const detector=makeArrival(anchors)
const {update,reset,mark,clear}=detector
assert.equal(anchors.length,14)
for(let pin=1;pin<=anchors.length;pin++){
  const start=10000*pin, fix=at(pin,start)
  for(let ms=0;ms<5000;ms+=250){
    assert.deepEqual(update(fix,start+ms),
      {state:'dwell',index:pin-1,distance:0,seconds:Math.ceil((5000-ms)/1000)})
  }
  assert.deepEqual(update(fix,start+5000),{state:'arrive',index:pin-1,distance:0,seconds:0})
  assert.equal(update(fix,start+5250).state,'visited')
}
clear()
assert.equal(update(at(1),0).state,'visited')
reset()
mark(0)
assert.equal(update(at(1),0).state,'visited')
reset()
assert.equal(update(at(1),0).seconds,5)
clear()
assert.equal(update(at(1,5000),5000).seconds,5)
mark(0)
assert.equal(update(at(1,5100),5100).state,'visited')

// Input validation, thresholds and loss of a previously usable location.
reset()
for(const [fix,now,state] of [
  [null,0,'stale'],[at(1,5),0,'stale'],[at(1,NaN),0,'stale'],
  [at(1,0,0,-411),0,'outside'],[at(1,0,0,0,251),0,'outside'],
  [at(1,0,0,NaN),0,'outside'],[at(1,0,0,0,-351),0,'outside'],
  [at(1,0,16),0,'poor'],[at(1,0,NaN),0,'poor'],[at(1,0,-1),0,'poor'],
  [at(1,0,4,20.1),0,'far'],[at(1),12001,'stale']
]){
  assert.equal(update(at(1),0).state,'dwell')
  assert.equal(update(fix,now).state,state)
  assert.equal(update(at(1,now+5000),now+5000).seconds,5)
  clear()
}
assert.equal(update(at(1,0,15,-20),0).state,'dwell')
assert.equal(update(at(1,0,15,-20),12000).state,'arrive')
reset()
assert.equal(update(at(1),8000).seconds,5) // Cached fix.
assert.equal(update(at(1,13000),13000).seconds,5) // Gap without any timer tick.
assert.equal(update(at(2,17500),17500).seconds,5)
assert.equal(update(at(2,22500),22500,true).state,'busy')
assert.equal(update(at(2,23000),23000).state,'arrive')
assert.equal(update(at(2,23500),23500).state,'visited')
reset()
update(at(1),0)
assert.equal(update(at(1),5000,true).state,'busy')
assert.equal(update(at(2,5250),5250).state,'dwell')
assert.equal(update(at(1,5500),5500).seconds,5) // No deferred visit to pin 1.

// A wavering estimate between 丸馬出 and 三日月堀 must not alternate guides.
reset()
const midway=at(5,0,3,2,-13)
for(let t=0;t<=12000;t+=250){
  const fix={...midway,north:midway.north+(t%500?1:-1),time:t}
  assert.equal(update(fix,t).state,'ambiguous')
}
const near5=at(5,12250,6,1,-8)
assert.equal(update(near5,12250).state,'ambiguous')
assert.equal(update({...near5,accuracy:2},12250).index,4)
assert.equal(update({...midway,time:17000},17000).state,'ambiguous')
assert.equal(update(at(6,17250),17250).seconds,5)
assert.equal(update(at(6,22250),22250).state,'arrive')
assert.equal(update(at(6,22500,3,-1,9),22500).state,'visited')
assert.equal(update(at(5,22750),22750).index,4)
assert.equal(update(at(5,27750),27750).state,'arrive')
console.log('Arrival OK: 14 pins, dwell, freshness, accuracy, close pairs, busy, manual visits and reset')
