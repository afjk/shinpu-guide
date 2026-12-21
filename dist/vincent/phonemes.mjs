// Kitten TTS 2 Nano US English. Only guide vocabulary is shipped. The phone
// alphabet and selected entries are adapted from KittenML/kitten-tts-2-nano
// (vocab.json, g2p/cmu_misaki_us.json). See NOTICE.txt for credits and licenses.
// The test in tools/check-vincent-words.mjs checks the spoken content offline.
const ids = {
  ";":1, ":":2, ",":3, ".":4, "!":5, "?":6, "—":9, "…":10, "\"":11, "(":12,
  ")":13, "“":14, "”":15, " ":16, "̃":17, "ʣ":18, "ʥ":19, "ʦ":20, "ʨ":21, "ᵝ":22,
  "ꭧ":23, "A":24, "I":25, "O":31, "Q":33, "S":35, "T":36, "W":39, "Y":41, "ᵊ":42,
  "a":43, "b":44, "c":45, "d":46, "e":47, "f":48, "h":50, "i":51, "j":52, "k":53,
  "l":54, "m":55, "n":56, "o":57, "p":58, "q":59, "r":60, "s":61, "t":62, "u":63,
  "v":64, "w":65, "x":66, "y":67, "z":68, "ɑ":69, "ɐ":70, "ɒ":71, "æ":72, "β":75,
  "ɔ":76, "ɕ":77, "ç":78, "ɖ":80, "ð":81, "ʤ":82, "ə":83, "ɚ":85, "ɛ":86, "ɜ":87,
  "ɟ":90, "ɡ":92, "ɥ":99, "ɨ":101, "ɪ":102, "ʝ":103, "ɯ":110, "ɰ":111, "ŋ":112, "ɳ":113,
  "ɲ":114, "ɴ":115, "ø":116, "ɸ":118, "θ":119, "œ":120, "ɹ":123, "ɾ":125, "ɻ":126, "ʁ":128,
  "ɽ":129, "ʂ":130, "ʃ":131, "ʈ":132, "ʧ":133, "ʊ":135, "ʋ":136, "ʌ":138, "ɣ":139, "ɤ":140,
  "χ":142, "ʎ":143, "ʒ":147, "ʔ":148, "ˈ":156, "ˌ":157, "ː":158, "ʰ":162, "ʲ":164, "↓":169,
  "→":171, "↗":172, "↘":173, "ᵻ":177, "ʕ":7, "ħ":8, "ˤ":26, "ʑ":27, "ʏ":28,
}

