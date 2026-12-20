import {constrained} from '../dist/qwen/engine.js'
import assert from 'node:assert/strict'
const options={allowed:['門は東側です。','門は西側です。','堀があります。'],abortSignal:new AbortController().signal}
let n=0
function engine(text,fn){
  return {async createCompletion({onData,abortSignal}){
    for(const t of text){
      if(abortSignal.aborted)throw Error('abort')
      onData({choices:[{text:t}]})
      fn?.()
      n++
    }
  }}
}
const found=await constrained(engine('門は東側です。'),options)
assert.equal(found.choices[0].text,options.allowed[0])
assert.equal(n,3)
await assert.rejects(constrained(engine('門は'),options))
await assert.rejects(constrained(engine('城主'),options))
const cancel=new AbortController()
await assert.rejects(constrained(engine('堀があります。',()=>cancel.abort()),{...options,abortSignal:cancel.signal}))
console.log('Unique prefix, no forced suffix decoding, rejects invalid, partial or cancelled generation')
