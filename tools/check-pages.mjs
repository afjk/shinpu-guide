// Validate relative links exactly as they resolve below a GitHub Pages project URL.
import assert from 'node:assert/strict'
import { readFileSync, statSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

const dist = new URL('../dist/', import.meta.url)
const base = new URL('https://example.github.io/shinpu-guide/')
const read = name => readFileSync(new URL(name, dist), 'utf8')
function local(path) {
  const url = new URL(path, base)
  assert(url.href.startsWith(base.href), 'Outside project path: ' + path)
  const asset = url.pathname.slice(base.pathname.length) || 'index.html'
  const file = statSync(new URL(asset, dist))
  assert(file.isFile() && file.size > 0, asset)
}
const html = read('index.html')
for (const [, path] of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)) {
  if (!path.startsWith('https://')) local(path)
}
assert.match(html, /id="direct-guide" href="\.\/"/)
for (const name of ['semantic', 'narration', 'microphone']) {
  const workers = [...read(name + '.js').matchAll(/new Worker\(['"]([^'"]+)/g)]
  assert(workers.length, name + ' worker')
  for (const worker of workers) local(worker[1])
}
for (const image of ['aerial','relief']) {
  for (const suffix of ['', '-lines', '-lines-fine']) local(image + suffix + '.jpg')
}
for (const dir of ['tts', 'asr', 'qwen', 'search']) local(dir + '/SOURCES.txt')
// ASR has no recorded samples in this repository. Check its shipped files directly.
const asr = [...read('asr/SOURCES.txt').matchAll(/^([a-f0-9]{64})  ([\w.-]+)$/gm)]
assert.equal(asr.length, 3)
for (const [, hash, file] of asr) {
  const bytes = readFileSync(new URL('asr/' + file, dist))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, file)
}
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  assert(!entry.isSymbolicLink() && !entry.name.startsWith('.'), entry.name)
}
console.log('Pages project paths, workers, images, model notices and ASR hashes OK')