const words = {
  // Match the Vincent audition, including weak forms of function words.
  shinpu:'ʃˈɪmpu', takeda:'tɑkˈɛdɑ', katsuyori:'kɑtsuˈjɔɹi',
  nirasaki:'nˌiɹɑsˈɑki', yamanashi:'jˌɑmɑnˈɑʃi', to:'tə', for:'fəɹ', and:'ənd',

  // Local names and castle terminology, using Kitten's English phone set.
  fujitake:'fˌuʤitˌɑkˈɛ', fujii:'fˈuʤii', jinja:'ʤˈɪnʤɑ', takejp:'tˌɑkˈɛ',
  shichiriiwa:'ʃˌiʧiɹiˈiwɑ', yatsugatake:'jˌɑtsuɡɑtˌɑkˈɛ', kamanashi:'kˌɑmɑnˈɑʃi',
  shio:'ʃˈiO', nagareyama:'nˌɑɡɑɹɛjˈɑmɑ', nishinomori:'nˌiʃinOmˈOɹi',
  otomezaka:'ˌOtOmɛzˈɑkɑ', torii:'tˈOɹi', shingen:'ʃˈɪŋɡɛn', oda:'ˈOdɑ',
  nobukatsu:'nˌObukˈɑtsu', tano:'tˈɑnO', koshu:'kˈOʃu', hojo:'hˈOʤO',
  tokugawa:'tˌOkuɡˈɑwɑ', ieyasu:'ˌiɛjˈɑsu',
  koguchi:'kOɡˈuʧi', masu:'mˈɑsu', masugata:'mˌɑsuɡˈɑtɑ',
  honmaru:'hOnmˈɑɹu', ninomaru:'nˌinOmˈɑɹu', sannomaru:'sˌɑnOmˈɑɹu',
  otemon:'ˈOtɛmOn', maru:'mˈɑɹu', umadashi:'ˌumɑdˈɑʃi', mikazukibori:'mˌikɑzukibˈOɹi',
  karamete:'kˌɑɹɑmˈɛtɛ', kuruwa:'kuɹˈuwɑ', dekamae:'dɛkˈɑmɑɛ',
  inui:'inˈui', inuimon:'inˈuimOn', obiguruwa:'ˌObiɡuɹˈuwɑ', ato:'ˈɑtO',

  // Missing entries and words with a particular sense in the guide.
  gps:'ʤˌi pˌi ˈɛs', outwork:'ˈWtwˌɜɹk', outworks:'ˈWtwˌɜɹks',
  gateposts:'ɡˈAtpˌOsts', semicircle:'sˈɛmi sˌɜɹkᵊl', trapezoid:'tɹˈæpəzˌYd',
  lead:'lˈid', lives:'lˈIvz', read:'ɹˈid', use:'jˈuz', survey:'sˈɜɹvA',
  project:'pɹəʤˈɛkt', projects:'pɹəʤˈɛkts', combine:'kəmbˈIn', separate:'sˈɛpəɹət',
  can:'kən', of:'əv', from:'fɹəm', was:'wəz', an:'ən', is:'ɪz', are:'əɹ',

  // CMU subset
  a:'ə', about:'əbˈWt', above:'əbˈʌv', access:'ˈæksˌɛs', across:'əkɹˈɔs',
  advance:'ədvˈæns', after:'ˈæftəɹ', again:'əɡˈɛn', against:'əɡˈɛnst', ahead:'əhˈɛd',
  all:'ˈɔl', almost:'ˈɔlmˌOst', along:'əlˈɔŋ', already:'ɔlɹˈɛdi', also:'ˈɔlsO',
  among:'əmˈʌŋ', angle:'ˈæŋɡᵊl', another:'ʌnˈʌðəɹ', answer:'ˈænsəɹ', any:'ˈɛni',
  anyone:'ˈɛniwˌʌn', apart:'əpˈɑɹt', approach:'əpɹˈOʧ', approaching:'əpɹˈOʧɪŋ', archaeologists:'ˌɑɹkiˈɑləʤɪsts',
  area:'ˈɛɹiə', areas:'ˈɛɹiəz', army:'ˈɑɹmi', around:'əɹˈWnd', as:'ˈæz',
  ask:'ˈæsk', asking:'ˈæskɪŋ', at:'ˈæt', attack:'ətˈæk', attackers:'ətˈækəɹz',
  attacking:'ətˈækɪŋ', away:'əwˈA', back:'bˈæk', bailey:'bˈAli', baileys:'bˈAliz',
  balls:'bˈɔlz', bank:'bˈæŋk', barrier:'bˈɛɹiəɹ', base:'bˈAs', bastion:'bˈæsʧən',
  be:'bˈi', became:'bɪkˈAm', because:'bɪkˈɔz', bedrock:'bˈɛdɹˌɑk', before:'bəfˈɔɹ',
  below:'bəlˈO', belt:'bˈɛlt', beside:'bəsˈId', between:'bətwˈin', beyond:'bɪˈɑnd',
  big:'bˈɪɡ', block:'blˈɑk', borders:'bˈɔɹdəɹz', both:'bˈOθ', bottom:'bˈɑTəm',
  bowl:'bˈOl', box:'bˈɑks', branches:'bɹˈænʧəz', build:'bˈɪld', builders:'bˈɪldəɹz',
  built:'bˈɪlt', burned:'bˈɜɹnd', by:'bˈI', call:'kˈɔl', called:'kˈɔld',
  came:'kˈAm', campaign:'kæmpˈAn', "can't":'kˈænt', capital:'kˈæpəTᵊl', care:'kˈɛɹ',
  carry:'kˈɛɹi', carved:'kˈɑɹvd', castle:'kˈæsᵊl', "castle's":'kˈæsəlz', catch:'kˈæʧ',
  center:'sˈɛntəɹ', centimeters:'sˈɛntəmˌiTəɹz', change:'ʧˈAnʤ', channel:'ʧˈænəl', character:'kˈɛɹɪktəɹ',
  charging:'ʧˈɑɹʤɪŋ', charred:'ʧˈɑɹd', check:'ʧˈɛk', circles:'sˈɜɹkᵊlz', city:'sˈɪTi',
  "city's":'sˈɪTiz', clan:'klˈæn', clear:'klˈɪɹ', cliffs:'klˈɪfs', climb:'klˈIm',
  climbs:'klˈImz', close:'klˈOs', closely:'klˈOsli', closing:'klˈOzɪŋ', coins:'kˈYnz',
  collect:'kəlˈɛkt', collected:'kəlˈɛktᵻd', come:'kˈʌm', comes:'kˈʌmz', coming:'kˈʌmɪŋ',
  common:'kˈɑmən', compare:'kəmpˈɛɹ', confirm:'kənfˈɜɹm', connected:'kənˈɛktᵻd', construction:'kənstɹˈʌkʃən',
  control:'kəntɹˈOl', cooking:'kˈʊkɪŋ', corner:'kˈɔɹnəɹ', could:'kˈʊd', course:'kˈɔɹs',
  covers:'kˈʌvəɹz', crescent:'kɹˈɛsᵊnt', cross:'kɹˈɔs', curious:'kjˈʊɹiəs', current:'kˈɜɹənt',
  curve:'kˈɜɹv', curved:'kˈɜɹvd', curves:'kˈɜɹvz', cut:'kˈʌt', date:'dˈAt',
  day:'dˈA', days:'dˈAz', deep:'dˈip', defend:'dəfˈɛnd', defended:'dəfˈɛndᵻd',
  defenders:'dəfˈɛndəɹz', defensive:'dəfˈɛnsɪv', deity:'dˈiəTi', deliberately:'dəlˈɪbəɹətli', depth:'dˈɛpθ',
  designated:'dˈɛzɪɡnˌATᵻd', did:'dˈɪd', differ:'dˈɪfəɹ', difference:'dˈɪfəɹəns', different:'dˈɪfəɹənt',
  dig:'dˈɪɡ', digging:'dˈɪɡɪŋ', direct:'dəɹˈɛkt', direction:'dəɹˈɛkʃən', ditch:'dˈɪʧ',
  ditches:'dˈɪʧəz', divided:'dəvˈIdᵻd', dividing:'dəvˈIdɪŋ', do:'dˈu', does:'dˈʌz',
  domain:'dOmˈAn', "don't":'dˈOnt', door:'dˈɔɹ', dot:'dˈɑt', down:'dˈWn',
  drain:'dɹˈAn', drop:'dɹˈɑp', drops:'dɹˈɑps', dry:'dɹˈI', dug:'dˈʌɡ',
  during:'dˈʊɹɪŋ', each:'ˈiʧ', earth:'ˈɜɹθ', earthen:'ˈɜɹθᵊn', east:'ˈist',
  eastern:'ˈistəɹn', edge:'ˈɛʤ', eight:'ˈAt', eighteen:'Atˈin', eighty:'ˈATi',
  eleven:'əlˈɛvən', eleventh:'əlˈɛvənθ', else:'ˈɛls', enclosed:'ɪnklˈOzd', enclosure:'ɪnklˈOʒəɹ',
  end:'ˈɛnd', ends:'ˈɛndz', "enemy's":'ˈɛnəmiz', enshrined:'ɪnʃɹˈInd', entrance:'ˈɛntɹəns',
  especially:'əspˈɛʃli', estates:'əstˈAts', even:'ˈivən', everyday:'ˈɛvɹidˈA', exactly:'ɪɡzˈæktli',
  examples:'ɪɡzˈæmpəlz', explored:'ɪksplˈɔɹd', exploring:'ɪksplˈɔɹɪŋ', extending:'ɪkstˈɛndɪŋ', extent:'ɪkstˈɛnt',
  face:'fˈAs', faced:'fˈAst', faces:'fˈAsᵻz', facing:'fˈAsɪŋ', facts:'fˈækts',
  far:'fˈɑɹ', farther:'fˈɑɹðəɹ', father:'fˈɑðəɹ', festival:'fˈɛstəvᵊl', fifteen:'fəftˈin',
  fifty:'fˈɪfti', find:'fˈInd', fingers:'fˈɪŋɡəɹz', fire:'fˈIəɹ', first:'fˈɜɹst',
  fit:'fˈɪt', five:'fˈIv', flat:'flˈæt', flow:'flˈO', follow:'fˈɑlO',
  following:'fˈɑlOɪŋ', follows:'fˈɑlOz', foot:'fˈʊt', forced:'fˈɔɹst', forcing:'fˈɔɹsɪŋ',
  form:'fˈɔɹm', formed:'fˈɔɹmd', forming:'fˈɔɹmɪŋ', forty:'fˈɔɹTi', found:'fˈWnd',
  four:'fˈɔɹ', fourteen:'fˈɔɹtˈin', fourth:'fˈɔɹθ', free:'fɹˈi', front:'fɹˈʌnt',
  fuji:'fˈuʤi', full:'fˈʊl', gap:'ɡˈæp', gate:'ɡˈAt', gateway:'ɡˈAtwˌA',
  give:'ɡˈɪv', giving:'ɡˈɪvɪŋ', glimpse:'ɡlˈɪmps', go:'ɡˈO', ground:'ɡɹˈWnd',
  guard:'ɡˈɑɹd', guarded:'ɡˈɑɹdᵻd', guardian:'ɡˈɑɹdiən', guarding:'ɡˈɑɹdɪŋ', guide:'ɡˈId',
  had:'hˈæd', "hadn't":'hˈædᵊnt', half:'hˈæf', halves:'hˈævz', hard:'hˈɑɹd',
  harder:'hˈɑɹdəɹ', has:'hˈæz', have:'hˈæv', he:'hˈi', heading:'hˈɛdɪŋ',
  headquarters:'hˈɛdkwˌɔɹTəɹz', hear:'hˈɪɹ', heart:'hˈɑɹt', hectares:'hˈɛktˌɑɹz', held:'hˈɛld',
  help:'hˈɛlp', helped:'hˈɛlpt', here:'hˈɪɹ', higashi:'hiɡˈɑʃi', high:'hˈI',
  hill:'hˈɪl', hills:'hˈɪlz', hillside:'hˈɪlsˌId', hilltop:'hˈɪltˌɑp', him:'hˈɪm',
  his:'hˈɪz', historic:'hɪstˈɔɹɪk', hold:'hˈOld', hollow:'hˈɑlO', honored:'ˈɑnəɹd',
  how:'hˈW', hundred:'hˈʌndɹəd', i:'ˈI', "i'll":'ˈIl', ido:'ˈidˌO',
  if:'ˈɪf', imagine:'ˌɪmˈæʤᵊn', improves:'ˌɪmpɹˈuvz', in:'ɪn', inner:'ˈɪnəɹ',
  inside:'ˌɪnsˈId', into:'ˈɪntu', iron:'ˈIəɹn', island:'ˈIlənd', it:'ˈɪt',
  "it's":'ˈɪts', its:'ˈɪts', japanese:'ʤˌæpənˈiz', just:'ʤˈʌst', keep:'kˈip',
  kept:'kˈɛpt', kilometers:'kəlˈɑmˌʌTəɹz', know:'nˈO', kofu:'kˈOfu', land:'lˈænd',
  landslide:'lˈændslˌId', last:'lˈæst', later:'lˈATəɹ', lay:'lˈA', layout:'lˈAˌWt',
  leave:'lˈiv', leaving:'lˈivɪŋ', left:'lˈɛft', level:'lˈɛvᵊl', lies:'lˈIz',
  life:'lˈIf', like:'lˈIk', lined:'lˈInd', lines:'lˈInz', little:'lˈɪTᵊl',
  lived:'lˈɪvd', local:'lˈOkᵊl', locate:'lˈOkˌAt', location:'lOkˈAʃən', long:'lˈɔŋ',
  look:'lˈʊk', looked:'lˈʊkt', looks:'lˈʊks', loop:'lˈup', made:'mˈAd',
  main:'mˈAn', make:'mˈAk', makes:'mˈAks', many:'mˈɛni', map:'mˈæp',
  marker:'mˈɑɹkəɹ', markers:'mˈɑɹkəɹz', marks:'mˈɑɹks', massive:'mˈæsɪv', matches:'mˈæʧəz',
  may:'mˈA', me:'mˈi', mean:'mˈin', means:'mˈinz', measured:'mˈɛʒəɹd',
  measures:'mˈɛʒəɹz', measuring:'mˈɛʒəɹɪŋ', meters:'mˈiTəɹz', middle:'mˈɪdᵊl', mill:'mˈɪl',
  moat:'mˈOt', moats:'mˈOts', model:'mˈɑdᵊl', modern:'mˈɑdəɹn', month:'mˈʌnθ',
  more:'mˈɔɹ', mound:'mˈWnd', mount:'mˈWnt', mountains:'mˈWntənz', move:'mˈuv',
  moved:'mˈuvd', much:'mˈʌʧ', musket:'mˈʌskət', mystery:'mˈɪstəɹi', nagano:'nɑɡˈɑnO',
  nails:'nˈAlz', name:'nˈAm', narrow:'nˈɛɹO', narrowed:'nˈɛɹOd', national:'nˈæʃᵊnəl',
  natural:'nˈæʧəɹəl', near:'nˈɪɹ', nearby:'nˈɪɹbˈI', need:'nˈid', new:'nˈu',
  next:'nˈɛkst', nine:'nˈIn', nineteen:'nˈIntˈin', ninety:'nˈInti', nishi:'nˈiʃi',
  no:'nˈO', north:'nˈɔɹθ', northern:'nˈɔɹðəɹn', northwest:'nˌɔɹθwˈɛst', northwestern:'nˌɔɹθwˈɛstəɹn',
  notice:'nˈOTəs', now:'nˈW', number:'nˈʌmbəɹ', obstacle:'ˈɑbstəkᵊl', off:'ˈɔf',
  old:'ˈOld', on:'ˈɑn', once:'wˈʌns', one:'wˈʌn', only:'ˈOnli',
  opposite:'ˈɑpəzət', or:'ˈɔɹ', ordered:'ˈɔɹdəɹd', original:'əɹˈɪʤənəl', other:'ˈʌðəɹ',
  others:'ˈʌðəɹz', out:'ˈWt', outside:'ˈWtsˈId', own:'ˈOn', part:'pˈɑɹt',
  pass:'pˈæs', passage:'pˈæsəʤ', passed:'pˈæst', passes:'pˈæsᵻz', past:'pˈæst',
  path:'pˈæθ', people:'pˈipᵊl', period:'pˈɪɹiəd', pick:'pˈɪk', picture:'pˈɪkʧəɹ',
  piled:'pˈIld', pin:'pˈɪn', pinpoint:'pˈɪnpˌYnt', pins:'pˈɪnz', places:'plˈAsᵻz',
  plateau:'plætˈO', please:'plˈiz', point:'pˈYnt', portable:'pˈɔɹTəbᵊl', position:'pəzˈɪʃən',
  pot:'pˈɑt', prefecture:'pɹˈifˌɛkʧəɹ', probably:'pɹˈɑbəblˌi', projected:'pɹəʤˈɛktᵻd', projecting:'pɹəʤˈɛktɪŋ',
  projections:'pɹəʤˈɛkʃənz', protect:'pɹətˈɛkt', purpose:'pˈɜɹpəs', put:'pˈʊt', puts:'pˈʊts',
  question:'kwˈɛsʧən', questions:'kwˈɛsʧənz', quite:'kwˈIt', rained:'ɹˈAnd', rainwater:'ɹˈAnwˌɔTəɹ',
  raised:'ɹˈAzd', rampart:'ɹˈæmpˌɑɹt', ran:'ɹˈæn', reach:'ɹˈiʧ', reached:'ɹˈiʧt',
  reaches:'ɹˈiʧəz', reaching:'ɹˈiʧɪŋ', rear:'ɹˈɪɹ', rebuilding:'ɹibˈɪldɪŋ', rebuilt:'ɹibˈɪlt',
  rectangle:'ɹˈɛktæŋɡᵊl', rectangular:'ɹɛktˈæŋɡjələɹ', red:'ɹˈɛd', remains:'ɹəmˈAnz', returns:'ɹətˈɜɹnz',
  revisit:'ɹivˈɪzət', right:'ɹˈIt', rim:'ɹˈɪm', rise:'ɹˈIz', rises:'ɹˈIzəz',
  river:'ɹˈɪvəɹ', rivers:'ɹˈɪvəɹz', rock:'ɹˈɑk', rotate:'ɹˈOtˌAt', roughly:'ɹˈʌfli',
  round:'ɹˈWnd', rounded:'ɹˈWndᵻd', route:'ɹˈut', ruled:'ɹˈuld', running:'ɹˈʌnɪŋ',
  runs:'ɹˈʌnz', sad:'sˈæd', said:'sˈɛd', same:'sˈAm', say:'sˈA',
  says:'sˈɛz', sea:'sˈi', second:'sˈɛkənd', see:'sˈi', seems:'sˈimz',
  seeping:'sˈipɪŋ', select:'səlˈɛkt', selecting:'səlˈɛktɪŋ', served:'sˈɜɹvd', set:'sˈɛt',
  seven:'sˈɛvən', seventeen:'sˈɛvəntˈin', seventy:'sˈɛvənti', shall:'ʃˈæl', shape:'ʃˈAp',
  shaped:'ʃˈApt', sheer:'ʃˈɪɹ', short:'ʃˈɔɹt', shortcut:'ʃˈɔɹtkˌʌt', should:'ʃˈʊd',
  shrine:'ʃɹˈIn', side:'sˈId', sides:'sˈIdz', sign:'sˈIn', signal:'sˈɪɡnəl',
  signs:'sˈInz', since:'sˈɪns', sit:'sˈɪt', site:'sˈIt', sits:'sˈɪts',
  six:'sˈɪks', sixteen:'səkstˈin', sixty:'sˈɪksti', slight:'slˈIt', slimmer:'slˈɪməɹ',
  slope:'slˈOp', slopes:'slˈOps', sluice:'slˈus', small:'smˈɔl', smaller:'smˈɔləɹ',
  so:'sˈO', soil:'sˈYl', some:'sˈʌm', son:'sˈʌn', south:'sˈWθ',
  southern:'sˈʌðəɹn', space:'spˈAs', special:'spˈɛʃᵊl', splits:'splˈɪts', spot:'spˈɑt',
  spreads:'spɹˈɛdz', spring:'spɹˈɪŋ', sprung:'spɹˈʌŋ', square:'skwˈɛɹ', stairway:'stˈɛɹwˌA',
  stands:'stˈændz', start:'stˈɑɹt', starts:'stˈɑɹts', states:'stˈAts', status:'stˈæTəs',
  stay:'stˈA', stays:'stˈAz', steep:'stˈip', steeply:'stˈipli', step:'stˈɛp',
  steps:'stˈɛps', still:'stˈɪl', stone:'stˈOn', stones:'stˈOnz', stood:'stˈʊd',
  stop:'stˈɑp', stops:'stˈɑps', story:'stˈɔɹi', straight:'stɹˈAt', stretch:'stɹˈɛʧ',
  stretches:'stɹˈɛʧəz', strip:'stɹˈɪp', strong:'stɹˈɔŋ', suitable:'sˈuTəbᵊl', summit:'sˈʌmət',
  supported:'səpˈɔɹTᵻd', sure:'ʃˈʊɹ', surrounded:'səɹˈWndᵻd', survived:'səɹvˈIvd', sweeping:'swˈipɪŋ',
  take:'tˈAk', tea:'tˈi', tell:'tˈɛl', ten:'tˈɛn', terrace:'tˈɛɹəs',
  than:'ðˈæn', that:'ðˈæt', "that's":'ðˈæts', the:'ðə', their:'ðˈɛɹ',
  them:'ðˈɛm', then:'ðˈɛn', theory:'θˈɪɹi', there:'ðˈɛɹ', "there's":'ðˈɛɹz',
  these:'ðˈiz', they:'ðˈA', think:'θˈɪŋk', third:'θˈɜɹd', thirteen:'θˈɜɹtˈin',
  thirty:'θˈɜɹdˌi', this:'ðˈɪs', those:'ðˈOz', thought:'θˈɔt', thousand:'θˈWzᵊnd',
  three:'θɹˈi', through:'θɹˈu', tilt:'tˈɪlt', time:'tˈIm', times:'tˈImz',
  together:'təɡˈɛðəɹ', too:'tˈu', took:'tˈʊk', top:'tˈɑp', topic:'tˈɑpɪk',
  toward:'təwˈɔɹd', trace:'tɹˈAs', tradition:'tɹədˈɪʃən', trail:'tɹˈAl', trailhead:'tɹˈAlhˌɛd',
  try:'tɹˈI', trying:'tɹˈIɪŋ', turned:'tˈɜɹnd', twelfth:'twˈɛlpθ', twelve:'twˈɛlv',
  twenty:'twˈɛnti', twice:'twˈIs', two:'tˈu', uncovered:'ʌnkˈʌvəɹd', under:'ˈʌndəɹ',
  unlike:'ʌnlˈIk', unverified:'ʌnvˈɛɹəfˌId', up:'ˈʌp', us:'ˈʌs', used:'jˈuzd',
  vast:'vˈæst', verified:'vˈɛɹəfˌId', via:'vˈIə', visible:'vˈɪzəbᵊl', visitors:'vˈɪzəTəɹz',
  wall:'wˈɔl', walls:'wˈɔlz', want:'wˈɑnt', wanted:'wˈɔntᵻd', warring:'wˈɔɹɪŋ',
  watch:'wˈɑʧ', water:'wˈɔTəɹ', way:'wˈA', we:'wˈi', "we've":'wˈiv',
  weak:'wˈik', welcome:'wˈɛlkəm', well:'wˈɛl', went:'wˈɛnt', were:'wˈɜɹ',
  "weren't":'wˈɜɹənt', west:'wˈɛst', western:'wˈɛstəɹn', what:'wˈʌt', wheelchairs:'wˈilʧˌɛɹz',
  when:'wˈɛn', where:'wˈɛɹ', whether:'wˈɛðəɹ', which:'wˈɪʧ', while:'wˈIl',
  who:'hˈu', why:'wˈI', wide:'wˈId', widens:'wˈIdᵊnz', width:'wˈɪdθ',
  wife:'wˈIf', with:'wˈɪð', withdrew:'wɪθdɹˈu', without:'wɪθˈWt', wood:'wˈʊd',
  word:'wˈɜɹd', would:'wˈʊd', wraps:'ɹˈæps', year:'jˈɪɹ', yet:'jˈɛt',
  you:'jˈu', "you'll":'jˈul', "you're":'jˈʊɹ', your:'jˈɔɹ', zero:'zˈɪɹO',
  zoom:'zˈum',
}

