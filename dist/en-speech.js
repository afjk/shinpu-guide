'use strict'
// Only these three guide voices are supported. Never use OS speech synthesis.
window.englishGuideVoices=['vincent','eleanor','iris']
window.makeEnglishNarration=function(options){
  const guide=window.makeNarration({...options,english:true})
  const allowed=voice=>window.englishGuideVoices.includes(voice)?voice:'vincent'
  return {...guide,prepare:voice=>guide.prepare(allowed(voice)),play(job){
    const voice=allowed(job.voice)
    const name=voice[0].toUpperCase()+voice.slice(1)
    guide.play({...job,voice,unavailable(){
      job.error(name+' could not play. Check your connection and tap Replay, or follow the text.')
    }})
  }}
}
