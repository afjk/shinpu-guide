// Run from the project root. Exercise the real map and height field, stubbing only browser APIs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
global.window=global
for(const file of ['points','guide-views','terrain','trails'])require(path.resolve('dist',file+'.js'))
const W=393,H=360,frames=new Map(),selected=[]
const seasons=['spring','summer','autumn','winter']
let els,frame=0,view,grid,rendered,section,reduced=true
// Each createMap simulates opening a fresh page. Retire old page timers/frames
// so a delayed drag-settle render can't overwrite the next map's test snapshot.
const nativeTimeout=global.setTimeout,nativeClear=global.clearTimeout,mapTimers=new Set()
global.setTimeout=(fn,ms,...args)=>{
 const id=nativeTimeout(()=>{mapTimers.delete(id);fn(...args)},ms)
 mapTimers.add(id);return id
}
global.clearTimeout=id=>{mapTimers.delete(id);nativeClear(id)}
function node(){
 const flags=new Set(),attrs={}
 return {children:[],style:{setProperty(k,v){this[k]=v}},hidden:false,append(b){this.children.push(b)},replaceChildren(...items){this.children=items},
  classList:{add:c=>flags.add(c),remove:c=>flags.delete(c),toggle:(c,v)=>v?flags.add(c):flags.delete(c),contains:c=>flags.has(c)},
  setAttribute:(k,v)=>attrs[k]=String(v),getAttribute:k=>attrs[k],removeAttribute:k=>delete attrs[k],setPointerCapture(){},
  getBoundingClientRect:()=>({left:7,top:54})}
}
const get=id=>els[id]??=node()
Object.assign(global,{
 document:{createElement:node,getElementById:get,addEventListener(){}},devicePixelRatio:3,
 Image:class{async decode(){}},ResizeObserver:class{constructor(f){this.observe=f}},
 fetch:async file=>({ok:true,arrayBuffer:()=>Uint8Array.from(fs.readFileSync('dist/'+file)).buffer}),
 requestAnimationFrame:f=>{frames.set(++frame,f);return frame},cancelAnimationFrame:id=>frames.delete(id),
 matchMedia:()=>({matches:reduced}),groundRenderer:()=> (t,v)=>{rendered=t;grid=t.grid;view={...v}},
 shinpuDiorama:aerial=>(surface,k,season,contours)=>({
   img:{source:aerial.src,samples:surface.length,k,season,contours},art:{trees:[],faces:[],atlas:{season}}
 }),
 makeSectionProfile:(host,dismiss)=>({show(a,b,samples){section={a,b,samples,dismiss}},hide(){section=null}})
})
function flush(){while(frames.size){const [id,f]=frames.entries().next().value;frames.delete(id);f(performance.now())}}
const controls={
 '#north':[11,10,48,48],'.layers':[138,11,246,42],'#tools':[346,121,37,207],
 get '#map-options'(){return [9,285,get('season').hidden?98:305,39]},
 get '.caption span:first-child'(){return [8,330,get('osm').hidden?225:270,25]}
}
function createMap(search='',timestamp=Date.parse('2026-06-01T00:00:00+09:00')){
 for(const id of mapTimers)clearTimeout(id)
 frames.clear()
 global.location=new URL('https://example.test/shinpu-guide/'+search)
 els={}
 rendered=null
 for(const key of Object.keys(controls)){
   get(key).getBoundingClientRect=()=>{
     const [x,y,width,height]=controls[key]
     return {left:x,top:y,width,height,right:x+width,bottom:y+height}
   }
 }
 for(const id of ['photo','garden','lines','fine'])get(id).setAttribute('aria-pressed','false')
 get('season').hidden=get('osm').hidden=true
 const now=Date.now
 Date.now=()=>timestamp
 try{
   return makeMap({clientWidth:W,clientHeight:H,querySelector:get,getBoundingClientRect:()=>({left:0,top:0})},i=>selected.push(i))
 }finally{Date.now=now}
}
const map=createMap()
const scene=get('scene'),layer=get('pins'),pins=layer.children,menu=get('nearby')
function pointer(action,[x,y],id=1){
 scene['onpointer'+action]({pointerId:id,pointerType:'touch',button:0,clientX:x+7,clientY:y+54})
 flush()
}
function tap(at){pointer('down',at);pointer('up',at)}
function pos(i){
 const m=pins[i].style.transform.match(/^translate3d\(([^,]+)px,([^,]+)px,/)
 return [+m[1],+m[2]]
}
function badge(i){
 const [x,y]=pos(i)
 return [x+parseFloat(pins[i].style['--dx']),y+parseFloat(pins[i].style['--dy'])]
}
let last
function checkNumbers(){
 const coords=pins.map((p,i)=>p.hidden?null:badge(i))
 const boxes=Object.values(controls)
 coords.forEach((xy,i)=>{
   if(!xy)return
   const [x,y]=xy
   assert(pins[i].getAttribute('aria-label')===String(i+1)+' '+points[i].name)
   assert(x>=11.99&&x<=W-11.99&&y>=11.99&&y<=H-11.99)
   for(const [a,b,w,h] of boxes){
     assert(Math.hypot(Math.max(0,a-x,x-a-w),Math.max(0,b-y,y-b-h))>=11.5,'number under a control '+i)
   }
   for(let j=0;j<i;j++)if(coords[j]){
     const [a,b]=coords[j]
     assert(Math.hypot(x-a,y-b)>=23,'numbers overlap '+i+' '+j)
   }
   if(last?.[i]){
     const [a,b]=last[i]
     assert(Math.hypot(x-a,y-b)<9,'jump at '+i)
   }
 })
 last=coords
}
// Check against the same world-to-screen convention as the vertex shader.
function checkProjection(){
 const {sin,cos,hypot}=Math,{yaw:a,tilt:b,zoom,x,z,h}=view,{k}=rendered,s=Math.min(W/1060,H/930)*zoom
 anchors.forEach(([east,north],i)=>{
  const X=east-x,Z=-north-z,Y=grid[north*k*(800*k+1)+east*k]-h
  const u=W/2+s*(cos(a)*X-sin(a)*Z),v=H*.51+s*(sin(b)*(sin(a)*X+cos(a)*Z)-cos(b)*Y)
  if(u<0||u>W||v<0||v>H)return
  assert(!pins[i].hidden,'hidden pin '+i)
  const [px,py]=pos(i)
  assert(hypot(px-u,py-v)<.01,'shifted pin '+i)
 })
}
function checkRotation(){
 const start=view.yaw
 last=null
 checkProjection();checkNumbers()
 for(let pass=0;pass<3;pass++){
  pointer('down',[40,130])
  for(let step=1;step<=120;step++){
   pointer('move',[40+step*Math.PI*2/(360*.008),130]);checkProjection();checkNumbers()
  }
  pointer('up',[40+Math.PI*2/(3*.008),130])
 }
 assert(Math.abs(start-view.yaw-2*Math.PI)<1e-8)
}
setImmediate(async()=>{
 flush()
 assert.equal(pins.length,15);assert.equal(grid.length,801*601)
 pins.forEach((pin,i)=>assert.equal(pin.innerHTML,'<b>'+(i+1)+'</b><span>'+points[i].name+'</span>'))
 checkRotation()
 const [x,y]=pos(2)
 pointer('down',[x,y]);pointer('move',[x+16,y]);pointer('move',[x,y]);pointer('up',[x,y])
 pointer('down',[x,y]);pointer('down',[x+40,y],2);pointer('move',[x+60,y],2)
 pointer('up',[x+60,y],2);pointer('up',[x,y]);assert(view.zoom>1)
 assert.deepEqual(selected,[]);assert(menu.hidden)
 map.overview();flush()
 map.togglePins();tap(pos(2));assert.deepEqual(selected,[]);map.togglePins()
 tap(pos(2));assert.deepEqual(selected,[2])
 tap(badge(4).map((v,i)=>(v+badge(5)[i])/2))
 assert(!menu.hidden);assert.deepEqual(selected,[2])
 const names=menu.children.map(b=>b.textContent)
 assert(names.includes('5 '+points[4].name)&&names.includes('6 '+points[5].name))
 menu.children[names.indexOf('6 '+points[5].name)].onclick();assert(menu.hidden);assert.deepEqual(selected,[2,5])
 map.focus(5);flush();assert(pins[5].classList.contains('current'));checkProjection()
 assert(pins[5].classList.contains('below'),'label must clear the adjacent marker')
 pointer('down',[60,160]);pointer('move',[260,160])
 assert(layer.classList.contains('moving')&&pins[5].classList.contains('below'))
 pointer('cancel',[260,160]);pointer('up',[260,160])
 assert.deepEqual(selected,[2,5])
 map.focus(0,1);flush()
 checkProjection();assert(!pins[0].hidden&&!pins[1].hidden)
 assert(pins[0].classList.contains('current')&&pins[1].classList.contains('other'))
 map.overview();flush();checkProjection()
 pins[8].onclick({detail:0});assert.deepEqual(selected,[2,5,8])
 selected.length=0
 pins.forEach((_,i)=>tap(badge(i)))
 assert.deepEqual(selected,pins.map((_,i)=>i))
 const marker=scene.children.find(e=>e.id==='location-marker')
 const markerPoint=()=>marker.style.transform.match(/translate3d\(([^,]+)px,([^,]+)px,/).slice(1).map(Number)
 const place=i=>({x:anchors[i][0],north:anchors[i][1],accuracy:10})
 const distance=([x,y],[u,v])=>Math.hypot(x-u,y-v)
 function verifyDot(i){
   assert(!marker.hidden)
   assert(distance(markerPoint(),pos(i))<.01,'marker left its geographic anchor')
   assert(Math.abs(parseFloat(marker.style.height)-parseFloat(marker.style.width)*Math.sin(view.tilt))<.01)
   pins.forEach((p,j)=>{
     if(!p.hidden)assert(distance(markerPoint(),badge(j))>=20,'marker obscured pin '+j+' at '+i)
   })
   checkProjection();checkNumbers()
 }
 assert(marker.hidden)
 const initial={...view}
 for(let i=0;i<pins.length;i++){
   map.setLocation(place(i));flush()
   last=null;verifyDot(i)
   assert.deepEqual(view,initial,'a position update moved the camera')
 }
 for(let i=0;i<pins.length;i++){
   map.setLocation(place(i));flush()
   last=null
   pointer('down',[60,150])
   for(let n=1;n<=360;n++){
     pointer('move',[60+n*Math.PI/(180*.008),150])
     verifyDot(i)
   }
   pointer('up',[60,150])
 }
 map.togglePins();assert(layer.hidden&&!marker.hidden)
 map.setLocation({x:416.3,north:343.4,accuracy:15})
 map.centerLocation();flush()
 assert(distance(markerPoint(),[W/2,H*.51])<.01)
 let picked=[]
 const choose=()=>map.pickLocation(pt=>picked.push(pt))
 choose()
 pointer('down',[60,150]);pointer('move',[90,145]);pointer('up',[90,145])
 assert.equal(picked.length,0,'drag was counted as a location pick')
 tap(markerPoint())
 assert(distance([picked[0].x,picked[0].north],[416.3,343.4])<.1)
 map.togglePins();map.overview();flush()
 choose();tap(badge(5))
 assert.deepEqual(picked[1],{x:574,north:69})
 choose();tap([1,1]);assert.equal(picked[2],null)
 choose();map.pickLocation(null);tap(badge(5))
 assert.equal(picked.length,3);assert.equal(selected.length,16)
 for(let i=0;i<anchors.length;i++)for(let j=0;j<anchors.length;j++){
   map.frameTrip(place(i),place(j));flush()
   for(const k of [i,j]){
     map.setLocation(place(k));flush()
     assert(!marker.hidden,'trip endpoint outside map')
     assert(distance(markerPoint(),pos(k))<.01)
   }
 }
 for(const [x,north] of [[0,0],[800,600]]){
   map.setLocation({x,north,accuracy:3})
   map.centerLocation();flush()
   assert(distance(markerPoint(),[W/2,H*.51])<.01)
 }
 for(const bad of [{x:-1,north:10},{x:0,north:NaN},null]){
   map.setLocation(bad);flush();assert(marker.hidden)
 }
 map.overview();flush()
 const hasLine=()=>get('terrain-line').getAttribute('hidden')===undefined
 const opening=index=>({index,opening:true,text:points[index].intro})
 for(let i=0;i<points.length;i++){
   map.present(opening(i),true,false,true);flush();checkProjection()
   assert(!pins[i].hidden,'selected pin outside guided view '+(i+1))
 }
 map.present(opening(5),true,false,true);flush()
 assert(hasLine()&&get('terrain-line').classList.contains('trace'))
 const arc=get('terrain-ink').getAttribute('d')
 assert(arc.startsWith('M')&&!arc.includes('NaN'))
 map.zoom(1.1);flush()
 assert.notEqual(arc,get('terrain-ink').getAttribute('d'))
 const compare=(a,b,answer)=>{
   map.present(answer,true,false,true);flush();checkProjection()
   assert(hasLine()&&get('terrain-line').classList.contains('section'))
   assert.deepEqual([section.a,section.b,section.samples.length],[a,b,121])
   assert.equal(Math.round(section.samples[0]),points[a].elevation)
   assert.equal(Math.round(section.samples.at(-1)),points[b].elevation)
   assert(!pins[a].hidden&&!pins[b].hidden&&pos(a)[0]<pos(b)[0])
 }
 compare(4,5,{index:4,pair:[4,5],view:'side'})
 compare(5,4,{index:5,source:points[5].detail})
 compare(0,1,{index:0,pair:[0,1],section:true})
 section.dismiss();flush();assert(!section&&!hasLine())
 const gate={...opening(3),text:'ここが大手門。半円形の盛り上がりが見えますか？'}
 function startGate(){
   reduced=false
   const cue=map.present(gate,true,true,true)
   reduced=true;flush()
   assert(!hasLine());assert.equal(typeof cue,'function')
   return cue
 }
 const cue=startGate()
 cue('ここが大手門。');flush();assert(!hasLine())
 cue('半円形の盛り上がりが見えますか？');flush();assert(hasLine())
 const interrupted=startGate()
 pointer('down',[30,120]);pointer('move',[100,145]);pointer('up',[100,145])
 const manual={...view}
 interrupted('半円形');flush();assert(!hasLine());assert.deepEqual(view,manual)
 const old=startGate()
 map.present(opening(11),true,false,true);flush()
 old('半円形');flush();assert(!hasLine()&&view.tilt<.5)
 for(const sound of [false,true]){
   assert.equal(map.present(gate,true,sound,true),undefined);flush();assert(hasLine())
 }
 map.present(gate,true,true,false);flush();assert(!hasLine())
 for(const route of shinpuTrails.courses){
   map.setTrail(route.path,true);flush()
   assert.equal(get('trail-layer').getAttribute('hidden'),undefined)
   const line=get('trail-path').getAttribute('d')
   assert(!line.includes('NaN')&&line.split('L').length>300)
   for(const xy of line.slice(1).split('L')){
     const [x,y]=xy.split(' ').map(Number)
     assert(x>=0&&x<=W&&y>=0&&y<=H,'trail outside map')
   }
   for(const seg of route.legs){
     map.frameTrip(seg.path[0],seg.path.at(-1),seg.path);flush()
     for(let k=0;k<=24;k++){
       map.setLocation({...seg.sample(k/24),accuracy:5});flush()
       assert(!marker.hidden,'simulated location clipped')
     }
   }
   map.present(opening(5),true,false,true);flush()
   assert(hasLine()&&get('trail-layer').getAttribute('hidden')===undefined)
   assert.notEqual(get('trail-path').getAttribute('d'),line)
   map.setTrail();flush()
   assert.equal(get('trail-layer').getAttribute('hidden'),'')
   assert(hasLine())
 }
 console.log('Guided views, projection, live and reduced-motion cues, input override and elevation sections OK')
 console.log('Location marker, accuracy, rotating with 15 pins, trip framing, terrain picking and cancellation OK')
 console.log('393×360, 15 visible numbers and tap targets, 360° projection, drag, pinch, visibility, taps, close pairs, comparison and keyboard OK')
 await checkLayers()
})

async function checkLayers(){
 // The DOM stub creates any requested ID, so check the real controls as well.
 const html=fs.readFileSync('dist/index.html','utf8')
 const group=html.match(/<div\b[^>]*\bid="season"[^>]*>([\s\S]*?)<\/div>/)
 assert(group,'missing season button group')
 assert.match(group[0],/^<div\b[^>]*\brole="group"/)
 assert.match(group[0],/^<div\b[^>]*\bhidden\b/)
 assert.deepEqual(Array.from(group[1].matchAll(/<button\b[^>]*\bid="season-(\w+)"/g),m=>m[1]),seasons)
 // The browser loads a grid and decodes an image before requesting a new frame.
 async function settle(){await new Promise(resolve=>setImmediate(resolve));flush()}
 function expectLayer(mode,season,lines=false,k=1){
   const garden=mode==='garden',photo=mode==='photo'
   assert(get('retry').hidden,'layer failed to load')
   for(const [id,active] of Object.entries({photo,garden,lines,fine:k===2})){
     assert.equal(get(id).getAttribute('aria-pressed'),String(active),id)
   }
   assert.equal(get('season').hidden,!garden)
   assert.equal(get('osm').hidden,!garden)
   assert.equal(get('pin-note').hidden,garden)
   assert.equal(rendered.k,k)
   assert.equal(grid.length,(800*k+1)*(600*k+1))
   if(garden){
     for(const name of seasons){
       assert.equal(get('season-'+name).getAttribute('aria-pressed'),String(name===season),'season-'+name)
     }
     assert.deepEqual(rendered.img,{source:'aerial.jpg',samples:grid.length,k,season,contours:lines})
     assert.equal(rendered.art.atlas.season,season)
   }else{
     assert(!rendered.art,'garden props leaked onto the base map')
     assert.equal(rendered.img.src,(photo?'aerial':'relief')+(lines?(k===2?'-lines-fine':'-lines'):'')+'.jpg')
   }
 }
 map.setTrail(shinpuTrails.courses[0].path,true)
 map.focus(5);flush()
 const camera={...view}
 async function switchTo(id,mode,season,lines,k){
   get(id).onclick()
   await settle()
   expectLayer(mode,season,lines,k)
   assert.deepEqual(view,camera,'changing layers moved the camera')
   assert(pins[5].classList.contains('current'))
   assert.equal(get('trail-layer').getAttribute('hidden'),undefined)
   checkProjection();last=null;checkNumbers()
 }
 expectLayer('garden','summer')
 await switchTo('garden','relief')
 await switchTo('garden','garden','summer')
 await switchTo('photo','photo')
 await switchTo('garden','garden','summer')
 for(const season of ['winter','spring','summer','autumn'])await switchTo('season-'+season,'garden',season)
 await switchTo('lines','garden','autumn',true)
 await switchTo('fine','garden','autumn',true,2)
 await switchTo('photo','photo',null,true,2)
 await switchTo('garden','garden','autumn',true,2)
 await switchTo('garden','relief',null,true,2)
 await switchTo('garden','garden','autumn',true,2)
 map.overview();flush();checkRotation()
 createMap('?map=garden&season=spring')
 await settle()
 expectLayer('garden','spring')
 createMap('?map=garden&season=invalid')
 await settle()
 expectLayer('garden','summer')
 createMap('?map=invalid&season=winter')
 await settle()
 expectLayer('garden','winter')
 createMap('?map=relief')
 await settle()
 expectLayer('relief')
 createMap('?route=stairs')
 await settle()
 expectLayer('garden','summer')
 // Verify the last millisecond of the old season and midnight in Japan.
 for(const [i,month] of ['03','06','09','12'].entries()){
   const midnight=Date.parse('2026-'+month+'-01T00:00:00+09:00')
   for(const [when,season] of [[midnight-1,seasons.at(i-1)],[midnight,seasons[i]]]){
     createMap('',when)
     await settle()
     expectLayer('garden',season)
   }
 }
 console.log('Garden, seasonal buttons and JST defaults, layer switches, independent contours and grid, preserved focus and direct links OK')
}