const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
function cardinal(n) {
  if (n < 20) return small[n]
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + small[n % 10] : '')
  const unit = n < 1000 ? 100 : 1000
  return cardinal(Math.floor(n / unit)) + (unit === 100 ? ' hundred' : ' thousand') +
    (n % unit ? ' ' + cardinal(n % unit) : '')
}
function number(value) {
  const [whole, fraction] = value.replaceAll(',', '').split('.')
  if (whole.length > 6) throw new Error('Unsupported guide number')
  if (fraction) return cardinal(+whole) + ' point ' + [...fraction].map(v => small[+v]).join(' ')
  if (/^15[89]\d$/.test(whole)) return 'fifteen ' + cardinal(+whole % 100)
  return cardinal(+whole)
}

function lookup(word) {
  if (Object.hasOwn(words, word)) return words[word]
  if (word.endsWith("'s")) {
    const stem = word.slice(0, -2)
    if (Object.hasOwn(words, stem)) {
      const p = words[stem]
      return p + (/[szʃʒʤʧ]$/.test(p) ? 'ᵻz' : /[ptkfθ]$/.test(p) ? 's' : 'z')
    }
  }
  // Avoid guessing new names or echoing any visitor text into an error log.
  throw new Error('Missing guide pronunciation')
}

const limit = 180 // including all three pads, well below the 510 style rows
function encode(phones) {
  return {tokens:[0, ...Array.from(phones, p => {
    if (!Object.hasOwn(ids, p)) throw new Error('Invalid guide phone')
    return ids[p]
  }), 10, 0]}
}

