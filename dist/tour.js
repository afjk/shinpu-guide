// Short-lived context for a walk. Only completed turns contribute, never the
// guide's own proposals, cancelled searches, raw audio or stored chat history.
window.makeVisit=function(){
  const stories=window.shinpuStories
  const labels={history:'歴史',terrain:'地形',defense:'城の守り',excavation:'発掘',scenery:'景色'}
  const terms={
    excavation:/発掘|はっくつ|出土|遺物|遺構|遺跡|礎石|見つか|何が出|その石|掘ったら/,
    scenery:/景色|けしき|眺め|風景|見晴らし|富士山|見渡|絶景|眺望/,
    defense:/防御|守り|守った|城を守|どう守|攻め|防衛|防ぐ|守る|侵入|まもり|桝形|土塁/,
    terrain:/地形|ちけい|高低差|標高|長さ|深さ|深い|傾斜|崖|台地|高い|広さ|大きさ|起伏|斜面|地質|川が/,
    history:/歴史|れきし|勝頼|かつより|信玄|家康|時代|時期|いつ築|武田|織田|築城|何年|由来|戦国/
  }
  const options={
    history:'歴史|れきし|戦国時代|武田勝頼|勝頼|かつより|武田家',
    terrain:'地形|ちけい|崖|台地|地質|地面の形',
    defense:'守り|防御|まもり|お?城の守り|防衛|攻め方|守り方',
    excavation:'発掘|はっくつ|遺物|考古学|発掘調査|出土品|遺跡',
    scenery:'景色|けしき|眺め|風景|絶景|見晴らし'
  }
  const selection=Object.entries(options).map(([key,names])=>[key,new RegExp('^(?:じゃあ|次は|今度は|今は|やっぱり|もっと|私は|僕は|この城の)?(?:'+names+')(?:の話|のこと|について|の方|のほう|のてーま)?(?:は|を|が|に|で|の|には|にして|にも|のが|って)?(?:興味があります|興味がある|興味ある|気になる|気になります|好き|すき|面白い|おもしろい|知りたい|聞きたい|ききたい|見たい|みたい|中心に|中心|話して|して|教えて|案内して|詳しく|中心に案内して|いい|お願い|おねがい)?(?:ください|ほしい|です|で|かな|します|な|ね|だよ|だな|お願い|お願いします){0,3}$')])
  const votes=new Map(),visited=new Set(),facts=new Set(),proposed=new Set()
  let theme='',lastPin=0
  const reset=()=>{votes.clear();visited.clear();facts.clear();proposed.clear();lastPin=0;theme=''}
  function prefer(key){
    votes.clear()
    theme=key
    if(key)votes.set(key,5)
  }
  function preference(q){
    const change=q.replace(/^(?:歴史|地形|発掘|城の守り|景色)(?:よりも?|じゃなくて|ではなく)/,'')
    if(/^(?:勝頼|かつより|武田勝頼)(?:は|って|の|が)?$/.test(change))return
    return selection.find(([,test])=>test.test(change))?.[0]
  }
  const match=q=>Object.keys(terms).find(k=>terms[k].test(q))
  function infer(q,key){
    // Scores fade on a change of subject. A single question is only a hint.
    const hint=match(q)||(/^0\.(who|when|duration|end|fate|later|name)$/.test(key)?'history':
      stories.find(s=>s.key===key)?.theme)
    if(!hint)return
    for(const [k,v] of votes)votes.set(k,v*.72)
    votes.set(hint,Math.min(6,(votes.get(hint)||0)+2))
    const [best,weight]=[...votes].sort((a,b)=>b[1]-a[1])[0]
    theme=weight>=3.2||best===theme&&weight>=2?best:''
  }
  function record(pin,key){
    if(pin){lastPin=pin;visited.add(pin)}
    if(key)facts.add(key)
  }
  // Keep the tour rooted in the visitor's current view. For instance, the
  // excavated stones at one entrance are a reason to inspect the other.
  const links={
    '1.detail':[10,13], '10.detail':[1,3], '4.detail':[10,5], '5.why':[4,2],
    '6.detail':[4,12], '12.why':[1,3], '1.why':[2,7], '2.why':[1,4],
    '8.why':[14,7], '13.detail':[3,10], '0.end':[11,10], '0.when':[11,12],
    '0.who':[1,11], '0.duration':[11,1], '0.why':[12,1], '0.excavation':[10,1,3]
  }
  const near={1:[2,11,12],2:[1,12,15],3:[13,4],4:[5,6,10],5:[6,4],6:[5,4],7:[10,9],8:[9,14],9:[8,7],10:[7,4,15],11:[1,12],12:[2,1],13:[3,4],14:[8,9],15:[2,10]}
  function next(pin,key,skip=0){
    const current=pin||lastPin
    const order=[...new Set([...(links[key]||[]),...(near[current]||[])])]
    const pool=stories.filter(s=>s.pin!==current&&s.pin!==skip&&!proposed.has(s.pin)&&!visited.has(s.pin)&&!facts.has(s.key))
    const score=s=>(theme&&s.theme===theme?50:0)+(order.includes(s.pin)?15-order.indexOf(s.pin):0)
    return pool.sort((a,b)=>score(b)-score(a))[0]
  }
  function local(pin){
    const story=stories.find(s=>s.pin===pin&&s.theme===theme&&!facts.has(s.key))
    return story
  }
  // Give the visitor a reason to make the connection only after both the
  // origin fact and the proposed destination are known.
  function link(key,to){
    const bridge={
        '1.detail:10.detail':'乾門でも、門を支えた石が見つかっています。そちらの話も聞いてみますか？',
        '10.detail:1.detail':'本丸でも、門の柱を支えた石が出ています。大きさを確かめてみますか？',
        '4.why:5.why':'門までまっすぐ進めない理由を、丸馬出の形から見てみますか？',
        '1.why:2.why':'西の崖と本丸の間にある二の丸を、地図で見てみますか？',
        '0.duration:11.detail':'勝頼と藤武神社のつながりを聞いてみますか？',
        '0.end:11.detail':'焼けたあとの話が藤武神社に伝わっています。聞いてみますか？'
    }[key+':'+to.key]
    return bridge||to.invite
  }
  const related={
    '0.who':['0.duration','0.when','0.why'],'0.when':['0.duration','0.why'],
    '0.duration':['0.end','0.when'],'0.end':['0.fate','0.later'],'0.fate':['0.later','11.intro'],
    '0.later':['11.detail','0.who'],'0.why':['12.why','0.name'],'0.name':['0.why','0.who'],
    '0.excavation':['1.detail','10.detail'],'0.moat':['6.intro','7.why'],'0.wall':['4.detail','0.how'],
    '0.look':['6.intro','8.why'],'0.outwork':['8.why','9.detail'],'0.where':['12.why','0.why'],'6.why':['6.detail','6.look','0.moat'],'6.look':['0.moat','7.why'],
    '1.detail':['0.excavation','1.why'],'10.detail':['0.excavation','1.detail'],
    '5.detail':['12.intro','0.look'],'4.why':['4.detail','4.look'],'1.why':['2.why','12.why'],'4.detail':['4.why','4.look'],'5.why':['5.detail','5.look'],
    '6.intro':['6.detail','6.why'],'6.detail':['6.why','6.intro'],'11.detail':['11.why','11.intro'],
    '12.why':['12.detail','12.intro'],'13.detail':['13.why','13.look'],
    '15.intro':['15.look','15.detail'],'15.detail':['15.why','15.look'],'15.why':['15.detail','15.look']
  }
  function questions(pin,key){
    const here=pin?['detail','why','look','intro'].map(k=>pin+'.'+k):[]
    const extra=({history:['0.when','0.duration','0.later'],terrain:['0.why','0.where'],defense:['0.wall','0.moat'],excavation:['0.excavation'],scenery:['0.look']})[theme]||[]
    return [...new Set([...(related[key]||[]),local(pin)?.key,...here,...extra,'0.who','0.duration','0.excavation','0.how'])]
      .filter(k=>k&&k!==key&&!facts.has(k))
  }
  return {get interest(){return theme},reset,labels,preference,prefer,infer,record,next,local,link,questions,
    seen:key=>facts.has(key),visited:n=>visited.has(n),propose:n=>proposed.add(n)}
}
