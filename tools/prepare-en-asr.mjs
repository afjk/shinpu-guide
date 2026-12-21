// Build same-origin Moonshine Tiny English assets. For offline builds,
// MOONSHINE_DIR may contain both ONNX files and tokenizer.json side by side.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const revision = 'a6da1241cd305dcd64eab1edbd615f2bb9aabb95'
const base = 'https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/' + revision + '/'
const output = new URL('../dist/en-asr/', import.meta.url)
const dir = process.env.MOONSHINE_DIR
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

async function download(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(base + path, {signal: AbortSignal.timeout(90000)})
      if (!response.ok) throw Error(path + ': HTTP ' + response.status)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      if (attempt === 3) throw error
      console.warn('Retrying ' + path + ': ' + error.message)
      await delay(1500 * attempt)
    }
  }
}

async function prepare(path, hash, name = basename(path), outputHash = hash) {
  const target = new URL(name, output)
  if (!dir) {
    try { if (sha256(await readFile(target)) === outputHash) return }
    catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  let data = dir ? await readFile(join(dir, basename(path))) : await download(path)
  if (sha256(data) !== hash) throw Error('SHA-256 mismatch for ' + path)
  // Only the reverse vocabulary is needed to decode generated token IDs.
  if (path === 'tokenizer.json') {
    const pieces = []
    for (const [term, id] of Object.entries(JSON.parse(data).model.vocab)) pieces[id] = term
    data = Buffer.from(JSON.stringify(pieces))
    if (sha256(data) !== outputHash) throw Error('Unexpected English token table')
  }
  await writeFile(target, data)
}

await mkdir(output, {recursive: true})
await Promise.all([
  prepare('onnx/encoder_model_quantized.onnx',
    'c6fc4b7bc5af75c0591fd157a1f3829b533d18e9769a888fd95a62e470dd4f4a'),
  prepare('onnx/decoder_model_merged_quantized.onnx',
    'eed87831c3a6103534aae7d47a5d485025c659a1323901513961c39fe8a1a367'),
  prepare('tokenizer.json',
    '7b913404bdd039af4756783218af4440bc07fb7d6d8258d677e34f95b3ec416f', 'vocab.json',
    '608ca83fc874507e0ff72d0505dc39d9cc95b100e0ce979dbc1625aedd94b532')
])
console.log('Verified Moonshine Tiny English ONNX and decoder vocabulary')
