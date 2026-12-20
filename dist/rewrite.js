// Phase 3. Only the resolved source card supplies variants, even for a preferred topic.
// No model token reaches the DOM or TTS before the final membership check.
window.makeRewriter=function({docs,names,phrases,stop,speak,prime,auto,load=()=>import('./qwen/engine.js')}){
  const el=id=>document.getElementById(id)
  const dialog=el('rewrite'),action=el('rewrite-action'),status=el('rewrite-status')
  const original=el('original-listen'),alt=el('alt-listen'),meter=el('rewrite-progress')
  const setting=el('rewrite-auto'),output=el('rewrite-output'),info=el('rewrite-info')
  const defaultInfo=info.textContent
  const cacheKey='shinpu.qwen.cached.v2'
  let instance,selected,job,hasData=false,queue=Promise.resolve()
  try{hasData=localStorage.getItem(cacheKey)==='yes'}catch{}
  function saved(on){
    hasData=on
    try{if(on)localStorage.setItem(cacheKey,'yes');else localStorage.removeItem(cacheKey)}catch{}
  }
  function expand(pattern){
    let lines=['']
    for(const part of pattern.split(/(\[[^\]]+\])/)){
      const choices=part.startsWith('[')?part.slice(1,-1).split('|'):[part]
      lines=lines.flatMap(head=>choices.map(tail=>head+tail))
    }
    return lines
  }
  const cards=new Map()
  for(const d of docs){
    const key=d.loc+'.'+d.key
    const pattern=phrases[key]
    if(!pattern)continue
    const topics=new Map(Object.entries(window.shinpuAngles?.[key]||{}))
    cards.set(d.text,{d,lines:expand(pattern),topics,last:null})
  }
  function build(item){
    const {d,lines,topics,last}=item.card
    // Restrict the grammar itself to the matching perspective. Never include
    // raw visitor input, theme strings or text from other cards in allowed.
    // Keep at least two options even when re-opening an older message.
    const usable=s=>s!==item.result&&s!==last
    const preferred=topics.get(item.interest)
    const neutral=lines.slice(1).filter(usable)
    const allowed=preferred?preferred.filter(usable):[...neutral,...Array.from(topics.values()).flat().filter(usable)]
    if(allowed.length<2)allowed.push(...neutral.slice(0,2-allowed.length))
    const question=Array.from((item.question||d.title).replace(/[<>\x00-\x1f]/g,' ')).slice(0,64).join('')
    const location=d.loc?names[d.loc-1]:'新府城'
    // Put the card facts into the grammar, once. Keep the variable part of
    // the prompt short, so repeated questions can reuse the cached prefix.
    const prompt='<|im_start|>system\n城の案内を短い一文で。<|im_end|>\n<|im_start|>user\n'
       +location+'　'+question+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
    return {allowed,prompt,grammar:'root ::= '+allowed.map(s=>JSON.stringify(s)).join(' | ')}
  }
  function update(){
    const busy=!!job
    const manual=busy&&job.manual
    action.classList.toggle('busy',!!manual)
    action.textContent=manual?'中止':instance?'別の言い方で生成する':hasData?'端末で生成する':'この端末で生成する'
    info.textContent=instance?'同じ資料から、質問や興味に合わせて一文にまとめます。':hasData?
      '保存済みのモデルを使い、不足分はHugging Faceから再取得します（合計最大約414 MB）。':defaultInfo
    meter.hidden=!manual
    el('rewrite-file').hidden=!!instance||busy
    el('rewrite-setting').hidden=!instance||busy
    el('rewrite-cleanup').hidden=busy||!(instance||hasData)
    el('rewrite-off').hidden=!instance
    original.disabled=alt.disabled=busy
  }
  function showResult(item){
    output.textContent=item.result||item.card.lines[0]
    el('rewrite-label').textContent=item.result?'AIの言い換え':'短い案内の例'
    status.textContent=item.result?'生成 '+(item.ms/1000).toFixed(2)+'秒'+(item.init?'　準備 '+(item.init/1000).toFixed(1)+'秒':''):''
  }
  function release(){
    setting.checked=false
    instance?.close()
    instance=null
    queue=Promise.resolve()
  }
  function settle(current){
    clearTimeout(current.timer)
    current.item.busy(false)
    job=null
    update()
  }
  function cancel(){
    if(!job)return
    const current=job
    current.control.abort()
    if(current.manual)status.textContent='生成を中止しました。'
    settle(current)
  }
  function timeout(current,ms){
    clearTimeout(current.timer)
    current.timer=setTimeout(()=>{
      if(job!==current)return
      cancel()
      release()
      update()
      if(current.manual)status.textContent='準備または生成に時間がかかっています。もう一度試せます。'
      else current.item.fallback()
    },ms)
  }
  async function run(item,manual,file){
    const current=job={item,manual,control:new AbortController()}
    const signal=current.control.signal
    item.busy(true)
    const started=performance.now()
    const cold=!instance
    if(manual){
      status.textContent=cold?'モデルを準備しています…':'言い換えています…'
      meter.removeAttribute('value')
    }
    update()
    timeout(current,cold?240000:manual?45000:12000)
    try{
      if(!instance){
        if(!manual)throw Error('Not loaded')
        const engine=await load()
        if(job!==current)return
        const model=await engine.openModel(signal,fraction=>{
          if(job!==current)return
          if(fraction==='building'){
            meter.removeAttribute('value')
            status.textContent='モデルを起動しています…'
          }else{
            saved(true)
            meter.value=fraction
            status.textContent='モデルを準備中　'+Math.floor(fraction*397)+' / 397 MB'
          }
        },file)
        if(job!==current){model.close();return}
        instance=model
        timeout(current,45000)
      }
      if(manual){
        status.textContent='この端末で言い換えています…'
        meter.removeAttribute('value')
      }
      const {allowed,prompt,grammar}=build(item)
      const start=performance.now()
      // Never overlap requests. A cancelled worker request must release its slot first.
      const task=queue.then(async()=>{
        if(signal.aborted)throw Error('Cancelled')
        return instance.generate({prompt,grammar,allowed,temperature:0,
          max_tokens:96,cache_prompt:true,abortSignal:signal})
      })
      queue=task.catch(()=>{})
      const answer=await task
      if(job!==current)return
      const result=answer.choices[0]?.text?.trim()
      if(!allowed.includes(result))throw Error('Unverified result')
      item.ms=Math.round(performance.now()-start)
      item.init=cold?Math.round(start-started):0
      item.result=item.card.last=result
      settle(current)
      if(manual){
        showResult(item)
        if(auto())speak(result,alt)
      }else item.apply(result)
    }catch(error){
      if(job!==current)return
      current.control.abort()
      settle(current)
      release()
      update()
      if(manual){
        if(['local-model','remote-model'].includes(error.message)){
          status.textContent=file?'指定のモデルと一致しません。下のリンクから取得したファイルを選んでください。':'モデルを取得できませんでした。下のリンクから保存して読み込むこともできます。'
          el('rewrite-file').open=true
        }else status.textContent='この端末で生成できませんでした。元の案内と短い例は引き続き聞けます。'
      }
      else item.fallback()
    }
  }
  function open(item){
    stop()
    selected=item
    el('rewrite-original').textContent=item.card.d.text
    showResult(item)
    el('rewrite-media').append(el('note'),el('media-bar'))
    update()
    dialog.showModal()
    dialog.scrollTop=0
    if(instance&&!item.result){if(auto())prime();run(item,true)}
  }
  el('rewrite-close').onclick=()=>dialog.close()
  dialog.onclose=()=>{
    stop()
    selected=null
    el('voice-status').before(el('note'),el('media-bar'))
  }
  action.onclick=()=>{
    if(job){cancel();return}
    stop()
    if(auto())prime()
    run(selected,true)
  }
  el('rewrite-input').onchange=e=>{
    const file=e.target.files?.[0]
    e.target.value=''
    if(!file||job||!selected)return
    stop()
    if(auto())prime()
    run(selected,true,file)
  }
  original.onclick=()=>speak(selected.card.d.text,original)
  alt.onclick=()=>speak(output.textContent,alt)
  el('rewrite-off').onclick=()=>{
    stop();release();update()
    status.textContent='モデルを停止しました。'
  }
  el('rewrite-erase').onclick=async()=>{
    stop();release()
    action.disabled=true
    try{
      const module=await load()
      await module.clearModel()
      saved(false)
      status.textContent='言い換え用のモデルデータを削除しました。'
    }catch{status.textContent='保存データを削除できませんでした。'}
    action.disabled=false
    update()
  }
  function attach({text,question,interest,line,play,apply,fallback}){
    const card=cards.get(text)
    if(!card)return false
    const b=document.createElement('button')
    b.className='rewrite-open'
    const item={card,question,interest,apply,fallback,busy:on=>{
      b.setAttribute('aria-busy',String(on))
      b.textContent=on&&!job?.manual?'生成を中止':item.result?'聞き比べ':'言い換え'
    }}
    item.busy(false)
    b.onclick=()=>{
      if(job?.item===item){cancel();fallback()}
      else open(item)
    }
    line.insertBefore(b,play)
    if(instance&&setting.checked&&question&&!/^(もう一|もう1|繰り返|聞き直|リピート)/.test(question)){
      if(auto())prime()
      run(item,false)
      return true
    }
    return false
  }
  function reset(){
    for(const card of cards.values())card.last=null
  }
  return {attach,cancel,reset,get busy(){return !!job},close:()=>{cancel();reset();release()}}
}
