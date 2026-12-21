// Walking sketches in terrain metres (easting, northing). Inferred from the
// 0.5 m point-cloud terrain using the visitor map 新府城と七里岩 p.2 and the
// museum walk (2016, entries 521–523). Not field-verified GPS tracks.
// The road east of the start leaves the model. Do not join it across the moat.
window.shinpuTrails=(()=>{
  const en=window.guideLang==='en'
  const inui=[128,425]
  const north=[
    [323,588],[311,586],[306,584],[301,578],[296,572],[290,568],
    [281,564],[268,560],[259,555],[249,551],[238,547],[227,541],
    [217,533],[205,520],[198,513],[188,505],[179,500],[168,497],
    [155,492],[146,488],[138,481],[124,464],[114,455],[108,451],
    [106,446],[106,439],[109,431],[112,426],[114,423],[118,423],
    [120,425],inui,[133,424],[137,422],[144,421],[152,421],
    [165,419],[178,416],[184,414],[188,414],[198,413],[203,414],
    [209,415],[216,417],[220,416],[225,414]
  ]
  const shortcut=[
    [225,414],[232,415],[240,416],[246,415],[251,412],[255,408],
    [261,406.5],[266,405],[273,400],[278,390],[282,381],[286,377],
    [293,376],[299,371],[304,365],[309,355],[316,345],[320,339],
    [324,334],[329,329],[332,325],[337,316],[339,308],[341,301],
    [350,296],[357,293],[364,294],[374,297],[383,299],[389,300],
    [393,299],[395,311],[394,321],[390,334],[391,345],[396,353],
    [402,357],[410,358]
  ]
  // The present-day approach crosses the belt. Trace the steps from the
  // east up to the forecourt, then skirt the shrine on its south side.
  const crossing=[557,408]
  const approach=[
    [581,412],[578,411.5],[570,410.5],[561,409],crossing,[551,407],[549,406.5],
    [539,405.5],[529,404],[518,402.5],[507,401],[497,399.5],[486,398.5],
    [478,397],[470,395],[469,396],[467,396],[467,391],[467,386],[463,382],
    [456,380],[448,379],[439,376],[430,374],[424,372],[418,368],[414,364],[410,358]
  ]
  const belt=[
    [225,414],[222.5,418.5],[221.5,422.5],[222,426.5],[223.5,431],[228.5,439],
    [236,443.5],[239.5,447.5],[243,458.5],[249.5,473],[258,485.5],[261.5,488.5],
    [274.5,498],[287.5,503],[304.5,511],[324.5,515],[337,520.5],[352,525.5],
    [356,526.5],[361,526],[366,527],[383.5,534.5],[403.5,540.5],[419,543],
    [438,541],[467.5,534.5],[476,530],[484,531],[496,532.5],[510,530.5],
    [517,530.5],[527,527],[534.5,522],[541,517],[547.5,506.5],[550.5,497],
    [552,487],[551.5,475],[553.5,465],[552,460],[550.5,455.5],[551,451.5],
    [553.5,443],[555,434],[554,417],crossing,[560,394],[562.5,388],
    [568,367],[571.5,346.5],[572,340],[577.5,311.5],[582,302.5],[583,298.5],
    [586.5,278],[586.5,265],[586,259],[585.5,250.5],[587,242],[588,237]
  ]
  const gate=[
    [588,237],[584,230.5],[576.5,215],[571,200],[568,190],[559.5,178],
    [556.5,172.5],[555,167],[557,164],[558,158],[562,147],[565,138],
    [565,131],[566.5,125],[569.5,118],[569,113],[567.5,108],[568,104],
    [569,100],[570,95]
  ]
  const ascent=[
    [570,95],[569,100],[568,104],[567.5,108],[569,113],[569.5,118],
    [566.5,125],[565,131],[565,138],[562,147],[558,158],[557,164],
    [555,167],[550,158],[547,154],[544,150.5],[539.5,143.5],[534,138],
    [529,133],[518,129.5],[510,129],[499,128],[488,128.5],[480,129.5],
    [472.5,131],[465.5,134],[460,137.5],[454.5,143],[445.5,156],[437,169.5],
    [430.5,181.5],[425,193.5],[420,206.5],[418.5,210.5],[415,215],[408,219],
    [397,222.5],[381.5,227.5],[370.5,230.5],[358.5,235],[353,237.5],[350,240],
    [347,243.5],[345,249],[343.5,256],[345,262.5],[348.5,267.5],[353,271],
    [360,274.5],[372,279],[382,283],[387.5,286.5],[391,292],[393,299]
  ]
  // One-based point numbers. These are positions along a path where a
  // feature can be explained, independent of the map's feature anchors.
  const positions={
    9:[311,586],10:inui,7:[165,419],
    14:[419,543],8:[496,532.5],5:[570,95],4:[562,147],13:[518,129.5],3:[420,206.5],
    1:[410,358],2:[339,308],15:[246,415],11:[470,395]
  }
  // The moat is visible from the bank, not a separate destination inside it.
  // The cliff has no verified approach. Both remain available by number.
  const areas={6:null,12:null}
  for(const [pin,[x,north]] of Object.entries(positions)){
    areas[pin]={x,north,radius:pin==='5'?10:pin==='2'?25:18}
  }
  const distance=(a,b)=>Math.hypot(b.x-a.x,b.north-a.north)
  function leg(path,pin){
    let length=0
    const steps=path.map((p,i)=>i?(length+=distance(path[i-1],p)):0)
    function sample(fraction){
      const metres=Math.max(0,Math.min(1,fraction))*length
      const i=steps.findIndex(n=>n>=metres)
      if(!i)return path[0]
      const a=path[i-1],b=path[i],t=(metres-steps[i-1])/(steps[i]-steps[i-1])
      return {x:a.x+(b.x-a.x)*t,north:a.north+(b.north-a.north)*t}
    }
    return {path,index:pin-1,length,sample,duration:Math.max(3000,Math.min(10500,length*32))}
  }
  function build(id,name,badge,sections,stops){
    const path=[],legs=[]
    for(const section of sections){
      for(const [x,north] of section){
        const last=path.at(-1)
        if(last?.x!==x||last.north!==north)path.push({x,north})
      }
    }
    let start=0
    for(const pin of stops){
      const [x,north]=positions[pin]
      // The gate is visited after the stop on the bank. Honor the order
      // even on repeated sections shared by the outward and return legs.
      const end=path.findIndex((p,i)=>i>start&&p.x===x&&p.north===north)
      if(end<0)throw Error('Missing trail stop '+pin)
      legs.push(leg(path.slice(start,end+1),pin))
      start=end
    }
    if(start<path.length-1)legs.push(leg(path.slice(start),0))
    const metres=legs.reduce((s,p)=>s+p.length,0)
    return {id,name,badge,path,legs,metres,label:(en?'≈ ':'約')+(metres/1000).toFixed(1)+' km'}
  }
  const summit=shortcut.slice(shortcut.findIndex(([x,n])=>x===393&&n===299))
  const descent=[...shortcut].reverse()
  const loop=build('loop',en?'Castle loop':'城内一周',en?'Loop':'一周',[north,belt,gate,ascent,summit,descent,[...north].reverse()],
    [9,10,7,14,8,5,4,13,3,1,2,15])
  const short=build('short',en?'Shortcut to Main Bailey':'本丸への近道',en?'Short':'近道',[north,shortcut],[9,10,7,15,2,1])
  const toInui=north.slice(north.indexOf(inui)).reverse()
  const stairs=build('stairs',en?'Fujitake Shrine steps':'藤武神社の石段から',en?'Steps':'石段',[approach,descent,toInui],[11,1,2,15,7,10])
  const courses=[loop,short,stairs]
  return {areas,loop,short,stairs,courses,get:id=>courses.find(c=>c.id===id)??null}
})()

