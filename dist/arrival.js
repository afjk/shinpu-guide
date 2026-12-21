// Live GPS and the simulator use the same metre grid, clock and arrival rules.
// Pass the last fix on every tick, even when a stationary device sends no update.
window.makeArrival=function(anchors,areas={}){
  const maxAccuracy=15, maxAge=12000, dwell=5000
  const onMap=(x,north)=>Number.isFinite(x)&&Number.isFinite(north)&&
    x>=0&&x<=800&&north>=0&&north<=600

  // Keys are public pin numbers. Only an omitted key inherits the 20 m disk
  // around its display pin. Null or malformed overrides opt out of autoplay.
  const zones=anchors.map(([x,north],i)=>{
    if(!Object.hasOwn(areas,i+1))return {x,north,radius:20,custom:false}
    const area=areas[i+1]
    if(!area||!onMap(area.x,area.north)||!Number.isFinite(area.radius)||area.radius<=0)
      return null
    return {x:area.x,north:area.north,radius:area.radius,custom:true}
  })
  const visited=new Set()
  let candidate=-1, since=0, lastFix=null

  function clear(){
    candidate=-1
    since=0
    lastFix=null
  }
  function reset(){clear();visited.clear()}
  function mark(index){
    if(!Number.isInteger(index)||index<0||index>=anchors.length)return
    visited.add(index)
    if(candidate===index)clear()
  }
  function hold(state,index=-1,distance=null){
    clear()
    return {state,index,distance,seconds:0}
  }

  function problem(fix,now){
    if(!fix||!Number.isFinite(now)||!Number.isFinite(fix.time)||
       fix.time>now||now-fix.time>maxAge)return 'stale'
    if(!onMap(fix.x,fix.north))return 'outside'
    if(!Number.isFinite(fix.accuracy)||fix.accuracy<0||fix.accuracy>maxAccuracy)return 'poor'
  }
  // Independent of dwell, visit history and autoplay. Keep the same order
  // while walking, even when two distances change rank.
  function nearby(fix,now){
    if(problem(fix,now))return []
    const indices=[]
    anchors.forEach(([x,north],i)=>{
      const area=zones[i]
      if(Math.hypot(x-fix.x,north-fix.north)<=60||
         (area&&Math.hypot(area.x-fix.x,area.north-fix.north)<=60))indices.push(i)
    })
    return indices
  }

  // A question about "here" is explicit. Include manual-only features, and
  // keep this lookup independent from automatic dwell and visit history.
  function locate(fix,now){
    const error=problem(fix,now)
    if(error)return {error}
    const matches=nearby(fix,now).map(index=>{
      const [x,north]=anchors[index],a=zones[index]
      const d=Math.hypot(x-fix.x,north-fix.north)
      const da=a?Math.hypot(a.x-fix.x,a.north-fix.north):Infinity
      return {index,distance:Math.min(d,da),close:d<=(a?.radius??20)||da<=(a?.radius??0)}
    }).sort((a,b)=>a.distance-b.distance)
    if(!matches.length)return {error:'far'}
    const [first,second]=matches
    if(second&&second.distance-first.distance<=2*Math.max(2,fix.accuracy))
      return {choices:[first.index,second.index]}
    return first.close?{index:first.index}:{near:first.index}
  }

  function update(fix,now,busy=false){
    const error=problem(fix,now)
    if(error)return hold(error)
    const {x,north,accuracy}=fix

    // A small zone can be closer but out of range. Only the nearest eligible
    // centre can start a visit. Include visited zones to avoid false arrivals
    // at neighbours when the user comes back.
    const distances=zones.map(a=>a?Math.hypot(x-a.x,north-a.north):Infinity)
    let nearest=-1,index=-1
    for(let i=0;i<zones.length;i++){
      if(!zones[i])continue
      if(nearest<0||distances[i]<distances[nearest])nearest=i
      if(distances[i]<=zones[i].radius&&(index<0||distances[i]<distances[index]))index=i
    }
    if(index<0)return hold('far',nearest,distances[nearest]??null)

    // Hold if the accuracy disk touches the bisector between contenders.
    // For two unmodified pins, preserve the old guard even at the 20 m edge.
    const distance=distances[index], zone=zones[index], uncertainty=Math.max(2,accuracy)
    for(let i=0;i<zones.length;i++){
      const other=zones[i]
      if(i===index||!other)continue
      if((zone.custom||other.custom)&&distances[i]>other.radius)continue
      const separation=Math.hypot(other.x-zone.x,other.north-zone.north)
      if(distances[i]**2-distance**2<=2*separation*uncertainty)
        return hold('ambiguous',-1,distance)
    }
    if(visited.has(index))return hold('visited',index,distance)

    // Count from the first observation, not the age of a cached GPS reading.
    // A gap in fresh coverage, a clock reset or a different pin starts over.
    if(index!==candidate||now<since||fix.time<lastFix||now-lastFix>maxAge){
      candidate=index
      since=now
    }
    lastFix=fix.time
    const remaining=dwell-(now-since)
    if(remaining>0)return {state:'dwell',index,distance,seconds:Math.ceil(remaining/1000)}
    // No queued narration. Recheck the location on each tick until idle.
    if(busy)return {state:'busy',index,distance,seconds:0}
    mark(index)
    return {state:'arrive',index,distance,seconds:0}
  }

  return {update,nearby,locate,mark,clear,reset}
}
