// Exercise the shared live/simulated field map with a synthetic compass.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

const nodes=new Map(),frames=new Set(),timers=new Map()
class Element extends EventTarget{
  attrs={}
  children=[]
  flags=new Set()
  classList={contains:key=>this.flags.has(key),toggle:(key,on)=>on?this.flags.add(key):this.flags.delete(key)}
  style={setProperty(key,value){this[key]=value}}
  set id(id){nodes.set(id,this)}
  set innerHTML(html){this.html=html}
  setAttribute(k,v){this.attrs[k]=String(v)}
  getAttribute(k){return this.attrs[k]}
  removeAttribute(k){delete this.attrs[k]}
  append(...children){this.children.push(...children)}
  get lastElementChild(){return this.children.at(-1)}
  getBoundingClientRect(){return {left:0,top:0,width:0}}
  querySelector(selector){return get(selector)}
}
function get(id){
  if(!nodes.has(id))nodes.set(id,new Element())
  return nodes.get(id)
}
const doc=Object.assign(new EventTarget(),{
  body:new Element(),createElement:()=>new Element(),getElementById:get,querySelector:()=>null
})
const sensor=new EventTarget()
let view,permissionCalls=0
const screen={orientation:{angle:0}}
const ctx=createContext({
  screen,URLSearchParams,performance,document:doc,devicePixelRatio:3,
  location:{search:'?map=relief'},matchMedia:()=>({matches:true}),
  points:Array.from({length:15},(_,i)=>({name:String(i)})),
  groundRenderer:()=> (t,v)=>{view={...v}},
  fetch:async file=>({ok:true,arrayBuffer:()=>Uint8Array.from(readFileSync(new URL('../dist/'+file,import.meta.url))).buffer}),
  Image:class{async decode(){}},ResizeObserver:class{constructor(fn){this.observe=fn}},
  requestAnimationFrame:fn=>{frames.add(fn);return fn},cancelAnimationFrame:fn=>frames.delete(fn),
  setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn},clearTimeout:fn=>timers.delete(fn),
  addEventListener:sensor.addEventListener.bind(sensor),removeEventListener:sensor.removeEventListener.bind(sensor),
  DeviceOrientationEvent:{requestPermission:async()=>{permissionCalls++;return 'granted'}}
})
ctx.window=ctx
for(const name of ['terrain','site-view']){
  runInContext(readFileSync(new URL('../dist/'+name+'.js',import.meta.url),'utf8'),ctx)
}
function flush(){
  while(frames.size){const [fn]=frames;frames.delete(fn);fn(performance.now())}
}
const map=ctx.makeMap(Object.assign(get('map'),{clientWidth:393,clientHeight:360}),()=>{})
const site=ctx.makeSiteView(map)
const compass=get('walk-heading'),cone=get('location-heading'),expand=get('walk-full')
const reading=(fields,type='deviceorientation')=>sensor.dispatchEvent(Object.assign(new Event(type),fields))
const angle=()=>parseFloat(cone.style.transform.slice(7))
const full=()=>doc.body.classList.contains('site-full')
assert(get('site-tools').hidden)
site.configure(true,false)
assert(!get('site-tools').hidden)
assert.equal(permissionCalls,0)
map.setLocation({x:450,north:395,accuracy:8})
map.centerLocation() // Before the grid has downloaded.
await new Promise(resolve=>setImmediate(resolve))
flush()
assert.equal(view.x,450)
assert.equal(view.z,-395)
assert(view.tilt>1.25&&view.zoom>8)
assert.deepEqual(get('location-marker').style.transform,'translate3d(196.5px,183.6px,0)')
assert(cone.hidden)
await compass.onclick()
assert.equal(permissionCalls,1)
reading({alpha:22,absolute:false})
assert(cone.hidden,'relative orientation must not masquerade as north')
reading({webkitCompassHeading:0,webkitCompassAccuracy:10})
assert(!cone.hidden)
assert(Math.abs(angle()-Math.atan2(Math.sin(view.yaw),Math.sin(view.tilt)*Math.cos(view.yaw)))<1e-6)
map.north()
flush()
assert(Math.abs(angle())<1e-6)
reading({webkitCompassHeading:90,webkitCompassAccuracy:8})
assert(Math.abs(angle()-Math.PI/2)<1e-6)
reading({webkitCompassHeading:90,webkitCompassAccuracy:-1})
assert(cone.hidden)
screen.orientation.angle=90
reading({alpha:90,absolute:true},'deviceorientationabsolute')
assert(!cone.hidden&&Math.abs(angle())<1e-6)
expand.onclick()
assert(full()&&!cone.hidden)
doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}))
assert(!full())
const stale=[...timers.keys()].find(fn=>timers.get(fn)===6000)
stale()
assert(cone.hidden)
reading({webkitCompassHeading:50})
assert(cone.hidden)
ctx.DeviceOrientationEvent.requestPermission=async()=>'denied'
await compass.onclick()
assert.equal(compass.getAttribute('aria-pressed'),'false')
let grant
ctx.DeviceOrientationEvent.requestPermission=()=>new Promise(resolve=>{grant=resolve})
const waiting=compass.onclick()
site.configure(true,true)
grant('granted')
await waiting
reading({webkitCompassHeading:50})
assert(compass.disabled&&cone.hidden)
site.configure(true,false)
expand.onclick()
assert(full())
site.configure(false,false)
assert(!full()&&get('site-tools').hidden&&cone.hidden)
console.log('Field map close-up, sensor opt-in, projected compass, denial, stale events, pause and fullscreen exit OK')
