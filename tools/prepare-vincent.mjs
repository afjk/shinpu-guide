// Build the same-origin English speech assets. For an offline build, set
// KITTEN_DIR to a directory containing the two original files listed below.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const revision = '0843ae614780b04e4260c91b601e374c4b81250d'
const base = 'https://huggingface.co/KittenML/kitten-tts-2-nano/resolve/' + revision + '/'
const output = new URL('../dist/vincent/', import.meta.url)
const modelHash = '3a63a18b3f5cb1dbd99d7f53cb60fdb995e23a21e98d21f9f32d378668dab98e'
const voicesHash = '8dd673489b0130f23dd32d8c8b7cd49cf454cad029eaa6f0cd8c0f386c374e3e'
const speakers = [
  ['vincent', 'voice.bin', '888b7de4d8a3dae9e18769e07e7ef6538744d15357b8354d93c75ec9e5c3deb0'],
  ['eleanor', 'eleanor.bin', 'cca177d4d7bef09533f45fe64c9fbc3f1a0e071bd64095fec4d0dec07111427e'],
  ['iris', 'iris.bin', 'f50e7fd4853dc02f67540d87dbdabf9944d77e2dac79504e6a12ca68b36abb0b']
]
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

async function download(name) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(base + name, {signal: AbortSignal.timeout(90000)})
      if (!response.ok) throw Error(name + ': HTTP ' + response.status)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      if (attempt === 3) throw error
      console.warn('Retrying ' + name + ': ' + error.message)
      await delay(1500 * attempt)
    }
  }
}

async function source(name, expected) {
  const dir = process.env.KITTEN_DIR
  const data = dir ? await readFile(join(dir, name)) : await download(name)
  if (sha256(data) !== expected) throw Error('SHA-256 mismatch for ' + name)
  return data
}

// The verified NPZ stores an uncompressed NumPy v1 array for each voice.
// Read the chosen speaker's 510 rows of 256 little-endian float32 values.
function extractVoice(pack, speaker, expected) {
  const name = speaker + '.npy'
  const entry = pack.indexOf(name) - 30
  if (entry < 0 || pack.readUInt32LE(entry) !== 0x04034b50 || pack.readUInt16LE(entry + 8) !== 0)
    throw Error('Expected a stored ' + name + ' entry')
  const npy = entry + 30 + name.length + pack.readUInt16LE(entry + 28)
  const start = npy + 10 + pack.readUInt16LE(npy + 8)
  const voice = pack.subarray(start, start + 510 * 256 * 4)
  if (sha256(voice) !== expected) throw Error('Unexpected ' + speaker + ' table')
  return voice
}

async function ready(name, expected) {
  try { return sha256(await readFile(new URL(name, output))) === expected }
  catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

const assetsReady = await Promise.all([ready('model.onnx', modelHash), ...speakers.map(([,name,hash])=>ready(name,hash))])
if (process.env.KITTEN_DIR || !assetsReady.every(Boolean)) {
  const [model, pack] = await Promise.all([
    source('kitten_tts_2_nano_en.onnx', modelHash),
    source('voices_en.npz', voicesHash)
  ])
  const voices = speakers.map(([speaker,name,hash])=>[name,extractVoice(pack,speaker,hash)])
  await mkdir(output, {recursive: true})
  await writeFile(new URL('model.onnx', output), model)
  for (const [name,voice] of voices) await writeFile(new URL(name, output), voice)
}
console.log('Verified Kitten TTS 2 Nano English int8 and 3 English voice tables')
