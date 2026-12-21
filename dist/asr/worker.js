// All assets are served by this Site. Audio is only passed to a local WebAssembly module.
const expected = {
  "chibi-asr-int4.bin": "1d64ede8a7e205bdfc69b4dc04fdbd890b17923ac7dbd490b4057d20a16abb05",
  "chibi_asr_bg.wasm": "11d920514e2bc84df4b68d75b9c8b68fb986f543e529423c829b21b56325017f"
}
async function bytes(file) {
  const path = file.endsWith('.wasm') ? file+'?v=0.4.0' : file
  const response = await fetch(new URL(path, import.meta.url), {credentials:'same-origin'})
  if (!response.ok) throw Error('asset '+response.status)
  const buffer = await response.arrayBuffer()
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))
  if (Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')!==expected[file]) throw Error('asset integrity')
  return new Uint8Array(buffer)
}

async function initialize() {
  const [lib,wasm,model] = await Promise.all([
    import('./chibi_asr.js?v=0.4.0'), bytes('chibi_asr_bg.wasm'), bytes('chibi-asr-int4.bin')
  ])
  await lib.default({module_or_path:wasm})
  const ptr=lib.reserve(model.length)
  new Uint8Array(lib.wasm_memory().buffer,ptr,model.length).set(model)
  return lib.Recognizer.from_reserved()
}

// Correct only close homophones in this guide. The original kana is also returned.
function guideTerms(text,kana) {
  const terms=[
    [/[シチ]ンプジョ[ウー]/g,/(?:新婦|神父|新プ|新府|[シチ]ンプ|しんぷ)(?:場|城|情|上|状|錠|じょう|ジョウ|ジョー)/gu,'新府城'],
    [/ダレガタテタ/g,/(誰|だれ)が立てた/gu,'$1が建てた'],
    [/ホンマル/g,/ホンマル|ほんまる/gu,'本丸'],
    [/ニノマル/g,/(?:2|２|二|に|ニ)(?:の|ノ)(?:丸|まる|マル)/gu,'二の丸'],
    [/[ミニ]カ[ヅズ]キボリ/g,/(?:みか|にか|味か|ミカ|ニカ)(?:づき|ずき|ヅキ|ズキ)(?:ぼり|ボリ|堀)/gu,'三日月堀'],
    [/[タサ][ケテ]ダカツヨリ/g,/(?:武田|酒田)(?:勝頼|勝より)/gu,'武田勝頼'],
    [/[シチ]チリ[イー]ワ/g,/シチリ[ーイ]ワ|しちり[ーい]わ/gu,'七里岩'],
    [/オ[オウ]?テモン/g,/お[おう]?てもん|オ[オウ]?テモン/gu,'大手門'],
    [/フジタ[ケテ]ジンジャ/g,/藤(?:[竹立]|田家)神社|フジタケ神社/gu,'藤武神社'],
    [/イ[シス]ダン?/g,/(?:石田|イスダン)(?=の(?:コース|ルート)|から|を(?:登|上)|は(?:何|なん))/gu,'石段'],
    [/ジンジャノイッダン/g,/神社の一段/gu,'神社の石段'],
    [/カイダン/g,/会談(?=は何だん|の(?:ルート|コース)|を(?:上|登))/gu,'階段'],
    [/ナンダン/g,/(石段|階段)(は|って)?(?:何だん|なんだん|何なん|なんだ)/gu,'$1$2何段'],
    [/カラメテノクルワ/g,/絡めての(?:クル[ワア]|くるわ)/gu,'搦手の郭'],
    [/マル[ーウ]?マ[ダド]シ/g,/まる[ーう]?ま[だど]し|マル[ーウ]?マ[ダド]シ/gu,'丸馬出'],
    [/イヌイモン/g,/犬井門|犬いもん|イヌイモン|いぬいもん/gu,'乾門'],
    [/ニシサンノマル/g,/西山の丸/gu,'西三の丸'],
    [/ヒガシサンノマル/g,/東山の丸/gu,'東三の丸'],
    [/ニシデ[カガ]マエ/g,/西で(?:構え|かまえ)/gu,'西出構'],
    [/ヒガシデ[カガ]マエ/g,/東で(?:構え|かまえ)/gu,'東出構'],
    [/オビグルワ/g,/帯車|帯ぐるわ/gu,'帯郭']
  ]
  for(const [sound,spelling,name] of terms) if(sound.test(kana)) text=text.replace(spelling,name)
  return text.trim()
}

const ready=initialize()
ready.then(()=>self.postMessage({type:'ready'}),e=>self.postMessage({type:'error',error:String(e.message||e)}))
self.onmessage=async ({data})=>{
  if(data?.type!=='recognize')return
  const {pcm,id}=data
  try{
    if(!(pcm instanceof Int16Array)||!pcm.length||pcm.length>16000*30)throw Error('invalid PCM')
    const rec=await ready
    const r=JSON.parse(rec.recognize(pcm))
    const kana=r.kana||''
    const text=guideTerms(r.sel||r.ctc||'',kana)
    self.postMessage({type:'result',id,text,kana})
  }catch(e){
    self.postMessage({type:'error',id,error:String(e.message||e)})
  }
}
