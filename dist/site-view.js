// Map-only presentation is independent of geolocation, speech and microphone
// ownership. In particular, entering it must not remount the map/audio controls.
window.makeSiteView=function(map){
  const en=window.guideLang==='en'
  const el=id=>document.getElementById(id)
  const group=document.createElement('div'),notice=document.createElement('div')
  group.id='site-tools'
  group.hidden=true
  group.setAttribute('role','group')
  group.setAttribute('aria-label',en?'On-site map controls':'現地の地図操作')
  notice.id='site-notice'
  notice.setAttribute('role','status')
  const center=el('walk-center')
  center.title=en?'Zoom to my location':'現在地と周辺を拡大'
  center.setAttribute('aria-label',center.title)
  group.append(center)
  function button(id,title,path,label){
    const b=document.createElement('button')
    b.id=id
    b.title=title
    b.setAttribute('aria-label',title)
    b.setAttribute('aria-pressed','false')
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
    const text=document.createElement('span')
    text.textContent=label
    b.append(text)
    group.append(b)
    return b
  }
  const compassLabel=en?'Heading':'方位'
  const fullTitle=en?'Show full-screen map':'地図を全画面表示',fullLabel=en?'Full':'全画面'
  const directions=en?['N','NE','E','SE','S','SW','W','NW']:['北','北東','東','南東','南','南西','西','北西']
  const compass=button('walk-heading',en?'Show device heading':'端末の向きを表示','M12 2 21 21 12 16 3 21Z',compassLabel)
  const expand=button('walk-full',fullTitle,'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',fullLabel)
  el('map').append(group,notice)
  let full=false,enabled=false,revision=0,expiry,noticeTimer
  function message(text){
    clearTimeout(noticeTimer)
    notice.textContent=text
    if(text)noticeTimer=setTimeout(()=>{notice.textContent=''},4200)
  }
  function presentation(on){
    full=on
    document.body.classList.toggle('site-full',on)
    expand.setAttribute('aria-pressed',String(on))
    expand.title=on?(en?'Back to the guide':'案内欄に戻る'):fullTitle
    expand.setAttribute('aria-label',expand.title)
    expand.lastElementChild.textContent=on?(en?'Back':'戻る'):fullLabel
  }
  expand.onclick=()=>presentation(!full)
  document.addEventListener('keydown',e=>{
    if(full&&e.key==='Escape'&&!document.querySelector('dialog[open]'))presentation(false)
  })
  function off(reason=''){
    revision++
    enabled=false
    clearTimeout(expiry)
    window.removeEventListener('deviceorientation',sample)
    window.removeEventListener('deviceorientationabsolute',sample)
    map.setHeading(null)
    compass.setAttribute('aria-pressed','false')
    compass.lastElementChild.textContent=compassLabel
    message(reason)
  }
  function sample(event){
    if(!enabled||document.hidden)return
    // Only an actual compass or an absolute sensor angle can indicate north.
    // Apple reports negative values for invalid/uncalibrated readings.
    let degrees=event.webkitCompassHeading
    if(Number.isFinite(degrees)){
      if(degrees<0||degrees>360||event.webkitCompassAccuracy<0){
        map.setHeading(null)
        compass.lastElementChild.textContent=en?'Wait…':'調整中'
        return
      }
    }else if((event.absolute||event.type==='deviceorientationabsolute')&&Number.isFinite(event.alpha)){
      degrees=360-event.alpha
    }else return
    // Report the top edge of the visible screen, including landscape use.
    const angle=window.screen?.orientation?.angle??window.orientation??0
    const heading=(degrees+angle+360)%360
    map.setHeading(heading)
    const direction=directions[Math.round(heading/45)%8]
    const label=compass.lastElementChild
    if(label.textContent!==direction)label.textContent=direction
    clearTimeout(expiry)
    expiry=setTimeout(()=>off(en?'The compass stopped updating. Tap Heading again.':'方位の更新が止まりました。もう一度「方位」を押してください。'),6000)
  }
  compass.onclick=async()=>{
    if(enabled)return off()
    const sensor=window.DeviceOrientationEvent
    if(!sensor)return message(en?'No compass is available on this device.':'この端末では方位を取得できません。')
    const token=++revision
    enabled=true
    compass.setAttribute('aria-pressed','true')
    compass.lastElementChild.textContent=en?'Wait…':'取得中'
    try{
      const result=typeof sensor.requestPermission==='function'?await sensor.requestPermission():'granted'
      if(token!==revision)return
      if(result!=='granted')return off(en?'Allow access to the compass to show your heading.':'端末の向きを表示するには方位の許可が必要です。')
      window.addEventListener('deviceorientationabsolute',sample)
      window.addEventListener('deviceorientation',sample)
      message(en?'Hold your device flat. The blue fan shows roughly which way it points.':'端末を水平に持つと、青い扇が端末の向きを示します。方位は目安です。')
      expiry=setTimeout(()=>off(en?'No compass reading. Hold your device flat and try again.':'方位を取得できませんでした。端末を水平にしてお試しください。'),6000)
    }catch{
      if(token===revision)off(en?'No compass reading. Check sensor permissions.':'方位を取得できませんでした。センサーの許可をご確認ください。')
    }
  }
  return {
    configure(active,paused){
      const changed=group.hidden===active
      group.hidden=!active
      compass.disabled=paused
      if(!active||paused)off()
      if(!active&&full)presentation(false)
      if(changed)map.refreshControls()
    }
  }
}
