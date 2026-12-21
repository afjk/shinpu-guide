// Ensure that all English guide content can be read with the small local lexicon.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {tokenize} from '../dist/vincent/phonemes.mjs'

const read = name => readFileSync(new URL('../dist/'+name+'.js',import.meta.url),'utf8')
const box = createContext({guideLang:'en'})
box.window = box
for (const name of ['points','tour-stories','tour','en-cards','en-conversation'])
  runInContext(read(name),box,{filename:name+'.js'})

const {points,englishCards,shinpuQuestions} = box
const corpus = new Set([...Object.values(englishCards), ...Object.values(shinpuQuestions)])
const tour = () => box.makeEnglishConversation({currentTrail:()=>'stairs'})
const ask = q => corpus.add(tour().plan(q).reply.text)
for (const q of [
  'hello','thanks','no','stop asking questions','coffee','where am I?',
  'pin 16','pin 1, pin 2, pin 5','the gate','third bailey','compare',
  'Can I enter?', 'Otomezaka','Do I have to reach pin 4?',
  'Did Katsuyori use the steps?', 'How many steps?', 'Show the shrine steps',
  'Show the loop', 'Show the shortcut'
]) ask(q)
const sequence = tour()
sequence.plan('What became of Katsuyori?')
corpus.add(sequence.plan('How sad').reply.text)
for (let i=0;i<90;i++) corpus.add(sequence.plan('next').reply.text)
for (const [i,p] of points.entries()) {
  const n = i+1
  p.elevation = 524-i
  corpus.add(p.kana)
  corpus.add('You’re near '+p.name+'. '+p.intro)
  corpus.add(tour().select(i).text)
  ask('Pin '+n)
  ask('What number is '+p.name+'?')
  for (let j=1;j<n;j++) {
    ask('Compare '+j+' and '+n)
    ask('Compare the elevation of pins '+j+' and '+n)
  }
}

// Include the voice preview and the literal English field announcements.
const preview = read('app').match(/voiceTest\s*=\s*english\s*\?\s*'([^']+)'/)
if (preview) corpus.add(preview[1])
for (const [,s] of read('field').matchAll(/text:\s*(?:en\?)?'([a-zA-Z][^']+)'/g)) corpus.add(s)
corpus.add('You’re near stop 4, Main Gate and stop 5, Round Bastion. Which one would you like to hear about?')
corpus.add('You’re near stop 11, Fujitake Shrine. I can’t tell exactly where you are.')

let chunks = 0
function check(text) {
  let parts
  try { parts = tokenize(text) }
  catch (e) { assert.fail(e.message+' in guide text: '+text) }
  assert(parts.length > 0,text)
  for (const {tokens} of parts) {
    assert(tokens.length > 3 && tokens.length <= 180,text)
    assert.equal(tokens[0],0)
    assert.deepEqual(tokens.slice(-2),[10,0])
    assert(tokens.slice(1,-2).every(n => Number.isInteger(n) && n > 0 && n <= 177))
    chunks++
  }
  return parts
}
for (const text of corpus) check(text)
assert(check('Shinpu Castle, '.repeat(40)+'Shinpu Castle.').length > 1)
for (const [raw,readable] of [
  ['Mt. Fuji','Mount Fuji'],["Katsuyori's castle",'Katsuyori’s castle'],
  ['1581','fifteen eighty one'],['24th','twenty fourth'],['2.5','two point five'],
  ['258,000','two hundred fifty eight thousand'],['249','two hundred forty nine']
]) assert.deepEqual(tokenize(raw),tokenize(readable),raw)
assert.deepEqual(tokenize(' '),[])
assert.throws(()=>tokenize('Unlistedpropername'),/^Error: Missing guide pronunciation$/)

// The ID sequences of the three sentences from the approved Vincent demo.
const demo = 'Welcome to Shinpu Castle. Takeda Katsuyori built Shinpu Castle in Nirasaki, Yamanashi. Look for the cliffs to the west and the moat guarding the southern entrance.'
const sequences = tokenize(demo).map(x=>x.tokens)
assert.equal(createHash('sha256').update(JSON.stringify(sequences)).digest('hex'),
  'a23ad11f06df7146f95ee3177058eab00fa4bb7874af7c91dbd0dad4f29367c5')
console.log('Vincent pronunciation: '+corpus.size+' texts, '+chunks+' chunks, sample match OK')
