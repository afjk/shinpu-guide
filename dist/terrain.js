// Point order matches points.js. Easting, northing in metres in the GLB grid.
// These are approximate observation targets, not surveyed feature boundaries.
window.anchors=[
 [410,350],[285,340],[355,210],[555,145],[570,95],[574,69],
 [155,429],[486,565],[332,551],[190,425],[460,370],[206,312],[520,210],[440,495]
]
window.makeMap=function(el,onSelect){
 const canvas=el.querySelector('canvas'),layer=document.getElementById('pins')
 const scene=document.getElementById('scene'),nearby=document.getElementById('nearby')
 const {max,min,sin,cos,hypot,exp,PI}=Math
 const clamp=(a,l=0,h=1)=>max(l,min(h,a))
 const smooth=a=>(a=clamp(a),a*a*(3-2*a))
 const init=()=>({yaw:-.48,tilt:.82,zoom:1,x:400,z:-300,h:61})
 let guidedView,view=init(),W=0,H=0,S=1,selected=-1,other=-1,frame=0,anim=0,pan=false
 const draw=groundRenderer(canvas)
 let terrain=null,revision=0,settle=0,fast=false,dragging=false,heights={}
 const buttons=['photo','lines','fine'].map(id=>document.getElementById(id))
 const status=document.getElementById('map-status')
 const retry=document.getElementById('retry')
 function project(x,y,z){
   x-=view.x;z-=view.z
   let d=sin(view.yaw)*x+cos(view.yaw)*z
   return [W/2+S*(cos(view.yaw)*x-sin(view.yaw)*z),H*.51+S*(sin(view.tilt)*d-cos(view.tilt)*(y-view.h))]
 }
 const pins=anchors.map(([x,north],i)=>{
   const btn=document.createElement('button')
   btn.className='pin'
   const number=String(i+1)
   btn.innerHTML='<b>'+number+'</b><span>'+points[i].name+'</span>'
   btn.setAttribute('aria-label',number+' '+points[i].name)
   // Pointer releases use the visible numbers, even if touch targets overlap.
   // Keep native button activation for keyboards and assistive technology.
   btn.onclick=e=>{if(e.detail===0)onSelect(i)}
   layer.append(btn)
   return {i,x,z:-north,y:0,btn,sx:0,sy:0,nx:0,ny:0,dx:0,dy:0}
 })
 layer.style.visibility='hidden'
 async function loadGrid(k){
   if(heights[k])return heights[k]
   const response=await fetch('surface'+k+'.bin')
   if(!response.ok)throw Error(response.status)
   const grid=new Float32Array(await response.arrayBuffer())
   if(grid.length!==(800*k+1)*(600*k+1))throw Error('grid')
   return heights[k]=grid
 }
 function setPressed(b,yes){b.setAttribute('aria-pressed',yes?'true':'false')}
 async function load(){
   const token=++revision
   const [photo,lines,fine]=buttons.map(b=>b.getAttribute('aria-pressed')==='true')
   const k=fine?2:1
   status.textContent=terrain?'表示を切り替えています…':'地形を読み込んでいます…'
   retry.hidden=true
   const img=new Image()
   img.src=(photo?'aerial':'relief')+(lines?'-lines'+(fine?'-fine':''):'')+'.jpg'
   try{
     const [grid]=await Promise.all([loadGrid(k),img.decode()])
     if(token!==revision)return
     const firstLoad=!terrain
     terrain={grid,img,k,photo,lines}
     pins.forEach((p,i)=>{
       p.y=grid[-p.z*k*(800*k+1)+p.x*k]
       points[i].elevation=Math.round(p.y+396.5)
       p.btn.setAttribute('aria-description','標高 約'+points[i].elevation+' m')
     })
     buttons[2].setAttribute('aria-label',fine?'標準の1m格子に切り替え':'高精細な0.5m格子に切り替え');buttons[2].textContent=fine?'0.5 m':'1 m'
     document.getElementById('elevation').textContent=selected<0?'':'標高 約'+points[selected].elevation+' m'
     layer.style.visibility='visible'
     if(firstLoad&&selected>=0)focus(selected,other,guidedView)
     status.textContent=''
     update()
   }catch(e){
     if(token!==revision)return
     status.textContent='読み込めませんでした。'
     retry.hidden=false
     if(terrain)buttons.forEach((b,i)=>setPressed(b,[terrain.photo,terrain.lines,terrain.k===2][i]))
   }
 }
 retry.onclick=load
 buttons.forEach(b=>b.onclick=()=>{setPressed(b,b.getAttribute('aria-pressed')!=='true');load()})
 function render(){
   frame=0
   S=min(W/1060,H/930)*view.zoom
   if(!W||!H||!terrain)return
   draw(terrain,view,W,H,S,fast)
   el.querySelector('#needle').style.transform='rotate('+view.yaw+'rad)'
   // Each marker's centre is the projected grid point. Never move a marker
   // to find room for text or hide a neighbour because a label overlaps it.
   for(const p of pins){
     const {btn,i}=p,[x,y]=project(p.x,p.y,p.z)
     p.sx=x;p.sy=y
     btn.hidden=x<0||x>W||y<0||y>H
     if(btn.hidden){p.dx=p.dy=0;continue}
     btn.style.transform='translate3d('+p.sx+'px,'+p.sy+'px,0) translate(-50%,-50%)'
     btn.classList.toggle('current',i===selected)
     btn.classList.toggle('other',i===other)
     if(btn.getAttribute('aria-pressed')!==String(i===selected))setPressed(btn,i===selected)
   }
   placeNumbers()
   if(!fast&&!dragging&&selected>=0)placeCaptions()
   layer.classList.toggle('moving',fast||dragging)
 }
 // Keep numbers clear of the controls. Taper each margin diagonally at
 // its ends so rotating through a corner doesn't flip between placements.
 let margins=[]
 function measureControls(){
   const viewport=el.getBoundingClientRect()
   margins=['#north','.layers','#tools','.caption span:first-child'].map(selector=>{
     const box=el.querySelector(selector).getBoundingClientRect()
     return box.width?{left:box.left-viewport.left-15,right:box.right-viewport.left+15,
       top:box.top-viewport.top-15,bottom:box.bottom-viewport.top+15}:null
   })
 }
 function contain(p){
   const [north,layers,tools,credit]=margins
   let top=12,right=W-12,bottom=H-12
   if(north)top=max(top,north.bottom-max(0,p.nx-north.right))
   if(layers)top=max(top,layers.bottom-max(0,layers.left-p.nx))
   if(credit)bottom=min(bottom,credit.top+max(0,p.nx-credit.right))
   p.ny=clamp(p.ny,min(top,H*.4),max(bottom,H*.6))
   if(tools)right=min(right,tools.left+max(0,tools.top-p.ny))
   p.nx=clamp(p.nx,12,right)
 }
 function placeNumbers(){
   // Carry each badge's local offset with its anchor. Relax it towards zero,
   // separating touching badges along their shared axis, without changing slots.
   const visible=pins.filter(p=>!p.btn.hidden)
   const gap=25
   for(const p of visible){
     p.nx=p.sx+p.dx*.7
     p.ny=p.sy+p.dy*.7
     contain(p)
   }
   for(let pass=0;pass<32;pass++){
     let done=true
     for(let i=0;i<visible.length;i++){
       const p=visible[i]
       for(let j=0;j<i;j++){
         const q=visible[j],dx=p.nx-q.nx,dy=p.ny-q.ny,d=hypot(dx,dy)
         if(d>=gap-.01)continue
         const push=(gap-d)/2,tx=d?push*dx/d:push,ty=d?push*dy/d:0
         p.nx+=tx;p.ny+=ty;q.nx-=tx;q.ny-=ty
         done=false
       }
       contain(p)
     }
     if(done)break
   }
   for(const p of visible){
     p.dx=p.nx-p.sx;p.dy=p.ny-p.sy
     p.btn.style.setProperty('--dx',p.dx+'px')
     p.btn.style.setProperty('--dy',p.dy+'px')
     const length=hypot(p.dx,p.dy)
     p.btn.classList.toggle('offset',length>13)
     if(length>13){
       p.btn.style.setProperty('--stem',length+'px')
       p.btn.style.setProperty('--angle',Math.atan2(p.dy,p.dx)+'rad')
     }
   }
 }
 function placeCaptions(){
   // Reserve room for every number. Only the optional name may change sides
   // or yield to a neighbour, and only once the view has stopped moving.
   for(const i of [selected,other]){
     if(i<0||pins[i].btn.hidden)continue
     const p=pins[i],half=25+points[i].name.length*7
     let below=other>=0?(pins[selected].ny>pins[other].ny)===(i===selected):p.btn.classList.contains('below')
     function blocked(lower){
       const cy=p.ny+(lower?36:-36)
       if(cy<18||cy>H-18||cy<78&&p.nx+half>W-240)return true
       return pins.some(q=>q!==p&&!q.btn.hidden&&Math.abs(q.nx-p.nx)<half&&Math.abs(q.ny-cy)<29)
     }
     if(blocked(below)&&!blocked(!below))below=!below
     p.btn.classList.toggle('below',below)
     p.btn.classList.toggle('crowded',blocked(below))
   }
 }
 function update(moving=false){
   clearTimeout(settle);fast=moving
   if(moving)settle=setTimeout(()=>update(false),125)
   if(!frame)frame=requestAnimationFrame(render)
 }
 new ResizeObserver(()=>{W=el.clientWidth;H=el.clientHeight;measureControls();const d=min(devicePixelRatio,2);canvas.width=W*d;canvas.height=H*d;update()}).observe(el)
 function focus(i,second=-1,angle){
   guidedView=angle
   preview(-1);dismiss()
   if(i!==selected||second!==other){
     pins[selected]?.btn.classList.remove('below')
     pins[other]?.btn.classList.remove('below')
   }
   selected=i;other=second
   document.getElementById('elevation').textContent=i<0||!terrain?'':'標高 約'+points[i].elevation+' m'
   if(i<0||!terrain){update();return}
   let {x,y,z}=pins[i]
   const pose={...view,x,h:y,z,zoom:[4,5,7,8].includes(i)?4.9:3.15}
   if(other>=0){
     const b=pins[other]
     const distance=hypot(x-b.x,z-b.z,y-b.y)
     const zoom=clamp(620/max(1,distance),1,6)
     Object.assign(pose,{x:(x+b.x)/2,h:(y+b.y)/2,z:(z+b.z)/2,zoom,tilt:max(view.tilt,.8)})
   }
   if(angle){
     const yaw=angle==='side'?PI/2:0
     pose.yaw=yaw+Math.round((view.yaw-yaw)/(2*PI))*2*PI
     pose.tilt=angle==='side'?.38:1.42
   }
   move(pose)
 }
 load()
 function move(to){
   cancelAnimationFrame(anim)
   const start=performance.now(),from={...view}
   function tick(t){let k=matchMedia('(prefers-reduced-motion: reduce)').matches?1:smooth((t-start)/450)
    for(let key in from)view[key]=from[key]+(to[key]-from[key])*k
    update(k<1);if(k<1)anim=requestAnimationFrame(tick)}
   anim=requestAnimationFrame(tick)
 }
 function slide(dx,dy){
   let a=dx/S,b=dy/S/sin(view.tilt)
   view.x=clamp(view.x-a*cos(view.yaw)-b*sin(view.yaw),0,800)
   view.z=clamp(view.z+a*sin(view.yaw)-b*cos(view.yaw),-600,0)
 }
 let hovered=-1
 function preview(i){
   if(i===hovered)return
   pins[hovered]?.btn.classList.remove('preview')
   hovered=i
   pins[i]?.btn.classList.add('preview')
 }
 function dismiss(){nearby.hidden=true}
 document.addEventListener('pointerdown',e=>{if(!nearby.hidden&&!nearby.contains(e.target))dismiss()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss()})
 function candidates(e){
   if(!terrain||layer.hidden)return []
   const rect=scene.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
   const r=e.pointerType==='mouse'?14:22
   return pins.filter(p=>!p.btn.hidden)
     .map(p=>({i:p.i,d:hypot(x-p.nx,y-p.ny)}))
     .filter(p=>p.d<=r).sort((a,b)=>a.d-b.d)
 }
 function pick(e){
   const hits=candidates(e)
   if(!hits.length)return
   // A clear tap starts the audio immediately. Offer names only for a near tie.
   const tolerance=e.pointerType==='mouse'?2:6
   const close=hits.filter(p=>p.d-hits[0].d<=tolerance)
   if(close.length===1){onSelect(close[0].i);return}
   nearby.replaceChildren(...close.map(({i})=>{
     const b=document.createElement('button')
     b.textContent=pins[i].btn.getAttribute('aria-label')
     b.onclick=()=>{dismiss();onSelect(i)}
     return b
   }))
   nearby.hidden=false
 }
 const pointers=new Map()
 let tap=null
 const pair=()=>{let [a,b]=pointers.values();return [(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,hypot(a.clientX-b.clientX,a.clientY-b.clientY)]}
 scene.oncontextmenu=e=>e.preventDefault()
 scene.onpointerleave=()=>preview(-1)
 scene.onpointerdown=e=>{
   cancelAnimationFrame(anim);preview(-1);dismiss()
   scene.setPointerCapture(e.pointerId)
   tap=!pointers.size&&e.button===0&&!e.shiftKey?e:null
   pointers.set(e.pointerId,e)
 }
 function releasePointer(e){
   if(!pointers.delete(e.pointerId))return false
   tap=null
   if(!pointers.size&&dragging){dragging=false;update(true)}
   return true
 }
 scene.onlostpointercapture=scene.onpointercancel=releasePointer
 const withinTap=e=>tap&&tap.pointerId===e.pointerId&&hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<(e.pointerType==='mouse'?4:8)
 scene.onpointerup=e=>{
   const activate=withinTap(e)
   if(releasePointer(e)&&activate)pick(e)
 }
 scene.onpointermove=e=>{
   const old=pointers.get(e.pointerId)
   if(!old){
     if(e.pointerType==='mouse'&&!pointers.size)preview(candidates(e)[0]?.i??-1)
     return
   }
   if(withinTap(e))return
   tap=null;dragging=true
   if(pointers.size===2){
    let [x,y,d]=pair();pointers.set(e.pointerId,e);let [a,b,r]=pair();slide(a-x,b-y);view.zoom=clamp(view.zoom*r/max(1,d),.62,14)
   }else{
    pointers.set(e.pointerId,e)
    let dx=e.clientX-old.clientX,dy=e.clientY-old.clientY
    if(pan||e.buttons===2||e.shiftKey)slide(dx,dy)
    else{view.yaw-=dx*.008;view.tilt=clamp(view.tilt+dy*.007,.22,1.56)}
   }
   update(true)
 }
 const zoom=k=>{cancelAnimationFrame(anim);preview(-1);dismiss();view.zoom=clamp(view.zoom*k,.62,14);update(true)}
 scene.onwheel=e=>{e.preventDefault();zoom(exp(-e.deltaY*.0015))}
 function reset(){pins[other]?.btn.classList.remove('below');other=-1;preview(-1);dismiss();move(init())}
 return {focus,preview,reset,zoom,
   overview(){selected=-1;reset()},
   togglePins(){preview(-1);dismiss();layer.hidden=!layer.hidden},
   north(){move({...view,yaw:Math.round(view.yaw/(2*PI))*2*PI})},
   pan(){return pan=!pan}
 }
}
