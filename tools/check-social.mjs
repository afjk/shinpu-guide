import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {isSocial,validSocial} from '../dist/tiny/social-route.js'
const dist=new URL('../dist/',import.meta.url)
const read=name=>readFileSync(new URL(name,dist),'utf8')
const paired=[
 ['いい天気ですね。',true],['明日の韮崎の天気は？',false],
 ['風が気持ちいいですね',true],['いま何メートルくらいの風ですか？',false],
 ['ここ、気に入りました',true],['ここはどこ？',false],
 ['丸馬出、思ったより大きいですね',true],['丸馬出は何のため？',false],
 ['いい天気ですね。ところで丸馬出は何のため？',false],
 ['今日の天気は',false],['いいね',false]]
for(const [q,expected] of paired)assert.equal(isSocial(q),expected,q)
assert(validSocial('散策するには気持ちのいい日ですね。'))
assert(!validSocial('明日は晴れます。'))
assert(!validSocial('ユーザー: いい天気ですね。'))
const hashes=[...read('social-model/SOURCES.txt').matchAll(/^([a-f0-9]{64})  (v1\/[\w.]+)$/gm)]
assert.equal(hashes.length,4)
for(const [,hash,file] of hashes){
 const bytes=readFileSync(new URL('social-model/'+file,dist))
 assert.equal(createHash('sha256').update(bytes).digest('hex'),hash,file)
}
assert.match(read('index.html'),/social\.js\?v=2/)
assert.match(read('app.js'),/social\.prepare\(\)/)
assert.match(read('social.js'),/tiny\/worker\.js\?v=2/)
assert.match(read('tiny/worker.js'),/\.\.\/social-model\/v1\//)
assert.doesNotMatch(read('tiny/worker.js'),/\.training-cache|reader\.js/)
console.log('Social routing, output guard, project paths and 4 model hashes OK')