window.makeTrailPicker=function(map,selected,onChange){
  const en=window.guideLang==='en'
  const el=id=>document.getElementById('trail-'+id)
  const dialog=document.getElementById('trails')
  const {courses}=shinpuTrails
  let visible=null
  function display(course,fit=false){
    visible=course
    const label=course?course.badge+(en?' · est.':'・参考'):(en?'Trails':'散策路')
    el('open').toggleAttribute('data-active',!!course)
    el('open').setAttribute('aria-label',en?
      (course?'Change trail, '+course.name+' (unverified)':'Choose a trail'):
      (course?course.name+'（現地未確認）を変更':'散策路を選ぶ'))
    el('label').textContent=label
    for(const item of courses)el(item.id).setAttribute('aria-pressed',String(course===item))
    el('clear').hidden=!course
    map.setTrail(course?.path,fit)
  }
  function choose(course){
    dialog.close()
    onChange(course)
    display(course,true)
  }
  for(const course of courses){
    el(course.id+'-length').textContent=course.label
    el(course.id).onclick=()=>choose(course)
  }
  el('open').onclick=()=>dialog.showModal()
  el('dismiss').onclick=()=>dialog.close()
  el('clear').onclick=()=>choose(null)
  if(selected)display(selected,true)
  return {display,get current(){return visible},get open(){return dialog.open}}
}
