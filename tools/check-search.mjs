// Node 22+. Run the shipped worker, model, vocabulary and card bank without network.
// search-questions.json was used in calibration. Report search-extra.json separately.
import assert from 'node:assert/strict'
import {on} from 'node:events'
import {readFileSync} from 'node:fs'
import {Script,createContext} from 'node:vm'
import {isMainThread,parentPort,Worker} from 'node:worker_threads'

const source=path=>readFileSync(new URL(path,import.meta.url),'utf8')
if(!isMainThread){
  const url=new URL('../dist/search/worker.js',import.meta.url)
  globalThis.self=globalThis
  globalThis.postMessage=data=>parentPort.postMessage(data)
  globalThis.fetch=async input=>{
    const file=new URL(input.url||input,url)
    assert.equal(file.protocol,'file:','Network request in local search')
    assert.equal(new URL('.',file).href,new URL('.',url).href)
    assert.match(file.pathname,/\/(ort\.wasm|ruri-\d+\.bin|vocab\.bin|vectors\.bin)$/)
    const bytes=readFileSync(file)
    return new Response(bytes,{headers:{'Content-Length':String(bytes.length)}})
  }
  await import(url)
  parentPort.on('message',data=>self.onmessage({data}))
}else{
  const points=new Script(source('../dist/points.js'))
  const dialogue=new Script(source('../dist/dialogue.js'))
  function fresh(loc=0){
    const context=createContext({})
    context.window=context
    points.runInContext(context)
    dialogue.runInContext(context)
    if(loc)context.guide.select(loc-1)
    return context
  }
  const initial=fresh()
  const names=initial.points.map(p=>p.name),docs=initial.guide.documents
  assert.equal(docs.length,19+15*4)
  assert.equal(new Set(docs.map(d=>d.loc+'.'+d.key)).size,docs.length)
  // Exercise voice responses and cancellation independently of model ranking.
  const local=docs.findIndex(d=>d.loc===1 && d.key==='why')
  const second=docs.findIndex(d=>d.loc===1 && d.key==='look')
  const ranks=[{id:local,score:.925},{id:second,score:.92}]
  const simulated=()=>{
    const {guide}=fresh(1)
    assert.equal(guide.finish({loc:1},ranks).semantic,'clarify')
    return guide
  }
  assert.equal(simulated().ask('前者').text,docs[local].text)
  assert.equal(simulated().ask('二つ目').text,docs[second].text)
  const moved=simulated()
  moved.select(1)
  assert.notEqual(moved.ask('前者').text,docs[local].text)
  assert(!moved.finish({loc:2},ranks).semantic,'Must reject matches from another pin')
  assert(!moved.finish({loc:2},[]).semantic,'Missing model must not produce a hit')
  const start=performance.now()
  const worker=new Worker(new URL(import.meta.url))
  const messages=on(worker,'message',{signal:AbortSignal.timeout(120000)})
  async function send(request,expected){
    worker.postMessage(request)
    while(true){
      const {value:[data]}=await messages.next()
      if(data.type==='progress')continue
      if(data.type==='error')throw Error(data.error||data.message||'Search worker error')
      assert.equal(data.type,expected)
      return data
    }
  }
  let id=0
  const timings=[]
  async function query(loc,text){
    const reply=await send({type:'query',loc,text,id:++id},'match')
    assert.equal(reply.id,id)
    assert(Number.isFinite(reply.ms))
    timings.push(reply.ms)
    const {matches}=reply
    assert.equal(new Set(matches.map(m=>m.id)).size,3)
    for(const [i,m] of matches.entries()){
      assert([loc,0].includes(docs[m.id].loc),'wrong pin')
      assert(Number.isFinite(m.score) && Math.abs(m.score)<=1.00001)
      if(i)assert(matches[i-1].score>=m.score)
    }
    return matches
  }
  const abstains=text=>/手元の資料で確認できません|現地の道順や最新の利用情報/.test(text)
  async function evaluate(file){
    const samples=JSON.parse(source('./'+file+'.json'))
    const result={special:0,inScope:0,rawTop1:0,rawTop3:0,ruleCorrect:0,ruleOther:0,searchCorrect:0,
      searchWrong:0,clarifyIncludesTarget:0,clarifyMissesTarget:0,unanswered:0,
      outside:0,outsideRejected:0,outsideClarified:0,outsideRule:0,outsideSearch:0}
    for(const [loc,key,text] of samples){
      // The designation date is covered by an existing rule outside the indexed cards.
      if(key==='present'){
        assert.match(fresh(loc).guide.plan(text).reply.text,/1973年に国の史跡/)
        result.special++
        continue
      }
      const target=docs.findIndex(d=>d.loc===loc&&d.key===key)
      const outside=key==='none'
      assert.equal(target<0,outside,text)
      // Raw rank uses the given location. The live flow may resolve a different
      // pin from an explicit name in the question, so run that query as well.
      const raw=await query(loc,text)
      if(outside)result.outside++
      else{
        result.inScope++
        if(raw[0].id===target)result.rawTop1++
        if(raw.some(m=>m.id===target))result.rawTop3++
      }
      const {guide}=fresh(loc)
      const plan=guide.plan(text)
      const matches=plan.searchable&&plan.loc!==loc ? await query(plan.loc,text) : raw
      const answer=plan.searchable ? guide.finish(plan,matches) : plan.reply
      assert(answer.text && !answer.text.includes('undefined'))
      const selected=docs.findIndex(d=>d.text===answer.text)
      const log=why=>console.log(why,loc,text,answer.text.slice(0,48))
      if(answer.semantic==='match'){
        assert(plan.searchable && selected===matches[0].id,'Must return the original top card')
        assert.equal(guide.ask('もう一度').text,answer.text)
        if(outside){result.outsideSearch++;log('outside search')}
        else if(selected===target)result.searchCorrect++
        else{result.searchWrong++;log('wrong search')}
      }else if(answer.semantic==='clarify'){
        // Verify the actual buttons via new conversations for each possible choice.
        const options=answer.suggestions.map(label=>{
          const next=fresh(loc).guide
          next.finish(next.plan(text),matches)
          return next.ask(label).text
        })
        if(outside)result.outsideClarified++
        else if(options.includes(docs[target].text))result.clarifyIncludesTarget++
        else result.clarifyMissesTarget++
      }else if(abstains(answer.text)){
        if(outside)result.outsideRejected++
        else result.unanswered++
      }else if(outside){result.outsideRule++;log('outside rule')}
      else if(selected===target)result.ruleCorrect++
      // Some rules answer in different words. Do not count these as exact hits.
      else {
        result.ruleOther++
        if(process.env.VERBOSE)log('other rule')
      }
    }
    console.log(file,result)
    return result
  }
  try{
    await send({type:'init',names,docs},'ready')
    console.log('Local search ready (ms)',Math.round(performance.now()-start))
    for(const doc of docs.filter(d=>d.loc===15)){
      const hits=await query(15,doc.title)
      assert(hits.some(h=>docs[h.id]===doc),'Missing well card '+doc.key)
    }
    const baseline=await evaluate('search-questions')
    const extra=await evaluate('search-extra')
    const freshSet=await evaluate('search-fresh')
    assert.equal(freshSet.inScope,20)
    assert.equal(freshSet.outside,19)
    assert.equal(freshSet.special,1)
    timings.sort((a,b)=>a-b)
    console.log('Node/WASM, query ms p50/p95',timings[Math.floor(id*0.5)],timings[Math.floor(id*0.95)])
    assert.equal(baseline.inScope,80)
    assert.equal(baseline.outside,20)
    assert.equal(extra.inScope,36)
    assert.equal(extra.outside,16)
    assert(baseline.rawTop1>=65 && baseline.rawTop3>=73,'Embedding regression')
    assert(baseline.searchCorrect>0 && baseline.clarifyIncludesTarget>0,'Hybrid routing is inactive')
    for(const group of [baseline,extra,freshSet]){
      assert.equal(group.searchWrong,0,'Unexpected semantic answer')
      assert.equal(group.outsideRejected,group.outside,'Unexpected outside response')
    }
  }finally{
    await messages.return()
    await worker.terminate()
  }
}
