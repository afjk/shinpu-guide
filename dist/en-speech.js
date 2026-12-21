'use strict'
// English narration always uses the bundled Vincent voice. Never enumerate
// or speak through the device's speech synthesis API, including on failure.
window.makeEnglishNarration=function(options){
  const guide=window.makeNarration({...options,english:true})
  return {...guide,play(job){
    guide.play({...job,voice:'vincent',unavailable(){
      job.error('Vincent could not load. Check your connection and tap Replay, or follow the text.')
    }})
  }}
}
