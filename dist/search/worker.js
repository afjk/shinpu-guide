// Only versioned static assets go over the network. Questions stay in this worker.
import { assets } from './assets.js'
import { index } from './index.js?v=18'
import { digest, dimensions, fingerprint, loadEmbedder, nearest, queryText } from './core.js'

async function setup({docs,names}){
  if(index.model!==assets['ruri-0.bin'][1] || index.fingerprint!==await fingerprint([names,docs]))
    throw Error('Outdated guide index')
  const files={...assets,'vectors.bin':[dimensions*4*docs.length,index.digest]}
  const total=Object.values(files).reduce((n,[size])=>n+size,0)
  let loaded=0,cache
  try{cache=await caches.open('shinpu-ruri-v1')}catch{}
  async function read(name){
    const [size,hash]=files[name]
    const url=new URL(name+'?sha='+hash,import.meta.url).href
    const valid=async data=>data?.byteLength===size&&await digest(data)===hash
    let data
    try{data=await (await cache?.match(url))?.arrayBuffer()}catch{}
    if(!await valid(data)){
      const response=await fetch(url,{credentials:'same-origin'})
      if(!response.ok)throw Error('Missing search data')
      data=await response.arrayBuffer()
      if(!await valid(data))throw Error('Invalid search data')
      try{cache?.put(url,new Response(data)).catch(()=>{})}catch{}
    }
    loaded+=size
    self.postMessage({type:'progress',loaded,total})
    return data
  }
  const [embed,buffer]=await Promise.all([loadEmbedder(read),read('vectors.bin')])
  const bank=new Float32Array(buffer)
  const locations=docs.map(d=>d.loc)
  return async ({id,loc,text})=>{
    const start=performance.now()
    const v=await embed(queryText(text,loc,names))
    const matches=nearest(v,bank,locations,loc)
    self.postMessage({type:'match',id,matches,ms:Math.round(performance.now()-start)})
  }
}
let search
self.onmessage=async ({data})=>{
  try{
    if(data.type==='init'){
      search=await setup(data)
      self.postMessage({type:'ready'})
    }else if(data.type==='query')await search(data)
  }catch{self.postMessage({type:'error',id:data.id})}
}
