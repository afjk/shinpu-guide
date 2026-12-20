// A position has one source at a time. The simulator supplies geographic
// coordinates to the same conversion and arrival detector as watchPosition.
window.makeFieldGuide=function({map,busy,arrive,prime,stopAudio}){
  const el=id=>document.getElementById(id)
  const modal=el('walk'), bar=el('walk-bar'), state=el('walk-state')
  const select=el('walk-stop'), chain=el('walk-auto'), pause=el('walk-pause')
  const precision=[...document.querySelectorAll('[data-accuracy]')]
  const detector=makeArrival(anchors)
  // Virtual stops, not walking directions. Each leg takes four seconds.
  const order=[1,2,12,10,7,9,8,14,11,13,3,4,5,6].map(n=>n-1)
  const at=i=>({x:anchors[i][0],north:anchors[i][1]})
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.north-b.north)
  let mode='',paused=false,picking=false,timer=null,watch=null,generation=0
  let fix=null,shown=null,lastTime=0,leg=null,target=-1,accuracy=5,draft=5
  let autoWalk=false,quietSince=null,centerOnFix=false,problem=''
  let placedOption=null
  for(const [index,p] of points.entries()){
    const option=document.createElement('option')
    option.value=String(index)
    option.textContent=(index+1)+'　'+p.name
    select.append(option)
  }
  function write(node,text){
    if(node.textContent!==text)node.textContent=text
  }
  function message(s,warning=false){
    write(state,s)
    state.toggleAttribute('data-warning',warning)
  }
  function show(point){
    if(point!==shown){map.setLocation(point);shown=point}
    el('walk-center').disabled=!point
    write(el('walk-quality'),Number.isFinite(point?.accuracy)?'±'+Math.ceil(point.accuracy)+' m':'')
  }
  function configure(){
    bar.hidden=!mode
    el('walk-open').hidden=!!mode
    write(el('walk-mode'),mode==='sim'?'GPSシミュレーション':'現地ガイド')
    el('walk-next').hidden=mode!=='sim'||picking
    el('walk-center').hidden=mode!=='live'
    pause.hidden=picking
    pause.setAttribute('aria-label',paused?'再開':'一時停止')
    pause.setAttribute('aria-pressed',String(paused))
    pause.innerHTML=icon(paused?'play':'pause')
    el('walk-end').title='現地ガイドを終了'
  }
  function chooseAccuracy(value){
    draft=value
    for(const b of precision)b.setAttribute('aria-pressed',String(+b.dataset.accuracy===draft))
  }
  for(const b of precision)b.onclick=()=>chooseAccuracy(+b.dataset.accuracy)
  function labelStart(){
    const same=mode==='sim'&&!picking&&target===+select.value
    chain.disabled=+select.value===-1
    if(chain.disabled)chain.checked=false
    write(el('walk-start-text'),same?'設定を反映して続ける':mode==='sim'?'選んだ場所へ移動':'シミュレーション開始')
  }
  select.onchange=labelStart
  function settings(){
    const placed=mode==='sim'&&!picking&&target<0&&!!fix
    if(placed&&!placedOption){
      placedOption=document.createElement('option')
      placedOption.value='-1'
      placedOption.textContent='地図で指定した位置'
      select.append(placedOption)
    }
    if(placedOption)placedOption.disabled=placedOption.hidden=!placed
    select.value=String(placed||target>=0?target:0)
    chooseAccuracy(accuracy)
    chain.checked=autoWalk
    el('walk-restart').hidden=mode!=='sim'
    write(el('walk-live'),mode==='live'?'現在地を再取得':'現在地を使って開始')
    labelStart()
    quietSince=null
    detector.clear()
    modal.showModal()
  }
  el('walk-open').onclick=el('walk-settings').onclick=settings
  el('walk-dismiss').onclick=()=>modal.close()
  modal.addEventListener('close',()=>{lastTime=Date.now()})

  function unwatch(){
    generation++
    if(watch!==null)navigator.geolocation.clearWatch(watch)
    watch=null
  }
  function halt(){
    unwatch()
    clearInterval(timer)
    timer=null
    map.pickLocation(null)
    quietSince=null
    detector.clear()
    stopAudio()
  }
  function stop(){
    halt()
    detector.reset()
    mode='';leg=fix=null;target=-1;paused=picking=autoWalk=false
    problem='';accuracy=5
    show(null)
    configure()
  }
  function begin(next,restart=false){
    halt()
    if(mode!==next||restart){
      detector.reset()
      fix=null;target=-1;leg=null
      show(null)
    }
    mode=next
    problem='';picking=paused=false
    lastTime=Date.now()
    if(modal.open)modal.close()
    prime()
    configure()
  }
  function receive(longitude,latitude,precision,time){
    const xy=ShinpuGeo.toLocal(longitude,latitude)
    // A fix outside the region must not be clamped to an edge pin.
    fix={x:xy?.[0]??-1,north:xy?.[1]??-1,accuracy:precision,time}
  }
  function simulated(point,now){
    const [lon,lat]=ShinpuGeo.toGPS(point.x,point.north)
    receive(lon,lat,accuracy,now)
  }
  function advance(now){
    const delta=Math.max(0,Math.min(now-lastTime,500))
    if(leg){
      leg.elapsed+=delta
      const k=Math.min(1,leg.elapsed/4000)
      const {from,to}=leg
      simulated({x:from.x+(to.x-from.x)*k,north:from.north+(to.north-from.north)*k},now)
      if(k===1)leg=null
    }else if(fix){
      // Generate a fresh stationary fix without re-laying out the pins.
      fix.time=now
    }
  }
  function tick(){
    const now=Date.now()
    if(!mode||paused||picking||document.hidden||modal.open){lastTime=now;return}
    if(mode==='sim')advance(now)
    lastTime=now
    if(!fix){message(problem||'現在地を取得中…',!!problem);return}
    const occupied=busy()
    const r=detector.update(fix,now,occupied)
    const name=points[r.index]?.name
    const stale=r.state==='stale',outside=r.state==='outside'
    show(stale||outside?null:fix)
    if(centerOnFix&&shown){
      map.centerLocation()
      centerOnFix=false
    }
    if(r.state!=='visited'||occupied||leg)quietSince=null
    if(stale)return message('位置情報の更新待ち',true)
    if(outside)return message('新府城跡の地図の範囲外です',true)
    if(r.state==='poor')return message('精度不足で案内を保留中',true)
    if(r.state==='ambiguous')return message('地点が近いため案内を保留中',true)
    if(leg&&(r.index!==target||r.state!=='dwell'))return message(points[target].name+'まで '+Math.ceil(distance(fix,leg.to))+' m')
    if(r.state==='far')return message(name+'まで 約'+Math.round(r.distance)+' m')
    if(r.state==='dwell')return message(name+'　案内まで '+r.seconds+'秒')
    if(r.state==='busy')return message(name+'　会話・操作の終了待ち')
    if(r.state==='arrive'){
      message(name+'に到着')
      arrive(r.index)
      return
    }
    message(name+' 付近')
    if(mode==='sim'&&autoWalk&&!occupied&&!leg&&target===r.index){
      const next=order[order.indexOf(target)+1]
      if(next===undefined){autoWalk=false;return}
      if(quietSince===null)quietSince=now
      const remaining=5-Math.floor((now-quietSince)/1000)
      if(remaining<=0)travel(next)
      else message(points[next].name+'へ　あと '+remaining+'秒')
    }
  }
  function run(){
    lastTime=Date.now()
    timer=setInterval(tick,250)
    tick()
  }
  function travel(index,restart=false){
    begin('sim',restart)
    centerOnFix=false
    const to=at(index)
    const from=fix&&distance(fix,to)>20?{...fix}:{x:to.x-46,north:to.north}
    target=index
    leg={from,to,elapsed:0}
    map.frameTrip(from,to)
    run()
  }
  function applySettings(restart){
    const index=+select.value
    autoWalk=chain.checked
    accuracy=draft
    if(mode==='sim'&&!picking&&target===index&&(!restart||index<0)){
      begin('sim')
      if(restart)detector.reset()
      if(fix)simulated(fix,Date.now())
      run()
    }else travel(index,restart)
  }
  el('walk-start').onclick=()=>applySettings(false)
  el('walk-restart').onclick=()=>applySettings(true)
  el('walk-next').onclick=()=>{
    const current=target<0&&fix?order.reduce((i,j)=>distance(fix,at(i))<distance(fix,at(j))?i:j):target
    const next=order[(order.indexOf(current)+1)%order.length]
    travel(next)
  }
  function place(point){
    if(!point){
      message('地形の上をタップしてください',true)
      map.pickLocation(place)
      return
    }
    picking=false
    simulated(point,Date.now())
    configure()
    run()
  }
  el('walk-pick').onclick=()=>{
    begin('sim')
    picking=true;autoWalk=false;accuracy=draft;centerOnFix=false
    target=-1;leg=fix=null
    show(null)
    configure()
    message('地形か番号をタップして指定')
    map.pickLocation(place)
  }
  function live(){
    begin('live')
    target=-1;leg=fix=null;autoWalk=false;centerOnFix=true
    show(null)
    const version=generation
    function onFix(position){
      if(generation!==version||document.hidden)return
      if(fix&&position.timestamp<fix.time)return
      const c=position.coords
      receive(c.longitude,c.latitude,c.accuracy,position.timestamp)
      problem=''
      tick()
    }
    function onError(error){
      if(generation!==version)return
      fix=null;show(null);detector.clear()
      problem=error.code===1?'位置情報の許可が必要です':
        error.code===2?'現在地を取得できません':'現在地を再取得中…'
      message(problem,true)
      if(error.code===1){halt();paused=true;configure()}
    }
    run()
    try{
      if(!navigator.geolocation)throw Error('Geolocation unavailable')
      watch=navigator.geolocation.watchPosition(onFix,onError,
        {enableHighAccuracy:true,maximumAge:0,timeout:15000})
    }catch{
      halt();paused=true;configure()
      message('この環境では位置情報を使えません',true)
    }
  }
  el('walk-live').onclick=live
  el('walk-center').onclick=()=>map.centerLocation()
  function suspend(){
    if(!mode||paused)return
    if(picking){stop();return}
    halt()
    paused=true
    if(mode==='live'){fix=null;show(null)}
    configure()
    message('一時停止中')
  }
  pause.onclick=()=>{
    if(!paused)suspend()
    else if(mode==='live')live()
    else{begin('sim');run()}
  }
  el('walk-end').onclick=stop
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
  window.addEventListener('pagehide',stop)
  if(new URLSearchParams(location.search).get('gps')==='sim')settings()
  return {
    stop,
    mark(index){if(mode)detector.mark(index)},
    reset(){detector.reset()}
  }
}