export function tokenize(text) {
  const normalized = text.normalize('NFKC').toLowerCase()
    .replaceAll('’', "'").replace(/[“”"]/g, '').replace(/[-–]/g, ' ')
    .replace(/\bmt\.\s+/g, 'mount ').replace(/\bfuji and take\b/g, 'fuji and takejp')
    .replace(/\b24th\b/g, 'twenty fourth')
    .replace(/\d+(?:,\d{3})*(?:\.\d+)?/g, number).replace(/\s+/g, ' ').trim()
  if (!normalized) return []
  if (/[^a-z' .!?,:;—…]/.test(normalized)) throw new Error('Unsupported guide text')
  const chunks = []
  for (const sentence of normalized.split(/(?<=[.?!]) /)) {
    const phones = sentence.replace(/[a-z]+(?:'[a-z]+)?/g, lookup)
    let line = /[.!?,:;…]$/.test(phones) ? phones : phones + '.'
    while (line.length + 3 > limit) {
      // For long passages, split after a clause where possible, never inside a word.
      const prefix = line.slice(0, limit - 3)
      const clause = Math.max(prefix.lastIndexOf(', '), prefix.lastIndexOf('; ')) + 1
      const cut = clause >= limit / 3 ? clause : prefix.lastIndexOf(' ')
      if (cut < 1) throw new Error('Guide word too long')
      chunks.push(encode(line.slice(0, cut)))
      line = line.slice(cut + 1)
    }
    chunks.push(encode(line))
  }
  return chunks
}
