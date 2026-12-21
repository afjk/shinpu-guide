// Run with node tools/check.cjs from the repository root.
const fs=require('node:fs'),assert=require('node:assert/strict')
global.window=global
for(const name of ['points','terrain','dialogue'])require('../dist/'+name+'.js')
assert.equal(points.length,15)
assert.equal(points.length,anchors.length)
for (let k of [1,2]){
 const buf=fs.readFileSync('dist/surface'+k+'.bin')
 const h=new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4)
 assert.equal(h.length,(800*k+1)*(600*k+1))
 for(let i=0;i<points.length;i++){
   const [x,n]=anchors[i]
   const p=points[i]
   p.elevation=Math.round(h[k*n*(800*k+1)+k*x]+396.5)
   assert(p.elevation>396&&p.elevation<528)
   assert.equal(guide.select(i).index,i)
   assert(guide.ask('ここの標高は？').text.includes(String(p.elevation)))
 }
 assert.equal(points[0].elevation,524)
 for(let i=0;i<points.length;i++){
  for(let j=0;j<points.length;j++)if(i!==j){
    guide.select(i);guide.select(j)
    assert.deepEqual(guide.ask('さっきとどう違う？').pair,[j,i])
    assert.deepEqual(guide.ask('さっきとの高低差は？').pair,[j,i])
  }
  for(const q of guide.select(i).suggestions){
    guide.select(i)
    assert(!guide.ask(q).text.includes('手元の資料で確認できません'),q)
  }
 }
 assert.equal(guide.ask('三の丸を見たい').index,2)
 assert.equal(guide.ask('東は？').index,12)
 assert.match(guide.ask('東西の違いは？').text,/長方形.*台形/)
 guide.select(5)
 assert.deepEqual(guide.ask('本丸との高低差は？').pair,[5,0])
 console.log((1/k)+' m, 15 pins, 210 comparisons, elevations, follow-ups OK')
}
