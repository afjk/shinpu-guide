// Samples follow the straight line between two pins on the present-day DEM.
window.makeSectionProfile=function(host,dismiss){
  const en=window.guideLang==='en'
  host.innerHTML=`
    <div class="section-figure" role="img">
      <div class="section-heading">${en?'Terrain profile':'現在の地形断面'}<span></span></div>
      <div class="section-plot">
        <div class="section-point"><b></b><small></small></div>
        <div class="section-line">
          <svg viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="section-fill" x2="0" y2="1">
              <stop stop-color="#6a9c7e" stop-opacity=".55"/>
              <stop offset="1" stop-color="#6a9c7e" stop-opacity=".08"/>
            </linearGradient></defs>
            <path fill="url(#section-fill)" stroke="none"/>
            <path vector-effect="non-scaling-stroke"/>
          </svg>
        </div>
        <div class="section-point"><b></b><small></small></div>
      </div>
    </div>
    <button type="button" aria-label="${en?'Close terrain profile':'地形断面を閉じる'}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>
    </button>`
  const figure=host.querySelector('.section-figure')
  const ends=host.querySelectorAll('.section-point')
  const line=host.querySelector('.section-line')
  const [area,ridge]=line.querySelectorAll('path')
  function hide(){host.hidden=true}
  host.querySelector('button').onclick=()=>{hide();dismiss()}
  function show(a,b,samples,comparePins){
    if(!points[a]||!points[b]||a===b||!samples||samples.length<2||!samples.every(Number.isFinite))return hide()
    const last=samples.length-1,lo=Math.min(...samples),hi=Math.max(...samples)
    // Keep nearly level terrain nearly level even when the samples differ by centimetres.
    const mid=(hi+lo)/2,span=Math.max(8,hi-lo)
    const y=h=>20-30*(h-mid)/span
    const path=Array.from(samples,(h,i)=>(300*i/last).toFixed(1)+' '+y(h).toFixed(2)).join(' L')
    ridge.setAttribute('d','M'+path)
    area.setAttribute('d','M'+path+' V40 H0 Z')
    const labels=[a,b].map((pin,i)=>{
      const h=samples[i*last],name=points[pin].name
      line.style.setProperty(i?'--end':'--start',y(h)*2.5+'%')
      ends[i].querySelector('b').textContent=name
      ends[i].querySelector('small').textContent=(en?'≈ ':'約')+Math.round(h)+' m'
      return en?'Pin '+(pin+1)+', '+name+', about '+Math.round(h)+' meters':(pin+1)+'番の'+name+'、標高約'+Math.round(h)+'メートル'
    })
    // Match the guide's spoken comparison of the two rounded pin elevations.
    const diff=Math.abs(Math.round(samples[0])-Math.round(samples[last]))
    const delta=en?(!comparePins?'Between pins':diff?'Difference ≈ '+diff+' m':'Similar elevations'):!comparePins?'ピンを結んだ直線':diff?'ピンの標高差 約'+diff+' m':'ほぼ同じ標高'
    host.querySelector('.section-heading span').textContent=delta
    figure.setAttribute('aria-label',en?'Terrain profile. Left: '+labels[0]+'. Right: '+labels[1]+'. '+delta+'. Straight line between pins, with a different vertical scale.':'現在の地形断面。左は'+labels[0]+'。右は'+labels[1]+'。'+delta+'。ピンを直線で結んだ断面で、縦横の縮尺は異なります。')
    host.hidden=false
  }
  hide()
  return {show,hide}
}
