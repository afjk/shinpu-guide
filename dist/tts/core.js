// Both acoustic and reading models are served locally, checked against the package catalog.
import { fetchModel, resolve } from './lib-0.4.0/js/fetch.js'
import { sha256 } from '../search/sha256.js'
import { load as loadReader, runtime as readerRuntime } from './lib-0.4.0/js/yomi.js'
import { load as loadSpeaker, runtime as speechRuntime } from './lib-0.4.0/js/tts.js'
import { finished, sentences } from './lib-0.4.0/js/frontend.js'

const styles = {
  standard: [0, 1],
  soft: [-0.075, 0.92],
  clear: [0.026, 1.10]
};
const terms = {
  '新府城跡':'シンプジョーアト', '新府城':'シンプジョー', '新府':'シンプ', '城跡':'シロアト',
  '中田町中条':'ナカダマチナカジョー', '中田町中條':'ナカダマチナカジョー', '斜め上':'ナナメうえ', 'まるうまだし':'マルウマダシ',
  '二の丸':'ニノマル', '勝頼':'カツヨリ', '攻め手':'せめて', '虎口':'コグチ', '間の土塁':'あいだのドルイ',
  '丸馬出':'マルウマダシ', '三日月堀':'ミカヅキボリ', '七里岩':'シチリイワ',
  '井戸跡':'イドアト', '井戸の跡':'イドのアト', '搦手':'カラメテ', '帯郭':'オビグルワ', '郭':'クルワ', '水堀':'ミズボリ', '空堀':'カラボリ',
  '東出構':'ヒガシデカマエ', '西出構':'ニシデカマエ', '出構':'デカマエ', '土塁':'ドルイ',
  '藤武':'フジタケ', '乾門':'イヌイモン', '「乾」':'「いぬい」', '桝形':'マスガタ',
  '八ヶ岳':'ヤツガタケ', '釜無川':'カマナシガワ', '信勝':'ノブカツ', '田野':'タノ', '西ノ森':'ニシノモリ',
  '弧を描く':'こをえがく', '徳川家康の命で':'徳川家康のめいで', '通れる分':'通れるぶん',
  '堀に面した縁':'堀に面したふち', '平地':'ヘイチ', 'いちばん上':'いちばんうえ', '半円形':'ハンエンケイ'
};
function reading(text) {
  let result = text.normalize('NFKC');
  for (const [word, kana] of Object.entries(terms)) result = result.replaceAll(word,kana);
  return result;
}
const files = [
  ['chibi-yomi:int4','chibi-yomi-int4.bin'],
  ['chibi-yomi:words','words.txt'],
  ['chibi-tts:int4','chibi-tts-int4.bin']
]
async function asset([name,file]) {
  const url = new URL(file,import.meta.url)
  // For the private LAN HTTP preview, SubtleCrypto is unavailable. Preserve
  // verification against the exact pinned SHA-256 and file size instead of
  // passing unchecked bytes or silently delegating to the OS voice.
  if(!globalThis.crypto?.subtle&&url.protocol==='http:'&&url.origin===globalThis.location?.origin){
    const {file:expected}=resolve(name)
    const res=await fetch(url,{cache:'no-store'})
    if(!res.ok)throw Error('Speech model HTTP '+res.status)
    const data=new Uint8Array(await res.arrayBuffer())
    if(data.length!==expected.size||!expected.sha256||sha256(data)!==expected.sha256)
      throw Error('Speech model SHA-256 or size mismatch')
    return data
  }
  try { return await fetchModel(name,{url}) }
  catch (error) {
    // Private browsing and quota restrictions can make Cache Storage unavailable.
    if (!(error instanceof DOMException || error instanceof TypeError)) throw error
    return fetchModel(name,{url,cache:false})
  }
}
export async function initialize() {
  const [yomi,words,tts] = await Promise.all([...files.map(asset), readerRuntime(), speechRuntime()])
  const reader = await loadReader(yomi,{words:new TextDecoder().decode(words)})
  const speaker = await loadSpeaker(tts,{reader})
  const empty = new Float32Array()
  speaker.synthesize = ({ids,stress},{voice,tone})=>{
    const index=speaker.voices.indexOf(voice)
    if(index<0||!Object.hasOwn(styles,tone)) throw Error('Unknown voice')
    const [shift,range]=styles[tone]
    return speaker.synthesizer.synthesize(Uint32Array.from(ids),Uint32Array.from(stress),
      index,voice==='yamato'?0.945:1,shift,range,0,empty,empty)
  }
  if(speaker.sampleRate!==24000) throw Error('Invalid sample rate')
  return speaker
}

export function splitText(text) {
  return sentences(finished(text)).map(reading)
}

// Same RBJ shelves and presence-band EQ as the earlier offline version, at 24 kHz.
function filter(pcm,kind,hz,db,q=1){
  const a=10**(db/40),w=2*Math.PI*hz/24000,c=Math.cos(w),s=Math.sin(w)
  const t=Math.sqrt(2*a)*s,p=a+1,m=a-1,alpha=s/(2*q)
  const [b0,b1,b2,a0,a1,a2]=kind==='low' ?
    [a*(p-m*c+t),2*a*(m-p*c),a*(p-m*c-t),p+m*c+t,-2*(m+p*c),p+m*c-t] :
    kind==='high' ? [a*(p+m*c+t),-2*a*(m+p*c),a*(p+m*c-t),p-m*c+t,2*(m-p*c),p-m*c-t] :
    [1+alpha*a,-2*c,1-alpha*a,1+alpha/a,-2*c,1-alpha/a]
  let z1=0,z2=0
  for(let i=0;i<pcm.length;i++){
    const x=pcm[i],y=(b0*x+z1)/a0
    z1=b1*x-a1*y+z2
    z2=b2*x-a2*y
    pcm[i]=y
  }
}
const eq = {
  soft:[['low',530,2.8],['peak',2600,-2,0.9],['high',3800,-3]],
  clear:[['low',520,-2.75],['peak',2600,3,0.9],['high',3900,1.3]]
}
export function render(speaker,sentence,voice,tone,first){
  const {audio}=speaker.speak(sentence,{voice,tone})
  const start=audio.findIndex(v=>Math.abs(v)>0.002)
  if(start===-1)throw Error('Empty speech')
  // Trim only before the first sentence; keep the original pauses within the reply.
  const pcm=first&&start>1440 ? audio.slice(start-1440) : audio
  for(const settings of eq[tone]||[])filter(pcm,...settings)
  let sum=0,peak=0
  for(let i=0;i<pcm.length;i++){
    const v=pcm[i]
    sum+=v*v
    peak=Math.max(peak,Math.abs(v))
  }
  if(!Number.isFinite(sum)||!peak)throw Error('Invalid speech')
  const gain=Math.min(0.108/Math.sqrt(sum/pcm.length),0.91/peak)
  for(let i=0;i<pcm.length;i++)pcm[i]*=gain
  return pcm
}
