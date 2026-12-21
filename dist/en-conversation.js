'use strict'
// English turns use the same numbered cards and camera hints as Japanese.
// Nothing typed or spoken is sent to a translation or text generation service.
window.makeEnglishConversation = function ({currentTrail = () => null} = {}) {
  const {points, englishCards: cards, shinpuQuestions: questions} = window
  const visit = window.makeVisit()
  const normalize = text => String(text ?? '').normalize('NFKD').toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, '').replace(/#/g, ' number ')
    .replace(/[^a-z0-9]+/g, ' ').trim()
  const byQuestion = new Map(Object.entries(questions).map(([id, q]) => [normalize(q), id]))
  const words = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
  const numbers = new RegExp('\\b(?:(?:pins?|stops?|markers?|points?|places?|sites?|numbers?|no) )?(?:number )?(\\d+|' + words.join('|') + ')\\b', 'g')
  const names = new Map()
  points.forEach((p, i) => {
    for (const name of [p.name, p.kana, ...p.aliases]) {
      const alias = normalize(name)
      if (alias) names.set(alias, i + 1)
    }
  })
  for (const [i, extra] of [
    [4,['castle entrance','entrance to the castle','southern entrance']],
    [5,['bastion','mound','barbican']],[6,['dry moat','crescent','mikazukihori']],
    [10,['inui']],[12,['plateau']]
  ]) for (const name of extra) names.set(name,i)
  // Longer names win, and a match consumes its entire span.
  const namesRE = new RegExp('\\b(?:' + [...names.keys()].sort((a, b) => b.length - a.length).join('|') + ')\\b', 'g')
  function locations(q) {
    const found = []
    const pair = /\b(compare|versus|vs|difference|between|and|with|from|to)\b/.test(q)
    for (const match of q.matchAll(numbers)) {
      const [full,n] = match
      const prefix = q.slice(0, match.index).trim()
      const suffix = q.slice(match.index + full.length).trim()
      if (full === n) {
        if (n.length >= 3 && /^\d+$/.test(n)) continue // unmarked dates and counts
        if (/^(days?|months?|years?|minutes?|hours?|steps?|meters?|metres?|centimeters?|m|km|feet|o clock)\b/.test(suffix)) continue
        if (prefix && !/\b(?:about|show|see|visit|explain|to|what is|whats|at|me|on|of|is|open|select|go|please)$/.test(prefix)
            && !(pair && /\b(?:compare|and|vs|versus|with|between|from)$/.test(prefix))) continue
        if (!prefix && suffix && !/^(please|thanks|now|again|next|and|vs|versus|to|what|why|how|where|tell|show)\b/.test(suffix)) continue
      }
      found.push({at:match.index, pin:/^\d+$/.test(n) ? Number(n) : words.indexOf(n)})
    }
    for (const match of q.matchAll(namesRE)) {
      if (match[0] === 'well' && /^(well (?:then|so|what|how|tell|why|now|i|can)|very well)/.test(q)) continue
      found.push({at:match.index, pin:names.get(match[0])})
    }
    return [...new Set(found.sort((a,b) => a.at - b.at).map(item => item.pin))]
  }

  let pin = 0, focus = '', last = null, previous = 0, quiet = false
  const initial = [questions['0.duration'],questions['6.intro'],questions['0.who']]
  const more = 'What else should I see?'
  const trailButtons = ['Show the loop', 'Show the shortcut', 'Show the shrine steps']
  const invitations = {
    '1.intro':['1.detail','Want to know what archaeologists found here?'],
    '4.intro':['4.why','Want to see how the gate was defended?'],
    '6.intro':['6.detail','Want to see how deep it was?'],
    '10.intro':['10.detail','Curious what survived here?'],
    '15.intro':['15.detail','Curious how far the dig went?']
  }
  function overview() {
    last = null
    pin = previous = 0
    focus = ''
    visit.reset()
  }
  function move(n) {
    if (n && pin !== n) { previous = pin; pin = n }
  }
  function suggestions() {
    const keys = visit.questions(pin, focus).filter(k => cards[k])
    const picks = keys.slice(0, 2).map(k => questions[k])
    if (!picks.length) picks.push(questions['0.look'], questions['0.name'])
    return [...picks, more]
  }
  function say(text, options = suggestions(), extras = {}) {
    return {index:pin-1, text, suggestions:options, contextual:true, ...extras}
  }
  function card(id, targeted = true) {
    const [place, topic] = id.split('.')
    const n = Number(place)
    move(n)
    focus = id
    visit.record(pin, id)
    if (!quiet && targeted) visit.infer('', id)
    const source = cards[id]
    const r = say(source, suggestions(), {source, targeted:!!n && targeted, opening:!!n && topic === 'intro'})
    const offer = invitations[id]
    if (offer && !quiet && !visit.seen(offer[0])) {
      r.offer = offer[0]
      r.text += ' ' + offer[1]
      r.suggestions = [...new Set([questions[r.offer], ...r.suggestions])].slice(0,3)
    }
    if (id === '6.detail') { r.pair = [5,4]; r.view = 'side'; r.comparePins = false }
    if (id === '11.intro' && currentTrail() === 'stairs') {
      r.view = 'stairs'
      r.text += ' The climb from the red gate has 249 stone steps.'
      r.suggestions = ['Did Katsuyori use the steps?', ...r.suggestions.slice(0,2)]
    }
    return r
  }
  function unknown() {
    return say('I don’t have a verified answer to that. Try one of these questions about Shinpu Castle.', suggestions(), {unknown:true})
  }
  function welcome() {
    return say('Welcome to Shinpu Castle. Shall we start with Katsuyori’s short stay, or the moat that guarded the main gate?', initial)
  }
  function recommend() {
    const story = visit.next(pin, focus)
    if (story) {
      const r = card(story.key)
      // A castle-wide story may be anchored to a specific place.
      if (r.index !== story.pin - 1) {
        move(story.pin)
        visit.record(pin, story.key)
        r.index = pin - 1
        r.targeted = true
        r.suggestions = suggestions()
      }
      r.text = 'Take a look at pin ' + pin + ', ' + points[pin-1].name + '. ' + r.text
      return r
    }
    return say('We’ve explored the main stops. You can revisit any of them by number.', initial)
  }
  function compare(a,b,q) {
    const x = points[a-1], y = points[b-1]
    const key = [Math.min(a,b),Math.max(a,b)].join('-')
    const elevation = /\b(elevations?|higher|lower|height|altitude)\b/.test(q)
    const section = elevation || /\b(profile|section|side view)\b/.test(q) ||
      (key === '5-6' && /depth|deep|high|side|drop/.test(q))
    let text = ({
      '1-2':'The Main Bailey is the heart of the castle on the summit. The smaller Second Bailey lies between it and the cliffs to the west.',
      '3-13':'The West Third Bailey is long and rectangular. The East Third Bailey widens to the north. Look for the earth bank dividing them.',
      '4-5':'The Main Gate was the entrance. The Round Bastion projected in front of it, forcing anyone approaching to go around one side.',
      '4-10':'The Main Gate was the front entrance in the south. The Northwest Gate guarded the rear, between the cliffs and a water moat.',
      '5-6':section ? cards['6.detail'] : 'The Round Bastion is the raised semicircle. The Crescent Moat is the dry ditch that curves around it.',
      '8-9':'Both outworks project into the northern moat. The East Outwork is about 20 meters wide, twice the width of the West Outwork.'
    })[key]
    if (elevation && [x.elevation,y.elevation].every(Number.isFinite)) {
      text = 'The model places pin ' + a + ' at about ' + x.elevation + ' meters and pin ' + b + ' at about ' + y.elevation + ' meters. The difference is about ' + Math.abs(x.elevation - y.elevation) + ' meters.'
    }
    move(a)
    focus = ''
    visit.record(a, '')
    visit.record(b, '')
    return say(text || x.intro + ' ' + y.intro, [questions[a+'.detail'],questions[b+'.detail'],more],
      {pair:[a-1,b-1], targeted:true, section, comparePins:key !== '5-6' || elevation, view:section ? 'side' : 'above'})
  }

  // A request for a walking sketch must never imply current permission,
  // step-free access or a verified path to a model feature.
  function field(q) {
    if (/\b(otome ?zaka|wheelchairs?|accessible|accessibility|step free|barrier free|no stairs|without (?:the )?(?:stairs|steps))\b/.test(q))
      return say('The red torii faces a steep stairway. A sign beside it marks the Otomezaka approach. I can’t confirm whether that path is step-free or suitable for wheelchairs. Please follow local signs.')
    if (/\b(need to|have to|must i)\b.*\b(pin|marker|point|stop)\b/.test(q))
      return say('You can select a pin or say its number from here. There’s no need to reach the marker.')
    if (/\b(safe|allowed|access|closed|open today|open now|can we enter|restricted|private property|off limits|walkable|directions|accessible)\b/.test(q) ||
        /\b(can|could|may|should|do) (?:i|we|you|visitors) (?:still |currently )?(?:go|enter|visit|walk|pass|cross|climb|reach|get|use|swim|hike|drive)\b/.test(q) ||
        /\b(?:is|are)\b.*\bopen\b|\b(?:possible|permitted) to (?:enter|visit|walk|hike|climb|approach)|how (?:to|can (?:i|we)) (?:get|reach)/.test(q))
      return say('I can’t confirm current access. Please follow the signs on site. You can hear the guide by selecting a pin from here.')
    const steps = /\b(steps?|stairs?|stairway|staircase|torii)\b/.test(q)
    if (steps && /\b(katsuyori|original|built|old|when|back then|history|historical)\b/.test(q))
      return say('These steps weren’t here in Katsuyori’s time. They were built later for visitors to Fujitake Shrine.', ['How many steps are there?', questions['11.intro'], trailButtons[2]])
    if (steps && /\b(how many|number of|count)\b/.test(q))
      return say('There are 249 stone steps. During the spring festival, people carry a portable shrine up them.', ['Did Katsuyori use the steps?', questions['11.intro'], trailButtons[2]])
    if (steps || /\b(trails?|routes?|loops?|short ?cut|walking (?:path|course|tour)|round trip)\b/.test(q)) {
      const id = steps || /shrine/.test(q) ? 'stairs' : /short|quick/.test(q) ? 'short' : 'loop'
      const text = {
        stairs:'The route on the map starts at the red torii and climbs 249 steps to Fujitake Shrine. It passes the Main Bailey, Second Bailey and Well Site on the way to the Northwest Gate. It’s about 600 meters.',
        short:'The shortcut on the map runs from near the West Outwork past the Northwest Gate and Well Site to the Main Bailey. It’s about 700 meters one way.',
        loop:'The castle loop on the map starts near the West Outwork, circles the Belt Bailey and reaches the Main Bailey. It returns via the Well Site, about 2.5 kilometers in all.'
      }
      const buttons = trailButtons.filter((_,i) => id !== ['loop','short','stairs'][i])
      return say(text[id] + ' Current access is unverified. Follow local signs.', [...buttons, id === 'stairs' ? 'Did Katsuyori use the steps?' : questions['15.intro']], {trail:id})
    }
  }

  // Explicit castle-wide subjects take precedence over the last pin.
  function history(q, n, explicitPin) {
    const castle = /\b(castle|shinpu|shinfu|fortress|ruins|site)\b/.test(q) && !/well site/.test(q)
    if (/\b(fuji|mountain views?|which mountains?|what mountains?|views? of the mountains?|scenery|scenic|yatsugatake)\b/.test(q) && !/formed|collapse|fuji take/.test(q)) return '5.detail'
    if (/\b(katsuyori|shingen|oda|ieyasu|hojo)\b/.test(q) && /when .*born|birth|how tall|where .*born|favorite/.test(q)) return null
    if (/how (long|many years) .*(?:build|construction|to get|does it take|to walk|visit)/.test(q)) return null
    if (/masugata|square (courtyard|enclosure)/.test(q)) return '4.detail'
    if (/\b(koguchi|tiger s? mouth)\b/.test(q)) return '0.gate'
    if (/\b(?:what|whats) (?:was |is )?(?:a |an )?(?:bailey|kuruwa)\b/.test(q) && !explicitPin) return '0.bailey'
    if (/\b(dorui|earthen walls?|earth walls?|ramparts?)\b/.test(q) && !n) return '0.wall'
    if (/\b(a bailey|baileys|kuruwa|a ward|a castle enclosure)\b/.test(q) && !n) return '0.bailey'
    if (/\b(an outwork|outworks|dekamae)\b/.test(q) && !n) return '0.outwork'
    if (/\b(a moat|types of moats?|kinds of moats?)\b/.test(q)) return '0.moat'
    if (/\b(after|later|next)\b/.test(q) && /castle|used|who|ieyasu/.test(q) && !/built|named|called/.test(q)) return '0.later'
    if (/\b(die|died|death|fate|suicide|killed|happened to (?:him|katsuyori))\b/.test(q)) return '0.fate'
    if (/\b(leave|left|abandon\w*|burn\w*|fire|oda|destroy\w*|fell|fall|so short)\b/.test(q) && !/shrine|gate|ruins left/.test(q)) return '0.end'
    if (/\b(tokugawa|ieyasu|hojo)\b/.test(q) && n !== 11 && !/shrine|rebuilt/.test(q)) return '0.later'
    if (/\b(how long|days?|months?|duration)\b/.test(q) && /\b(liv\w*|stay\w*|reside\w*|katsuyori|he|there|here)\b/.test(q) && !/to build|construction|to get/.test(q))
      return focus === '0.later' && !/katsuyori/.test(q) ? null : '0.duration'
    if (/\b(when|year|date|how old|how long ago|what period|what era|finished|unfinished|completed)\b/.test(q) &&
        (!n || castle || /built|katsuyori/.test(q)) && (n !== 11 || castle)) return '0.when'
    if (/\b(why|reason|chosen)\b/.test(q) && /nirasaki|location|built here|choose|chose|move|kofu|this site|this place/.test(q)) return '0.why'
    if (n === 11 && !castle) return
    if (/\b(who|whose)\b/.test(q) && /built|build|made|founded|founder|constructed|lord|ruled|lived|katsuyori|father|shingen|castle|owner|owned/.test(q) && !/well|dug|rebuilt/.test(q)) return '0.who'
    if (/\b(katsuyori|shingen|takeda)\b/.test(q) && !n && !/born|birth|age|height|wife|family/.test(q)) return '0.who'
    if (castle && /mean|name|called/.test(q) && !explicitPin) return '0.name'
    if (castle || !n) {
      if (explicitPin) return
      if (/how .*(built|constructed|made|build|defended)|construction|earthworks|architecture|made of/.test(q)) return '0.how'
      if (/size|area|how (big|large|wide|vast)|hectares/.test(q)) return '0.size'
      if (/where|location|located|elevation|altitude|address|how high/.test(q)) return '0.where'
      if (/highlights?|what (can|should) (i|we) see|look for|points? of interest/.test(q)) return '0.look'
      if (/excavat|finds?|found|discover|artifacts?|archaeolog/.test(q)) return '0.excavation'
      if (/name|mean|called/.test(q)) return '0.name'
      if (/why here|why was it built|why did they build/.test(q)) return '0.why'
      if (castle && /\b(what|explain|show|tell|about|overview|introduce|history|like)\b|^(shinpu|shinfu)( castle)?$/.test(q)) return '0.intro'
    }
  }

  function local(q, n) {
    if (/from above|side view|overhead|aerial view|what should i (?:look|see)|look for/.test(q)) return 'look'
    if (n === 15 && /diameter|width|wide|big|across|size/.test(q)) return 'look'
    if (n === 12 && /defen|protect|attack/.test(q)) return 'look'
    if (n === 12 && /form|origin|created|landslide/.test(q)) return 'why'
    if (n === 12 && /long|length|far|distance/.test(q)) return 'intro'
    if (n === 13 && /width|wide|compare|size/.test(q) && !/ditch|channel/.test(q)) return 'look'
    if (n === 6 && /deep|depth|drop|tall|height|high|bottom|section/.test(q)) return 'detail'
    if (n === 11 && /high|how far up/.test(q)) return 'look'
    if (n === 11 && /rebuilt|rebuild|who.*built|history|started|found|origin|how old/.test(q)) return 'detail'
    if (n === 11 && /enshrined|worship|dedicated/.test(q)) return 'intro'
    if ([5,6].includes(n) && /how .*made|how .*built|how .*constructed/.test(q)) return n === 5 ? 'intro' : 'why'
    if (n === 5 && /mountain|view|visible|what (?:can|could|will) (?:i|we) see/.test(q)) return 'detail'
    if (n === 6 && /how .*shaped|curve/.test(q)) return 'why'
    if ([8,9].includes(n) && /what .* for/.test(q)) return 'why'
    if (n === 1 && /big|wide|large|size/.test(q) && !/stone/.test(q)) return 'look'
    if (n === 6 && /water|dry/.test(q)) return 'intro'
    if (n === 7 && /water|moat/.test(q)) return 'why'
    if (n === 15 && /water|rain/.test(q)) return 'why'
    if (/why|purpose|reason|role|defen|protect|preven|attack|use[ds]? for|function|name|mean|formed|created|explain the curve/.test(q)) return 'why'
    if (/\b(?:detail|long|width|length|wide|height|depth|deep|tall|big|large|size|diameter|high|meters|metres|dimension|excavat|dug|bottom|find|found|discover|dig|unearthed|archaeolog|stones?|remains|channel)/.test(q)) return 'detail'
    if (/look|from the side|how to spot|shape from|landscape/.test(q)) return 'look'
  }

  function decide(text) {
    const q = normalize(text).replace(/^(?:could|can|would) you (?:please )?|^please | please$/g,'')
    const key = byQuestion.get(q)
    if (key) return card(key)
    if (/^(repeat|repeat that|say that again|play (it )?again|again|replay|can you repeat that)( please)?$/.test(q) && last)
      return {...last, replay:true}
    if (/^(reset|start over|reset (?:my )?(?:interests|tour|guide))$/.test(q)) {
      overview()
      return {...welcome(), resetInterest:true}
    }
    if (/^(hi|hello|hey|good (?:morning|evening)|help|start|lets begin|start the tour)$/.test(q)) return welcome()
    if (/^(thanks|thank you|thanks a lot|thank you very much)$/.test(q)) return say('You’re welcome. Take your time exploring the map.')
    if (/^(that is sad|thats sad|so sad|how sad|what a tragedy)$/.test(q) && focus === '0.fate') return say('It’s a sad end to his story.')
    if (/^(no questions|stop asking questions|just (?:give me )?the facts|turn off questions)$/.test(q)) {
      quiet = true
      return say('Of course. I’ll keep to the facts.')
    }
    if (/^(ask me questions|turn on questions)$/.test(q)) { quiet = false; return welcome() }
    if (/^(?:no|no thanks|not now|maybe later|no thank you)$/.test(q))
      return say('Sure. You can pick a different topic or ask about another pin.')
    if (/^(next( (?:place|pin|stop|one|please))?|which (?:stop|pin|point) is next|what else is nearby|what else should i see|whats next|what should i see next|where (?:to|should i go) next|recommend\w*|any recommendations|another (?:place|story)|something else|surprise me|skip)$/.test(q))
      return recommend()
    if (/^(?:the )?(?:first|second|third)(?: one| option)?$/.test(q) && last) {
      const option = last.suggestions[['first','second','third'].findIndex(word => q.includes(word))]
      if (option) return decide(option)
    }
    if (last?.offer && /^(?:yes|sure|ok|okay|go on|tell me|how far|how much|i dont know|i dont think so|i think so)$/.test(q)) return card(last.offer)
    if (/^(more|tell me more(?: about (?:it|this|that|this place|the site))?|go on|im interested|sounds good|yes|yes please|please|continue|interesting|wow|go deeper|more details|i see|what else|keep going|sure|why|why is that)$/.test(q)) {
      if (q.startsWith('why') && focus === '0.duration') return card('0.end')
      if (q.startsWith('why') && ['0.who','0.when','0.intro','0.where'].includes(focus)) return card('0.why')
      if (q.startsWith('why') && pin && focus.startsWith(pin+'.')) return card(pin+'.why')
      const next = last?.suggestions[0]
      return next ? decide(next) : card('0.intro')
    }
    if (/^(?:what happened (?:after that|next|then|afterwards)|and then|then what|what about after that)$/.test(q)) {
      return card(({'0.when':'0.duration','0.duration':'0.end','0.end':'0.fate','0.fate':'0.later'})[focus] || '0.later')
    }
    const info = field(q)
    if (info) return info
    if (/\b(weather|restaurant\w*|coffee|food|parking|park|car|toilets?|restrooms?|bathrooms?|hours?|tickets?|admission|prices?|fees?|cost|trains?|buses|bus|station|drin\w*|hotel\w*|lodging|pets?|dogs?|souvenirs?|wi fi|wifi|tower|tenshu)\b/.test(q)) return unknown()
    const locs = locations(q)
    if (!locs.includes(6) && locs.includes(5) && /compare|between|vs|versus|difference/.test(q) && /\bmoat\b/.test(q)) locs.push(6)
    if (locs.some(n => n < 1 || n > points.length))
      return say('The map has pins 1 through ' + points.length + '. Which one would you like to see?', ['Pin 1','Pin 4','Pin 6'])
    if (locs.length > 2) return say('Which two places would you like to compare?', ['Compare 1 and 2','Compare 5 and 6'])
    if (locs.length === 2) {
      if (/\bfrom\b.*\bto\b/.test(q)) return card(locs[1]+'.intro')
      return compare(...locs,q)
    }
    if (/compare|versus|difference|how (?:are|do) (?:they|these) differ/.test(q) && !/height|elevation/.test(q)) {
      if (locs[0] && pin && locs[0] !== pin) return compare(pin,locs[0],q)
      if (pin && previous && !locs.length) return compare(pin,previous,q)
      if (!locs.length && /outworks/.test(q)) return compare(8,9,q)
      return say('Which two pins should we compare?', ['Compare 1 and 2','Compare 5 and 6','Compare 8 and 9'])
    }
    const target = locs[0]
    if (target && names.get(q) === target) return card(target+'.intro')
    if (!target && /\b(?:third bailey|sannomaru|third enclosure)\b/.test(q))
      return say('Would you like the west or east half of the Third Bailey?', [points[2].name,points[12].name,'Compare 3 and 13'])
    if (!target && /\bthe gate\b/.test(q) && ![4,10].includes(pin))
      return say('Which gate do you mean?', [points[3].name,points[9].name,'Compare 4 and 10'])
    if (/\b(which|what) (?:pin|stop|marker|point|number)\b/.test(q) && (target || pin)) {
      move(target || pin)
      focus = pin + '.intro'
      return say(points[pin-1].name + ' is pin ' + pin + '.', [questions[pin+'.intro'], questions[pin+'.detail'], more], {targeted:true})
    }
    const topic = /^(?:i(?:m| am) interested in |tell me about |show me |i like |ask about |show me the |tell me about the |what about )?(history|defen[cs]es?|terrain|archaeology|excavations?|scenery|views?)$/.exec(q)
    if (topic) {
      const theme = topic[1].replace(/^defen[cs]es?$/,'defense').replace(/^(archaeology|excavations?)$/,'excavation').replace(/^views?$/,'scenery')
      visit.prefer(theme)
      const here = visit.local(pin)
      return here ? card(here.key) : recommend()
    }
    const implied = !target && /\b(?:moat|ditch)\b/.test(q) && !/\b(?:a moat|moats|north|northern|gate|cliffs)\b/.test(q) && pin !== 7 ? 6 : 0
    const current = target || implied || pin
    if (current === 15 && /\b(?:who|now|today|still|currently)\b/.test(q) && /\b(?:dug|dig|build|built|water|full)\b/.test(q)) return unknown()
    if (/^(?:how long|how long (?:was|did) (?:he|katsuyori)(?: stay)?|for how long)$/.test(q) && /^0\.(?:who|intro|when|duration)$/.test(focus)) return card('0.duration')
    // Generic question words alone are insufficient evidence for a card.
    const castleSubject = /\b(castle|shinpu|shinfu|katsuyori|takeda|oda|ieyasu|tokugawa|hojo|shingen|kofu|nirasaki|site|ruins|fortress|fuji|yatsugatake)\b/
    const feature = /\b(moats?|ditch|kuruwa|baileys?|outworks?|ramparts?|mountains?|koguchi|masugata|walls?|gates?|water|stones?|hills?|bank|bastion|dorui|channel)\b/
    const theme = /\b(defen[cs]es?|earthworks?|excavat\w*|archaeolog\w*|highlights?|built|construction|terrain|etymology|art[ie]facts?|scenery|landscape|altitude|elevation|history)\b/
    const follow = /\b(here|there|this|that|it|its|they|him|his|he|we|these|those|i)\b/
    const short = /^(?:what was found|where|where exactly|how (?:long|wide|big|deep|far|high|tall)|when|who|what happened|overview|what for|how come)$/
    if (!target && !implied && ![castleSubject,feature,theme,follow,short].some(pattern=>pattern.test(q))) return unknown()
    if (!target && /^(?:what happened|what happened here|who|when|where|how long|why here|what for)$/.test(q)) {
      const castleKey = {'what happened':'end','what happened here':'end',who:'who',when:'when',where:'where','why here':'why'}
      if (castleKey[q] && (!pin || focus.startsWith('0.'))) return card('0.' + castleKey[q])
      if (q === 'what for' && pin) return card(pin+'.why')
    }
    const general = history(q, target || implied || (focus.startsWith('0.') ? 0 : pin), target || implied)
    if (general === null) return unknown()
    if (general) return card(general)
    if (current) {
      const topic = local(q,current)
      if (topic || target || implied || /^(?:what is (?:it|this|here)|whats (?:this|here)|where am i|where is it|what is this place|tell me about (?:this|it|this place))$/.test(q))
        return card(current+'.'+(topic || 'intro'))
    }
    if (/^(?:what is (?:it|this|here)|whats (?:this|here)|where am i|what is this place|tell me about (?:this|it|this place)|overview)$/.test(q)) return card('0.intro')
    return unknown()
  }

  return {
    overview,
    begin() { return last || quiet ? null : (last = welcome()) },
    select(i) { return last = card(points[i] ? (i+1)+'.intro' : '0.intro', false) },
    plan(text) { return {reply:last = decide(text)} },
    setSpoken(answer,text) { if (answer === last) last.text = text },
    get interest() { return visit.interest }
  }
}
