// A position has one source at a time. The simulator supplies geographic
// coordinates to the same conversion and arrival detector as watchPosition.
window.makeFieldGuide=function({map,busy,arrive,announce,prime,stopAudio}){
  const en=window.guideLang==='en'
  const el=id=>document.getElementById(id)
  const modal=el('walk'), bar=el('walk-bar'), state=el('walk-state')
  const params=new URLSearchParams(location.search)
  const siteView=window.makeSiteView?.(map)
  const simulation=params.get('gps')==='sim'
  const away=el('walk-away')
  const accessMap=el('walk-away-map')
  el('walk-away-close').onclick=()=>away.close()
  away.addEventListener('close',()=>{
    if(!away.open)accessMap.removeAttribute('src')
  })
  el('walk-trial').hidden=!simulation
  el('walk-trial-help').hidden=!simulation
  const select=el('walk-stop'), chain=el('walk-auto'), pause=el('walk-pause')
  const precision=[...document.querySelectorAll('[data-accuracy]')]
  const offsetSelect=el('walk-offset'),choices=el('walk-choices')
  const courseSelect=el('walk-course')
  let course=null,stage=-1
  // Both entrance estimates come from the existing walking sketches. Only
  // the steps need a new internal zone. The north start overlaps stop 9.
  const stairs=shinpuTrails.stairs.path[0],northStart=shinpuTrails.short.path[0]
  const gate=anchors.length
  const stations=[...anchors,[stairs.x,stairs.north]]
  const entrance=en?{
    title:'Shrine steps',
    text:'Look for the stone marker for Shinpu Castle and the red torii gate. The steep steps straight ahead lead to Fujitake Shrine. Another approach, called Otomezaka, branches off to the side. Both the shrine and the steps date from after Katsuyori’s time.'
  }:{
    title:'石段入口',
    text:'「史跡 新府城跡」の石碑と、赤い鳥居が目印です。鳥居の正面は藤武神社へ上がる急な石段。脇には乙女坂という参道もあります。神社と石段ができたのは、勝頼の時代より後です。'
  }
  const northInfo=en?{
    title:'North trailhead',
    text:'You’re near the start of the northern trail on the map. This modern trailhead is separate from the castle’s old Main Gate to the south. Nearby, the West Outwork projects into the northern moat.'
  }:{
    title:'北側の散策路',
    text:'地図に描いた北側の散策路の起点付近です。今の散策路の出入り口と、城の南にあった大手門は別の場所です。近くには、北の堀に突き出した西出構があります。'
  }
  function newDetector(onTrail){
    const areas=onTrail?shinpuTrails.areas:{}
    return makeArrival(stations,{...areas,[gate+1]:{...stairs,radius:16}})
  }
  let detector=newDetector(false)
  function changeTrail(selection){
    // A different overlay must not leave the simulated dot on the old path.
    if(course&&selection!==course)stop()
  }
  const trails=makeTrailPicker(map,shinpuTrails.get(params.get('route')),changeTrail)
  // Virtual stops, not walking directions. Each leg takes four seconds.
  const order=[1,2,15,12,10,7,9,8,14,11,13,3,4,5,6].map(n=>n-1)
  const at=i=>({x:anchors[i][0],north:anchors[i][1]})
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.north-b.north)
  function brief(index){
    if(index===gate)return entrance
    if(index===8&&distance(fix,northStart)<=20)return northInfo
  }
  // A synthetic offset is never an assertion about access. Pick the side
  // with more separation from other pins so "30 m" doesn't land on a neighbour.
  function demoSide(i){
    const {x,north}=at(i)
    const clearance=sign=>Math.min(...anchors.map(([e,n],j)=>
      j===i?Infinity:Math.hypot(x+30*sign-e,north-n)))
    return clearance(1)>clearance(-1)?1:-1
  }
  let mode='',paused=false,picking=false,timer=null,watch=null,generation=0
  let fix=null,shown=null,lastTime=0,leg=null,target=-1,accuracy=5,draft=5
  let offset=10
  let autoWalk=false,quietSince=null,centerOnFix=false,problem=''
  let placedOption=null
  const buttons=[]
  for(const [index,p] of points.entries()){
    if(simulation){
      const option=document.createElement('option')
      option.value=String(index)
      option.textContent=(index+1)+(en?' · ':'　')+p.name
      select.append(option)
    }
    const button=document.createElement('button')
    button.textContent=(index+1)+' '+p.name
    button.hidden=true
    button.onclick=()=>{
      if(button.hidden||choices.hidden||!detector.nearby(fix,Date.now()).includes(index))return
      detector.mark(index)
      quietSince=null
      arrive(index)
    }
    el('walk-options').append(button)
    buttons.push(button)
  }
  const previews=[
    {id:'stairs',name:en?'Shrine steps and red torii':'石段入口・赤い鳥居',at:stairs},
    {id:'north',name:en?'North trailhead':'北側の散策路の起点',at:northStart}
  ]
  if(simulation)for(const [i,p] of previews.entries()){
    const option=document.createElement('option')
    option.value=String(-2-i)
    option.textContent=p.name
    select.append(option)
  }
  function offer(list=[]){
    const empty=list.length===0
    if(empty&&choices.hidden)return
    if(choices.hidden!==empty)choices.hidden=empty
    for(const [index,button] of buttons.entries()){
      const hidden=!list.includes(index)
      if(button.hidden!==hidden)button.hidden=hidden
    }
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
    write(el('walk-mode'),mode==='sim'?(en?'GPS demo':'GPSシミュレーション'):(en?'On-site guide':'現地ガイド'))
    el('walk-next').hidden=mode!=='sim'||picking
    el('walk-next').disabled=!!course&&paused
    el('walk-center').hidden=!mode
    siteView?.configure(!!mode,paused)
    pause.hidden=picking
    pause.setAttribute('aria-label',paused?(en?'Resume':'再開'):(en?'Pause':'一時停止'))
    pause.setAttribute('aria-pressed',String(paused))
    pause.innerHTML=icon(paused?'play':'pause')
    el('walk-end').title=en?'End on-site guide':'現地ガイドを終了'
  }
  function chooseAccuracy(value){
    draft=value
    for(const b of precision)b.setAttribute('aria-pressed',String(+b.dataset.accuracy===draft))
  }
  function labelStart(){
    const route=shinpuTrails.get(courseSelect.value)
    const same=mode==='sim'&&!picking&&route===course&&
      (course||target===+select.value&&(target<0||offset===+offsetSelect.value))
    el('walk-pin-fields').hidden=!!route
    const note=el('walk-route-note')
    note.hidden=!route
    if(route){
      const steps=route.id==='stairs'
      if(en){
        const description=steps?
          'The route climbs 249 steep steps from the red torii, then passes through the Main Bailey to the Northwest Gate.':
          'The route starts near the West Outwork.'
        write(note,description+' The route and stops are estimates and have not been verified on site.')
      }else{
        const description=steps?'赤い鳥居から249段の急な石段を上り、本丸を経て乾門まで進みます。':'西出構付近から散策路をたどります。'
        write(note,description+'道筋と見学位置は推定で、現地未確認です。')
      }
    }
    el('walk-pick').hidden=!!route
    offsetSelect.disabled=+select.value<0
    chain.disabled=!route&&(offsetSelect.disabled||+offsetSelect.value===30)
    if(chain.disabled)chain.checked=false
    el('walk-chain-label').hidden=chain.disabled
    el('walk-choice-hint').hidden=!chain.disabled
    const preview=previews[-2-select.value]
    write(el('walk-choice-hint'),en?
      (preview?'Try standing at the estimated entrance location.':'Choose a nearby stop to hear its story.'):
      (preview?'入口の推定位置で立ち止まって試します。':'「ここで聞く」で近くの見どころを選べます。'))
    write(el('walk-start-text'),en?
      (same?'Apply and continue':mode==='sim'?'Try these settings':'Start simulation'):
      (same?'設定を反映して続ける':mode==='sim'?'この設定で試す':'シミュレーション開始'))
  }
  function simulationSettings(){
    const placed=mode==='sim'&&!course&&!picking&&target===-1&&!!fix
    courseSelect.value=(mode==='sim'?course:trails.current)?.id||''
    if(placed&&!placedOption){
      placedOption=document.createElement('option')
      placedOption.value='-1'
      placedOption.textContent=en?'Point chosen on map':'地図で指定した位置'
      select.append(placedOption)
    }
    if(placedOption)placedOption.disabled=placedOption.hidden=!placed
    select.value=String(placed||target!==-1?target:0)
    offsetSelect.value=String(offset)
    chooseAccuracy(accuracy)
    chain.checked=mode==='sim'?autoWalk:!!courseSelect.value
    el('walk-restart').hidden=mode!=='sim'
    labelStart()
  }
  function settings(){
    if(simulation)simulationSettings()
    write(el('walk-live'),mode==='live'?(en?'Refresh my location':'現在地を再取得'):(en?'Start with my location':'現在地を使って開始'))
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
    offer()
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
    mode='';leg=fix=course=null;target=stage=-1;paused=picking=autoWalk=false
    problem='';accuracy=5;offset=10
    show(null)
    configure()
  }
  function begin(next,restart=false,route=null,preview=false){
    halt()
    if(mode!==next||restart||course!==route||preview!==(target<=-2)){
      course=route
      // Live fixes and path simulations use the same trail-side stops.
      // The independent 10/30 m tests still exercise raw pin offsets.
      detector=newDetector(next==='live'||course||preview)
      fix=null;target=stage=-1;leg=null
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
    if(mode==='live')fix.offSite=ShinpuGeo.isOffSite(longitude,latitude,precision)
  }
  function simulated(point,now){
    const [lon,lat]=ShinpuGeo.toGPS(point.x,point.north)
    receive(lon,lat,accuracy,now)
  }
  function advance(now){
    const delta=Math.max(0,Math.min(now-lastTime,500))
    if(leg){
      leg.elapsed+=delta
      const k=Math.min(1,leg.elapsed/(leg.segment?.duration||4000))
      const {from,to}=leg
      simulated(leg.segment?leg.segment.sample(k):
        {x:from.x+(to.x-from.x)*k,north:from.north+(to.north-from.north)*k},now)
      if(k===1)leg=null
    }else if(fix){
      // Generate a fresh stationary fix without re-laying out the pins.
      fix.time=now
    }
  }
  function tick(){
    const now=Date.now()
    if(!mode||paused||picking||document.hidden||modal.open||trails.open){lastTime=now;return}
    if(mode==='sim')advance(now)
    lastTime=now
    if(!fix){message(problem||(en?'Locating you…':'現在地を取得中…'),!!problem);return}
    if(course&&(leg||target<0)){
      offer()
      show(fix)
      if(leg){
        if(target<0)return message(en?'Returning to start':'起点に戻っています')
        return message(en?'To '+points[target].name:points[target].name+'へ移動中')
      }
      el('walk-next').disabled=true
      autoWalk=false
      return message(en?course.name+' complete':course.name+'を終えました')
    }
    const occupied=busy()
    const r=detector.update(fix,now,occupied)
    const info=brief(r.index)
    const name=info?.title||points[r.index]?.name
    const stale=r.state==='stale',outside=r.state==='outside'
    // Load the fixed castle map only after discarding a confirmed off-site fix.
    // The directions links also specify only destinations, never a GPS origin.
    if(outside&&fix.offSite){
      stop()
      away.showModal()
      accessMap.hidden=navigator.onLine===false
      if(!accessMap.hidden){
        const castleMap='https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d10800!2d138.4252401!3d35.7351507!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x601c0c937297e0dd:0xd4f4526602f18b78!2z5paw5bqc5Z-O6Leh!5e0!3m2!1sja!2sjp!4v1586254199590!5m2!1sja!2sjp'
        accessMap.src=en?castleMap.replaceAll('!1sja!','!1sen!'):castleMap
      }
      return
    }
    show(stale||outside?null:fix)
    const nearby=!leg&&['far','ambiguous','visited'].includes(r.state)?detector.nearby(fix,now).filter(i=>i<gate):[]
    offer(r.state==='visited'?(autoWalk&&(!course||r.index!==4)?[]:nearby.filter(i=>i!==r.index)):nearby)
    if(centerOnFix&&shown){
      map.centerLocation()
      centerOnFix=false
    }
    if(r.state!=='visited'||occupied||leg)quietSince=null
    if(stale)return message(en?'Waiting for GPS':'位置情報の更新待ち',true)
    if(outside)return message(en?'Checking location…':'現在地を確認中…')
    if(r.state==='poor')return message(en?'Waiting for better GPS':'精度不足で案内を保留中',true)
    if(leg&&(r.index!==target||r.state!=='dwell'))return message(en?'To '+points[target].name:points[target].name+'の周辺を再現中')
    if(r.state==='ambiguous')return message(en?'Choose a nearby stop':'聞きたい場所を選べます')
    if(r.state==='far'){
      if(mode==='sim'&&!course&&target>=0)return message(en?offset+' m from '+points[target].name:points[target].name+'から'+offset+' m（仮）')
      if(nearby.length)return message(en?'Choose a nearby stop':'近くの見どころを選べます')
      return message(en?'Tap a map number':'地図の番号から聞けます')
    }
    if(r.state==='dwell')return message(en?name+' in '+r.seconds+' s':name+'　案内まで '+r.seconds+'秒')
    if(r.state==='busy')return message(en?name+' · Waiting':name+'　案内のタイミングを待っています')
    if(r.state==='arrive'){
      message(en?name:name+'の案内')
      if(r.index===gate)announce(entrance)
      else arrive(r.index,info)
      return
    }
    message(en?'Near '+name:name+' 付近')
    if(course&&stage===course.legs.length-1){
      el('walk-next').disabled=true
      autoWalk=false
      return message(en?'At '+points[target].name:points[target].name+'に着きました')
    }
    if(mode==='sim'&&autoWalk&&!occupied&&!leg&&target===r.index){
      const next=course?course.legs[stage+1]?.index:order[order.indexOf(target)+1]
      if(next===undefined){autoWalk=false;return}
      if(quietSince===null)quietSince=now
      const remaining=5-Math.floor((now-quietSince)/1000)
      if(remaining<=0)nextStop()
      else message(en?(points[next]?.name||'Start')+' in '+remaining+' s':(points[next]?.name||'起点')+'へ　あと '+remaining+'秒')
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
    const side=demoSide(index),to=at(index)
    to.x+=side*offset
    const from=fix&&distance(fix,to)>1?{...fix}:{x:to.x+side*46,north:to.north}
    target=index
    leg={from,to,elapsed:0}
    map.frameTrip(from,to)
    run()
  }
  function stepRoute(route,n){
    const segment=route.legs[n]
    if(!segment)return
    begin('sim',n===0,route)
    stage=n
    target=segment.index
    leg={segment,elapsed:0}
    centerOnFix=false
    if(route!==trails.current)trails.display(route)
    map.frameTrip(segment.path[0],segment.path.at(-1),segment.path)
    run()
  }
  function applySettings(restart){
    const route=shinpuTrails.get(courseSelect.value)
    accuracy=draft
    if(route){
      autoWalk=chain.checked
      if(route!==course||restart)return stepRoute(route,0)
      begin('sim',false,route)
      run()
      return
    }
    if(course)trails.display(null)
    const index=+select.value
    if(index<=-2){
      const point=previews[-index-2].at
      begin('sim',restart||index!==target,null,true)
      target=index
      autoWalk=false
      centerOnFix=true
      simulated(point,Date.now())
      run()
      return
    }
    const previousOffset=offset
    offset=+offsetSelect.value===30?30:10
    autoWalk=chain.checked&&index>=0&&offset===10
    if(mode==='sim'&&!course&&!picking&&target===index&&(index<0||(!restart&&offset===previousOffset))){
      begin('sim')
      if(restart)detector.reset()
      if(fix)simulated(fix,Date.now())
      run()
    }else travel(index,restart)
  }
  function nextStop(){
    if(target===-2)return stepRoute(shinpuTrails.stairs,0)
    if(target===-3)return stepRoute(shinpuTrails.short,1)
    if(course){
      if(leg){
        leg.elapsed=leg.segment.duration
        paused=false
        configure()
        return tick()
      }
      return stepRoute(course,stage+1)
    }
    const current=target<0&&fix?order.reduce((i,j)=>distance(fix,at(i))<distance(fix,at(j))?i:j):target
    const next=order[(order.indexOf(current)+1)%order.length]
    travel(next)
  }
  function place(point){
    if(!point){
      message(en?'Tap the terrain':'地形の上をタップしてください',true)
      map.pickLocation(place)
      return
    }
    picking=false
    simulated(point,Date.now())
    configure()
    run()
  }
  function pickStop(){
    begin('sim')
    picking=true;autoWalk=false;accuracy=draft;centerOnFix=false
    target=-1;leg=fix=null
    show(null)
    configure()
    message(en?'Tap terrain or a number':'地形か番号をタップして指定')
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
      fix=null;show(null);detector.clear();offer()
      problem=en?
        (error.code===1?'Allow location access':error.code===2?'Location unavailable':'Locating you again…'):
        (error.code===1?'位置情報の許可が必要です':error.code===2?'現在地を取得できません':'現在地を再取得中…')
      message(problem,true)
      if(error.code===1){halt();paused=true;configure()}
    }
    run()
    try{
      if(!navigator.geolocation)throw Error('Geolocation unavailable')
      const id=navigator.geolocation.watchPosition(onFix,onError,
        {enableHighAccuracy:true,maximumAge:0,timeout:15000})
      if(generation===version)watch=id
      else navigator.geolocation.clearWatch(id)
    }catch{
      halt();paused=true;configure()
      message(en?'Location unavailable on this device':'この環境では位置情報を使えません',true)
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
    message(en?'Paused':'一時停止中')
  }
  pause.onclick=()=>{
    if(!paused)suspend()
    else if(mode==='live')live()
    else{begin('sim',false,course,target<=-2);run()}
  }
  el('walk-end').onclick=stop
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
  window.addEventListener('pagehide',stop)
  if(simulation){
    for(const b of precision)b.onclick=()=>chooseAccuracy(+b.dataset.accuracy)
    offsetSelect.onchange=select.onchange=labelStart
    courseSelect.onchange=()=>{chain.checked=!!courseSelect.value;labelStart()}
    el('walk-start').onclick=()=>applySettings(false)
    el('walk-restart').onclick=()=>applySettings(true)
    el('walk-next').onclick=nextStop
    el('walk-pick').onclick=pickStop
    settings()
    const pin=Number(params.get('pin'))
    if(Number.isInteger(pin)&&pin>=1&&pin<=points.length)select.value=String(pin-1)
    const entry=previews.findIndex(p=>p.id===params.get('entry'))
    if(entry>=0&&!courseSelect.value)select.value=String(-entry-2)
    if(params.get('offset')==='30')offsetSelect.value='30'
    labelStart()
  }
  return {
    stop,
    here(){
      if(!mode)return null
      if(paused||picking||document.hidden||!fix)return {text:en?'I can’t locate you yet. Check the GPS status in the on-site guide.':'現在地を確認できません。現地ガイドの測位状況をご確認ください。'}
      const result=detector.locate(fix,Date.now())
      if(result.error){
        if(result.error==='far')return {text:en?'There are no guide stops nearby. Try asking about a number on the map.':'この付近には登録された見どころがありません。地図の番号を指定して聞けます。'}
        return {text:en?'I can’t pinpoint your location. Please ask again when the GPS signal improves.':'今は位置を絞り込めません。測位が安定してから、もう一度聞いてみてください。'}
      }
      const name=i=>i===gate?entrance.title:en?'stop '+(i+1)+', '+points[i].name:(i+1)+'番の'+points[i].name
      if(result.choices)return {text:en?'You’re near '+result.choices.map(name).join(' and ')+'. Which one would you like to hear about?':
        result.choices.map(name).join('と')+'が近くにあります。どちらを聞きますか？'}
      if(result.near!=null)return {text:en?'You’re near '+name(result.near)+'. I can’t tell exactly where you are.':
        '近くに'+name(result.near)+'があります。今いる場所までは特定できません。'}
      detector.mark(result.index)
      return brief(result.index)||result
    },
    get trailId(){return trails.current?.id},
    showTrail(id){
      const selection=shinpuTrails.get(id)
      changeTrail(selection)
      trails.display(selection,true)
    },
    mark(index){if(mode)detector.mark(index)},
    reset(){detector.reset()}
  }
}
