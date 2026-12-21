// State exists only in the open tab. The selected pin, object being discussed,
// and last audible sentence can all be different. Preserve them separately.
window.makeConversation=function({guide,phrases,currentTrail=()=>null}){
  const id=d=>d.loc+'.'+d.key
  const docs=new Map(guide.documents.map(d=>[id(d),d]))
  const lookup=new Map(guide.documents.map(d=>[d.text,id(d)]))
  const normalize=s=>s.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
    .replace(/[\p{P}\p{Z}\s~〜]/gu,'')
  const compact=(key,variant=0)=>phrases[key].replace(/\[([^\]]+)\]/g,(_,s)=>{
    const words=s.split('|'),word=words[variant&1]
    variant>>=1
    return word
  })
  const topics={
    '0.who':['いつ移ったの？','なぜこの場所に？','どのくらい住んだの？'],
    '0.when':['完成してたの？','どのくらい住んだの？','なぜこの場所に？'],
    '0.duration':['なぜそんなに短かったの？','いつ移ったの？','その後の城は？'],
    '0.end':['勝頼はその後どうなったの？','その後の城は？','なぜこの場所に？'],
    '0.fate':['その後の城は？','藤武神社を見たい','本丸を見たい'],
    '0.later':['誰と戦ったの？','勝頼がいた頃は？','本丸を見たい'],
    '1.detail':['石はどのくらい大きい？','なぜ高い場所に？','二の丸と比べて'],
    '4.detail':['どうやって守ったの？','手前の丸いのは？','乾門と比べて'],
    '5.detail':['反対側には？','なぜ丸いの？','三日月堀を見たい'],
    '6.intro':['水はあったの？','どれくらい深い？','なぜこの形？'],
    '11.detail':['誰が建て直したの？','名前の由来は？','本丸を見たい']
  }
  let pin=0,focus='',last=null,pair=null,offered='',seen=new Map()
  const count=key=>seen.get(key)||0
  function reset(){
    focus='';last=null;pair=null;offered='';seen.clear()
  }
  function overview(){reset();pin=0;guide.overview();gap=3;introduced.clear()}
  function openPin(index){
    reset()
    const onSteps=index===10&&currentTrail()==='stairs'&&!introduced.has('steps')
    const adapted=!onSteps&&visit.local(index+1)
    if(adapted)return showStory(adapted)
    const r=guide.select(index)
    pin=r.index+1
    focus=lookup.get(r.text)||''
    seen.set(focus,1)
    last={...r,source:r.text,opening:true,text:leads[pin]?.[0]||r.text}
    if(onSteps){
      last.view='stairs'
      last.contextual=true
      // This invitation has its own text. Rewriting the regular shrine
      // introduction here would lose the step count and the question.
      last.story=true
      last.source=last.text='藤武神社の石段は249段です。'
      if(!quiet)return invite(last,{id:'steps',kind:'steps'},
        '武田勝頼も、この石段を上ったと思いますか？',['上ったと思う','なかったのかな','答えを教えて'])
    }
    return offer(last,true)
  }
  function remember(r,key,question,options={}){
    const source=r.text
    if(pin!==r.index+1){
      pin=r.index+1
      seen.clear()
      focus=''
      pair=null
    }
    const same=key===focus
    const suggestions=options.suggestions||topics[key]||r.suggestions
    const spoken=options.text||wording(key,question,same)
    if(key){
      if(focus!==key)pair=null
      focus=key
      seen.set(key,count(key)+1)
    }
    offered=options.offer||''
    last={...r,source,text:spoken||source,suggestions:suggestions.slice(),contextual:!!options.text}
    return last
  }
  // Referring to a fact a second time should add information, while a request
  // to replay is always literal. Pin taps keep the full introductory text.
  function wording(key,q,same){
    if(!key)return ''
    if(key==='0.who'){
      if(/信玄|しんげん/.test(q))return '城を築いたのは、信玄の息子の武田勝頼です。甲府にあった本拠を、ここ韮崎へ移しました。'
      if(same)return '武田勝頼です。父の信玄の代からの本拠を、甲府からここに移したんです。'
      return '武田勝頼です。信玄の息子で、甲府からここへ本拠を移しました。'
    }
    if(key==='0.when'){
      if(/移|引っ越|入った|住み始/.test(q))return '1581年の12月24日です。その日、勝頼はまだ工事中の城に入りました。'
      return same?'その年の12月24日、勝頼は工事の途中でここに移ってきました。':'1581年、戦国時代の終わりごろです。勝頼が移ってきたとき、まだ工事中だったんですよ。'
    }
    if(key==='0.duration')return same?'ええ、年の暮れに移ってきて、翌年の3月にはもう城を離れています。':'わずか70日ほどです。年の暮れに移ってきて、翌年の3月にはもう城を離れました。'
    if(key==='0.end')return /誰|だれ|自分|自ら/.test(q)?'火を放ったのは、勝頼自身です。織田軍が迫っていました。':'織田軍が迫ってきたんです。1582年3月3日、勝頼は自ら城に火を放って、ここを離れました。'
    if(key==='0.fate')return '城を出てから8日後の3月11日、勝頼は今の甲州市の田野で、妻子とともに自害しました。'
    if(key==='0.why')return '守りやすい地形だったんです。西側を見てください。釜無川を見下ろす崖が、壁のように続いています。'
    if(key==='0.later')return '1582年、勝頼が去ったあと、徳川家康が北条氏との戦いでここを本陣にしました。'
    if(key==='1.detail')return /大き|せんち|寸法|一辺/.test(q)?'一辺が、およそ60センチです。北の門の柱を支えていた石なんですよ。':'北の入口から、門の柱を支えていた石が出てきました。一辺が60センチほどもあります。'
    if(key==='4.detail')return /名前|呼|四角|しかく/.test(q)?'「桝形」といいます。土の壁で囲った形が、ますに似ているんです。':'門の中にあった、四角い空間のことです。土の壁でぐるっと囲んでいました。'
    if(key==='5.detail'){
      if(/八[ヶケが]岳/.test(q))return '八ヶ岳は、富士山とは反対側に見えますよ。'
      if(/富士|山が|山は/.test(q))return '晴れた日には、丸馬出から富士山が見えることがあります。'
    }
    if(key==='6.intro'&&/水|みず|空堀/.test(q))return 'ここは水を張らない「空堀」です。地面を深く掘って、敵が通りにくいようにしたんです。'
    if(key==='6.detail'&&same)return '資料ではおよそ10メートルです。丸馬出の上と、堀の底を比べた高さですよ。'
    if(key==='6.detail')return '資料では、丸馬出から堀までの高低差はおよそ10メートル。横から見ると、ぐっと深く見えますよ。'
    if(key==='10.why')return '「乾」は北西という意味です。城全体で見ると、ちょうど北西の角にありますよ。'
    if(key==='11.intro'&&/誰|だれ|まつ|祀/.test(q))return '新府城を築いた武田勝頼も、ここにまつられています。'
    if(key==='11.detail'&&/いつ/.test(q))return '正確な年までは分かりません。神社の伝えでは、勝頼が城の守り神をまつったのが始まりです。'
    if(key==='11.why')return '藤井の庄の「藤」と、武田の庄の「武」です。ここから二つの土地が見渡せたと伝わっています。'
    if((key==='8.why'||key==='9.why')&&/水|せき止|堰/.test(q))return '水をせき止めたという説もあります。ただ、城を守るためだったという説もあって、用途はまだ分かっていません。'
    if(key==='12.intro'&&/長|続|きろ/.test(q))return '韮崎から長野県まで、およそ30キロも続きます。'
    // Pick the amount of detail from the request and the current conversation.
    if(/詳し|くわし|もっと|なぜ|どうして|一緒|両方/.test(q)&&!same)return docs.get(key).text
    return compact(key,count(key)%4)
  }
  function card(key,q,text,suggestions,offer){
    const r=guide.recall(docs.get(key))
    return remember(r,key,q,{text,suggestions,offer})
  }
  function reply(text,suggestions=topics[focus]||(pin?['見どころは？','誰が築いたの？','次の場所']:['誰が築いたの？','なぜこの場所に？','見どころは？']),offer=''){
    offered=offer
    last={index:pin-1,text,suggestions:suggestions.slice(),contextual:true}
    return last
  }
  function accept(r,q){
    const key=lookup.get(r.text)
    if(key)return remember(r,key,q)
    if(r.index+1!==pin){reset();pin=r.index+1}
    offered=''
    if(r.pair){
      pair=r.pair.map(i=>i+1)
      focus=''
    }else if(!r.semantic&&!('searchable' in r)&&!/^はい。ゆっくり/.test(r.text)){
      focus='';pair=null
    }
    last={...r}
    return last
  }
  // Each opening is an invitation to look at the model or choose a story.
  // A location hint shows both pins. The visitor can still ask anything else.
  const leads={
    1:['山のてっぺんに広がるのが、城の中心、本丸です。','西側に、もう一つ平らな場所が見えますか？','2.intro',
       'そこが二の丸です。西から本丸を攻めようとすると、崖を登った先に、まだ二の丸があるんですよ。'],
    2:['ここが二の丸です。本丸と七里岩の崖の間にあります。','本丸と並べて、広さを比べてみますか？','1.intro',
       '本丸のほうがずっと広いですね。二の丸は一辺がおよそ54メートル、本丸は南北だけで約150メートルあります。','compare'],
    3:['こちらは、南北に細長い西三の丸です。','隣の東三の丸と、形の違いを見てみますか？','13.intro',
       '真上から見ると、西はほぼ長方形。東は北へ行くほど広がって、台形になっています。','compare'],
    4:['ここが大手門。新府城の正面の入口です。','門の手前に、半円形の盛り上がりが見えますか？','5.intro',
       'それが「丸馬出」です。正面をふさぐことで、攻めてくる人を左右の道に分けていたんです。'],
    5:['南の入口を守るために土を盛ったのが、丸馬出です。','地図で見ると、その外側に、同じように曲がった溝が見えますか？','6.intro',
       'その溝が三日月堀です。丸馬出の形に沿っているので、こんなにきれいな弧を描くんですね。'],
    6:['この弓なりのくぼみが三日月堀です。','堀と、その内側の盛り上がりを横から見比べてみますか？','5.intro',
       '高い方が丸馬出です。平らなところが少し続いてから、三日月堀に向かってぐっと下がっていますね。','side'],
    7:['北西の細長い区画が搦手の郭です。','すぐそばにあった城の裏口を、地図で見てみますか？','10.intro',
       'ここが乾門です。片側は七里岩の崖、もう片側は水堀。間の細い道が入口へ続いていました。','invite'],
    8:['北の堀に突き出しているのが東出構です。','西側にも、似た張り出しが見えますか？','9.intro',
       'そちらが西出構です。幅は西がおよそ10メートル、東はおよそ20メートル。東の方が倍ほど広いんです。'],
    9:['西出構は、北の堀に向かって細長く伸びています。','東の出構と並べてみましょうか？','8.intro',
       '東出構は幅がおよそ20メートル。西出構は約10メートルです。長さよりも、幅の違いが目立ちますね。','compare'],
    10:['城の北西にあった裏口、乾門です。','正面の大手門と、どこが似ているか見てみますか？','4.detail',
       'どちらにも、土の壁で四角く囲った「桝形」がありました。正面と裏口に、同じ工夫があるんです。','compare'],
    11:['本丸のすぐそばにある藤武神社には、武田勝頼もまつられています。','「藤武」という名前、どこから来たかご存じですか？','11.why',
       '藤井の庄の「藤」と、武田の庄の「武」です。昔はここから、その二つの土地が見渡せたそうです。','story'],
    12:['城の西に続く、この大きな崖が七里岩です。','この地形と八ヶ岳の関係、聞いてみますか？','12.why',
       '八ヶ岳が崩れて流れた岩や土が、台地のもとになりました。その両側を、釜無川と塩川が削っていったんです。','story'],
    13:['南の入口に近い、台形の区画が東三の丸です。','隣の西三の丸と一緒に、真上から見てみましょうか？','3.look',
       '西側はほぼ同じ幅で続きます。東側は南の端が約40メートル、北の端が約80メートル。北ほど広いんです。','compare'],
    14:['山のふもとを帯のように囲む平地が、帯郭です。','北のほうに、堀へ突き出した場所が二つ見えますか？','8.intro',
       '東出構と西出構です。城を守るためか、水をせき止めるためか、何に使ったかはまだ謎なんです。','both'],
    15:['このすり鉢のようなくぼみは、井戸の跡と考えられています。','ここにどうやって水を集めたか、聞いてみますか？','15.why',
       '雨水のほかに、山の斜面からしみ出す水も、このくぼみにためたと考えられています。','story']
  }
  const introduced=new Set()
  let gap=3,quiet=false
  const plural=lead=>lead.kind==='both'
  function invite(r,lead,question,buttons){
    offered=lead
    introduced.add(lead.id)
    gap=0
    last={...r,text:r.text+question,prompt:question,suggestions:buttons}
    return last
  }
  function offer(r,tap=false){
    gap++
    if(quiet||gap<3||r.pair||r.semantic==='clarify'||!r.source||r.contextual)return r
    if(tap&&leads[pin]&&!introduced.has('pin'+pin)){
      const [first,question,key,reveal,kind='find']=leads[pin]
      const lead={id:'pin'+pin,from:pin,key,reveal,kind}
      const buttons=kind==='story'?['教えて','別の話がいい','今はいい']:
        ['find','both'].includes(kind)?['見えた','どこ？','別の話がいい']:['見てみたい','別の話がいい','今はいい']
      return invite({...r,text:first},lead,question,buttons)
    }
    if(tap||visit.interest)return r
    if(focus==='0.who'&&!count('0.duration')&&!introduced.has('stay')){
      return invite({...r,text:'新府城を築いたのは、信玄の息子の武田勝頼です。'},
        {id:'stay',kind:'guess'},'勝頼がここで暮らしたのは、どれくらいだと思いますか？',['数か月くらい？','何年かかな','教えて'])
    }
    if(focus==='0.duration'&&!count('0.end')&&!introduced.has('departure')){
      return invite({...r,text:'勝頼がここで暮らしたのは、わずか70日ほどです。'},
        {id:'departure',kind:'story',key:'0.end'},'どうしてそんなに短かったのか、聞いてみますか？',['聞きたい','その後の城は？','今はいい'])
    }
    // Bridge related subjects, including a view the visitor has not seen yet.
    if(!introduced.has('pin'+pin)&&leads[pin]&&focus.startsWith(pin+'.')&&pin>0&&r.text.length<=60){
      const [,question,key,reveal,kind='find']=leads[pin]
      if(key!==focus&&!count(key)&&kind!=='story'){
        return invite(r,{id:'pin'+pin,from:pin,key,reveal,kind},question,
          ['find','both'].includes(kind)?['見えた','どこ？','今はいい']:['見てみたい','今はいい','別の話がいい'])
      }
    }
    return r
  }
  function choices(){
    return invite(reply(''),{id:'fork',kind:'fork'},'勝頼の話と、城の守り。どちらが気になりますか？',
      [labels['0.duration'],labels['6.intro'],'今はいい'])
  }
  function reaction(q){
    const a=offered
    if(!a)return
    if(/^(今はいい|いまはいい|今は結構|いいです$|結構です|いらない|やめとく|あとで|後で|また今度|遠慮します|もういい)/.test(q))return reply('はい。ゆっくりご覧ください。',['見どころは？','誰が築いたの？','次の場所'])
    if(/^(別の話|他の話|ほかの話|ちがう話|違う話)/.test(q))return choices()
    const yes=/^(はい|うん|ええ|そう|そうだね|いいよ|いいね|いいですね|もちろん|ぜひ|見たい|みたい|見てみたい|見せて|やって|聞きたい|ききたい|お願い|おねがい|教えて|おしえて|続けて|興味ある|気になる|知りたい|しりたい|わかった|分かった|見えた|見えました|見える|見えてる|見つけた|あった|あれか|これかな|これか|ほんとだ|本当だ|ある|あるね|分かる|わかる)(よ|ね|な|なあ|かな|です|ます|します|ください|お願い|お願いします|見えた|見たい|教えて|聞きたい|見える|それ|ですか)*$/.test(q)
    const no=/^(いや|いいえ|まだ|ううん|わからない|わかんない|分からない|知らない|しらない|知りません|わかりません|わかりづらい|難しい|見えない|みえない|見つからない|見えません|どこ|何番|どれ|どの辺|どっち)(だろう|かな|にある|ですか|なの|だ|で|に|を|なのかな|か|教えて|もう一度|見せて)*$/.test(q)
    if(a.kind==='fork'){
      if(/^(武田勝頼|勝頼|かつより|勝より|初より|歴史|人|最初|一つ目|前者|1番|武田)(の話|の方|のほう|かな|で|がいい|が気になる|が聞きたい|を聞きたい|を|お願い|します|です){0,6}$/.test(q)||yes)
        return card('0.duration',q,'勝頼は年の暮れに、まだ工事中だった新府城に入ります。でも、ここで暮らせたのは、わずか70日ほどでした。')
      if(/^(城の守り|守り|まもり|城のまもり|地形|地形を生かした城の守り|後者|二つ目|2番|防御|お城の守り)(の話|の方|のほう|かな|で|がいい|が気になる|が聞きたい|を聞きたい|を|お願い|します|です){0,6}$/.test(q))
        return card('4.why',q,'南の大手門を見てください。門の手前が、半円形に盛り上がっていますね。ここが守りの工夫なんです。',
          ['見えた','どこ？','どうやって守ったの？'],{id:'pin4',from:4,key:'5.intro',reveal:leads[4][3],kind:'find'})
    }
    if(a.kind==='steps'){
      if(yes||no||/^(?:上った|登った|のぼった|あった|なかった|上ってない|登ってない|上らなかった|登らなかった|答え|正解)(?:と思う|と思います|のかな|かな|かも|は|を教えて|が知りたい)*$/.test(q))
        return stairFact('history')
      return
    }
    if(a.kind==='guess'){
      const guess=/^(ええと|えっと|たぶん|多分|まさか|じゃあ|約|およそ|せいぜい|たった)*(?:[0-9一二三四五六七八九十百何数]+(?:日|年|か月|ヶ月|カ月|ケ月|箇月|月|週間)|半年|すこし|少し|短い|長い)(?:間|も|くらい|ぐらい|だと|かな|か|だろう|思う|だと思う|ですか|なの|ぐらいかな|ほど|だけ|もっと|でしょうか|は|しか|なのかな)*$/.test(q)
      if(guess||yes||no||/^(どのくらい|どれくらい|どれぐらい|何日|何年|正解は)/.test(q)){
        const opener=/70日|七十日/.test(q)?'そうです。':/2か月|二か月|数か月|数ヶ月|短い/.test(q)?'いい線ですね。':''
        return card('0.duration',q,opener+'実は、70日ほどです。年の暮れに移ってきて、翌年の3月には城を離れています。')
      }
    }
    if(a.kind==='story'){
      if(yes||no&&a.id==='pin11'||/^(どうして|なぜ|なんで|それで|どんな関係|どこから|何だろう|なんだろう)(かな|なの|ですか)*$/.test(q))return card(a.key,q,a.reveal)
      if(no)return reply('はい。気になるところから見ていきましょう。',['見どころは？','次の場所'])
    }
    if(!a.from||a.kind==='story')return
    const to=docs.get(a.key).loc
    const show=plural(a)?[7,8]:[a.from-1,to-1]
    const view=a.kind==='side'?'side':'above'
    if(no&&['find','both'].includes(a.kind)||/^(場所を教えて|どこにあるの|もっと近く|拡大して|見せてほしい|どのあたり|どの辺り|よく見えない|見えないよ|わかりにくい|よく分からない)$/.test(q)){
      const hint=plural(a)?'8番と9番を一緒に映しました。二つとも北の堀に向かって伸びています。':
        'いま、'+a.from+'番と'+to+'番を一緒に映しました。'+to+'番のところです。'
      const r=reply(hint,['見えた','詳しく教えて','別の話がいい'],a)
      return Object.assign(r,{pair:show,view})
    }
    if(no)return reply('分かりました。ここで少し眺めてみましょう。',['どこに注目する？','次の場所'])
    if(yes||/^(見えました|みえた|なるほど|ほう|へえ|もう少し詳しく|もっと詳しく|見つかりました|詳しく教えて|それだ|あれね|これだね|見てみよう|比べてみたい|そうして|あそこか|気になります|はい見えました)$/.test(q)){
      const r=card(a.key,q,a.reveal)
      pair=plural(a)?[8,9]:[to,a.from]
      return Object.assign(r,{pair:pair.map(i=>i-1),view})
    }
  }
  // A short reply often refers to a person or object in the last sentence,
  // not the location currently highlighted on the map.
  function follow(q){
    if(/^(別の話|他の話|ほかの話|違う話|何か話して|お任せ|おまかせ|どんな話がある)/.test(q))return choices()
    if(/^(勝頼|かつより)の話(がいい|を聞きたい|をして)?$/.test(q))return card('0.who',q)
    if(/^(お?城の守り|地形の話|守りの話)(がいい|を聞きたい|をして)?$/.test(q))return card('0.why',q)
    if(/^(そうなんだ|なんか|それは|うん|ちょっと|なんだか|とても|それにしても)*(悲しい|かなしい|つらい|辛い|切ない|せつない|かわいそう|可哀想|さびしい|寂しい|残念)(ね|な|なあ|ですね|ですねえ|だね|だったね|よね|だなあ)*$/.test(q))
      return reply(focus==='0.fate'||focus==='0.end'?'そうですね。ここで過ごせたのがほんのわずかだったと思うと、胸が痛みますね。':'そうですね。少し、ここを眺めていきましょう。')
    if(/気持ち|何を思|どんな思い/.test(q)&&(/勝頼|かつより/.test(q)||focus==='5.detail'||/^0\.(who|when|duration|end|fate)$/.test(focus)&&!guide.locations(q).length&&!/家康|信玄|信長/.test(q)))
      return reply(focus==='5.detail'?'同じ山を見て、何を思ったんでしょうね。本人の言葉までは、手元の資料には残っていません。':'勝頼自身の気持ちまでは分かりません。工事の途中で移ってきた城に、自分で火を放つことになったんですね。')
    if(/完成.*(守れ|勝て|負け|どうな)|もし.*(守れ|勝て)/.test(q))
      return reply('どうなったでしょうね。西の崖や南の堀は守りに向いた造りですが、戦いの結果までは分かりません。')
    if(/^(この城は|このお城は|ここで|ここって|ここでは)(戦った|戦いがあった|合戦があった)(の|んですか|のかな|んだっけ)*$/.test(q))
      return card('0.later',q,'勝頼は織田軍が迫ると城を離れました。その後、徳川家康が北条氏との戦いでここを本陣にしています。')
    if(/^(まだ|もう|お城は|この城は|新府城は)?(完成して|できあがって|出来上がって)(た|いた|たの|いたの|たんですか|いたんですか|いたのかな)$/.test(q))
      return card('0.when',q,'勝頼が移ってきたときには、まだ工事の途中でした。')
    if(!focus&&!pair)return
    if(pin===4&&offered?.from===4&&/^(それで|どうやって守ったの|どういうこと|どういう工夫|どんな工夫|なぜ|なんで|どうして)$/.test(q))return reaction('見えた')
    if(pin===5&&/^(ここから|ここで)?(何が見える|どんな景色|景色は)(の|んですか|かな|が見える)*$/.test(q))return card('5.detail',q)
    if(focus&&/^(もっと|もう少し|もうちょっと|少し)?(短く|簡単に|一言で|かんたんに|手短に)(言うと|いうと|して|教えて|お願い|お願いします)*$/.test(q))return reply(compact(focus))
    if(guide.locations(q).some(n=>n!==pin))return
    if(focus==='0.later'&&/勝頼がいた頃/.test(q))return card('0.duration',q)
    if(/^0\.(who|when|duration)$/.test(focus)&&/^(じゃあ|それで|勝頼は|ここに|ここで)*(何年|何日|何か月)(間|くらい|ぐらい|ほど|ここに|ここで)*(住ん|暮らし|いた)/.test(q))return card('0.duration',q)
    if(focus==='0.later'&&!/勝頼|かつより/.test(q)){
      if(/住ん|何日|滞在|どれくらい居|どのくらいいた|何年いた/.test(q))return reply('家康がここにいた期間までは分かりません。北条氏との戦いで本陣を置いたのは、1582年です。')
      if(/誰と|だれと|相手は/.test(q))return card('0.later',q,'相手は北条氏です。家康はこの城に本陣を置きました。')
    }
    if(focus==='0.who'&&/^(ああ|あっ|あ|そうか|なるほど|そうなんだ|へえ)?(武田)?(信玄|しんげん)の(息子|子|むすこ)(か|ね|なんだ|なんですね|かあ|だね)*$/.test(q))
      return card('0.when',q,'ええ。その勝頼がここに移ってきたのは、1581年の暮れです。まだ工事中だったんですよ。')
    if(/^0\.(who|when)$/.test(focus)&&/^(それは|それって|じゃあ|で)?いつ(頃|ごろ|の話|だっけ|ですか)*$/.test(q))return card('0.when',q,'1581年です。勝頼がここへ移ったのは、その年の12月24日でした。')
    if(focus==='0.duration'){
      if(/^(えっ|え|へえ|たった|わずか|ほんの|そんなに|ずいぶん|それだけ|ほんとに|本当に)*(70日|七十日|短い|みじかい|短かった)(ほど|しか|だけ|ね|か|なの|なのか|だったの|とは|んだ|ですね)*$/.test(q))
        return reply('ええ。12月24日に入って、城を離れたのは翌年の3月3日です。')
      if(/^(じゃあ|それは|え|でも)?(どうして|なんで|何で|なぜ|理由は)(そんなに|そんな|短い|短かった|みじかい|の|なの|ですか|んですか|だろう)*$/.test(q))return card('0.end',q)
    }
    if((focus==='0.end'||focus==='0.duration')&&/その後本人|本人はその後|勝頼はその後|その後の勝頼/.test(q))return card('0.fate',q)
    if(focus==='10.detail'&&/^(その|この)?石(は|って|は何|は何個|はいくつ|は何に使ったの|の数は)?$/.test(q))
      return reply('内側の門を支えていた石です。乾門では六つ見つかっています。',picks().slice(0,3))
    if(focus==='1.detail'&&/^(その石|石)(って|は)?$/.test(q))return card('1.detail',q)
    if(focus==='1.detail'){
      if(/^(その|この|それ|あの|門の|北の|柱の|石|いし|って|は|の)*(大きさ|大きい|おおきい|どのくらい|どれくらい|何せんち)(なの|の|ですか|くらい|ある|大きい|だったの)*$/.test(q))return card('1.detail',q,'一辺がおよそ60センチです。門の柱を下から支えていた石なんですよ。')
      if(/今も|まだ残|今見られ/.test(q))return reply('その石が今も現地で見られるかは分かりません。見つかったのは、本丸の北の入口です。')
    }
    if(pin===4&&/手前.*(丸い|まるい|半円)/.test(q))return card('5.intro',q,leads[4][3])
    if(pin===4&&/どうやって入|どこから入/.test(q))return card('5.why',q,'当時は丸馬出が正面をふさぎ、攻め手は左右に回り込む造りでした。')
    if(pin===5&&focus==='5.detail'&&/反対|逆側|もう一つの山/.test(q))return card('5.detail',q,'反対側にそびえているのは、八ヶ岳です。')
    if(pin===5&&/どこから見る|どう見れば|どこから見たら/.test(q))
      return Object.assign(card('5.look',q,'真上から、丸馬出の両端を見てください。攻める人が左右に分かれる様子を想像しやすいですよ。'),{pair:[4,3],view:'above'})
    if(pin===6&&/何のため|なんで掘|なぜ掘|どうして掘/.test(q))return card('6.why',q,'攻め手を大手門へまっすぐ進ませないためです。弓なりの堀が、攻め手を左右に分けていたんです。')
    if(pin===8||pin===9){
      if(/水.*(止め|とめ|堰)|水門/.test(q))return card(pin+'.why',q,'そういう説があります。城を守るためという説もあって、まだどちらとも決まっていません。')
      if(focus===pin+'.why'&&/^(西|東|反対)(側|の方|のほう)?も(そう|同じ|なの|かな)*$/.test(q))
        return card((q[0]==='西'?9:q[0]==='東'?8:17-pin)+'.why',q,'こちらも、堀の水をせき止めたのか、守りに使ったのか、まだ謎が残っています。')
      if(/どっちが大き|どちらが大き|どちらが広|どっちが広/.test(q))
        return Object.assign(reply('東出構の方が大きいです。幅は東が約20メートル、西が約10メートル。上から見ると、違いがよく分かりますね。'),{pair:[pin-1,16-pin],view:'above'})
    }
    if(pair?.includes(1)&&pair.includes(2)&&/^(じゃあ|どっちが|どちらが|どっちの方が)?(広い|大きい|どのくらい|どれくらい)(の|ですか|ある|違う|かな)*$/.test(q))
      return reply(/くらい/.test(q)?'本丸は東西がおよそ90メートル、南北が150メートル。二の丸は一辺が54メートルほどです。':'本丸のほうが広いです。二の丸は、本丸と西の崖の間に収まっています。')
    if(focus==='10.why'&&/どっち|どちら/.test(q))return reply('北を上にすると左上です。そこが北西、昔の言い方で「乾」です。')
    if(pin===11){
      if(focus==='11.detail'&&/誰が建て直|誰が再建/.test(q)&&last?.text.includes('家康'))return reply('再建を命じたのは徳川家康だと伝わっています。')
      if(/建て直|再建/.test(q)||focus==='11.detail'&&/^その後は?$/.test(q))
        return card('11.detail',q,'神社の伝えでは、城とともに焼けたあと、徳川家康の命で建て直されたそうです。')
      if(/^いつ(できた|建てられた|から)/.test(q))return card('11.detail',q)
    }
  }
  const nextFact={'0.who':'0.when','0.when':'0.duration','0.duration':'0.end','0.end':'0.later','0.why':'12.why','4.why':'5.why','5.why':'6.detail','6.why':'6.detail','6.detail':'5.why','11.why':'11.detail'}
  function expand(q){
    if(!/^(うん|ええ|はい|ほう|へ[ーえぇ]+|なるほど|そうか|そうなんだ|おもしろい|面白い|すごい|すごいな|たしかに|もっと|もう少し|もっと詳しく|続きは|それで|続けて)(ね|な|ですね|なあ|ー|聞きたい|教えて|詳しく)*$/.test(q))return
    if(!focus){
      if(/^(うん|はい|ええ)$/.test(q)&&!offered)return
      if(offered?.kind==='fork')return card('0.intro',q)
      return quiet?card('0.intro',q):choices()
    }
    if(focus==='0.fate')return /続き|もっと|それで/.test(q)?card('0.later',q):reply('城を出てから、わずか8日のことでした。')
    const key=nextFact[focus]||(pin&&['detail','why','look'].map(k=>pin+'.'+k).find(k=>!count(k)))
    if(key&&!count(key)){
      if(key==='5.why'&&focus==='4.why')return card(key,q,'門の前に張り出しているのが、丸馬出です。これがあると、攻め手は左右に分かれて進むことになります。')
      if(key==='5.why'&&focus==='6.detail')return card(key,q,'堀の内側の丸馬出が、正面をふさいでいます。攻め手は左右に回り込まなければなりませんでした。')
      return offer(card(key,q))
    }
    if(!quiet&&gap>=2)return choices()
  }
  // Candidate labels address real cards. Local questions are resolved only
  // where they are meaningful (e.g. "堀に水はあった？" at a different moat).
  const visit=makeVisit(),labels=window.shinpuQuestions
  const byQuestion=new Map(Object.entries(labels).map(([k,s])=>[normalize(s),k]))
  const picks=()=>visit.questions(pin,focus).map(k=>labels[k]).filter(Boolean)
  function showStory(story){
    const already=visit.visited(story.pin)
    if(pin!==story.pin){reset();guide.select(story.pin-1)}
    const r=card(story.key,'',story.text)
    r.story=true
    r.targeted=true
    if(story.key==='0.excavation'&&pin===3)delete r.source
    if(story.key==='6.detail'){r.pair=[5,4];r.view='side'}
    if(story.key==='7.detail'||story.key==='8.look')r.view='above'
    if(story.key==='1.look')r.view='side'
    if(already&&story.pin===1&&story.key==='1.detail'&&visit.seen('0.when'))
      r.text='先ほどの本丸、今度は北の入口です。門の柱を支えた、一辺およそ60センチの石が出ています。'
    gap=0
    return r
  }
  function byCard(key,q){
    const d=docs.get(key)
    // For a short, specific question, use the complete answer, including
    // details that the shorter variant might omit. Keep the view on that pin.
    const r=card(key,q,d.text)
    if(d.loc)r.targeted=true
    if(key==='5.look')r.text='地図で丸馬出の両端を見てください。正面をふさぎ、その左右に通り道を設けた造りでした。'
    if(key==='6.detail'){r.pair=[5,4];r.view='side'}
    if(key==='0.duration')r.text='わずか70日ほどです。年の暮れに移ってきて、翌年の3月にはもう城を離れました。'
    if(key==='1.detail')r.text='本丸の北の入口で、門の柱を支えていた石が出てきました。'
    if(key==='10.detail')r.text='乾門で見つかったのは、内側の門を支えた六つの石です。近くには焼けた木や釘も残っていました。'
    if(key==='11.intro')r.text='藤武神社には、新府城を築いた武田勝頼もまつられています。'
    if(key==='6.detail')r.text='資料では、丸馬出の上から三日月堀の底まで、およそ10メートルです。'
    if(key==='0.fate')r.text='城を出た8日後の3月11日、勝頼は今の甲州市の田野で、妻子とともに自害しました。'
    if(key==='6.intro')r.text='ここは三日月堀。水を張らず、地面を深く掘って敵の行く手を遮る「空堀」です。'
    return r
  }
  function deep(q){
    // Stay with the subject even if the guide offered a different place.
    if(focus==='1.detail'&&!/60センチ/.test(last?.text||''))return card('1.detail',q,'見つかった石は、一辺がおよそ60センチです。門の柱を下から支えていました。')
    const key=visit.questions(pin,focus).find(k=>docs.get(k).loc===pin)
    if(key)return byCard(key,q)
    const nearby=visit.questions(pin,focus).find(k=>docs.get(k).loc===0)
    if(nearby)return byCard(nearby,q)
    return reply('少し角度を変えて、周りとの高さの違いも見てみてください。',['次のおすすめは？','別の話がいい'])
  }
  function suggest(story,base){
    if(!story)return base||reply('いろいろな場所を見てきましたね。気になる話は番号でまた聞けますよ。',['別の話がいい','1番','4番'])
    visit.propose(story.pin)
    const prompt=visit.link(focus,story)
    const local=visit.questions(pin,focus).find(k=>docs.get(k).loc===pin)
    const detail=local?labels[local]:picks()[0]||'別の話がいい'
    const buttons=[detail,'地図で見る','ほかの候補','今はいい']
    const lead={id:'tour'+story.pin,kind:'tour',story}
    // Keep the last fact in focus so an interruption like "その石は？" works.
    if(!base)base={index:pin-1,text:'',contextual:true}
    return invite(base,lead,prompt,buttons)
  }
  function steer(q){
    if(/^(?:案内|興味|話題|てーま|好み|おすすめ)(?:を)?りせっと(?:して)?$/.test(q)){
      visit.reset();introduced.clear();gap=3;seen.clear();pair=null;focus=''
      guide.clearChoices()
      return Object.assign(reply('ここまでの興味や見た場所をリセットしました。',['勝頼は何日住んだ？','堀に水はあった？']),{resetInterest:true})
    }
    if(/^(?:地形|景色|歴史|発掘|守り|城の守り)(?:には?|は)?(?:興味が?ない|今はいい|もういい|興味が?ありません)$/.test(q)){
      visit.prefer('')
      return reply('はい。別のところに目を向けてみましょう。',[labels['0.excavation'],'別の話がいい'])
    }
    if(/^(?:ここ|この場所|今の話|この話)(?:を|で|について)?(?:もっと|もう少し|深掘り|詳しく)(?:詳しく|聞きたい|教えて|して)*$/.test(q))return deep(q)
    if(offered?.kind==='tour'&&/^(?:もっと|詳しく|もっと詳しく|その続き|その話をもっと|ここを深掘り)(?:聞きたい|知りたい|教えて|お願い)?$/.test(q))return deep(q)
    if(/^(別の話|違う話|他の話|ほかの話|おまかせ|お任せ|何か話して)/.test(q)&&offered?.kind==='fork'){
      const options=['0.excavation','0.name','12.why','5.detail','0.wall','0.how']
      return byCard(options.find(k=>!visit.seen(k))||'0.look',q)
    }
    const recommendation=/^(?:次の|次は|次に|次|ほかの|他の|別の)?(?:おすすめ|お勧め|お薦め|候補|おすすめの場所|おすすめはどこ|どこがおすすめ|次はどこがおすすめ|どこがいい|どこに行けばいい|どこを見ればいい|何かおすすめ)(?:は|ある|を|ですか|かな|教えて|ください|ありますか|がいい|の場所|の地点)*$/.test(q)
    const onward=/^(?:次|つぎ|次の場所|次の地点|次に|次は|ほかの場所|別の場所)(?:へ|は|に|行こう|行って|進んで|行きたい|案内して|見たい|お願い|を見たい|どこ)*$/.test(q)
    if(offered?.kind==='tour'){
      const s=offered.story
      if(/^(?:いや|いいえ|ううん|今はいい|いまはいい|やめとく|やめて|いいです|結構です|ここでいい|あとで|後で|また今度|まだいい|また後で|移動しない)(?:です|よ|かな|ね)*$/.test(q)){
        gap=0
        const options=picks().slice(0,3)
        return reply('では、ここをもう少し眺めていきましょう。',options.length?options:['別の話がいい'])
      }
      if(/^(どこ|何番|どれ|場所は|どのぴん)(なの|ですか|だっけ|かな)*$/.test(q))
        return reply(s.pin+'番の'+points[s.pin-1].name+'です。地図で見てみますか？',last.suggestions,offered)
      if(onward||/^(地図で見る|地図で見たい|地図で見せて|地図で見てみたい|はい|うん|ええ|じゃあ|ぜひ|いいね|いいよ|そうだね|行こう|いこう|行く|いく|行ってみたい|いってみたい|行きたい|移動して|見たい|みたい|見てみたい|そこ|それ|見せて|お願い|おねがい|興味ある|聞きたい|教えて|案内して|そうして|それにしよう|行ってみよう)(に|へ|で|行こう|行って|見たい|移動して|よ|ね|いいね|ぜひ|お願いします|お願い|します|です|ください|見てみたい|行ってみたい|聞きたい)*$/.test(q))return showStory(s)
    }
    if(recommendation){
      guide.clearChoices()
      return suggest(visit.next(pin,focus))
    }
    if(onward&&visit.interest){
      const next=visit.next(pin,focus)
      if(next)return showStory(next)
    }
    if(offered?.kind==='fork'&&/^(勝頼|武田勝頼|かつより|城の守り|守り|まもり)(の話)?$/.test(q))return
    const theme=visit.preference(q)
    if(theme){
      guide.clearChoices()
      visit.prefer(theme)
      const here=visit.local(pin)
      if(here)return showStory(here)
      const next=visit.next(pin,focus)
      if(next&&!pin)return showStory(next)
      return suggest(next)
    }
  }
  function complete(r,q='',previousOffer=null){
    if(r.replay||r.resetInterest)return r
    const key=lookup.get(r.source)
    if(previousOffer?.kind==='fork'&&!r.targeted&&!r.story&&q&&/^(勝頼|かつより|守り|城の守り|まもり|最初|一つ目|二つ目|前者|後者)/.test(q)){
      if(key==='0.duration')visit.prefer('history')
      if(key==='4.why')visit.prefer('defense')
    }
    if(key&&q&&!r.story&&!r.opening&&!/^(もう|うん|はい|へえ|なるほど|ほう|今はいい|その通り|教えて|そうなんだ|見えた|行ってみたい)/.test(q))visit.infer(q,key)
    if(key||r.story||r.pair||r.targeted)visit.record(pin,key||focus)
    r.interest=visit.interest
    if(r.semantic==='clarify'||(!key&&!r.story))return r
    const questions=picks()
    if(r.prompt){
      if(key==='6.intro'&&r.opening&&!/水/.test(r.text))questions.unshift(labels['6.intro'])
      if(offered?.from&&questions.length)r.suggestions=[r.suggestions[0],questions[0],...r.suggestions.slice(1)]
      return r
    }
    // Answer the current question first. A nearby suggestion remains optional,
    // and never replaces the buttons for exploring this same subject.
    if(!quiet&&visit.interest&&gap>=3&&!r.story&&!r.opening&&!r.targeted&&!r.pair&&
       !r.contextual&&r.text.length<=52&&key!=='0.fate'&&key!=='0.end'&&key!=='0.duration'){
      const next=visit.next(pin,focus)
      if(next&&next.theme===visit.interest&&r.text.length+next.invite.length<=80)return suggest(next,r)
    }
    if(key==='1.detail'&&!r.text.includes('60センチ'))questions.unshift('その石、大きい？')
    if(key==='6.intro'&&r.opening&&!/水/.test(r.text))questions.unshift(labels['6.intro'])
    const candidates=[...new Set([...questions,...(r.suggestions||[])])].filter(s=>normalize(s)!==q)
    r.suggestions=candidates.slice(0,2)
    if(!quiet&&visit.interest)r.suggestions.push('次のおすすめは？')
    else if(candidates[2])r.suggestions.push(candidates[2])
    return r
  }

  // Check the original request before a pin number or a map invitation can
  // consume it. A model feature gives no information about visitor access.
  function fieldQuestion(q){
    if(/乙女坂|おとめざか/.test(q))
      return '赤い鳥居の正面には急な石段があり、脇には乙女坂という参道があります。乙女坂の段差や車いすでの通行については、まだ確認できていません。'
    const onMap=/ぴん|まーかー|ぽいんと|番号|地点|現地|番|そこまで|案内|がいど|解説/.test(q)
    const needsVisit=/(?:行く|いく|近づく|移動する|着く|入る)(?:必要|ひつよう)|(?:行か|いか|近づか|着か|入ら)な(?:いと|くても|きゃ|ければ)|行くべき|離れていても|遠くからでも/.test(q)
    if(onMap&&needsVisit)
      return 'ピンまで行く必要はありません。今いる場所から、地図の番号を選ぶか、声で番号を伝えると案内を聞けます。'

    const permission=/(?:入って|はいって|立ち入って|通って|歩いて|行って|いって|登って|上って|降りて|下りて|近づいて|越えて|進んで|見学して)も?(?:いい|良い|よい|大丈夫|平気|安全|だめ|駄目|いけない)/.test(q)
    const restricted=/立ち?入(?:り|れ|っ|る|ら|禁止)|たちいり|通行止|通行禁止|進入禁止|入場制限|入場禁止|見学禁止|私有地/.test(q)
    const access=/(?:入れ|はいれ|通れ|歩け|行け|いけ|登れ|降りられ|見学でき|通行でき|入場でき|(?:入る|行く|通る)ことが?でき)(?:る|ます|ない|ません)|(?:どうやって|どこから)(?:行く|行きます|行けば|入る|入れば|入ります)|(?:現地の|までの|への)(?:道順|行き方|るーと)/.test(q)
    const historical=/当時|戦国|昔|かつて|攻め|攻撃|敵|兵士|(?:勝頼|家康)[はが]|武田軍|織田軍|水を入れ|水が入/.test(q)&&!/現地|今|現在|見学|観光/.test(q)
    if((permission||restricted||access)&&!historical)
      return '今、立ち入れるかは確認できません。現地の案内表示に従ってください。ピンまで行かずに、番号で説明を聞けます。'
  }
  function stairFact(topic){
    guide.clearChoices()
    if(pin!==11){reset();guide.select(10);pin=11;focus='11.intro'}
    const facts={
      history:['勝頼の時代には、まだこの石段はありませんでした。後の時代に、藤武神社にお参りするために造られたんです。',['石段は何段？','藤武神社には誰が？','本丸を見たい']],
      count:['藤武神社の石段は249段です。春のお祭りでは、おみこしがこの石段を一気に駆け上がるんですよ。',['勝頼も石段を上ったの？','石段のコースを見せて','本丸を見たい']]
    }
    const r=reply(...facts[topic])
    if(currentTrail()==='stairs')r.view='stairs'
    return r
  }
  function decide(text,kana){
    const original=normalize(text)
    const info=fieldQuestion(original)
    if(info){
      guide.clearChoices()
      return {reply:reply(info,picks().slice(0,2))}
    }
    // Requests to view a course do not grant permission to use geolocation.
    // Check access questions above before matching a course name.
    const steps=/石段|階段|いしだん|かいだん/.test(original)
    const here=pin===11||last?.trail==='stairs'
    if(((steps||here)&&/何段|何だん|なんだん|段数/.test(original))||(steps&&/は何だ$/.test(original)))
      return {reply:stairFact('count')}
    if(steps&&/勝頼|かつより|当時|築城|戦国|昔|いつから|後世/.test(original))
      return {reply:stairFact('history')}
    const course=original.replace(/^(?:地図で|地図に|新府城(?:跡)?の)/,'')
      .replace(/^(?:(?:新府)?藤武|ふじたけ)?(?:神社|じんじゃ)(?:への|の|へ)?/,'')
    if(/^(?:石段|階段|いしだん|かいだん|(?:赤い)?鳥居)(?:から|を上る|を登る|経由)?の?(?:るーと|こーす|道|散策路)?(?:を|は|って)?(?:見せて|見たい|表示して|出して|教えて|案内して|どのくらい|どれくらい|何きろ|距離|ある|ありますか|無いかな|ないかな)?(?:ください|ですか|なの)?$/.test(course)){
      guide.clearChoices()
      const r=reply('東の赤い鳥居から249段の石段を上り、藤武神社と本丸へ。二の丸と井戸跡を経て、乾門まで全長およそ600メートルです。現地の通行状況は未確認です。',
        ['勝頼も石段を上ったの？','藤武神社を見たい','城内一周を見せて'])
      r.trail='stairs'
      return {reply:r}
    }
    const walk=original.match(/^(?:新府城(?:跡)?の|地図で|地図に)?(散策路|さんさくろ|散歩こーす|散策こーす|城内一周|一周こーす|(?:本丸への?)?近道|ちかみち)(?:を|は|が|って|の)?(?:見せて|見たい|表示して|教えて|どのくらい|どれくらい|何きろ|距離|ある|ありますか|出して)?(?:ください|ですか|なの)?$/)
    if(walk){
      guide.clearChoices()
      const short=/近道|ちかみち/.test(walk[1])
      const text=short?'西出構付近から、乾門と井戸跡を経て本丸へ。地図上では片道およそ700メートルです。':
        '西出構の近くから、帯郭を回って本丸へ。井戸跡を通って戻ると、地図上でおよそ2.5キロです。'
      const buttons=short?['城内一周を見せて','石段のコースを見せて','井戸跡は何番？']:['本丸への近道は？','石段のコースを見せて','帯郭って何？']
      const r=reply(text+'現地の通行状況は未確認です。',buttons)
      r.trail=short?'short':'loop'
      return {reply:r}
    }
    const request=guide.pinRequest(text,kana)
    if(request){
      if(request.error)return {reply:{index:pin-1,text:request.error,suggestions:['1番','4番','6番']}}
      if(request.intro){
        if(offered?.kind==='fork')gap=3
        const selected=openPin(request.loc-1)
        if(pin===4&&!selected.prompt&&!selected.story)selected.text='ここが大手門。城の南にある正面の入口です。門の手前に、丸い土の盛り上がりと堀があります。'
        return {reply:Object.assign(selected,{targeted:true,contextual:true})}
      }
      text=request.query
    }
    const q=request?normalize(text):original
    if(!request&&last&&/^(もう一度|もう1度|もう一回|もう1回|聞き直|繰り返|くりかえ|りぴーと)/.test(q))return {reply:{...last,replay:true}}
    if(/^(説明だけ|解説だけ|質問しないで|質問はいい|聞き返さないで|問いかけはやめて)/.test(q)){
      quiet=true
      return {reply:reply('はい。説明だけにします。')}
    }
    if(/^(質問して|話を振って|問いかけて|会話に戻して)$/.test(q)){quiet=false;return {reply:choices()}}
    if(!request){
      const topic=byQuestion.get(q)
      if(topic){
        const loc=docs.get(topic).loc
        if(!loc||loc===pin||guide.locations(q).includes(loc)||last?.suggestions.some(s=>normalize(s)===q)||(!pin&&topic==='6.intro')){
          gap++
          return {reply:byCard(topic,q)}
        }
      }
      const action=steer(q)
      if(action)return {reply:action}
    }
    if(!request&&!guide.clarifying){
      if(!quiet&&!last&&/^(こんにちは|こんばんは|おはよう|よろしく)(ございます|お願いします)*$/.test(q))return {reply:choices()}
      if(!offered&&pin&&/^(?:見えた|みえた|見えました|そうなんですね)$/.test(q))return {reply:deep(q)}
      const r=reaction(q)||follow(q)
      if(r){
        if(offered)introduced.add(offered.id)
        if(!offered)gap++
        return {reply:r}
      }
      const more=expand(q)
      if(more)return {reply:more}
    }
    const result=guide.plan(text,request?.loc)
    if(!result.reply)return {...result,q,query:text}
    return {reply:deliver(result.reply,q,request)}
  }
  function deliver(answer,q,targeted){
    const result=accept(answer,q)
    if(targeted)return Object.assign(result,{targeted:true})
    return offer(result)
  }
  function select(index){return complete(openPin(index))}
  function plan(text,kana){
    const prior=offered
    const result=decide(text,kana)
    if(result.reply)result.reply=complete(result.reply,normalize(text),prior)
    return result
  }
  function finish(plan,matches){return complete(deliver(guide.finish(plan,matches),plan.q,plan.requested),plan.q)}
  function setSpoken(answer,text){if(answer===last)last.text=text}
  function begin(){return last||quiet?null:choices()}
  return {select,overview,plan,finish,begin,setSpoken,get interest(){return visit.interest},themes:visit.labels}
}
