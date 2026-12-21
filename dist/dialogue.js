// Deterministic, in-memory guide. No network calls or storage of visitor utterances.
(() => {
  'use strict';
  const points = window.points;
  const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/[\p{P}\p{Z}\s~〜]/gu, '').replace(/ヶ/g, 'ケ');
  const find = pattern => points.findIndex(p => pattern.test(p.name));
  const ids = {
    hon: find(/本丸/), ni: find(/二[のノ]?丸/), san: find(/^西?三[のノ]?丸/),
    sanEast: find(/^東三[のノ]?丸/), belt: find(/^帯/), well: find(/^井戸/),
    ote: find(/大手/), uma: find(/馬出/), moon: find(/三日月/), rear: find(/搦手.*[郭曲輪]/),
    east: find(/東出/), west: find(/西出/), gate: find(/乾門/), shrine: find(/藤武/), cliff: find(/七里岩/)
  };
  // Descriptions for direct comparisons and plain-language restatement.
  // Nirasaki's 新府城跡, city.nirasaki.lg.jp/.../1344.html
  // Yamanashi's 文化財ガイド, pref.yamanashi.jp/bunka/maibun/yamanashinobunkazai_sb0005.html
  const meta = new Map();
  function describe(i, short, neighbors, ...aliases) {
    if (i >= 0) meta.set(i, {short, neighbors:neighbors.filter(j=>j>=0 && i!==j),aliases});
  }
  const {hon,ni,san,sanEast,belt,well,ote,uma,moon,rear,east,west,gate,shrine,cliff} = ids;
  describe(hon,'丘のいちばん上にある、城の中心です。',[ni,san,shrine],'ほんまる','本まる');
  describe(ni,'本丸の西側に広がる区画です。',[hon,cliff,san,well],'二ノ丸','二丸','2の丸','にのまる');
  describe(well,'水をためたと考えられる、すり鉢状のくぼみです。',[ni,gate],'すり鉢状のくぼみ','すり鉢状の窪地');
  const thirdNames = ['三の丸','三ノ丸','三之丸','三丸','3の丸','3ノ丸','さんのまる','三の丸跡'];
  const sideNames = (kanji,kana) => thirdNames.flatMap(word=>[kanji+word,kana+word,kanji+'の'+word,kanji+'側の'+word]);
  describe(san,sanEast>=0?'本丸の南にある三の丸のうち、土の壁から西側の区画です。':'本丸の南側で、東と西に分かれた区画です。',
    [sanEast,ote,ni,hon],...thirdNames,...sideNames('西','にし'));
  describe(sanEast,'本丸の南にある三の丸のうち、土の壁から東側の区画です。',[san,belt,ote,hon],...sideNames('東','ひがし'));
  describe(belt,'城の北から東にかけて、山すそに沿って続く細長い区画です。',[sanEast,east,rear],'帯曲輪','帯ぐるわ','帯くるわ','おびぐるわ','おびくるわ','帯郭跡','帯曲輪跡');
  describe(ote,'城の南側にある正面の入り口です。',[uma,gate,moon],'大手口','大手桝形','大手枡形','おおてもん','正面の門');
  describe(uma,'城の入り口の前に張り出した、半円形の陣地です。',[moon,ote,san],'丸馬出し','馬出','まるうまだし');
  describe(moon,'丸馬出の外側に沿って、弓なりに掘った溝です。',[uma,ote,east],'みかづきぼり','三日月掘','三日月堀','三日月ぼり');
  describe(rear,'城の裏口のそばにある、東西に細長い区画です。',[gate,west,cliff],'搦手郭','からめてのくるわ','搦め手の郭');
  describe(east,'北の堀に突き出した二つのうち、東側の土の張り出しです。',[west,moon,rear],'東の出構','東でがまえ','東出構え');
  describe(west,'北の堀に突き出した二つのうち、西側の土の張り出しです。',[east,rear,gate],'西の出構','西でがまえ','西出構え');
  describe(gate,'城の北西、崖と堀の間にある裏口です。',[rear,ote,cliff,well],'搦手門','搦め手門','からめてもん','いぬいもん','裏門');
  describe(cliff,'新府城が建つ台地で、西側は切り立った崖です。',[gate,ni,hon],'7里岩','しちりいわ');
  const short = i => meta.get(i)?.short || points[i].intro.split('。')[0]+'。';
  const label = i => points[i].name;
  const route = [hon,ni,san,sanEast,ote,uma,moon,gate,well,rear,west,east,belt,cliff,shrine].filter(i=>i>=0);
  const aliases = points.flatMap((p,i) => [...new Set([p.name,p.kana,...(p.aliases || []),...(meta.get(i)?.aliases || [])]
    .map(normalize).filter(s => s.length >= 2))].map(word=>({word,i}))).sort((a,b)=>b.word.length-a.word.length);
  function mentions(q) {
    const found = [];
    for (let k=0;k<q.length;k++) {
      const entry=aliases.find(a=>q.startsWith(a.word,k));
      if (!entry) continue;
      if (!found.includes(entry.i)) found.push(entry.i);
      k += entry.word.length-1;
    }
    return found;
  }
  // Resolve displayed numbers before dialogue choices or semantic search.
  // A bare date/measurement must never select a pin.
  const digits=['零','一','二','三','四','五','六','七','八','九'];
  const readings=['ぜろ','いち','に','さん','よん','ご','ろく','なな','はち','きゅう'];
  const pinWords=new Map([['〇',0],['し',4],['しち',7],['く',9],['じゅうし',14]]);
  for(let n=0;n<20;n++){
    const tens=n>=10,unit=n%10;
    pinWords.set((tens?'十':'')+(n===10?'':digits[unit]),n);
    pinWords.set((tens?'じゅう':'')+(n===10?'':readings[unit]),n);
  }
  const numberWord='(?:[0-9]+|[〇零一二三四五六七八九十百千万]+|'+
    [...pinWords.keys()].filter(w=>/^[ぁ-ん]/.test(w)).sort((a,b)=>b.length-a.length).join('|')+')';
  const marker=new RegExp('(?:第)?('+numberWord+')(?:番(?!号)|ばん(?!ごう))(?:目|め)?','g');
  const prefix=new RegExp('(?:ぴん|がいどぽいんと|ぽいんと|地点|まーかー)?(?:番号|ばんごう|なんばー|No|no)(?:の)?('+numberWord+')(?:番|ばん)?');
  const bare=new RegExp('^(?:次は|じゃあ|では|今度は|ぴんの?|ぽいんとの?|地点)?('+numberWord+')(は.*|へ.*|について.*|に移動.*|を.*|って.*|の(?:説明|解説|案内|がいど|ぴん|ぽいんと|見どころ).*|でお願い.*|お願い.*)?$');
  const two=new RegExp('^('+numberWord+')(?:番|ばん)?と('+numberWord+')(?:番|ばん)?(の違い|の高低差|を比較|を比べ|の差|はどう違)');
  const valueOfPin=word=>/^[0-9]+$/.test(word)?Number(word):pinWords.get(word);
  function pinRequest(text,kana=''){
    let q=normalize(text).replace(/きゅー/g,'きゅう').replace(/じゅー/g,'じゅう').replace(/ばんごー/g,'ばんごう');
    // A few narrow chibi-asr substitutions. Never reinterpret typed durations.
    if(kana){
      const sound=normalize(kana);
      if(/^[きちひ]ゅ[うー]ばん/.test(sound))q=q.replace(/^(?:十番|10番|中盤|吸盤|ちゅーばん|ひゅーばん)/,'9番');
      if(q==='きゅうばー')q='9番';
      if(q==='13分'&&/^じゅ[うー]さん(ん|ばん)$/.test(sound))q='13番';
      if(/^ぴん(番号|ばんごう)よ$/.test(q)&&/よん$/.test(sound))q+='ん';
    }
    if(choices.length&&/^(?:1|2|一|二)番目/.test(q))return;
    q=q.replace(prefix,'$1番').replace(two,'$1番と$2番$3');
    const single=q.match(bare);
    if(single&&(!choices.length||single[2])&&
       (single[1].length>1||!/[ぁ-ん]/.test(single[1])))q=single[1]+'番'+(single[2]||'');
    const numbers=[];
    const marked=q.replace(marker,(match,word,offset)=>{
      // 一番高い is a superlative. 十一番の見どころ still refers to pin 11.
      const tail=q.slice(offset+match.length);
      if(['一','いち','1'].includes(word)&&!/目|め/.test(match)){
        if(/^(高|低|大き|小さ|広|深|長|短|古|新|近|遠|有名|人気|重要|おすすめ|おもしろ|面白)/.test(tail))return match;
        if(word!=='1'&&/^の(見どころ|見所|みどころ|おすすめ|特徴|魅力|理由|目的|人気|違い)/.test(tail))return match;
      }
      numbers.push(valueOfPin(word));
      return '#';
    });
    if(!numbers.length)return;
    if(numbers.some(n=>!n||n>points.length))return {error:'ピンは1番から'+points.length+'番までです。どの場所を見てみますか？'};
    if(numbers.length>2)return {error:'一度に見比べられるのは2か所です。番号を二つ選んでください。'};
    const [loc,other]=numbers;
    if(other&&/#から#(?:へ|に|まで)/.test(marked))return {loc:other,intro:true};
    let i=0;
    let query=marked.replace(/#/g,()=>label(numbers[i++]-1));
    if(other){
      if(!/比べ|比較|違|ちがい|高低差|標高差|どちら|どっち/.test(query))query+='を比べて';
      return {loc,query};
    }
    // A navigation request is equivalent to touching that pin. Retain specific
    // questions (depth, name, purpose, etc.) for the normal guide.
    const [before,after]=marked.split('#');
    const name=label(loc-1);
    let rest=after.replace(/^の?(?:ぴん|ぴー|がいどぽいんと|ぽいんと|まーかー|地点|ところ|とこ|所|場所|遺構|辺り|あたり)/,'');
    if(rest.startsWith('の'+name))rest=rest.slice(name.length+1);
    else if(rest.startsWith(name))rest=rest.slice(name.length);
    // Strip only navigation wording. Do not strip a request for a particular fact.
    const action=rest.replace(/^(?:についての?|まで|とは|って|は|を|に|へ|の|も|で|が)/,'')
      .replace(/^(?:特徴|名前|説明|解説|紹介|案内|がいど|話|はなし|情報|こと|事|歴史|意味|場所)(?:を|が|は|って)?/,'')
      .replace(/^(?:もう[1一](?:回|度)|詳しく|くわしく)/,'');
    const intro=/^(?:何|なに|なん|どこ|どこにある|どんな(?:場所|ところ|所|もの|感じ)|何がある|何があった|どういう(?:場所|ところ)|見たい|みたい|見せて|みせて|見てみたい|知りたい|聞きたい|行きたい|いきたい|行ってみたい|行って|いって|行こう|戻って|もどって|切り替えて|移動|ふぉーかす|飛んで|開いて|選んで|選択|表示|拡大|ずーむ|教えて|おしえて|説明|解説|案内|話して|聞かせて|お願い|おねがい)?(?:を|に|は|の|して|してほしい|教えて|おしえて|みせて|ください|下さい|お願い|おねがい|します|できますか|くれる|ほしい|ですか|です|なの|でしょうか|かな|だっけ|だよ|ね){0,5}$/.test(action);
    if(intro&&!/比べ|比較|高低差|違い|標高|どっち|どちら/.test(before)&&!mentions(before).length)return {loc,intro:true};
    query=before+name+rest;
    return {loc,query};
  }
  // Each entry is a short, prewritten answer and grounded follow-up links.
  const history = {
    intro:['山梨県韮崎市の新府城は、武田勝頼が築いた城です。西の崖と、南の入り口を守る堀が見どころですよ。','なぜこの場所に？','いつ築いたの？','見どころは？'],
    who:['新府城を築いたのは武田勝頼です。父・信玄の時代からの本拠を甲府からここ韮崎へ移しました。','いつ築いたの？','なぜこの場所に？','どのくらい住んだの？'],
    when:['戦国時代の終わりごろ、天正9年、1581年です。その年の12月24日に、勝頼はまだ工事中の城に移りました。','誰が築いたの？','どのくらい住んだの？','なぜこの場所に？'],
    duration:['勝頼がここで暮らしたのは、わずか70日ほどです。年を越して、翌年の3月にはもう城を離れました。','なぜ城を離れたの？','誰が築いたの？','なぜこの場所に？'],
    end:['1582年3月3日、織田軍が迫るなか、勝頼は自ら城に火を放って退去しました。','勝頼はその後どうなったの？','その後の城は？','どのくらい住んだの？'],
    fate:['城を出た8日後の3月11日、勝頼は今の甲州市にある田野で、夫人や息子の信勝とともに自害しました。','その後の城は？','いつ築いたの？','名前の由来は？'],
    later:['1582年、勝頼が去ったあと、徳川家康が北条氏と戦った際に、この城を本陣として使いました。','なぜこの場所に？','誰が築いたの？','名前の由来は？'],
    why:['甲府に代わる本拠に、勝頼は守りに適したこの地を選びました。西側は、釜無川を見下ろす切り立った崖です。','七里岩を見たい','名前の由来は？','誰が築いたの？'],
    name:['「新府」は、新しい府中、つまり領国の新しい中心という意味です。以前の中心は甲府にありました。','なぜこの場所に？','いつ築いたの？','誰が築いたの？'],
    how:['土を削ったり盛ったりして平らな区画を造り、周囲に堀や土の壁を巡らせました。今でも地面の形から城の造りが読めます。','土塁って何？','郭って何？','見どころは？'],
    look:['南の三日月堀と北の二つの出構に注目してみてください。堀を上から見ると、曲線と直線の違いが分かりやすいですよ。','三日月堀を見たい','東出構を見たい','なぜこの場所に？'],
    where:['山梨県韮崎市中田町中条にあります。七里岩という台地の南端、標高およそ524メートルの丘の上です。','七里岩を見たい','なぜこの場所に？','名前の由来は？'],
    excavation:['城跡からは鉄砲玉や古銭のほか、茶臼や鉄鍋も見つかっています。暮らしの様子も想像できますね。','いつ築いたの？','誰が築いたの？','見どころは？'],
    size:['国の史跡に指定されている範囲は約25万8千平方メートル、約26ヘクタールです。','どこにあるの？','いつ築いたの？','見どころは？'],
    wall:['土塁は土を盛り上げて造った壁です。敵が簡単に越えられないように、堀と組み合わせて使いました。','郭って何？','堀って何？','見どころは？'],
    bailey:['郭は、堀や土の壁で区切った城の中の一区画です。本丸や二の丸も、それぞれ一つの郭です。','本丸を見たい','土塁って何？','堀って何？'],
    moat:['堀は敵の進路を遮るために掘った溝です。水のある水堀と、水のない空堀があります。','三日月堀を見たい','土塁って何？','見どころは？'],
    outwork:['出構は、北の堀に向かって突き出すように造った土の部分です。東と西に一つずつあるのが、この城の特徴です。','東出構を見たい','西出構を見たい','堀って何？'],
    gate:['虎口は「こぐち」と読み、城や郭の出入り口を指します。通り道なので、守り方に工夫が集まる場所です。','大手門を見たい','乾門を見たい','郭って何？']
  };
  const prompts = new Map([
    [hon,['発掘で何が出た？','なぜ高い場所に？']],
    [ni,['どのくらい広い？','どう守っていたの？']],
    [san,['どのくらい広い？','何で区切ったの？']],
    [sanEast,['どんな溝がある？','溝は何のため？']],
    [belt,['幅はどのくらい？','どう守ったの？']],
    [well,['底まで掘れたの？','どうやって水を集めたの？']],
    [ote,['桝形って何？','なぜ堀があるの？']],
    [uma,['どんな景色が見える？','なぜ丸いの？']],
    [moon,['どれくらい深い？','なぜこの形？']],
    [rear,['どのくらい広い？','周りはどう守ったの？']],
    [east,['どのくらい大きい？','何に使ったの？']],
    [west,['どのくらい大きい？','何に使ったの？']],
    [gate,['発掘で何が出た？','名前の由来は？']],
    [shrine,['神社の始まりは？','名前の由来は？']],
    [cliff,['台地の上には何がある？','どうやってできたの？']]
  ]);
  describe(shrine,'本丸の近くにあり、武田勝頼もまつられている神社です。',[hon,cliff]);
  // loc=0 is castle-wide. Other loc values are the public pin numbers.
  const topics={intro:'新府城について',who:'誰が築いたの？',when:'いつ築いたの？',duration:'勝頼はどのくらい住んだの？',end:'なぜ城を離れたの？',fate:'勝頼はその後どうなったの？',later:'その後の城は？',why:'なぜこの場所に？',name:'新府城の名前の由来は？',how:'どうやって造ったの？',look:'見どころは？',where:'どこにあるの？',excavation:'発掘で何が出た？',size:'城全体の広さは？',wall:'土塁って何？',bailey:'郭って何？',moat:'堀って何？',outwork:'出構って何？',gate:'虎口って何？'};
  const documents=Object.entries(history).map(([key,[text]])=>({loc:0,key,title:topics[key],text}));
  points.forEach((point,i)=>{
    const [detail,why]=prompts.get(i);
    for(const [key,title] of Object.entries({intro:'ここはどんな場所？',detail,why,look:'どこに注目する？'})){
      documents.push({loc:i+1,key,title,text:point[key]});
    }
  });
  documents.forEach(Object.freeze);
  Object.freeze(documents);
  let index=-1, previous=-1, topic='', message='', suggestions=[];
  const visited = new Set(), covered = new Set();
  const relatives = i => [...new Set([...(meta.get(i)?.neighbors ?? []),...route,...points.keys()])].filter(j=>j!==i);
  function move(i) {
    if (i !== index) {
      previous=index;
      index=i;
      covered.clear();
    }
    visited.add(i);
  }
  function examples() {
    if (index<0) return ['誰が築いたの？','なぜこの場所に？','見どころは？'];
    const [more,why] = prompts.get(index) || ['もっと詳しく','どんな役割？'];
    const nearby=relatives(index);
    const next=nearby.find(i=>!visited.has(i)) ?? nearby[0];
    const options=[];
    if (!covered.has('why')) options.push(why);
    if (!covered.has('detail')) options.push(more);
    if (!covered.has('look')) options.push('どこに注目する？');
    if (previous>=0 && !covered.has('compare')) options.push('さっきとの違いは？');
    if (next!==undefined) options.push(label(next)+'を見たい');
    if (nearby.length && !covered.has('compare')) options.push(label(nearby[0])+'と比べて');
    options.push('新府城の由来は？','誰が築いたの？','もう一度');
    return options.slice(0,3);
  }
  function say(text, key, options) {
    if (key) {
      topic=key;
      message=text;
      covered.add(key);
    }
    suggestions=options || examples();
    return {index,text,suggestions:suggestions.slice()};
  }
  function general(key) {
    const [text,...options]=history[key];
    return say(text,'castle.'+key,options);
  }
  function card(key) {
    return say(points[index][key],key);
  }
  let choices=[];
  function select(i) {
    choices=[];
    if (!Number.isInteger(i) || !points[i]) return general('intro');
    if (i===index) covered.clear();
    move(i);
    return card('intro');
  }
  function compare(a,b) {
    if (a<0 || b<0 || a===b) return say('どこと比べましょうか。気になる二か所の名前を教えてください。',null,
      ['本丸と二の丸の違いは？','大手門と乾門の違いは？','東出構と西出構の違いは？']);
    move(a);
    const both=(i,j)=>[a,b].includes(i)&&[a,b].includes(j);
    let text;
    if (both(uma,moon)) text='丸馬出は盛り上がった半円形の陣地で、三日月堀は外側を掘り下げた溝です。横から見ると、凹凸がよく分かりますよ。';
    else if (both(san,sanEast)) text='西三の丸は南北に細長い長方形で、東三の丸は北ほど広い台形です。間の土塁を目印にして、上から見比べてみてください。';
    else if (both(east,west)) text='どちらも堀に突き出していますが、幅は東出構がおよそ20メートル、西出構がおよそ10メートル。東は西の約2倍です。';
    else if (both(ote,gate)) text='大手門は南の正面入口で、乾門は北西の裏口です。どちらにも、土の壁で仕切った「桝形」がありました。';
    else if (both(hon,ni)) text='本丸は山頂に広がる城の中心。二の丸はその西側、崖との間にある、ひとまわり小さな区画です。';
    else text=label(a)+'は'+short(a)+label(b)+'は'+short(b);
    return {...say(text,'compare'),pair:[a,b]};
  }
  function unknown(searchable=false) {
    return {...say('そこまでは手元の資料で確認できません。'+(index>=0 ? label(index)+'の見どころならお話しできます。' : '新府城の歴史や、地形について聞いてみてください。')), searchable};
  }
  function nextCard() {
    if (index<0) return general('look');
    for (const k of ['detail','why','look']) if (!covered.has(k)) return card(k);
    const other=relatives(index).find(j=>!visited.has(j)) ?? relatives(index)[0];
    if (other===undefined) return card('intro');
    return say('ここまでが'+label(index)+'の見どころです。次は'+label(other)+'も見てみませんか。',null,
      [label(other)+'を見たい',label(other)+'と比べて','もう一度']);
  }
  function ask(text) {
    const q=normalize(text).replace(/^いど(?=は|の|を|って|が|で|に|$)/,'井戸');
    if (choices.length) {
      const alternatives=choices;
      choices=[];
      if (/^(違う|どちらでもない|どっちでもない|いいえ|ちがう|やめる)$/.test(q))
        return say('では、別の言い方で聞いてみてください。');
      let i=alternatives.findIndex(doc=>normalize(subject(doc))===q || normalize(doc.title)===q);
      if (/^(前者|最初|一つ目|1つ目|ひとつめ|1つめ|一つめ|一番|1番|最初の方|前の方|一番目|1番目|一個目|1個目)(で|の方|がいい|お願い|です)*$/.test(q)) i=0;
      if (/^(後者|二つ目|2つ目|ふたつめ|2つめ|二つめ|二番|2番|後の方|二番目|2番目|二個目|2個目)(で|の方|がいい|お願い|です)*$/.test(q)) i=1;
      if (alternatives.length===1 && /^(はい|うん|そう|そうです|お願い|それ|それです)$/.test(q)) i=0;
      if (alternatives[i]) return answer(alternatives[i]);
    }
    if (!q) return say('どの場所が気になりますか。');
    if (/^(もう一度|もう1度|もう一回|もう1回|聞き直|繰り返|くりかえ|リピート|りぴーと)/.test(q))
      return message ? {index,text:message,suggestions:suggestions.slice()} : general('intro');
    if (/^(おはよう|こんにちは|こんばんは|はじめまして|よろしく)/.test(q) && q.length<=10) return general('intro');
    if (/^(もういい|終わり|やめて|静かに|黙って|すとっぷ|ちょっと待って|一旦停止|ありがとう|ありがと|さんきゅ)/.test(q))
      return say('はい。ゆっくりご覧ください。');
    if (/^(へ[えぇー]+|ほ[おぉうー]+|ふ[ーう]ん|なるほど|すごい|面白い|おもしろい|わかった|分かった|そうなんだ|そうか|そうですね|たしかに|うん|はい)(ね|な|よ|ですね|なあ|ー)*$/.test(q)) {
      if (/^(うん|はい)/.test(q) && suggestions[0]?.endsWith('を見たい')) return ask(suggestions[0]);
      return say(/^(すごい|おもしろい|面白い)/.test(q)?'面白いですよね。':'ええ。少し眺めてみましょう。');
    }
    const names=mentions(q);
    if (names.length===1 && /(?:何番|なんばん)(?:のぴん)?(?:ですか|かな|だっけ|なの)?$/.test(q)) {
      move(names[0]);
      return say(label(index)+'は'+(index+1)+'番です。','number');
    }
    const hereAtWell=names.length===1 ? names[0]===well : !names.length&&index===well&&!/勝頼|武田|家康|信玄|新府城|築城|この城|お城/.test(q);
    if (hereAtWell && !/高低差|標高|海抜|比べ|比較|違い/.test(q)) {
      // Measured diameter and excavation depth describe different things.
      if (/飲|水質|水量|りっとる|水深|水が残|水.*(?:今|現在|どれくらい|どのくらい|どれだけ)|(?:今|現在).*(?:水|汲|使)|誰が|だれが|いつ|何年|何人|何日|何個|何か所/.test(q)) return unknown();
      let key;
      if (/どこから見|どこで見|直径|大きさ|大きい|広さ|広い|幅|縁を|土塁で|周りを/.test(q)) key='look';
      else if (/掘っ|掘れ|発掘|深さ|深い|底ま|底は|底に|どこまで掘|何めーとる|何m/.test(q)) key='detail';
      else if (/雨水|わき水|湧き水|水源|水を|水は|水が|水の集|水の由来|何に使|何のため|役割|用途/.test(q)) key='why';
      else if (/どこにある|どんな形|どんな場所|どこにあった|すり鉢|井戸(?:跡)?(?:があった|は今もある|はどこ|って今はどこ|について|がある)/.test(q)) key='intro';
      if (key) {move(well);return card(key);}
    }
    // Decline questions beyond the guide before broad person, size or date rules.
    if (/生まれ|生誕|甲府城|松本城|大阪城|江戸城|姫路城|木材|材質|樹種|魚|御朱印|ご朱印|何人|兵力|人数|費用|工費|いくら|年収|食事|ご飯|らんち|こんびに|飲食|宿泊|お祭り|くらいみんぐ|売店|駐輪|べびーかー|ぺっと|犬の散歩|登山|車椅子|車いす|駅へ|来週の/.test(q)
        || /工期|工事期間|完成まで|門の高さ|門はど[のれ]くらい高/.test(q)
        || (/工事|築城|掘る|建てる|作る|造る|建設|かかった|かかる/.test(q) && /何日|何か月|何ヶ月|何年かか|何年間|期間|どれくらいかか/.test(q))) return unknown();
    if (/設計者|設計した人|設計したのは|棟梁|大工|職人|家臣の名前|工事責任者|間取り|甲冑|何色|半径|直径|角度は何度|傾斜角|傾斜は何|何万年|何世紀前|何発|何本|何枚|何軒|何階|何度(?:くらい|ぐらい)?傾/.test(q)) return unknown();
    if (/食べ|食糧|食料|食生活|天守|屋敷|何頭|どんな木|御城印|収蔵|展示|どこで見られ|どこで見れ|何分かか|水源|水を引|水の引き/.test(q)
        || (/発掘|調査/.test(q) && /何年|いつ|時期/.test(q))
        || (/家康|北条|徳川|信玄|真田|信長/.test(q) && /何日|何か月|何年間|滞在|期間/.test(q))) return unknown();
    if (/史跡/.test(q) && /何年|いつ|指定日/.test(q)) return say('新府城跡は1973年に国の史跡に指定されました。','castle.present',history.look.slice(1));
    if (/虎口/.test(q) && /読|よみ|よむ/.test(q)) return general('gate');
    const inThird=sanEast>=0 && [san,sanEast].includes(index);
    const pair=inThird ? [san,sanEast] : [west,east].includes(index) ? [west,east] : null;
    if (pair && !names.length) {
      const direction=q.match(/^(?:じゃあ|では|それなら|次は)?(東|西|ひがし|にし|反対|もう片方|もう一つ|もうひとつ)(?:側|の方|のほう|側の方|側のほう)?(?:は|も|へ|に|を)?(?:どう|見たい|どこ|教えて|移動|見せて|行きたい|行こう|どんな感じ|どんな場所|どんなところ|案内して|お願い)?(?:ですか|かな)?$/);
      if (direction) {
        const side=direction[1];
        return select(/東|ひがし/.test(side) ? pair[1] : /西|にし/.test(side) ? pair[0] : pair.find(i=>i!==index));
      }
    }
    const back=/さっき|^前の|ひとつ前|一つ前|先ほど|先程/.test(q);
    if (/高低差|標高差|標高の差|どっちが高|どちらが高|どっちが低|どちらが低|高さの差|どのくらい高い|どれくらい低い/.test(q) && points[hon].elevation!=null) {
      const a=names.length>1||index<0?names[0]:index;
      const b=names[1]??(names[0]!==a && names.length?names[0]:back?previous:a!==hon?hon:previous);
      if (a==null||b==null||a<0||b<0||a===b) return say('どの地点と比べますか。例えば、本丸と二の丸の高低差をお伝えできます。');
      const delta=points[a].elevation-points[b].elevation;
      move(a);
      return {...say('ピンの位置で比べると、'+label(a)+'は'+label(b)+(delta===0?'とほぼ同じ高さです。':'よりおよそ'+Math.abs(delta)+'メートル'+(delta>0?'高い':'低い')+'ところにあります。'),'compare'),pair:[a,b],section:true};
    }
    // Descriptions of a single feature take precedence over comparisons between pins.
    if (names.length===1 && names[0]===sanEast && /北.*南|南.*北/.test(q) && /幅|広さ/.test(q) && !back) {
      move(sanEast);
      return card('look');
    }
    if (!names.length && index>=0 && !back) {
      if (/何と見比|どこと見比|何と比べれば|どう見比/.test(q)) return card('look');
      if (index===sanEast && /北.*南|南.*北/.test(q) && /幅|広さ/.test(q)) return card('look');
      if (index===rear && /何倍|縦と横|長辺と短辺/.test(q)) return card('detail');
    }
    if (/比較|比べ|違う|ちがう|違い|ちがい|違って|どっちが|どう異な|何が違|見比/.test(q) &&
        !/信玄|家康|甲府城|他の城|ほかの城|松本城|大阪城|江戸城/.test(q)) {
      const [a,b]=names;
      if (b==null && /東西|東と西|西と東|ひがしとにし|にしとひがし|反対側/.test(q)) {
        if (sanEast>=0 && (a===san || a===sanEast || (!names.length&&inThird))) return compare(san,sanEast);
        if (a===east || a===west || /出構/.test(q) || pair) return compare(west,east);
      }
      if (b!=null) return compare(a,b);
      if (a!=null && a!==index) return compare(index<0?a:index,index<0?-1:a);
      return compare(index,previous);
    }
    if (!names.length && back) return previous<0 ? say('まだ前の地点がありません。まず一か所選んでみましょう。') : select(previous);
    if (/駐車|行き方|行くには|行ける|電車|ばす|入場|開場|開館|休み|料金|何時|天気|といれ|最寄|駅から|通行|まで何分|営業時間|道順|まっすぐ行/.test(q))
      return say('現地の道順や最新の利用情報は、韮崎市の案内や現地の表示でご確認ください。');
    if (/^(次|つぎ|次の場所|次の地点|次はどこ|他の場所|ほかの場所|ほかにおすすめ|おすすめ|次に行こう|次を見たい|次へ|進む|ほかの見どころ)(は|へ|に|を|も|が|どこ|見たい|教えて)*$/.test(q)) {
      const list=relatives(index);
      return select(list.find(i=>!visited.has(i)) ?? list[0]);
    }
    if (names.length) move(names[0]);
    if(index>=0 && /標高|海抜/.test(q) && points[index].elevation!=null && !/新府城/.test(q)){
      const h=points[index].elevation,delta=h-points[hon].elevation;
      const note=index===hon?'ここを基準に、ほかの地点の標高を見積もっています。':Math.abs(delta)<2?'本丸とほぼ同じ高さですね。':'本丸よりおよそ'+Math.abs(delta)+'メートル'+(delta<0?'低い':'高い')+'位置です。';
      return say(label(index)+'のピンの位置は、標高およそ'+h+'メートルです。'+note,'elevation');
    }
    if (sanEast>=0 && names[0]===san && !/西|にし|東|ひがし/.test(q) &&
        /^(?:次は|じゃあ|では|新府城の|この)?(?:三[の之]?丸|3の丸|さんのまる)(?:跡)?(?:は|も|が|を|へ|に|とは|って|について)?(?:何|なに|どこ|教えて|説明して|案内して|見せて|どこにある|見たい|行きたい|行こう|どんなところ|どんな場所|知りたい|気になる|よろしく)?(?:ですか|かな|なの|お願い|ください)?$/.test(q)) {
      return say('本丸の南にある三の丸は、土塁を境に西三の丸と東三の丸に分かれます。まずは西三の丸を見てみましょう。','intro',['東三の丸を見たい','東三の丸と比べて','どこに注目する？']);
    }
    const p=points[index];
    const castle=/新府城|しんぷじょう|しんぷ城|この城|お城|城全体/.test(q);
    const atCastle=!p || castle;
    const historyContext=topic.startsWith('castle.')&&!names.length&&!/この場所|ここ|この形/.test(q);
    if (/年齢|身長|何歳|好物|誕生日|住んでる|誕生|出身|食べ物|趣味|血液型|体重|出身|家族構成|給料|月給|星座/.test(q)) return unknown();
    if (/今(は|どう)|現在(は|の姿|どう)|今も残|今残|今ある|現存/.test(q) && (atCastle || /城/.test(q))) return say('今も堀や土塁がよく残っています。新府城跡は1973年に国の史跡に指定されました。','castle.present',history.look.slice(1));
    if (/その後|そのあと|それから|後はどう|どうなった|末路|最期|最後は/.test(q)) {
      if (/勝頼|かつより|武田氏|息子/.test(q)) return general('fate');
      if (/城|家康|徳川/.test(q) || topic==='castle.end' || topic==='castle.fate') return general('later');
      return general('end');
    }
    if (index===gate && !castle && /焼けた跡|焼けた木|焼け跡|焼け残|釘/.test(q)) return card('detail');
    if (/何日|何か月|何ヶ月|何年(間|住|いた)|滞在|(?:いた|居た|住んだ|暮らした|生活した|過ごした)期間|生活.*(長かっ|短かっ)|ど[れの][くぐ]らい(住|いた|居)|在城|70日|七十日/.test(q)) return general('duration');
    if (/燃え|燃や|焼[けい]|焼失|炎上|火を|追われ|退去|なぜ城を|城を(出|捨て|離れ)|落城|滅亡|織田|信長|侵攻|攻めた/.test(q)) return general('end');
    if (/家康|北条|徳川/.test(q) && index!==shrine) return general('later');
    if (/なぜこの場所|どうしてこの場所|ここを選|選んだ理由|なぜ(ここ|こんな所|韮崎|この地)に|どうしてここに/.test(q) || (/なぜ|どうして|なんで/.test(q)&&/築|建て|移転|本拠|移した/.test(q))) return general('why');
    if (index===shrine && /まつ|祀|神様|かみさま/.test(q)) return card('intro');
    if (index===shrine && /再建|始まり|建て|由緒|起源|いつでき|家康/.test(q) && !castle) return card('detail');
    if (/誰が築|誰が(作|造|建|つく|たて)|だれが(作|造|建|つく|たて|きず)|誰のお城|誰の城|城主|殿様|誰が住|信玄|^(武田)?(勝頼|かつより)(って|は|って誰|ってだれ|とは|ってどんな人|は誰|はだれ)?$|^(誰|だれ)(が|なの|ですか)?$/.test(q)) return general('who');
    if (/^(さなだ|真田|昌幸)/.test(q)&&/関係|昌幸|築城|関わ|まさゆき/.test(q)) return say('真田昌幸は、新府城を築く工事に関わった一人です。城を築くよう命じたのは武田勝頼です。','castle.sanada',history.who.slice(1));
    if (/いつ(築|建|たて|造|つく|作|移|の時代)|何年に|築城|何時代|どの時代|^(いつ|何年)(なの|ですか|ごろ|頃)?$/.test(q) || (atCastle && /いつ|何年/.test(q))) return general('when');
    if (index===belt && /堀|土塁/.test(q) && /高さ|何めーとる|何m|高い|どのくらい/.test(q)) return card('detail');
    if (/土塁|どるい/.test(q)&&!names.length) return general('wall');
    if (/^(郭|曲輪|くるわ)/.test(q)&&!names.length) return general('bailey');
    if (/^(堀|ほり|水堀|空堀|からぼり)/.test(q)&&!names.length && !/深|長|幅|水が|水は/.test(q)) return general('moat');
    if (/^(出構|でかまえ|でがまえ)/.test(q)&&!names.length && !/使|働|役割/.test(q)) return general('outwork');
    if (/^(虎口|こぐち)/.test(q)&&!names.length) return general('gate');
    if (/^名前の由来/.test(q)&&![gate,shrine].includes(index)) return general('name');
    if (/^新府(城|中)?(の名前)?の由来|新府(城)?って(どういう|どんな)意味|なぜ新府/.test(q) ||
        (/由来|名前|名づけ/.test(q) && (atCastle || historyContext))) return general('name');
    if (/何て読|なんて読|読み方|どう読|よみかた|なんてよむ/.test(q)) return say(p&&!castle?label(index)+'と書いて、「'+p.kana+'」と読みます。':'「しんぷじょう」と読みます。','read');
    if (index===san && !castle && /発掘|出土|見つか|何が出/.test(q)) return say('西三の丸では、建物の柱を支えた礎石や入口の跡のほか、鉄砲玉や鉄釘も見つかりました。','finds');
    if (index===sanEast && !castle && /発掘|出土|見つか|何が出|溝|湧き水|わき水|排水|石組/.test(q)) return card(/役割|なぜ|なにに|何に|なんで|どうして|何のため|なんのため|湧き水|わき水|排水/.test(q) ? 'why' : 'detail');
    if (/発掘|出土|見つか|何が出/.test(q)) return !castle && (index===hon || index===gate) ? card('detail') : general('excavation');
    if (/なにかおすすめ|どこから見|一番の見どころ|見所はどこ|何が有名|おすすめはどこ/.test(q)) return general('look');
    if (atCastle && /どこにある|所在地|どこにあ|標高|場所は|住所|どこです|どこなの/.test(q)) return general('where');
    if (atCastle && /面積|広さ|どのくらい広|大きさ/.test(q)) return general('size');
    if (atCastle && /どうやって(作|造|つく|築)|造り|構造/.test(q)) return general('how');
    if (/^(?:それって|それは|それが|つまり|えっ|え|そう)(?:何|なに|どんな意味|なんなの|どういう意味|どういうこと|なんだっけ)?$/.test(q) && p && !historyContext) return say(short(index),'plain');
    if (p && !castle && /侵入|攻め込/.test(q) && /どうして|なぜ|防/.test(q)) return card('why');
    if (/別の言い方|言い換|かんたん(にして|に説明|に教|に言|に話|に$|$)|簡単(にして|に説明|に教|に言|に話|に$|$)|子[供ど]|短く|やさしく|分かりやす|わかりやす|つまり|どういうこと|どういう意味|よくわから/.test(q)) {
      if (p&&!castle&&!historyContext) return say(short(index),'plain');
      return say('武田勝頼が、今から400年以上前に築いたお城です。土を掘ったり積んだりして、敵が入りにくいようにしたんです。','castle.plain');
    }
    if (/もう少し|もっと|詳し|くわし|ほかには|他には|続きを|それで|深掘り|続けて/.test(q)) {
      if (atCastle || historyContext) {
        const more={intro:'how',who:'when',when:'duration',duration:'end',end:'fate',fate:'later',why:'where',look:'how',how:'excavation'};
        return general(more[topic.split('.')[1]] || 'look');
      }
      return nextCard();
    }
    if (/注目|見どころ|みどころ|どこを見|どう見|見所|眺め方|見方|見るべき/.test(q)) return atCastle ? general('look') : card('look');
    if (p && !castle) {
      const prompt=prompts.get(index);
      if (prompt && q===normalize(prompt[0])) return card('detail');
      if (prompt && q===normalize(prompt[1])) return card('why');
      if ([san,sanEast].includes(index) && /区切|仕切|分かれ|分け|境目|土塁/.test(q)) return index===san ? card('why') : say('土を盛り上げた壁、土塁が境目です。壁のこちら側が東三の丸、向こう側が西三の丸です。','divider');
      if (index===belt && /由来|なぜ帯|名前/.test(q)) return say('山すそに沿って、帯のように細長く続く区画です。','plain');
      if ([moon,ote,uma].includes(index) && /まっすぐ|真っ直ぐ|一直線|回り込|回らない|回るの/.test(q)) return say('正面を丸馬出と堀がふさいでいます。門に近づくには、左右どちらかに回り込むことになるんです。','why');
      if (index===moon && /なぜ|由来|どうして|なんで|半円|丸い|曲が|かーぶ|名前/.test(q)) return card('why');
      if (index===moon && /水|空堀|からぼり/.test(q)) return card('intro');
      if (index===cliff && /何きろ|長さ|どれくらい続/.test(q)) return card('intro');
      if (index===gate && /なぜ乾|方角|北西|由来|名前の意味/.test(q)) return card('why');
      if (index===uma && /通る|どっちに|左右|景色|富士山/.test(q)) return card(/景色|富士山/.test(q)?'detail':'why');
      if (index===ote && /ますがた|桝形|枡形/.test(q)) return card('detail');
      if (index===cliff && /八ヶ岳|どうやって|できた|成り立ち/.test(q)) return card('why');
      if (index===shrine && /由来|名前/.test(q)) return card('why');
      if (/幅|長さ|広い|大きさ|大きい|何めーとる|広さ|大きな|深さ|深い|何m|高さ/.test(q)) {
        if ([san,sanEast].includes(index) && /全体|合わせ|両方/.test(q)) return say('東と西を合わせた三の丸全体で、南北およそ100メートル。北の端で幅およそ130メートル、南の端でおよそ70メートルです。','size');
        if (index===sanEast) return card('look');
        if ([ni,san,belt,rear,west,east,moon].includes(index)) return card('detail');
        if (index===hon) return say('本丸は東西およそ90メートル、南北およそ150メートルです。上から見ると、南北に長い形がよく分かります。','size');
        if (index===gate) return say('門の内側にある桝形は、東西およそ13メートル、南北およそ12メートルです。','size');
        return unknown();
      }
      if (/役割|何のため|なんのため|何に使|仕組み|どう守|どうやって守|なぜ丸|なんで丸|何で丸|どうして丸|なぜこの形|なんでこの形|なぜこんな形|どうしてこの形|なぜ.*(堀|高い|半円|かーぶ)|用途|使い道/.test(q)) return card('why');
      if (/名前の由来|の由来/.test(q)) return unknown();
    }
    if (/^(それは|それって|それが|じゃあ|でも|ここは|これは|これって)?(なんで|なぜ|何で|どうして|理由|理由は|どういう理由)(なの|ですか|です|なのかな|だろう|だろ|そうなの|かな|だろうか|なんですか|それは|か|なのですか)*$/.test(q)) {
      if (historyContext && ['castle.duration','castle.end','castle.fate'].includes(topic)) return general('end');
      if (atCastle || historyContext) return general('why');
      return card('why');
    }
    if (names.length) {
      const rest=aliases.filter(a=>a.i===index).reduce((s,a)=>s.replace(a.word,''),q);
      if (/^(次は|では|じゃあ|じゃ|それじゃ|今度は|次に|それなら|この|あの|ここの|ここは)?(の|に|を|は|って|も|とは|が|へ|ってのは|について|っていうのは)?(場所|解説|説明|案内|紹介|行きたい|見たい|みたい|教えて|何|なに|どこ|どんな所|どんな場所|どんなところ|どんなもの|見せて|移動|行こう|知りたい|聞きたい|知りたいです|戻って|みせて|どんなとこ|何ですか|どこにある|見に行きたい|気になる|見てみたい|なにそれ|何なの|どういうところ|行って|教えてほしい|どう)?(して|を|ですか|なの|かな|です|お願い|お願いします|してください|してほしい|ください|ほしい|ね|だっけ|なんですか|なのですか|は|を教えて|が見たい)?$/.test(rest)) return card('intro');
      return unknown(true);
    }
    if (/^(ここ|これ|そこ|それ|この場所|この城|このお城|新府城跡?|しんぷじょう|しんぷじょうあと|お城|城|ここって|なんだっけ)(は|って|も|とは|を|について)?(何|なに|どこ|どんな城|どんなお城|どんなところ|どんなとこ|何なの|なんだ|なんだっけ|どんな場所|説明して|教えて|紹介して|なんですか|どんな所|案内して|どういうところ|歴史|なんなの|何だ|なにこれ)?(かな|か|ですか|なの|です|でしたか|だった|だっけ|教えて|を教えて|ください|なのかな)?$/.test(q)) return atCastle ? general('intro') : card('intro');
    if (/^(歴史|何|なに|何これ|なにこれ|どんな城|どんなお城|はじめよう|はじめて|案内して|教えて|案内を始めて)$/.test(q)) return atCastle ? general('intro') : card('intro');
    return unknown(true);
  }

  const castleSubjects={intro:'新府城の概要',who:'城を築いた人',when:'築城の時期',duration:'勝頼が住んだ期間',end:'城を離れた理由',fate:'勝頼の最期',later:'その後の新府城',why:'この地を選んだ理由',name:'新府の名の由来',how:'城の造り方',look:'城の見どころ',where:'新府城の場所',excavation:'出土品',size:'城の広さ',wall:'土塁',bailey:'郭',moat:'堀',outwork:'出構',gate:'虎口'};
  const aspects=new Map([
    [hon,['北の門の発掘','高い場所の利点']],[ni,['二の丸の広さ','西側の守り']],
    [san,['西三の丸の広さ','東西の境目']],[sanEast,['石組みの溝','溝の役割']],
    [ote,['桝形','入口の守り']],[uma,['見える山','丸い形の理由']],
    [moon,['堀の深さ','堀が曲がる理由']],[rear,['郭の広さ','周囲の守り']],
    [east,['東出構の大きさ','東出構の役割']],[west,['西出構の大きさ','西出構の役割']],
    [gate,['門の発掘','乾の意味']],[shrine,['神社の始まり','神社の名の由来']],
    [cliff,['台地の上の地形','台地の成り立ち']],[belt,['帯郭の幅','帯郭の役割']],
    [well,['発掘した深さ','水を集める仕組み']]
  ]);
  function subject(doc) {
    if(!doc.loc) return castleSubjects[doc.key];
    const i=doc.loc-1;
    if(doc.key==='intro') return label(i)+'の概要';
    if(doc.key==='look') return label(i)+'の見方';
    return aspects.get(i)[doc.key==='detail'?0:1];
  }
  function answer(doc) {
    if(!doc.loc) return general(doc.key);
    move(doc.loc-1);
    return card(doc.key);
  }
  // If a measurement or count is requested the answer must include that unit.
  function requiredEvidence(text) {
    const q=normalize(text);
    if (/何せんち|何cm/.test(q)) return /[0-9一二三四五六七八九十]+センチ/;
    if (/何へくたーる|何ha/.test(q)) return /ヘクタール/;
    if (/何きろ|何km/.test(q)) return /キロ/;
    if (/何めーとる|何m/.test(q)) return /[0-9一二三四五六七八九十]+メートル/;
    if (/何個|いくつの|何こ(?:の|出|ある)/.test(q)) return /[0-9一二三四五六七八九十]+(つ|個|以上|か所|箇所)/;
    if (/何年前|何百年/.test(q)) return /年(以上)?前/;
    if (/何度/.test(q) && !/何度も/.test(q)) return /[0-9]+度/;
    return null;
  }
  // An unresolved reference may have moved the current pin. Do not commit that
  // move until the user actually receives a result. A new tap can cancel it.
  function plan(text,requested=0) {
    const old={index,previous,topic,message,suggestions,choices,covered:[...covered],visited:[...visited]};
    if(requested)select(requested-1);
    const reply=ask(text);
    const evidence=requiredEvidence(text);
    if(!reply.searchable && (!evidence || evidence.test(reply.text))) return {reply};
    let loc=index+1;
    if(old.index>=0 && /から見て|からみて|に対して/.test(normalize(text))) loc=old.index+1;
    // When a visitor asks how a feature protects the main enclosure, keep
    // the selected outer feature in focus instead of switching to 本丸.
    if(old.index===ni && /本丸/.test(text) && /攻め|防|守/.test(text)) loc=old.index+1;
    ({index,previous,topic,message,suggestions,choices}=old);
    visited.clear(); covered.clear();
    old.visited.forEach(i=>visited.add(i));
    old.covered.forEach(k=>covered.add(k));
    if(!reply.searchable) {if(requested)select(requested-1); choices=[]; return {reply:unknown()};}
    return {loc:requested||loc,requested,searchable:true,evidence};
  }
  function finish({loc,evidence,requested},matches) {
    if(requested)select(requested-1);
    choices=[];
    const good=matches.filter(m=>Number.isFinite(m.score) && documents[m.id] &&
      (documents[m.id].loc===0 || documents[m.id].loc===loc));
    const [a,b]=good;
    if(!b || a.score<0.89 || (evidence && !evidence.test(documents[a.id].text))) return unknown();
    const ambiguous=a.score-b.score<0.02;
    if(a.score>=0.90 && !ambiguous) return {...answer(documents[a.id]),semantic:'match'};
    choices=good.slice(0,ambiguous?2:1).map(m=>documents[m.id]).filter(d=>!evidence || evidence.test(d.text));
    const options=choices.map(subject);
    const question=options.length===2 ? '「'+options[0]+'」と「'+options[1]+'」、どちらのお話ですか？' :
      '「'+options[0]+'」のことですか？';
    return {...say(question,null,options.length===2?options:[options[0],'いいえ']),semantic:'clarify'};
  }
  function overview(){choices=[]; previous=index; index=-1; covered.clear(); topic=''; message=''; suggestions=[];}
  // The conversation layer commits only a known card, with the same navigation
  // and coverage effects as an answer selected through the search worker.
  function recall(doc){
    if(!documents.includes(doc))throw Error('Unknown guide card');
    choices=[];
    return answer(doc);
  }
  window.guide=Object.freeze({select,ask,documents,plan,finish,overview,recall,pinRequest,
    clearChoices(){choices=[];},
    get clarifying(){return choices.length>0;},
    locations:text=>mentions(normalize(text)).map(i=>i+1)
  });
})();
