// Reproduce the static, same-origin chibi-tts bundle from chibi-runtime@0.4.0
// and its catalog's original GGUF files. Do not ship the whole npm module.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = resolve(process.argv[2] || 'tools/node_modules/chibi-runtime')
const weights = resolve(process.argv[3] || '.')
const out = fileURLToPath(new URL('../dist/tts/', import.meta.url))
const read = p => readFileSync(join(root,p))
const write = (file, data) => {
  const dest=join(out,file)
  mkdirSync(dirname(dest),{recursive:true})
  writeFileSync(dest,data)
}
const version=JSON.parse(read('package.json')).version
if(version!=='0.4.0')throw Error('Expected chibi-runtime 0.4.0')
const catalog=(await import(pathToFileURL(join(root,'js/catalog.mjs')))).default
let info='新府城跡ガイドの端末内音声合成\n\nchibi-runtime '+version+' / Simulacra / Apache License 2.0\nhttps://github.com/simulacra-inc/chibi-runtime\nhttps://www.npmjs.com/package/chibi-runtime/v/'+version+'\nES modules use .js instead of .mjs, with local paths adjusted. SIMD and relaxed SIMD builds included.\n'
for(const name of ['tts','yomi','fetch','catalog','load','layer1']){
  write('lib-0.4.0/js/'+name+'.js','// Modified for static hosting: renamed .mjs files and imports to .js.\n'+
    read('js/'+name+'.mjs').toString().replaceAll('.mjs"','.js"'))
}
write('lib-0.4.0/js/frontend.js',read('js/frontend.js'))
write('LICENSE.txt',read('LICENSE'))
for(const name of ['yomi','tts']){
  for(const build of ['simd','relaxed'])for(const suffix of ['.js','_bg.wasm']){
    const p='dist/'+name+'/web/'+build+'/chibi_'+name+suffix
    write('lib-0.4.0/'+p,read(p))
  }
  const model=catalog.models.find(m=>m.name==='chibi-'+name)
  info+='\n'+model.name+' / Simulacra / Apache License 2.0\nhttps://github.com/'+model.repository+'\n'
  for(const file of model.files.filter(f=>['int4','words'].includes(f.type))){
    const src=file.file.split('/').pop()
    const data=readFileSync(join(weights,src))
    if(createHash('sha256').update(data).digest('hex')!==file.sha256)throw Error('Invalid '+src)
    const target=src.replace('.gguf','.bin').replace('.tsv','.txt')
    write(target,data)
    info+='https://huggingface.co/'+model.repository+'/resolve/'+model.revision+'/'+file.file+'\nSHA-256 '+file.sha256+'  '+target+'\n'
  }
}
write('SOURCES.txt',info+'\nModel data unmodified. License for the above components: LICENSE.txt\n')
