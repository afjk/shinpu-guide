import { initialize, splitText, render } from './core.js'

let current=null
const model=initialize()
model.then(()=>self.postMessage({type:'ready'}),
  error=>self.postMessage({type:'error',error:String(error.message||error)}))

self.onmessage=async ({data})=>{
  if(data.type==='cancel'){
    if(current===data.id)current=null
    return
  }
  if(data.type!=='speak')return
  const {id,text,voice,tone}=data
  current=id
  try{
    const speaker=await model
    if(current!==id)return
    const lines=splitText(text)
    if(!lines.length)throw Error('Empty reply')
    for(let i=0;i<lines.length;i++){
      if(current!==id)return
      const pcm=render(speaker,lines[i],voice,tone,i===0)
      const last=i===lines.length-1
      self.postMessage({type:'audio',id,pcm,rate:speaker.sampleRate,last},[pcm.buffer])
      // Yield between sentences. A new point or voice may have superseded this one.
      if(!last)await new Promise(resolve=>setTimeout(resolve,0))
    }
  }catch(error){
    if(current===id)self.postMessage({type:'error',id,error:String(error.message||error)})
  }
}
