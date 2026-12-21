import {initialize} from './moonshine.mjs?v=2'
import {guideTerms} from './terms.mjs?v=1'

// Only a single decoder runs at a time. Stop and pin changes invalidate
// a pending decode, including requests waiting for the initial download.
let current=null, running=false
const ready=initialize()
ready.then(()=>self.postMessage({type:'ready'}),error=>{
  const code=error?.code
  self.postMessage({type:'error',code:typeof code==='string'&&/^English(?:Runtime|Encoder|Decoder|Vocab)(?:HTTP[1-5][0-9]{2}|Integrity|Fetch|Init)$/.test(code)?code:'ModelLoadError'})
})

async function drain(){
  if(running)return
  running=true
  while(current){
    const job=current
    const {id,pcm}=job
    try{
      if(!(pcm instanceof Int16Array)||!pcm.length||pcm.length>13*16000)throw Error('Invalid microphone input')
      const recognize=await ready
      if(current!==job)continue
      const samples=Float32Array.from(pcm,x=>x/32768)
      const raw=await recognize(samples,()=>current!==job)
      if(current===job)self.postMessage({type:'result',id,text:guideTerms(raw)})
    }catch{
      if(current===job)self.postMessage({type:'error',id})
    }finally{
      if(current===job)current=null
    }
  }
  running=false
}
self.onmessage=({data})=>{
  if(data?.type==='cancel'&&data.id===current?.id)current=null
  if(data?.type==='recognize'){current=data;drain()}
}
