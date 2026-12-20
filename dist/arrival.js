// Live GPS and the simulator use the same metre grid, clock and arrival rules.
// Pass the last fix on every tick, even when a stationary device sends no update.
window.makeArrival=function(anchors){
  const radius=20, maxAccuracy=15, maxAge=12000, dwell=5000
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

  function update(fix,now,busy=false){
    if(!fix||!Number.isFinite(now)||!Number.isFinite(fix.time)||
       fix.time>now||now-fix.time>maxAge)return hold('stale')
    const {x,north,accuracy}=fix
    if(!Number.isFinite(x)||!Number.isFinite(north)||x<0||x>800||north<0||north>600)
      return hold('outside')
    if(!Number.isFinite(accuracy)||accuracy<0||accuracy>maxAccuracy)return hold('poor')

    // Never discard visited pins from this comparison. A return to one pin
    // must not be mistaken for a first visit to its neighbour.
    const distances=anchors.map(([e,n])=>Math.hypot(x-e,north-n))
    const distance=Math.min(...distances)
    const index=distances.indexOf(distance)
    if(distance>radius)return hold('far',index,distance)

    // The perpendicular bisector separates the two nearest-pin regions.
    // If the accuracy disk reaches a boundary, neither pin is a safe choice.
    // Even with perfect synthetic fixes, leave a 2 m buffer against jitter.
    const [east,n]=anchors[index], uncertainty=Math.max(2,accuracy)
    for(let i=0;i<anchors.length;i++){
      if(i===index)continue
      const separation=Math.hypot(anchors[i][0]-east,anchors[i][1]-n)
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

  return {update,mark,clear,reset}
}
