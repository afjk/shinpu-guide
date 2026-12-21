// View directions use radians. span is the target width in terrain metres.
// The two polylines are visual aids on the present-day 0.5 m grid, NOT
// excavation boundaries. They follow the depression and the southern slope.
window.guideView=(()=>{
  const trench=[[548,76.5],[550,75.5],[554,72.5],[558,70.5],[562,69],[566,68],
    [570,67.5],[574,67],[578,67],[582,68],[586,70],[590,73],[594,77],[596,80],[598,84],[600,87]]
  const bank=[[553.5,87],[558,85],[562,82.5],[566,81.5],[570,81],[575,81.5],
    [579,82.5],[583,83.5],[586.5,86],[589.5,89],[591.5,92.5],[593,96],[594,100]]
  const shot=(span,tilt,yaw=0,center,trace)=>({span,tilt,yaw,center,trace})
  const moat=shot(98,1.32,-.12,[573,80],trench)
  const mound=shot(96,1.11,-.14,[573,91],bank)
  const cliff=shot(445,.44,-1.34,[206,312])
  const summit=shot(340,.58,-.65,[393,344])
  const thirds=shot(337,1.48,0,[435,210])
  const north=shot(304,1.35,0,[408,539])
  const entrance=shot(162,1.27,0,[566,116],bank)
  const upper=shot(380,1.12,-.15,[347,347])
  // First frame for each pin. A second framing is keyed to a spoken
  // sentence, not a timer. Invitations to change angle wait for acceptance.
  const starts=[
    summit,shot(280,.94,-.32),shot(224,1.21,-.18),shot(175,.75,-.28),
    mound,moat,shot(260,.92,-.5),shot(177,.98,.18),shot(170,1.14,-.13),
    shot(190,1.06,-.32),shot(195,.81,-.52),cliff,shot(244,1.21,.18),
    shot(410,.83,-.42,[420,472]),shot(92,1.14,-.22)
  ]
  const follows={
    1:[/西側|平らな場所/,upper],
    2:[/七里岩|崖|Shichiriiwa|Cliffs/,shot(390,.62,-.69,[278,338])],
    3:[/東三の丸|形の違い/,thirds],
    4:[/半円|丸い土|盛り上がり|rounded mound/,entrance],
    5:[/外側|曲がった溝|outside of the curve/,moat],
    7:[/裏口|七里岩|崖|Shichiriiwa|Cliffs/,shot(242,.75,-.22,[176,422])],
    8:[/西側|もう一つ|one to the east/,north],
    9:[/東の出構|東出構|East Outwork/,north],
    13:[/西三の丸|真上|West Third Bailey/,thirds],
    14:[/二つ|二か所/,north]
  }
  return answer=>{
    const {index,pair,source,view}=answer
    const pin=index+1,p=points[index]
    const card=p&&['intro','look','why','detail'].find(k=>p[k]===source)
    const both=(a,b)=>pair?.includes(a-1)&&pair.includes(b-1)
    if(answer.section||both(5,6)&&view==='side'||pin===6&&card==='detail'&&!pair){
      // A recorded moat depth and a difference between DEM pins use distinct reference points.
      return {pair:pair||[5,4],first:{section:true,comparePins:answer.comparePins??!!pair}}
    }
    if(pair){
      if(both(5,6))return {first:moat}
      if(both(4,5))return {first:entrance}
      if(both(3,13))return {first:thirds}
      if(both(8,9))return {first:north}
      if(both(1,2))return {first:upper}
      // For distant pairs let the map fit both, with north up.
      return {first:view||'above'}
    }
    if(!p)return
    // Look along the approach when the visitor reaches the shrine forecourt.
    if(pin===11&&view==='stairs')return {first:shot(247,.65,.24,[509,393])}
    if(answer.opening||card==='intro'){
      const [when,next]=follows[pin]||[]
      return {first:starts[index],when,next}
    }
    if(card==='look'){
      const look=[summit,shot(505,.58,-.52,[303,342]),thirds,
        shot(183,1.28,0,[570,110],trench),mound,shot(107,.89,-.28,[573,81],trench),
        shot(436,1.08,-.25,[255,384]),north,north,starts[9],starts[10],cliff,thirds,north,
        shot(80,1.49,0)]
      return {first:look[index]}
    }
    if(card==='why'){
      const first=({1:cliff,2:upper,3:thirds,4:entrance,5:mound,6:moat,7:starts[6],
        10:shot(945,1.32,0,[377,335]),14:starts[13],15:shot(104,.86,-.34)})[pin]
      if(first)return {first}
    }
    if(view)return {first:view}
  }
})()
