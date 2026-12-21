// A pending search belongs to a single question. A new action cancels delivery,
// without interrupting the background download or reloading the model.
window.makeSearch=function({docs,names,report,waiting}){
  let worker,ready=false,seq=0,pending,bootTimer,progress='',retryAt=0
  function cancel(){
    if(!pending)return
    clearTimeout(pending.timer)
    pending=null
    waiting('')
  }
  function deliver(matches){
    const done=pending?.done
    cancel()
    done?.(matches)
  }
  function failure(){
    clearTimeout(bootTimer)
    worker?.terminate()
    ready=false
    worker=null
    retryAt=Date.now()+30000
    report('意味検索を使えないため、通常の質問に対応します。')
    deliver([])
  }
  function dispatch(){
    if(!pending||!ready)return
    const {id,text,loc}=pending
    clearTimeout(pending.timer)
    pending.timer=setTimeout(failure,5000)
    try{worker.postMessage({type:'query',id,text,loc})}catch{failure()}
  }
  function prepare(){
    if(worker||Date.now()<retryAt)return
    try{
      const w=worker=new Worker('search/worker.js?v=22',{type:'module'})
      bootTimer=setTimeout(failure,120000)
      progress='意味検索を準備中（初回 約54 MB）'
      report(progress)
      w.onerror=w.onmessageerror=()=>{if(w===worker)failure()}
      w.onmessage=({data})=>{
        if(worker!==w)return
        if(data.type==='progress'){
          const percent=Math.floor(100*data.loaded/data.total)
          progress=percent<100?'意味検索を準備中 '+percent+'%':'意味検索を起動中…'
          report(progress)
          if(pending)waiting(progress)
        }else if(data.type==='ready'){
          clearTimeout(bootTimer)
          ready=true
          report('意味検索を利用できます。')
          dispatch()
        }else if(data.type==='match'&&pending?.id===data.id){
          report('直近の意味検索　'+data.ms+' ms')
          deliver(data.matches)
        }else if(data.type==='error'&&(!data.id||pending?.id===data.id)){
          failure()
        }
      }
      w.postMessage({type:'init',docs,names})
    }catch{failure()}
  }
  function run(text,loc,done){
    cancel()
    prepare()
    if(!worker)return done([])
    pending={id:++seq,text,loc,done}
    // Don't flash the progress indicator for an ordinary warm query.
    if(ready)dispatch()
    else waiting(progress)
  }
  return {prepare,run,cancel}
}
